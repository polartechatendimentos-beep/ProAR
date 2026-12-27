import type {BudgetLinkPayload} from "./budget-link";
import {budgetLinkId} from "./budget-link";
import {databaseFetch,masterDatabaseConfig,commitNeonOperationalState,PRIMARY_DATABASE_URL,supabaseRest} from "./supabase-rest";
import {loadAutonomousState} from "./proar-autonomous-store";
import {chatSettings,readChat} from "./chatdesk-store";
import {prepareOperationalState,independentOperationalRows} from "./operational-ledger";
import {additionalChannel} from "./whatsapp-channel-identity";
import {evolutionConnection,assertActiveWhatsAppCompany} from "./evolution-tenant";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {verifiedWhatsAppOrigin,type WhatsAppOrigin} from "./whatsapp-account-origin";
import {resolveVerifiedSender} from "./evolution-verified-sender";
import {readChannelProfile} from "./whatsapp-channel-profile-store";
import {isWhatsAppContactBlocked} from "./whatsapp-channel-optout";
import {persistedPublicQuoteOrder,planPublicQuoteApproval} from "./proar-public-quote-conversion";
import type {ActionState} from "./chatdesk-actions";
const lookup=async(id:string,ch:WhatsAppOrigin["channel"])=>ch==="principal"?(await evolutionConnection(id))?.config??null:extraEvolutionConfig(id,ch);
async function readExactDecision(expected:BudgetLinkPayload){
 const {url,key}=masterDatabaseConfig();if(!url||!key)return null;
 const id=budgetLinkId(expected.companyId,expected.budgetId),r=await databaseFetch(url+"/rest/v1/proar_state?select=id,payload&id=eq."+encodeURIComponent(id)+"&limit=2",{headers:{apikey:key,Authorization:"Bearer "+key},cache:"no-store"});
 if(!r.ok)return null;
 const rows=await r.json(),p=Array.isArray(rows)&&rows.length===1&&rows[0].id===id?rows[0].payload as BudgetLinkPayload:null;
 return p&&p.companyId===expected.companyId&&p.budgetId===expected.budgetId&&p.token===expected.token&&p.version===expected.version&&p.revision===expected.revision&&p.decision?.decision===expected.decision?.decision&&p.decision?.name===expected.decision?.name&&p.decision?.at===expected.decision?.at&&p.decision?.version===expected.decision?.version&&p.decision?.comment===expected.decision?.comment&&p.decision?.openWorkOrder===true&&expected.decision?.openWorkOrder===true?p:null;
}
async function companySlug(companyId:string){
 const r=await supabaseRest("proar_companies?select=id,status,slug&id=eq."+encodeURIComponent(companyId)+"&limit=2"),rows=r.ok?await r.json():null,c=Array.isArray(rows)&&rows.length===1?rows[0]:null;
 return c?.id===companyId&&c.status==="active"&&typeof c.slug==="string"&&/^[a-z0-9-]{1,63}$/.test(c.slug)?c.slug:null;
}
async function commit(storage:Awaited<ReturnType<typeof loadAutonomousState>>,companyId:string,next:ActionState){
 const validated=prepareOperationalState(storage.state,next,{username:"proar-ia",displayName:"ProAR IA",can:p=>p==="comercial.editar"||p==="os.editar"});
 // No financial, inventory or sales mutation may be introduced by this pilot.
 for(const key of ["Contas a receber","Contas a pagar","Movimentações de estoque","Estoque","Vendas","Produtos"])if(JSON.stringify(validated.moduleRecords?.[key]??[])!==JSON.stringify(storage.state.moduleRecords[key]??[]))throw Error("Conversão alteraria outros módulos.");
 const revision=Number(storage.state._revision),payload={...validated,_revision:revision+1,_companyId:companyId,_updatedAt:new Date().toISOString()};
 return storage.db.url===PRIMARY_DATABASE_URL?await commitNeonOperationalState(storage.id,revision,payload,independentOperationalRows(companyId,payload,storage.state)):await (async()=>{const r=await databaseFetch(storage.url+"?id=eq."+encodeURIComponent(storage.id)+"&payload->>_revision=eq."+revision+"&select=payload",{method:"PATCH",headers:{...storage.headers,Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:payload._updatedAt})});if(!r.ok)return null;const rows=await r.json();return Array.isArray(rows)&&rows.length===1?rows[0]?.payload:null;})();
}
/** Commit the durable approval first, then run the ordinary OS conversion
 * against the persisted approved version. No send, reserve or charge. */
