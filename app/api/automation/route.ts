import { NextRequest,NextResponse } from "next/server";
import { sessionFromRequest } from "@/lib/permissions";
import { validateCompanyAccess } from "@/lib/company-access";
import { automationSql,primaryAutomationCompany,parseDefinition,matchesDefinition,type Definition } from "@/lib/automation-production";
import { suggestAutomationDraft } from '@/lib/automation-ai';
import { randomUUID } from "node:crypto";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const fail=(error:string,status:number)=>reply({success:false,error},status);
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function access(request:NextRequest){
  const s=sessionFromRequest(request);
  const company=primaryAutomationCompany();
  if(!s||s.role!=="Administrador"||s.companyId!==company)return null;
  if(!(await validateCompanyAccess(company)).ok)return null;
  return {company,actor:s.username};
}
function sameOrigin(request:NextRequest){
  const origin=request.headers.get("origin");
  try{return !!origin&&new URL(origin).host===request.headers.get("host")&&new URL(origin).protocol==="https:";}catch{return false;}
}
type FlowRow={id:string;definition:Definition;enabled:boolean};
const flowView=(row:FlowRow)=>({...row.definition,id:row.id,enabled:row.enabled});
export async function GET(request:NextRequest){
  try{
    const a=await access(request);if(!a)return fail("Acesso restrito ao administrador da PolarTech.",403);
    const sql=automationSql();
    const [flows,runs]=await Promise.all([
      sql.query("SELECT id,definition,enabled FROM proar_automation_flows WHERE company_id=$1 ORDER BY created_at DESC",[a.company]),
      sql.query('SELECT id,flow_id AS "flowId",mode,status,title,detail,source_id AS "sourceId",created_at AS "createdAt" FROM proar_automation_runs WHERE company_id=$1 ORDER BY created_at DESC LIMIT 100',[a.company])
    ]);
    return reply({success:true,flows:(flows as FlowRow[]).map(flowView),runs});
  }catch(error){console.error("AUTOMATION_LIST",error instanceof Error?error.name:"error");return fail("Central temporariamente indisponível.",503);}
}
export async function POST(request:NextRequest){
  try{
    const a=await access(request);if(!a||!sameOrigin(request))return fail("Acesso administrativo não autorizado.",403);
    const raw=await request.text();if(raw.length>16000)return fail("Requisição grande demais.",413);
    let body:Record<string,unknown>;
    try{body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body))throw Error();}catch{return fail("Requisição inválida.",400);}
    if(body.operation==="suggest"){
      if(typeof body.prompt!=="string"||body.prompt.trim().length<10||body.prompt.length>1000)return fail("Descreva o fluxo em 10 a 1000 caracteres.",400);
      try{return reply({success:true,draft:await suggestAutomationDraft(a.company,body.prompt.trim()),reviewRequired:true});}
      catch{return fail("Sugestão IA indisponível. Confira a configuração de IA ou crie o fluxo manualmente.",503);}
    }
    const sql=automationSql();
    if(body.operation==="save"){
      const [migration]=await sql.query("SELECT to_regprocedure('proar_automation_baseline(uuid,text,text)') IS NOT NULL AS ready");
      if(!migration?.ready)return fail("Atualização de automações pendente no banco. Nenhum fluxo foi salvo.",503);
      let d:Definition;try{d=parseDefinition(body.definition);}catch{return fail("Fluxo inválido. Confira os campos.",400);}
      let rows;
      if(body.id==null){
        rows=await sql.query(`WITH saved AS (
          INSERT INTO proar_automation_flows(company_id,definition,enabled,actor)
          VALUES($1,$2::jsonb,$3,$4) RETURNING id,definition,enabled
        ), baseline AS (
          INSERT INTO proar_automation_seen(flow_id,source_id)
          SELECT saved.id,s.source_id FROM saved CROSS JOIN LATERAL proar_automation_sources($1,saved.definition->>'trigger') s WHERE saved.enabled
          ON CONFLICT DO NOTHING
        ) SELECT saved.*,CASE WHEN saved.enabled THEN proar_automation_baseline(saved.id,$1,saved.definition->>'trigger') ELSE 0 END AS baseline_count FROM saved`,[a.company,JSON.stringify(d),d.enabled,a.actor]);
      }else{
        if(!uuid(body.id))return fail("ID inválido.",400);
        rows=await sql.query(`WITH old AS (
          SELECT id,enabled FROM proar_automation_flows WHERE company_id=$1 AND id=$5::uuid AND definition->>'trigger'=$6 FOR UPDATE
        ), saved AS (
          UPDATE proar_automation_flows f SET definition=$2::jsonb,enabled=$3,actor=$4,updated_at=now()
          FROM old WHERE f.id=old.id RETURNING f.id,f.definition,f.enabled
        ), baseline AS (
          INSERT INTO proar_automation_seen(flow_id,source_id)
          SELECT saved.id,s.source_id FROM saved JOIN old USING(id) CROSS JOIN LATERAL proar_automation_sources($1,saved.definition->>'trigger') s
          WHERE saved.enabled AND NOT old.enabled ON CONFLICT DO NOTHING
        ) SELECT saved.*,CASE WHEN saved.enabled AND NOT old.enabled THEN proar_automation_baseline(saved.id,$1,saved.definition->>'trigger') ELSE 0 END AS baseline_count FROM saved JOIN old USING(id)`,[a.company,JSON.stringify(d),d.enabled,a.actor,body.id,d.trigger]);
      }
      const row=rows[0] as FlowRow|undefined;return row?reply({success:true,flow:flowView(row)}):fail("Fluxo não encontrado ou gatilho alterado. Crie outro fluxo para mudar o gatilho.",409);
    }
    if(body.operation==="process_queue"){
      const rows=await sql.query("SELECT proar_automation_scan($1) AS created",[a.company]);return reply({success:true,created:rows[0]?.created});
    }
    if(!uuid(body.id))return fail("ID inválido.",400);
    if(body.operation==="test"||body.operation==="run"){
      const test=body.operation==="test";
      const [f]=await sql.query("SELECT id,definition,enabled FROM proar_automation_flows WHERE company_id=$1 AND id=$2::uuid",[a.company,body.id]) as FlowRow[];
      if(!f)return fail("Fluxo não encontrado.",404);
      if(!test&&(!f.enabled||f.definition.trigger!=="manual"))return fail("Ative um fluxo manual.",409);
      const d=parseDefinition(f.definition);
      const payload={status:typeof body.status==="string"?body.status.slice(0,120):"",category:typeof body.category==="string"?body.category.slice(0,120):"",previousStatus:typeof body.previousStatus==="string"?body.previousStatus.slice(0,120):""};
      const status=!matchesDefinition(d,payload)?"ignored":test?"simulated":d.action.kind==="approval"?"awaiting_approval":"pending_task";
      const eventKey=(test?"test:":"manual:")+(uuid(body.requestId)?body.requestId:randomUUID());
      const rows=await sql.query(`INSERT INTO proar_automation_runs(company_id,flow_id,event_key,mode,status,title,detail,actor)
        SELECT $1,f.id,$3,$4,$5,$6,$7,$8 FROM proar_automation_flows f
        WHERE f.company_id=$1 AND f.id=$2::uuid AND ($4='test' OR (f.enabled AND f.definition->>'trigger'='manual'))
        ON CONFLICT(flow_id,event_key) DO NOTHING RETURNING id`,[a.company,body.id,eventKey,test?"test":"live",status,d.action.title,d.action.detail,a.actor]);
      return reply({success:true,created:rows.length>0});
    }
    if(body.operation==="resolve"){
      const decision=body.decision;
      if(!["approve","reject","complete"].includes(String(decision)))return fail("Decisão inválida.",400);
      const from=decision==="complete"?"pending_task":"awaiting_approval";
      const to=decision==="complete"?"completed":decision==="approve"?"pending_task":"rejected";
      const rows=await sql.query("UPDATE proar_automation_runs SET status=$3,actor=$4,updated_at=now() WHERE company_id=$1 AND id=$2::uuid AND mode='live' AND status=$5 RETURNING id",[a.company,body.id,to,a.actor,from]);
      return rows.length?reply({success:true}):fail("Execução não disponível para esta decisão.",409);
    }
    return fail("Operação desconhecida.",400);
  }catch(error){console.error("AUTOMATION_WRITE",error instanceof Error?error.name:"error");return fail("Não foi possível processar a automação.",503);}
}
