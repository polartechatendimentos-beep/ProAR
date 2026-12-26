import {NextRequest,NextResponse} from "next/server";
import {databaseFetch} from "../../../lib/supabase-rest";
import {resolveTenantDb,tenantHeaders} from "../../../lib/tenant-rest";
import {requirePermission,sessionCompany} from "../../../lib/permissions";
import {commitJsonState} from "../../../lib/state-commit";
import {workCountOptions,mutateWorkCount,type WorkCount} from "../../../lib/work-inventory-count";
import type {WorkMaterialPlanning} from "../../../lib/work-material-estimate";
type Row=Record<string,unknown>;
const rows=(value:unknown):Row[]=>Array.isArray(value)?value.filter((r):r is Row=>!!r&&typeof r==="object"&&!Array.isArray(r)):[];
const validId=(v:unknown):v is string=>typeof v==="string"&&!!v.trim()&&v.length<=100&&!/[\x00-\x1f\x7f]/.test(v);
const error=(message:string,status:number)=>NextResponse.json({error:message},{status});
async function handle(request:NextRequest,body:Row|null){
 const auth=requirePermission(request,body?"obras.editar":"obras.visualizar");if(!auth.ok)return error(auth.error,auth.status);
 const stock=requirePermission(request,"estoque.visualizar");if(!stock.ok)return error(stock.error,stock.status);
 const scope=sessionCompany(auth.session,body?body.companyId:request.nextUrl.searchParams.get("company"));if(!scope.ok)return error(scope.error,scope.status);
 const workId=body?body.workId:request.nextUrl.searchParams.get("workId");
 if(!validId(workId))return error("Obra inválida.",422);
 const company=scope.companyId;
 const canReview=auth.session.role==="Administrador"||auth.session.permissions.includes("*")||auth.session.permissions.includes("estoque.ajustar")&&auth.session.permissions.includes("aprovacoes.aprovar");
 try{
  const db=await resolveTenantDb(company);if(!db.url||!db.key)return error("Base indisponível.",503);
  const headers=tenantHeaders(db.key);
  const read=async(id:string)=>{
   const response=await databaseFetch(`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}&select=payload`,{headers,cache:"no-store"});
   if(!response.ok)throw new Error("read");
   const records=await response.json() as {payload?:Row}[];
   if(!Array.isArray(records)||records.length>1||records.length&&(!records[0].payload||typeof records[0].payload!=="object"||Array.isArray(records[0].payload)))throw new Error("payload");
   return records[0]?.payload??null;
  };
  const projectKey=db.dedicated?"workprojects":`workprojects-${company.replace(/[^a-zA-Z0-9_-]/g,"").slice(0,80)}`;
  const countKey="workinventory:"+JSON.stringify([company,workId]);
  const [workState,operational,current]=await Promise.all([read(projectKey),read(db.dedicated?"main":company),read(countKey)]);
  if(!workState||workState.companyId&&workState.companyId!==company)return error("Obra não encontrada.",404);
  const matches=rows(workState.projects).filter(row=>row.id===workId);
  if(matches.length!==1)return error("Obra não encontrada ou inconsistente.",404);
  if(!operational||operational._companyId&&operational._companyId!==company)return error("Base operacional ainda não confirmada.",409);
  if(current&&(current.companyId!==company||current.workId!==workId||!Array.isArray(current.records)))return error("Histórico de inventário inconsistente.",409);
  const moduleRecords=operational.moduleRecords as Record<string,unknown>|undefined;
  if(!moduleRecords||!Array.isArray(moduleRecords["Produtos"])||!Array.isArray(moduleRecords["Obras"])||!Array.isArray(moduleRecords["Livro de estoque"]))return error("Livro de estoque da base principal ainda não confirmado.",409);
  const plan=matches[0].materialPlanning as WorkMaterialPlanning|undefined;
  const options=workCountOptions(plan,rows(moduleRecords.Produtos),rows(moduleRecords.Obras),rows(moduleRecords["Livro de estoque"]));
  const revision=Number(current?.revision??0),workRevision=Number(workState.revision??0),operationalRevision=Number(operational._revision??0);
  if([revision,workRevision,operationalRevision].some(r=>!Number.isSafeInteger(r)||r<0))return error("Revisão inválida.",409);
  const records=(current?.records??[]) as WorkCount[];
  const view={revision,workRevision,operationalRevision,records,options,canReview,locationId:plan?.inventoryLocationId??""};
  if(!body)return NextResponse.json(view);
  if(body.baseRevision!==revision||body.workRevision!==workRevision||body.operationalRevision!==operationalRevision)return NextResponse.json({error:"A obra ou o estoque mudou. Atualize a conferência antes de gravar.",conflict:true,...view},{status:409});
  const result=mutateWorkCount(records,options,body,auth.session.username,new Date().toISOString(),canReview);
  if(!result.ok)return error(result.error,result.status);
  const payload={companyId:company,workId,revision:revision+1,records:result.records,updatedAt:new Date().toISOString(),updatedBy:auth.session.username};
  const saved=await commitJsonState(databaseFetch,db.url,headers,countKey,current,payload);
  if(!saved.ok)return error(saved.conflict?"Outro aparelho alterou o inventário. Atualize a lista.":"Não foi possível confirmar o salvamento.",saved.conflict?409:502);
  return NextResponse.json({...view,revision:revision+1,records:result.records,saved:true});
 }catch{return error("Não foi possível consultar ou confirmar o inventário. Tente novamente.",503);}
}
export async function GET(request:NextRequest){return handle(request,null);}
export async function POST(request:NextRequest){
 const body=await request.json().catch(()=>null);
 if(!body||typeof body!=="object"||Array.isArray(body))return error("Dados inválidos.",422);
 return handle(request,body);
}
