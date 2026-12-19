import { materialPlanHistory, parseWorkMaterialPlan, RESERVA_MATERIAL_PLANNING, sameMaterialPlan } from "../../../lib/work-material-plan";
import { databaseFetch } from "../../../lib/supabase-rest";
import { NextRequest, NextResponse } from "next/server";
import { requirePermission, sessionCompany } from "../../../lib/permissions";
import { resolveTenantDb, tenantHeaders } from "../../../lib/tenant-rest";
import { mutateWorkExternalAccess, type WorkExternalAccessMutation } from "../../../lib/work-external-access";
const safeCompany = (value: unknown) => String(value || "polartech-principal").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) || "polartech-principal";
const stateId = (company: string, dedicated: boolean) => dedicated ? "workprojects" : `workprojects-${safeCompany(company)}`;
type WorkState = {revision?:number;projects?: Record<string,unknown>[];[key:string]:unknown};
const conflictResponse=(state:WorkState|undefined)=>NextResponse.json({error:"A lista de obras possui uma versão mais recente.",conflict:true,state},{status:409});
async function writeWorkProjects(url:string,headers:ReturnType<typeof tenantHeaders>,revision:number|undefined,payload:WorkState,now:string){
  const match=revision==null?"is.null":`eq.${encodeURIComponent(String(revision))}`;
  const result=await databaseFetch(`${url}&payload->>revision=${match}&select=id`,{
    method:"PATCH",headers:{...headers,Prefer:"return=representation"},
    body:JSON.stringify({payload,updated_at:now}),
  }).catch(()=>null);
  if(!result?.ok)return "failed";
  return ((await result.json()) as unknown[]).length ? "saved" : "conflict";
}
export async function GET(request: NextRequest) {
  const auth=requirePermission(request,"obras.visualizar"); if(!auth.ok)return NextResponse.json({error:auth.error},{status:auth.status});
  const scope=sessionCompany(auth.session,request.nextUrl.searchParams.get("company")); if(!scope.ok)return NextResponse.json({error:scope.error},{status:scope.status});
  const company=scope.companyId; const db=await resolveTenantDb(company); if(!db.url||!db.key)return NextResponse.json({error:"Base de dados indisponível."},{status:503});
  const response=await databaseFetch(`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(stateId(company,db.dedicated))}&select=payload`,{headers:tenantHeaders(db.key),cache:"no-store"}); if(!response.ok)return NextResponse.json({error:"Não foi possível carregar as obras."},{status:502});
  const rows=await response.json() as {payload?:Record<string,unknown>}[]; return NextResponse.json({state:rows[0]?.payload??null,dedicatedDatabase:db.dedicated});
}
export async function PUT(request: NextRequest) {
  const auth=requirePermission(request,"obras.editar"); if(!auth.ok)return NextResponse.json({error:auth.error},{status:auth.status}); const body=await request.json(); const scope=sessionCompany(auth.session,body.companyId); if(!scope.ok)return NextResponse.json({error:scope.error},{status:scope.status}); const company=scope.companyId; const db=await resolveTenantDb(company); if(!db.url||!db.key)return NextResponse.json({error:"Base de dados indisponível."},{status:503});
  const id=stateId(company,db.dedicated), h=tenantHeaders(db.key);
  const url=`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}`;
  const load=()=>databaseFetch(`${url}&select=payload`,{headers:h,cache:"no-store"});
  const currentResponse=await load().catch(()=>null);
  if(!currentResponse?.ok)return NextResponse.json({error:"Não foi possível carregar a versão atual da obra. Tente novamente."},{status:502});
  const current=((await currentResponse.json()) as {payload?:WorkState}[])[0]?.payload;
  const currentRevision=Number(current?.revision||0), baseRevision=Number(body.baseRevision||0);
  if(current&&baseRevision!==currentRevision)return conflictResponse(current);
  if(!Array.isArray(body.projects))return NextResponse.json({error:"Lista de obras inválida."},{status:400});
  const byId=new Map((current?.projects??[]).map(project=>[project.id,project]));
  const projects=(body.projects as unknown[]).filter((p):p is Record<string,unknown>=>!!p&&typeof p==="object"&&!Array.isArray(p)).map(project=>{
    const existing=byId.get(project.id);
    const result={...project};
    delete result.materialPlanningHistory;
    // Older clients may still save planning; record real changes with the authenticated author.
    if(existing?.materialPlanningHistory)result.materialPlanningHistory=existing.materialPlanningHistory;
    if(existing&&project.materialPlanning!==undefined){
      const next=parseWorkMaterialPlan(project.materialPlanning);
      const previous=parseWorkMaterialPlan(existing.materialPlanning??RESERVA_MATERIAL_PLANNING);
      if(next&&previous&&!sameMaterialPlan(previous,next)){
        const entry=materialPlanHistory(previous,next,auth.session.username,new Date().toISOString());
        result.materialPlanningHistory=[entry,...(Array.isArray(existing.materialPlanningHistory)?existing.materialPlanningHistory:[])].slice(0,30);
      }
    }else if(existing?.materialPlanning!==undefined)result.materialPlanning=existing.materialPlanning;
    return result;
  });
  const now=new Date().toISOString();
  const payload={...current,companyId:company,projects,revision:currentRevision+1,updatedAt:now,updatedBy:auth.session.username};
  let saved:"saved"|"failed"|"conflict";
  if(current)saved=await writeWorkProjects(url,h,current.revision,payload,now);
  else{
    const result=await databaseFetch(`${db.url}/rest/v1/proar_state?on_conflict=id&select=id`,{method:"POST",headers:{...h,Prefer:"resolution=ignore-duplicates,return=representation"},body:JSON.stringify({id,payload,updated_at:payload.updatedAt})}).catch(()=>null);
    saved=!result?.ok?"failed":((await result.json()) as unknown[]).length?"saved":"conflict";
  }
  if(saved==="conflict"){
    const latest=await load().catch(()=>null);
    return conflictResponse(latest?.ok?((await latest.json()) as {payload?:WorkState}[])[0]?.payload:undefined);
  }
  return saved==="saved"?NextResponse.json({saved:true,state:payload,dedicatedDatabase:db.dedicated}):NextResponse.json({error:"Não foi possível salvar o cadastro da obra. Tente novamente."},{status:502});
}

