import {NextRequest,NextResponse} from "next/server";
import {databaseFetch,masterDatabaseConfig} from "../../../lib/supabase-rest";
import {resolveTenantDb,tenantHeaders} from "../../../lib/tenant-rest";
import {requirePermission,sessionCompany} from "../../../lib/permissions";
import {commitJsonState} from "../../../lib/state-commit";
import {measurementUnits,measurementAvailable,measurementUnitMatches,mutateWorkMeasurement,type WorkMeasurement} from "../../../lib/work-measurement";
type Row=Record<string,unknown>;
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status});
const validId=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length>0&&v.length<=max&&/^[a-zA-Z0-9_-]+$/.test(v);
async function handle(request:NextRequest,body:Row|null){
 const auth=requirePermission(request,body?"obras.editar":"obras.visualizar");if(!auth.ok)return fail(auth.error,auth.status);
 const scope=sessionCompany(auth.session,body?body.companyId:request.nextUrl.searchParams.get("company"));if(!scope.ok)return fail(scope.error,scope.status);
 const company=scope.companyId,workId=body?body.workId:request.nextUrl.searchParams.get("workId");
 if(!validId(workId,100)||!validId(company,80))return fail("Identificação da obra inválida.",422);
 const canReview=auth.session.role==="Administrador"||auth.session.permissions.includes("*")||auth.session.permissions.includes("aprovacoes.aprovar");
 try{
  const db=await resolveTenantDb(company),master=masterDatabaseConfig();
  if(!db.url||!db.key||!master.url||!master.key)return fail("Base indisponível.",503);
  const headers=tenantHeaders(db.key),masterHeaders=tenantHeaders(master.key);
  const read=async(url:string,h:Record<string,string>,id:string)=>{
   const response=await databaseFetch(`${url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}&select=payload`,{headers:h,cache:"no-store"});
   if(!response.ok)throw Error("read");
   const records=await response.json() as {payload?:Row}[];
   if(!Array.isArray(records)||records.length>1||records.length&&(!records[0].payload||typeof records[0].payload!=="object"||Array.isArray(records[0].payload)))throw Error("payload");
   return records[0]?.payload??null;
  };
  const projectKey=db.dedicated?"workprojects":`workprojects-${company}`,mapKey=workId==="reserva-imperial"?`workmap-${company}`:`workmap-${company}-${workId}`;
  const measurementKey="workmeasurement:"+JSON.stringify([company,workId]);
  const [workState,map,current]=await Promise.all([read(db.url,headers,projectKey),read(master.url,masterHeaders,mapKey),read(db.url,headers,measurementKey)]);
  if(!workState||workState.companyId&&workState.companyId!==company||!Array.isArray(workState.projects))return fail("Obra não encontrada.",404);
  const matches=workState.projects.filter((row:Row)=>row&&row.id===workId);
  if(matches.length!==1)return fail("Obra não encontrada ou inconsistente.",404);
  if(!map||map.companyId!==company||map.workId!==workId||!Array.isArray(map.houses))return fail("Mapa da obra não confirmado. Atualize a execução.",409);
  if(current&&(current.companyId!==company||current.workId!==workId||!Array.isArray(current.records)))return fail("Histórico de medição inconsistente.",409);
  const records=(current?.records??[]) as WorkMeasurement[];
  if(records.some(r=>!r||!Array.isArray(r.units)||r.units.some(u=>!u||typeof u.id!=="string")))return fail("Histórico de medição inconsistente.",409);
  const revision=Number(current?.revision??0),mapRevision=Number(map.revision??0),workRevision=Number(workState.revision??0);
  if([revision,mapRevision,workRevision].some(r=>!Number.isSafeInteger(r)||r<0))return fail("Revisão inválida.",409);
  const units=measurementUnits(matches[0],map);
  const view={revision,mapRevision,workRevision,canReview,records,available:measurementAvailable(records,units),changedIds:records.filter(r=>r.status!=="Rejeitada"&&r.units.some(u=>!units.some(live=>measurementUnitMatches(u,live)))).map(r=>r.id)};
  if(!body)return NextResponse.json(view);
  if(body.baseRevision!==revision||body.mapRevision!==mapRevision||body.workRevision!==workRevision)return NextResponse.json({...view,error:"A obra ou a medição mudou. Atualize antes de gravar.",conflict:true},{status:409});
  const result=mutateWorkMeasurement(records,units,body,auth.session.username,new Date().toISOString(),canReview);
  if(!result.ok)return fail(result.error,result.status);
  const payload={companyId:company,workId,revision:revision+1,records:result.records,updatedAt:new Date().toISOString(),updatedBy:auth.session.username};
  const saved=await commitJsonState(databaseFetch,db.url,headers,measurementKey,current,payload);
  if(!saved.ok)return fail(saved.conflict?"Outro aparelho alterou as medições. Atualize.":"Não foi possível confirmar a operação.",saved.conflict?409:502);
  return NextResponse.json({...view,records:result.records,available:measurementAvailable(result.records,units),revision:revision+1,saved:true});
 }catch{return fail("Não foi possível consultar ou confirmar a medição.",503);}
}
export async function GET(request:NextRequest){return handle(request,null);}
export async function POST(request:NextRequest){
 const body=await request.json().catch(()=>null);
 if(!body||typeof body!=="object"||Array.isArray(body))return fail("Dados inválidos.",422);
 return handle(request,body);
}
