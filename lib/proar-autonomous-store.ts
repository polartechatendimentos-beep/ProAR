import {resolveTenantDb,tenantHeaders} from "./tenant-rest";
import {databaseFetch,commitNeonOperationalState,PRIMARY_DATABASE_URL} from "./supabase-rest";
import {prepareOperationalState,independentOperationalRows} from "./operational-ledger";
import {chatSettings,readChat} from "./chatdesk-store";
import {autonomousAllowed,confirmedOffer,prepareConfirmedAutonomousBooking,type AutonomousOffer} from "./proar-autonomous-plan";
import type {ActionState} from "./chatdesk-actions";
export async function loadAutonomousState(companyId:string){
 const db=await resolveTenantDb(companyId);if(!db.url||!db.key)throw Error("Base não disponível.");
 const id=db.dedicated?"main":companyId,headers=tenantHeaders(db.key),url=db.url+"/rest/v1/proar_state";
 const response=await databaseFetch(url+"?id=eq."+encodeURIComponent(id)+"&select=payload&limit=1",{headers,cache:"no-store"});
 const rows=response.ok?await response.json():null;
 const state=Array.isArray(rows)&&rows.length===1?rows[0]?.payload as ActionState&{_companyId?:string}:null;
 if(!state||state._companyId!==companyId||!Number.isSafeInteger(state._revision)||!Array.isArray(state.customers)||!Array.isArray(state.serviceOrders)||!state.moduleRecords)throw Error("Base da empresa não confirmada.");
 return {state,db,id,headers,url};
}
/** Only the verified fresh webhook can call this. The ERP CAS prevents
 * double booking; re-read the chat and settings immediately before commit.
 * A failed/ambiguous write never produces a success reply. */
export async function commitAutonomousBooking(companyId:string,phone:string,eventId:string,account:string,offer:AutonomousOffer){
 for(let attempt=0;attempt<2;attempt++){
  const [settings,chat,storage]=await Promise.all([chatSettings(companyId),readChat(companyId,phone),loadAutonomousState(companyId)]);
  if(!chat||!autonomousAllowed(settings,chat,eventId,account,Date.now())||confirmedOffer(chat,eventId,account)?.id!==offer.id)throw Error("Confirmação ou atendimento mudou.");
  const p=prepareConfirmedAutonomousBooking(storage.state,settings,chat,offer);
  if(p.replay)return String(p.record.id);
  const validated=prepareOperationalState(storage.state,p.next,{username:"proar-ia",displayName:"ProAR IA",can:permission=>permission==="os.editar"});
  const revision=Number(storage.state._revision),payload={...validated,_revision:revision+1,_companyId:companyId,_updatedAt:new Date().toISOString()};
  const [current,latestSettings]=await Promise.all([readChat(companyId,phone),chatSettings(companyId)]);
  if(!current||latestSettings.revision!==settings.revision||!autonomousAllowed(latestSettings,current,eventId,account,Date.now())||confirmedOffer(current,eventId,account)?.id!==offer.id)throw Error("Atendimento ou configuração alterado.");
  const result=storage.db.url===PRIMARY_DATABASE_URL
   ?await commitNeonOperationalState(storage.id,revision,payload,independentOperationalRows(companyId,payload,storage.state))
   :await (async()=>{const r=await databaseFetch(storage.url+"?id=eq."+encodeURIComponent(storage.id)+"&payload->>_revision=eq."+revision+"&select=payload",{method:"PATCH",headers:{...storage.headers,Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:payload._updatedAt})});if(!r.ok)throw Error("Gravação não confirmada.");const rows=await r.json();return Array.isArray(rows)&&rows.length===1?rows[0]?.payload:null;})();
  if(!result)continue;
  const saved=result.serviceOrders?.find((row:Record<string,unknown>)=>row.id===p.record.id);
  if(!saved||saved.customerId!==offer.customerId||saved.date!==offer.date||saved.time!==offer.time||saved.techId!==offer.employeeId)throw Error("Gravação sem confirmação.");
  return String(saved.id);
 }
 throw Error("Agenda alterada. Confira o cadastro antes de repetir.");
}