export async function tryPublicQuoteConversion(expected:BudgetLinkPayload){
 if(process.env.PROAR_PUBLIC_QUOTE_CONVERSION_ENABLED!=="true"||expected.decision?.decision!=="Aprovado"||expected.decision.openWorkOrder!==true)return {status:"manual" as const};
 try{
  const company=expected.companyId;await assertActiveWhatsAppCompany(company);
  const slug=await companySlug(company);if(!slug)return {status:"review" as const};
  for(let stage=0;stage<2;stage++){
   const [p,settings,storage]=await Promise.all([readExactDecision(expected),chatSettings(company),loadAutonomousState(company)]);
   if(!p||settings.companyId!==company||!settings.autonomous?.quoteConversionEnabled||!settings.autonomous.enabled||!settings.botEnabled||!settings.botTestPhone)return {status:"review" as const};
   const prior=persistedPublicQuoteOrder(storage.state,p);if(prior)return {status:"opened" as const,orderId:prior};
   const q=(storage.state.moduleRecords["Orçamentos"]||[]).filter(o=>o.id===p.budgetId);
   if(q.length!==1||!["principal","2","3","4"].includes(String(q[0].crmOriginChannel))||typeof q[0].crmOriginAccount!=="string"||typeof q[0].crmOriginInstance!=="string")return {status:"review" as const};
   const channel=q[0].crmOriginChannel==="principal"?undefined:additionalChannel(q[0].crmOriginChannel),phone=settings.botTestPhone;
   const origin:WhatsAppOrigin={channel:channel??"principal",instance:q[0].crmOriginInstance,accountNumber:q[0].crmOriginAccount};
   const accountAllowed=async()=>{
    if(channel){
     if(process.env.PROAR_EVOLUTION_ADDITIONAL_AUTOMATION_ENABLED!=="true")return false;
     const profile=await readChannelProfile(company,channel),pilot=profile.assistantPilot;
     if(!pilot||pilot.accountNumber!==origin.accountNumber||pilot.instance!==origin.instance||Date.parse(p.decision!.at)<=Date.parse(pilot.activatedAt))return false;
    }
    return Boolean(await resolveVerifiedSender(company,origin,lookup,verifiedWhatsAppOrigin))&&!await isWhatsAppContactBlocked(company,phone);
   };
   if(!await accountAllowed())return {status:"review" as const};
   const c=await readChat(company,phone,channel);if(!c)return {status:"review" as const};
   const plan=planPublicQuoteApproval(storage.state,c,settings,p,origin,slug);if(!plan)return {status:"review" as const};
   if(plan.stage==="converted")return {status:"opened" as const,orderId:plan.orderId};
   // Revalidate the exact decision and settings, then the matching chat
   // immediately before the operational CAS; do not retry uncertain writes.
   const [latest,decision,account]=await Promise.all([chatSettings(company),readExactDecision(p),accountAllowed()]);
   const fresh=await readChat(company,phone,channel);
   if(!fresh||fresh.revision!==c.revision||latest.revision!==settings.revision||!decision||!account||process.env.PROAR_PUBLIC_QUOTE_CONVERSION_ENABLED!=="true")return {status:"review" as const};
   const result=await commit(storage,company,plan.next);
   if(!result)return {status:"review" as const};
   if(plan.stage==="convert"){
    const id=persistedPublicQuoteOrder(result as ActionState,p);return id===plan.orderId?{status:"opened" as const,orderId:id}:{status:"review" as const};
   }
   // The next pass only converts an approval that actually persisted.
  }
 }catch{/* no provider send, no success claim for an uncertain ERP write */}
 return {status:"review" as const};
}