async function saveWorkPlanning(body:Record<string,unknown>,company:string,username:string){
  const workId=typeof body.workId==="string"?body.workId:"";
  const previous=parseWorkMaterialPlan(body.previous), next=parseWorkMaterialPlan(body.next);
  if(!workId||workId.length>150||!previous||!next)return NextResponse.json({error:"Confira os valores e ambientes informados."},{status:400});
  const fail=(error:string,status:number)=>NextResponse.json({error},{status});
  try{
    const db=await resolveTenantDb(company);
    if(!db.url||!db.key)return fail("O planejamento está indisponível agora. Tente novamente.",503);
    const headers=tenantHeaders(db.key);
    const url=`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(stateId(company,db.dedicated))}`;
    for(let attempt=0;attempt<3;attempt++){
      const response=await databaseFetch(`${url}&select=payload`,{headers,cache:"no-store"});
      if(!response.ok)return fail("Não consegui consultar o planejamento salvo. Tente novamente.",502);
      const current=((await response.json()) as {payload?:WorkState}[])[0]?.payload;
      const project=current?.projects?.find(entry=>entry.id===workId);
      if(!current||!project)return fail("Não encontrei o cadastro desta obra para salvar.",404);
      const actual=parseWorkMaterialPlan(project.materialPlanning??RESERVA_MATERIAL_PLANNING);
      if(!actual)return fail("O planejamento anterior precisa ser revisado antes de salvar alterações.",409);
      if(project.materialPlanning&&sameMaterialPlan(actual,next))return NextResponse.json({saved:true,state:current});
      if(!sameMaterialPlan(actual,previous))return NextResponse.json({error:"Outra pessoa alterou o planejamento. Seu rascunho foi preservado.",conflict:true,state:current},{status:409});
      const now=new Date().toISOString();
      const entry=materialPlanHistory(actual,next,username,now);
      const history=[entry,...(Array.isArray(project.materialPlanningHistory)?project.materialPlanningHistory:[])].slice(0,30);
      const payload={...current,companyId:company,updatedBy:username,updatedAt:now,revision:Number(current.revision||0)+1,projects:current.projects!.map(item=>item===project?{...item,materialPlanning:next,materialPlanningHistory:history}:item)};
      const saved=await writeWorkProjects(url,headers,current.revision,payload,now);
      if(saved==="saved")return NextResponse.json({saved:true,state:payload});
      if(saved==="failed")return fail("Não consegui confirmar o salvamento. Tente novamente.",502);
    }
    return fail("A lista de obras está sendo atualizada. Tente salvar novamente.",409);
  }catch{return fail("Não consegui confirmar o salvamento. Tente novamente.",503);}
}

