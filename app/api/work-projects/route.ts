import { databaseFetch } from "../../../lib/supabase-rest";
import { commitJsonState } from "../../../lib/state-commit";
import { NextRequest, NextResponse } from "next/server";
import { requirePermission, sessionCompany } from "../../../lib/permissions";
import { resolveTenantDb, tenantHeaders } from "../../../lib/tenant-rest";
import { estimateWorkMaterials,type WorkMaterialPlanning } from "../../../lib/work-material-estimate";
import {workCompositionErrors,workCompositionHouseIds} from "../../../lib/work-stage-composition";
import { mutateWorkRequisition } from "../../../lib/work-material-requisition";
import { materialPlanningHistory } from "../../../lib/work-material-history";
import { mutateWorkExternalAccess, type WorkExternalAccessMutation } from "../../../lib/work-external-access";
const safeCompany = (value: unknown) => String(value || "polartech-principal").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) || "polartech-principal";
const stateId = (company: string, dedicated: boolean) => dedicated ? "workprojects" : `workprojects-${safeCompany(company)}`;
export async function GET(request: NextRequest) {
  const auth=requirePermission(request,"obras.visualizar"); if(!auth.ok)return NextResponse.json({error:auth.error},{status:auth.status});
  const scope=sessionCompany(auth.session,request.nextUrl.searchParams.get("company")); if(!scope.ok)return NextResponse.json({error:scope.error},{status:scope.status});
  const company=scope.companyId; const db=await resolveTenantDb(company); if(!db.url||!db.key)return NextResponse.json({error:"Base de dados indisponível."},{status:503});
  const response=await databaseFetch(`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(stateId(company,db.dedicated))}&select=payload`,{headers:tenantHeaders(db.key),cache:"no-store"}); if(!response.ok)return NextResponse.json({error:"Não foi possível carregar as obras."},{status:502});
  const rows=await response.json() as {payload?:Record<string,unknown>}[];
  const state=rows[0]?.payload??null;
  if(request.nextUrl.searchParams.get("summary")==="1"){
    // Reports need only an authorized count, never the external access credentials or material records.
    const projects=state?.projects;
    const valid=Array.isArray(projects)&&projects.every(project=>project&&typeof project==="object"&&typeof project.id==="string"&&project.id.trim())&&new Set(projects.map(project=>project.id)).size===projects.length;
    return NextResponse.json({projectCount:valid?projects.length:null},{headers:{"Cache-Control":"private, no-store"}});
  }
  return NextResponse.json({state,dedicatedDatabase:db.dedicated});
}
export async function PUT(request: NextRequest) {
  const auth=requirePermission(request,"obras.editar"); if(!auth.ok)return NextResponse.json({error:auth.error},{status:auth.status}); const body=await request.json(); const scope=sessionCompany(auth.session,body.companyId); if(!scope.ok)return NextResponse.json({error:scope.error},{status:scope.status}); const company=scope.companyId; const db=await resolveTenantDb(company); if(!db.url||!db.key)return NextResponse.json({error:"Base de dados indisponível."},{status:503});
  const id=stateId(company,db.dedicated), h=tenantHeaders(db.key); const load=()=>databaseFetch(`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}&select=payload`,{headers:h,cache:"no-store"}); const currentResponse=await load().catch(()=>null); if(!currentResponse?.ok)return NextResponse.json({error:"Não foi possível carregar a versão atual da obra. Tente novamente."},{status:502}); const currentRows=await currentResponse.json() as {payload?:{revision?:number;projects?:unknown[]}}[]; const current=currentRows[0]?.payload; const currentRevision=Number(current?.revision||0); const baseRevision=Number(body.baseRevision||0);
  if(!Number.isSafeInteger(currentRevision)||currentRevision<0||!Number.isSafeInteger(baseRevision)||baseRevision<0)return NextResponse.json({error:"Revisão da obra inválida. Recarregue a lista."},{status:422});
  if(baseRevision!==currentRevision)return NextResponse.json({error:"A lista de obras possui uma versão mais recente.",conflict:true,state:current},{status:409});
  const previousProjects=Array.isArray(current?.projects)?current.projects as Array<Record<string,unknown>>:[];
  if(!Array.isArray(body.projects))return NextResponse.json({error:"Lista de obras inválida."},{status:422});
  const incomingProjects=body.projects as Array<Record<string,unknown>>;
  if(incomingProjects.some(project=>!project||typeof project!=="object"||Array.isArray(project)||typeof project.id!=="string"||!project.id.trim())||new Set(incomingProjects.map(project=>project.id)).size!==incomingProjects.length)return NextResponse.json({error:"Cadastro de obra inválido."},{status:422});
  if(previousProjects.some(project=>Array.isArray(project.materialRequisitions)&&project.materialRequisitions.length>0&&!incomingProjects.some(row=>row.id===project.id)))return NextResponse.json({error:"Não é possível excluir obra com histórico de requisições."},{status:422});
  for(const project of incomingProjects){
    const before=previousProjects.find(row=>row.id===project.id);
    const effectivePlan=(project.materialPlanning??before?.materialPlanning) as WorkMaterialPlanning|undefined;
    const compositionErrors=workCompositionErrors(effectivePlan?.stageCompositions,workCompositionHouseIds(project.blocks));if(compositionErrors.length)return NextResponse.json({error:compositionErrors.join(" ")},{status:422});
    if(project.materialPlanning===undefined||JSON.stringify(before?.materialPlanning)===JSON.stringify(project.materialPlanning))continue;
    if(!project.materialPlanning||typeof project.materialPlanning!=="object"||Array.isArray(project.materialPlanning)||!Array.isArray(project.blocks))return NextResponse.json({error:"Planejamento de materiais inválido."},{status:422});
    const blocks=project.blocks as Array<{houses?:number}>;
    if(blocks.some(block=>!block||!Number.isInteger(block.houses)||Number(block.houses)<0))return NextResponse.json({error:"Revise as quantidades de casas da obra."},{status:422});
    const total=blocks.reduce((sum,block)=>sum+Number(block.houses),0),estimate=estimateWorkMaterials(project.materialPlanning as WorkMaterialPlanning,total);
    if(estimate.errors.length)return NextResponse.json({error:estimate.errors.join(" ")},{status:422});
  }
  const now=new Date().toISOString(),revision=currentRevision+1;
  const projects=incomingProjects.map(project=>{
    const before=previousProjects.find(row=>row.id===project.id);
    const result={...project};
    // Clients cannot supply, replace or erase the server history.
    delete result.materialPlanningHistory;
    delete result.materialRequisitions;
    if(Array.isArray(before?.materialRequisitions))result.materialRequisitions=before.materialRequisitions;
    if(Array.isArray(before?.materialPlanningHistory))result.materialPlanningHistory=before.materialPlanningHistory;
    if(project.materialPlanning===undefined){
      if(before?.materialPlanning!==undefined)result.materialPlanning=before.materialPlanning;
    }else if(JSON.stringify(before?.materialPlanning)!==JSON.stringify(project.materialPlanning)){
      const entry=materialPlanningHistory(before?.materialPlanning,project.materialPlanning as WorkMaterialPlanning,auth.session.username,revision,now);
      if(entry)result.materialPlanningHistory=[entry,...(Array.isArray(result.materialPlanningHistory)?result.materialPlanningHistory:[])].slice(0,30);
    }
    return result;
  });
  const locationIds=projects.map(project=>(project.materialPlanning as WorkMaterialPlanning|undefined)?.inventoryLocationId).filter(Boolean);
  if(new Set(locationIds).size!==locationIds.length)return NextResponse.json({error:"A localização de estoque já está vinculada a outra obra deste cadastro."},{status:422});
  const payload={...current,companyId:company,projects,revision,updatedAt:now,updatedBy:auth.session.username};
  // proar_state is shared by both providers; the author is recorded inside payload.updatedBy.
  const save=await commitJsonState(databaseFetch,db.url,h,id,current??null,payload).catch(()=>null);
  if(save&&!save.ok&&save.conflict){
    const fresh=await load().catch(()=>null);
    const rows=fresh?.ok?await fresh.json().catch(()=>[]):[];
    return NextResponse.json({error:"Outro aparelho salvou a obra. Recarregue a versão atual antes de tentar novamente.",conflict:true,state:rows[0]?.payload??null},{status:409});
  }
  return save?.ok?NextResponse.json({saved:true,state:payload,dedicatedDatabase:db.dedicated}):NextResponse.json({error:"Não foi possível confirmar o salvamento da obra. Tente novamente."},{status:502});
}

