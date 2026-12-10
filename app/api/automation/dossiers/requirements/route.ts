import {NextRequest,NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {procurementAccess} from "@/lib/procurement/access";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {analyzeDossierReferences,type DossierReference} from "@/lib/automation-dossier-ai";
import {extractRequirements} from "@/lib/automation-requirements";
import {validateExtraction} from "@/lib/bidding-document-audit";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=45;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function access(request:NextRequest){
 const s=sessionFromRequest(request),p=procurementAccess(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!p.ok||!(await validateCompanyAccess(company)).ok)return null;
 return {company,actor:s.username,canEdit:hasPermission(s,"licitacoes.editar")};
}
export async function GET(request:NextRequest){
 try{
 const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);
 const file=request.nextUrl.searchParams.get("file");if(!uuid(file))return reply({error:"Arquivo inválido."},400);
 const sql=automationSql();
 const [reports,inventory]=await Promise.all([
 sql.query('SELECT id,report,actor,created_at AS "createdAt" FROM proar_rpa_requirements WHERE company_id=$1 AND file_id=$2::uuid ORDER BY created_at DESC LIMIT 10',[a.company,file]),
 sql.query('SELECT category,received::int,reviewed_current::int AS "reviewedCurrent" FROM proar_rpa_document_inventory($1)',[a.company])]);
 const decisions=await sql.query('SELECT d.id,d.report_id AS "reportId",d.item_no AS "itemNo",d.decision,d.note,d.actor,d.created_at AS "createdAt" FROM proar_rpa_requirement_decisions d JOIN proar_rpa_requirements r ON r.id=d.report_id AND r.company_id=d.company_id WHERE d.company_id=$1 AND r.file_id=$2::uuid ORDER BY d.created_at DESC,d.id DESC LIMIT 1000',[a.company,file]);
 const advice=await sql.query('SELECT ai.id,ai.report_id AS "reportId",ai.batch_start AS "batchStart",ai.result,ai.actor,ai.created_at AS "createdAt" FROM (SELECT id,company_id,report_id,0 AS batch_start,result,actor,created_at FROM proar_rpa_requirement_ai UNION ALL SELECT id,company_id,report_id,batch_start,result,actor,created_at FROM proar_rpa_requirement_ai_batches) ai JOIN proar_rpa_requirements r ON r.id=ai.report_id AND r.company_id=ai.company_id WHERE ai.company_id=$1 AND r.file_id=$2::uuid ORDER BY ai.created_at DESC LIMIT 60',[a.company,file]);
 return reply({reports,inventory,decisions,advice,aiEnabled:process.env.PROAR_DOSSIER_AI_ENABLED==="true"&&Boolean(process.env.OPENAI_API_KEY)});
 }catch{return reply({error:"Matriz indisponível."},503);}
}
export async function POST(request:NextRequest){
 try{
 const a=await access(request);if(!a?.canEdit||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Operação não autorizada."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>1100000)return reply({error:"Solicitação muito grande."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(!b||typeof b!=="object")return reply({error:"Solicitação inválida."},400);
 const sql=automationSql();
 if(b.operation==="analyze"){
  if(!uuid(b.fileId)||typeof b.text!=="string"||b.text.trim().length<15||b.text.length>250000||typeof b.sha256!=="string"||!/^[a-f0-9]{64}$/.test(b.sha256))return reply({error:"Extração inválida."},400);
  const [file]=await sql.query("SELECT sha256 FROM proar_rpa_dossier_files WHERE company_id=$1 AND id=$2::uuid",[a.company,b.fileId]);
  if(!file||file.sha256!==b.sha256)return reply({error:"Arquivo ou hash divergente."},409);
  let extraction;try{extraction=validateExtraction(b.extraction);}catch{return reply({error:"Evidência de leitura inválida."},400);}
  const result=extractRequirements(b.text),report={...result,extraction,source:"client_extraction_unverified",requiresHumanReview:true,algorithm:1};
  const hash=createHash("sha256").update(JSON.stringify({text:b.text,extraction,algorithm:1})).digest("hex");
  const [saved]=await sql.query("SELECT proar_rpa_save_requirements($1,$2::uuid,$3,$4::jsonb,$5) AS id",[a.company,b.fileId,hash,JSON.stringify(report),a.actor]);
  return saved?.id?reply({success:true,id:saved.id}):reply({error:"Análise não registrada."},409);
 }
 if(b.operation==="ai_analyze"){
  if(!uuid(b.reportId)||b.consent!==true)return reply({error:"Confirme o envio dos trechos públicos à IA."},400);
  if(process.env.PROAR_DOSSIER_AI_ENABLED!=="true"||!process.env.OPENAI_API_KEY)return reply({error:"IA documental desabilitada."},503);
  const offset=b.batchStart??0;
  if(typeof offset!=="number"||!Number.isInteger(offset)||offset<0||offset>100||offset%20!==0)return reply({error:"Lote inválido."},400);
  const [row]=await sql.query("SELECT r.report FROM proar_rpa_requirements r WHERE r.company_id=$1 AND r.id=$2::uuid",[a.company,b.reportId]);
  if(!row)return reply({error:"Matriz não encontrada."},404);
  const [existing]=offset===0?await sql.query("SELECT id FROM proar_rpa_requirement_ai WHERE company_id=$1 AND report_id=$2::uuid",[a.company,b.reportId]):await sql.query("SELECT id FROM proar_rpa_requirement_ai_batches WHERE company_id=$1 AND report_id=$2::uuid AND batch_start=$3",[a.company,b.reportId,offset]);
  if(existing?.id)return reply({success:true,id:existing.id,reused:true});
  const report=row.report as {items?:DossierReference[]};
  if(!Array.isArray(report.items)||report.items.length<=offset)return reply({error:"Matriz sem referências."},422);
  const result=await analyzeDossierReferences(report.items,offset);
  const [saved]=offset===0?await sql.query("SELECT proar_rpa_save_ai($1,$2::uuid,$3::jsonb,$4) AS id",[a.company,b.reportId,JSON.stringify(result),a.actor]):await sql.query("SELECT proar_rpa_save_ai_batch($1,$2::uuid,$3,$4::jsonb,$5) AS id",[a.company,b.reportId,offset,JSON.stringify(result),a.actor]);
  return saved?.id?reply({success:true,id:saved.id}):reply({error:"Análise IA não registrada."},409);
 }
 if(b.operation==="decide"){
  if(!uuid(b.reportId)||!Number.isInteger(b.itemNo)||b.itemNo<0||b.itemNo>119||!["applicable","not_applicable","needs_review"].includes(b.decision)||typeof b.note!=="string"||b.note.trim().length<5||b.note.trim().length>1000)return reply({error:"Decisão inválida."},400);
  const [saved]=await sql.query("SELECT proar_rpa_decide_requirement($1,$2::uuid,$3,$4,$5,$6) AS ok",[a.company,b.reportId,b.itemNo,b.decision,b.note,a.actor]);
  return saved?.ok?reply({success:true}):reply({error:"Referência indisponível."},409);
 }
 return reply({error:"Operação inválida."},400);
 }catch{return reply({error:"Não foi possível registrar a análise ou revisão."},503);}
}