export async function PATCH(request: NextRequest) {
  const auth = requirePermission(request, "obras.editar");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const raw=await request.json().catch(()=>null) as Record<string,unknown>|null;
  if(raw?.action==="material_planning_save"){
    const scope=sessionCompany(auth.session,raw.companyId);
    if(!scope.ok)return NextResponse.json({error:scope.error},{status:scope.status});
    return saveWorkPlanning(raw,scope.companyId,auth.session.username);
  }
  const body=raw as (WorkExternalAccessMutation & {companyId?:string;baseRevision?:number})|null;
  if (!body || !["external_access_add", "external_access_toggle"].includes(String(body.action))) {
    return NextResponse.json(
      { error: "Ação de acesso externo inválida.", code: "WORK_EXTERNAL_ACCESS_ACTION_INVALID" },
      { status: 400 },
    );
  }

  const scope = sessionCompany(auth.session, body.companyId);
  if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status });

  const company = scope.companyId;
  const tenantDb = await resolveTenantDb(company);
  if (!tenantDb.url || !tenantDb.key) {
    return NextResponse.json(
      { error: "Base de dados indisponível.", code: "WORK_PROJECTS_DATABASE_UNAVAILABLE" },
      { status: 503 },
    );
  }

  const id = stateId(company, tenantDb.dedicated);
  const h = tenantHeaders(tenantDb.key);
  const currentResponse = await databaseFetch(
    `${tenantDb.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}&select=payload`,
    { headers: h, cache: "no-store" },
  );

  if (!currentResponse.ok) {
    return NextResponse.json(
      { error: "Não foi possível carregar a obra para atualizar o acesso.", code: "WORK_PROJECTS_LOAD_FAILED" },
      { status: 502 },
    );
  }

  const currentRows = await currentResponse.json() as { payload?: WorkState }[];
  const current = currentRows[0]?.payload;
  if (!current || !Array.isArray(current.projects)) {
    return NextResponse.json(
      { error: "Cadastro de obras não encontrado.", code: "WORK_PROJECTS_NOT_FOUND" },
      { status: 404 },
    );
  }

  const currentRevision = Number(current.revision || 0);
  const baseRevision = Number(body.baseRevision || 0);
  if (baseRevision !== currentRevision) {
    return NextResponse.json(
      {
        error: "A lista de obras possui uma versão mais recente.",
        code: "WORK_PROJECTS_REVISION_CONFLICT",
        conflict: true,
        revision: currentRevision,
      },
      { status: 409 },
    );
  }

  const mutation = mutateWorkExternalAccess(current.projects, body as WorkExternalAccessMutation);
  if (!mutation.ok) {
    return NextResponse.json(
      { error: mutation.error, code: mutation.code },
      { status: mutation.status },
    );
  }

  if (!mutation.changed) {
    return NextResponse.json({
      saved: true,
      unchanged: true,
      revision: currentRevision,
      workId: body.workId,
      externalAccess: mutation.externalAccess,
      dedicatedDatabase: tenantDb.dedicated,
    });
  }

  const nextRevision = currentRevision + 1;
  const now = new Date().toISOString();
  const payload = {
    ...current,
    companyId: company,
    projects: mutation.projects,
    revision: nextRevision,
    updatedAt: now,
    updatedBy: auth.session.username,
  };

  const saved=await writeWorkProjects(`${tenantDb.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}`,h,current.revision,payload as WorkState,now);
  if(saved==="conflict")return NextResponse.json({error:"A lista de obras possui uma versão mais recente.",code:"WORK_PROJECTS_REVISION_CONFLICT",conflict:true},{status:409});
  if(saved==="failed") {
    return NextResponse.json(
      {
        error: "Não foi possível salvar o acesso externo da obra.",
        code: "WORK_EXTERNAL_ACCESS_SAVE_FAILED",
      },
      { status: 502 },
    );
  }

  return NextResponse.json({
    saved: true,
    revision: nextRevision,
    workId: body.workId,
    externalAccess: mutation.externalAccess,
    dedicatedDatabase: tenantDb.dedicated,
  });
}

