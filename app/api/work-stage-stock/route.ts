import {NextRequest,NextResponse} from "next/server";
import {databaseFetch,masterDatabaseConfig,commitNeonOperationalState,PRIMARY_DATABASE_URL} from "../../../lib/supabase-rest";
import {resolveTenantDb,tenantHeaders} from "../../../lib/tenant-rest";
import {requirePermission,sessionCompany,hasPermission,type Permission} from "../../../lib/permissions";
import {independentOperationalRows,OperationError,type ErpState} from "../../../lib/operational-ledger";
import {projectOperationalState} from "../../../lib/state-access";
import {prepareWorkStageWithdrawal} from "../../../lib/work-stage-withdrawal";
type Row=Record<string,unknown>;
const fail=(error:string,status:number,code?:string)=>NextResponse.json({error,code},{status});
const validId=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length>0&&v.length<=max&&/^[a-zA-Z0-9_-]+$/.test(v);
export async function POST(request:NextRequest){
 const auth=requirePermission(request,"obras.editar");if(!auth.ok)return fail(auth.error,auth.status);
 const {session}=auth;
 if(!hasPermission(session,"estoque.editar")||!(session.role==="Administrador"||session.permissions.includes("*")||session.permissions.includes("aprovacoes.aprovar")))return fail("A baixa exige autorização de estoque e aprovação.",403);
 const body=await request.json().catch(()=>null) as Row|null;
 if(!body||typeof body!=="object"||Array.isArray(body)||body.confirmed!==true)return fail("Confirme a baixa supervisionada.",422);
 const scope=sessionCompany(session,body.companyId);if(!scope.ok)return fail(scope.error,scope.status);
 const company=scope.companyId,workId=body.workId;
 if(!validId(company,80)||!validId(workId,100)||[body.mapRevision,body.workRevision,body.operationalRevision].some(r=>!Number.isSafeInteger(r)||Number(r)<0))return fail("Identificação ou revisão inválida.",422);
 try{
  const db=await resolveTenantDb(company),master=masterDatabaseConfig();
  if(!db.url||!db.key||!master.url||!master.key)return fail("Base indisponível.",503);
  const headers=tenantHeaders(db.key),mh=tenantHeaders(master.key);
  const read=async(url:string,h:Record<string,string>,id:string)=>{
   const response=await databaseFetch(`${url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}&select=payload`,{headers:h,cache:"no-store"});
   if(!response.ok)throw Error("read");
   const rows=await response.json() as {payload?:Row}[];
   if(!Array.isArray(rows)||rows.length!==1||!rows[0].payload||typeof rows[0].payload!=="object"||Array.isArray(rows[0].payload))throw Error("payload");
   return rows[0].payload;
  };
  const projectKey=db.dedicated?"workprojects":`workprojects-${company}`,mapKey=workId==="reserva-imperial"?`workmap-${company}`:`workmap-${company}-${workId}`,stateId=db.dedicated?"main":company;
  const [workState,map,state]=await Promise.all([read(db.url,headers,projectKey),read(master.url,mh,mapKey),read(db.url,headers,stateId)]);
  if(workState.companyId&&workState.companyId!==company||map.companyId!==company||map.workId!==workId||state._companyId&&state._companyId!==company)return fail("Obra ou base de outra empresa.",403);
  const projects=Array.isArray(workState.projects)?workState.projects.filter((p:Row)=>p?.id===workId):[];
  if(projects.length!==1)return fail("Obra não encontrada ou inconsistente.",404);
  const revision=Number(state._revision??0);
  if(revision!==body.operationalRevision||Number(map.revision??0)!==body.mapRevision||Number(workState.revision??0)!==body.workRevision)return fail("Dados da obra ou estoque foram alterados. Atualize antes de confirmar.",409);
  const actor={username:session.username,displayName:session.displayName,can:(permission:string)=>hasPermission(session,permission as Permission)};
  const now=new Date().toISOString(),prepared=prepareWorkStageWithdrawal(state as ErpState,company,workId,projects[0],map,body,actor,now);
  const payload={...prepared.state,_revision:revision+1,_updatedAt:now,_companyId:company};
  // The map and ERP can be in distinct databases. Recheck the evidence immediately before
  // committing stock. The recorded completion event remains an immutable snapshot.
  const [latestWork,latestMap]=await Promise.all([read(db.url,headers,projectKey),read(master.url,mh,mapKey)]);
  if(latestMap.companyId!==company||latestMap.workId!==workId||Number(latestMap.revision??0)!==body.mapRevision||Number(latestWork.revision??0)!==body.workRevision)return fail("A execução ou o planejamento mudou. Confira novamente.",409);
  let confirmed:ErpState|null=null;
  if(db.url===PRIMARY_DATABASE_URL)confirmed=await commitNeonOperationalState(stateId,revision,payload,independentOperationalRows(company,payload,state as ErpState));
  else{
   const filter=state._revision===undefined?"payload->>_revision=is.null":`payload->>_revision=eq.${revision}`;
   const response=await databaseFetch(`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(stateId)}&${filter}&select=payload`,{method:"PATCH",headers:{...headers,Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:now})});
   if(!response.ok)return fail("Não foi possível confirmar a baixa.",502);
   confirmed=((await response.json()) as {payload?:ErpState}[])[0]?.payload??null;
  }
  if(!confirmed)return fail("O estoque mudou durante a operação. Atualize e confira o livro.",409);
  const posted=confirmed.moduleRecords?.["Livro de estoque"]??[];
  if(!prepared.movements.every(m=>posted.some(row=>row.id===m.id&&row.workStageWithdrawalKey===prepared.key)))return fail("Ainda não foi possível confirmar todos os movimentos. Consulte o livro antes de repetir.",502);
  return NextResponse.json({saved:true,key:prepared.key,movements:prepared.movements,state:projectOperationalState(confirmed,session,actor.can)});
 }catch(error){if(error instanceof OperationError)return fail(error.message,error.status,error.code);return fail("Não foi possível confirmar a baixa. Consulte o livro de estoque antes de repetir.",503);}
}