export async function PATCH(request: NextRequest) {
  const auth = requirePermission(request, "obras.editar");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null) as (WorkExternalAccessMutation & { companyId?: string; baseRevision?: number }) | null;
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

  const currentRows = await currentResponse.json() as { payload?: { revision?: number; projects?: unknown[]; [key: string]: unknown } }[];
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

  const save=await commitJsonState(databaseFetch,tenantDb.url,h,id,current,payload).catch(()=>null);
  if(save&&!save.ok&&save.conflict){
    return NextResponse.json({error:"A lista de obras foi alterada em outro aparelho. Atualize antes de tentar novamente.",code:"WORK_PROJECTS_REVISION_CONFLICT",conflict:true},{status:409});
  }
  if(!save?.ok){
    return NextResponse.json({error:"Não foi possível confirmar o salvamento do acesso externo da obra.",code:"WORK_EXTERNAL_ACCESS_SAVE_FAILED"},{status:502});
  }

  return NextResponse.json({
    saved: true,
    revision: nextRevision,
    workId: body.workId,
    externalAccess: mutation.externalAccess,
    dedicatedDatabase: tenantDb.dedicated,
  });
}


export async function POST(request:NextRequest){
 const auth=requirePermission(request,"obras.editar");if(!auth.ok)return NextResponse.json({error:auth.error},{status:auth.status});
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 if(!body||typeof body.workId!=="string"||!body.workId.trim()||!Number.isSafeInteger(body.baseRevision)||Number(body.baseRevision)<0)return NextResponse.json({error:"Requisição inválida."},{status:422});
 const scope=sessionCompany(auth.session,body.companyId);if(!scope.ok)return NextResponse.json({error:scope.error},{status:scope.status});
 const company=scope.companyId;
 const canReview=auth.session.role==="Administrador"||auth.session.permissions?.includes("*")||auth.session.permissions?.includes("aprovacoes.aprovar");
 const db=await resolveTenantDb(company);if(!db.url||!db.key)return NextResponse.json({error:"Base de dados indisponível."},{status:503});
 const id=stateId(company,db.dedicated),h=tenantHeaders(db.key);
 const load=()=>databaseFetch(`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}&select=payload`,{headers:h,cache:"no-store"});
 const response=await load().catch(()=>null);if(!response?.ok)return NextResponse.json({error:"Não foi possível consultar a obra."},{status:502});
 const current=((await response.json()) as {payload?:{revision?:number;projects?:Record<string,unknown>[]}}[])[0]?.payload;
 if(!current||!Array.isArray(current.projects))return NextResponse.json({error:"Obra não encontrada."},{status:404});
 const revision=Number(current.revision||0);
 if(revision!==body.baseRevision)return NextResponse.json({error:"A obra foi atualizada em outro aparelho. Confira a versão recente.",state:current,conflict:true},{status:409});
 const project=current.projects.find(row=>row.id===body.workId);if(!project)return NextResponse.json({error:"Obra não encontrada."},{status:404});
 const now=new Date().toISOString(),result=mutateWorkRequisition(project,body,auth.session.username,now,Boolean(canReview));
 if(!result.ok)return NextResponse.json({error:result.error},{status:result.status});
 const payload={...current,companyId:company,revision:revision+1,updatedAt:now,updatedBy:auth.session.username,projects:current.projects.map(row=>row===project?{...row,materialRequisitions:result.records}:row)};
 const save=await commitJsonState(databaseFetch,db.url,h,id,current,payload).catch(()=>null);
 if(save&&!save.ok&&save.conflict){const fresh=await load().catch(()=>null);const rows=fresh?.ok?await fresh.json().catch(()=>[]):[];return NextResponse.json({error:"A obra foi atualizada em outro aparelho. Confira a versão recente.",conflict:true,state:rows[0]?.payload??null},{status:409});}
 return save?.ok?NextResponse.json({saved:true,state:payload}):NextResponse.json({error:"Não foi possível confirmar a requisição. Atualize antes de tentar novamente."},{status:502});
}
