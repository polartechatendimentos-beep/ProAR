import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {liveChecklistContext,checklistHash} from "@/lib/automation-checklist-server";
import {normalizeSubmission,decisionAllowed,validRequestId,validContextHash,type ReviewContext,type Submission} from "@/lib/automation-checklist-submission";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function access(request:NextRequest){
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"os.editar")||!hasPermission(s,"equipamentos.visualizar")||!(await validateCompanyAccess(company)).ok)return null;
 return {company,actor:s.username.trim().toLocaleLowerCase("pt-BR")};
}
const columns="request_id::text AS \"requestId\",asset_id AS \"assetId\",order_id AS \"orderId\",author,status,submission,created_at AS \"createdAt\",decided_at AS \"decidedAt\",decided_by AS \"decidedBy\",decision_reason AS \"decisionReason\"";
export async function GET(request:NextRequest){try{
 const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);
 const rows=await automationSql().query("SELECT "+columns+" FROM proar_asset_checklist_review WHERE company_id=$1 ORDER BY (status='pending') DESC,created_at DESC,request_id LIMIT 50",[a.company]);
 return reply({rows,actor:a.actor,limit:50});
}catch{return reply({error:"Central de revisão indisponível; confirme a migração."},503);}}
export async function POST(request:NextRequest){try{
 const a=await access(request);if(!a||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso restrito."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>100000)return reply({error:"Solicitação acima do limite."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(!b||typeof b!=="object"||!validRequestId(b.requestId))return reply({error:"Solicitação inválida."},400);
 const sql=automationSql(),lookup=async()=>{const [r]=await sql.query("SELECT "+columns+",submission_hash FROM proar_asset_checklist_review WHERE company_id=$1 AND request_id=$2::uuid",[a.company,b.requestId]);return r;};
 if(b.operation==="submit"){
  if(typeof b.assetId!=="string"||typeof b.orderId!=="string"||!validContextHash(b.contextHash))return reply({error:"Referências inválidas."},400);
  let submission:Submission;try{const context:ReviewContext={assetId:b.assetId,orderId:b.orderId,assetName:"",orderStatus:"",contextHash:b.contextHash,persisted:false};submission=normalizeSubmission(b,context);}catch(e){return reply({error:e instanceof Error?e.message:"Checklist inválido."},400);}
  const hash=checklistHash(submission),existing=await lookup();
  const receipt=(r:Record<string,unknown>|undefined)=>r&&r.author===a.actor&&r.submission_hash===hash?reply({confirmed:true,requestId:b.requestId,status:r.status}):reply({error:"Identificador em conflito. Revise antes de repetir."},409);
  if(existing)return receipt(existing);
  let live;try{live=await liveChecklistContext(a.company,submission.assetId,submission.orderId);}catch{return reply({error:"Vínculo não confirmado; revise a OS."},409);}
  if(live.context.contextHash!==submission.contextHash)return reply({error:"OS ou equipamento alterado. Reabra e revise o checklist."},409);
  const [inserted]=await sql.query("WITH source AS (SELECT id FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1 AND md5(payload::text)=$9 FOR SHARE) INSERT INTO proar_asset_checklist_review(company_id,request_id,asset_id,order_id,author,context_hash,submission,submission_hash) SELECT $1,$2::uuid,$3,$4,$5,$6,$7::jsonb,$8 FROM source ON CONFLICT (company_id,request_id) DO NOTHING RETURNING status",[a.company,submission.requestId,submission.assetId,submission.orderId,a.actor,submission.contextHash,JSON.stringify(submission),hash,live.stateVersion]);
  if(inserted)return reply({confirmed:true,requestId:b.requestId,status:inserted.status},201);
  return receipt(await lookup());
 }
 if(b.operation==="decide"){
  const row=await lookup();if(!row)return reply({error:"Revisão não encontrada."},404);
  let decision;try{decision=decisionAllowed(String(row.author),a.actor,String(row.status),row.submission,b.decision,b.reason);}catch(e){return reply({error:e instanceof Error?e.message:"Decisão inválida."},409);}
  let updated;
  if(decision.decision==="accepted"){
   let live;try{live=await liveChecklistContext(a.company,String(row.assetId),String(row.orderId));}catch{return reply({error:"Vínculo não confirmado. Devolva para nova revisão."},409);}
   if(live.context.contextHash!==row.submission.contextHash)return reply({error:"Contexto alterado. Devolva para nova revisão."},409);
   [updated]=await sql.query("WITH source AS (SELECT id FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1 AND md5(payload::text)=$6 FOR SHARE) UPDATE proar_asset_checklist_review SET status=$3,decided_at=now(),decided_by=$4,decision_reason=$5 WHERE company_id=$1 AND request_id=$2::uuid AND status='pending' AND author<>$4 AND EXISTS (SELECT 1 FROM source) RETURNING status",[a.company,b.requestId,decision.decision,a.actor,decision.reason,live.stateVersion]);
  }else{
   [updated]=await sql.query("UPDATE proar_asset_checklist_review SET status=$3,decided_at=now(),decided_by=$4,decision_reason=$5 WHERE company_id=$1 AND request_id=$2::uuid AND status='pending' AND author<>$4 RETURNING status",[a.company,b.requestId,decision.decision,a.actor,decision.reason]);
  }
  if(!updated)return reply({error:"Revisão alterada. Consulte novamente."},409);
  return reply({confirmed:true,requestId:b.requestId,status:updated.status,closesOrder:false});
 }
 return reply({error:"Operação inválida."},400);
}catch{return reply({error:"Operação não confirmada. Preserve o arquivo e consulte antes de repetir."},503);}}
