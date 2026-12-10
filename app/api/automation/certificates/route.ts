import {certificateAdapterConfigured,queryCertificateAdapter} from "@/lib/automation-certificate-adapter";
import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {procurementAccess} from "@/lib/procurement/access";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=25;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function access(request:NextRequest){
 const s=sessionFromRequest(request),p=procurementAccess(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!p.ok||!(await validateCompanyAccess(company)).ok)return null;
 return {company,actor:s.username,canEdit:hasPermission(s,"licitacoes.editar")};
}
export async function GET(request:NextRequest){
 try{
 const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);
 const sql=automationSql(),[documents,checks,providerChecks]=await Promise.all([
 sql.query('SELECT document_id AS "documentId",category,title,valid_until::text AS "validUntil",review,sha256 FROM proar_certificate_candidates($1) ORDER BY category,title LIMIT 500',[a.company]),
 sql.query('SELECT id,document_id AS "documentId",document_sha256 AS sha256,category,outcome,note,actor,created_at AS "createdAt" FROM proar_certificate_checks WHERE company_id=$1 ORDER BY created_at DESC,id DESC LIMIT 500',[a.company]),sql.query('SELECT id,document_id AS "documentId",sha256,category,outcome,protocol,checked_at AS "checkedAt" FROM proar_certificate_provider_checks WHERE company_id=$1 ORDER BY checked_at DESC LIMIT 500',[a.company])]);
 return reply({documents,checks,providerChecks,providerConfigured:certificateAdapterConfigured(),canEdit:a.canEdit});
 }catch{return reply({error:"Central de certidões indisponível."},503);}
}
export async function POST(request:NextRequest){
 try{
 const a=await access(request);if(!a?.canEdit||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Operação não autorizada."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>8000)return reply({error:"Solicitação muito grande."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(b?.operation==="provider_check"){
  if(b.confirm!==true||!certificateAdapterConfigured()||typeof b.documentId!=="string"||b.documentId.length>100||typeof b.sha256!=="string"||!/^[a-f0-9]{64}$/.test(b.sha256))return reply({error:"Consulta não autorizada ou adaptador não configurado."},400);
  const sql=automationSql();
  const [candidate]=await sql.query("SELECT category FROM proar_certificate_candidates($1) WHERE document_id=$2 AND sha256=$3",[a.company,b.documentId,b.sha256]);
  const [company]=await sql.query("SELECT regexp_replace(cnpj,'[^0-9]','','g') AS document FROM proar_companies WHERE id=$1",[a.company]);
  if(!candidate||typeof company?.document!=="string"||!/^\\d{14}$/.test(company.document))return reply({error:"Documento ou CNPJ cadastrado indisponível."},409);
  const result=await queryCertificateAdapter({documentId:b.documentId,sha256:b.sha256,category:String(candidate.category),companyDocument:company.document});
  const [r]=await sql.query("SELECT proar_certificate_provider_record($1,$2,$3,$4,$5,$6,$7::timestamptz,$8) AS id",[a.company,b.documentId,b.sha256,candidate.category,result.outcome,result.protocol,result.checkedAt,a.actor]);
  return r?.id?reply({success:true,id:r.id}):reply({error:"Evidência não registrada."},409);
 }
 if(!b||typeof b.documentId!=="string"||b.documentId.length>100||typeof b.sha256!=="string"||!/^[a-f0-9]{64}$/.test(b.sha256)||!["confirmed","divergent","unavailable"].includes(b.outcome)||typeof b.note!=="string"||b.note.trim().length<5||b.note.trim().length>1000)return reply({error:"Conferência inválida."},400);
 const [row]=await automationSql().query("SELECT proar_certificate_record_check($1,$2,$3,$4,$5,$6) AS ok",[a.company,b.documentId,b.sha256,b.outcome,b.note,a.actor]);
 return row?.ok?reply({success:true}):reply({error:"Documento indisponível ou versão divergente."},409);
 }catch{return reply({error:"Não foi possível registrar conferência."},503);}
}
