import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest} from "@/lib/permissions";
import {procurementAccess} from "@/lib/procurement/access";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {collectDossier,parseProcurementId} from "@/lib/automation-dossier";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=30;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function access(request:NextRequest){
 const s=sessionFromRequest(request),company=primaryAutomationCompany(),p=procurementAccess(request);
 if(!s||s.role!=="Administrador"||s.companyId!==company||!p.ok||!(await validateCompanyAccess(company)).ok)return null;
 return {company,actor:s.username};
}
export async function GET(request:NextRequest){
 try{
 const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);
 const rows=await automationSql().query('SELECT v.id,d.procurement_key AS "procurementKey",v.payload,v.actor,v.captured_at AS "capturedAt",r.decision,r.note,r.actor AS "reviewer" FROM proar_rpa_dossier_versions v JOIN proar_rpa_dossiers d ON d.id=v.dossier_id AND d.company_id=v.company_id LEFT JOIN proar_rpa_dossier_reviews r ON r.version_id=v.id AND r.company_id=v.company_id WHERE v.company_id=$1 ORDER BY v.captured_at DESC LIMIT 50',[a.company]);
 return reply({versions:rows});
 }catch{return reply({error:"Dossiês indisponíveis."},503);}
}
export async function POST(request:NextRequest){
 try{
 const a=await access(request);if(!a||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso restrito."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>4096)return reply({error:"Solicitação muito grande."},413);
 let body;try{body=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(!body||typeof body!=="object")return reply({error:"Solicitação inválida."},400);
 const sql=automationSql();
 if(body.operation==="collect"){
  let id;try{id=parseProcurementId(body);}catch{return reply({error:"CNPJ, ano ou sequencial inválido."},400);}
  const payload=await collectDossier(id);
  const rows=await sql.query("SELECT proar_rpa_capture_dossier($1,$2,$3,$4,$5::jsonb,$6) AS id",[a.company,id.cnpj,id.year,id.sequence,JSON.stringify(payload),a.actor]);
  return rows[0]?.id?reply({success:true,id:rows[0].id}):reply({error:"Não foi possível registrar o dossiê."},422);
 }
 if(body.operation==="review"){
  if(typeof body.id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id)||!["reviewed","rejected"].includes(body.decision)||typeof body.note!=="string"||body.note.trim().length<5||body.note.trim().length>1000)return reply({error:"Revisão inválida."},400);
  const rows=await sql.query("SELECT proar_rpa_review_dossier($1,$2::uuid,$3,$4,$5) AS ok",[a.company,body.id,body.decision,body.note,a.actor]);
  return rows[0]?.ok?reply({success:true}):reply({error:"Versão não encontrada ou já revisada."},409);
 }
 return reply({error:"Operação inválida."},400);
 }catch{return reply({error:"Não foi possível consultar a fonte oficial ou registrar a operação. Nenhuma contratação foi importada."},503);}
}
