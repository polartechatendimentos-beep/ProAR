import {NextRequest,NextResponse} from "next/server";
import {get} from "@vercel/blob";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {procurementAccess} from "@/lib/procurement/access";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {dossierPath,fetchOfficialPdf,saveOfficialPdf,readPdf} from "@/lib/automation-dossier-files";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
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
 const sql=automationSql(),id=request.nextUrl.searchParams.get("id");
 if(id!==null){
  if(!uuid(id))return reply({error:"Arquivo inválido."},400);
  const [row]=await sql.query("SELECT pathname,sha256,size_bytes,document_sequence FROM proar_rpa_dossier_files WHERE company_id=$1 AND id=$2::uuid",[a.company,id]);
  if(!row)return reply({error:"Arquivo não encontrado."},404);
  const blob=await get(String(row.pathname),{access:"private",useCache:false});if(!blob||blob.statusCode!==200)return reply({error:"Arquivo privado indisponível."},503);
  const file=await readPdf(blob.stream);if(file.sha256!==row.sha256||file.size!==Number(row.size_bytes))return reply({error:"Integridade não confirmada."},409);
  return new NextResponse(new Uint8Array(file.bytes),{headers:{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="anexo-pncp-'+Number(row.document_sequence)+'.pdf"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"sandbox; default-src 'none'"}});
 }
 const version=request.nextUrl.searchParams.get("version");
 if(!uuid(version))return reply({error:"Versão inválida."},400);
 const files=await sql.query('SELECT id,document_sequence AS "sequence",sha256,size_bytes AS "size",actor,created_at AS "createdAt" FROM proar_rpa_dossier_files WHERE company_id=$1 AND version_id=$2::uuid ORDER BY created_at DESC LIMIT 200',[a.company,version]);
 return reply({files});
 }catch{return reply({error:"Não foi possível consultar os arquivos."},503);}
}
export async function POST(request:NextRequest){
 try{
 const a=await access(request);if(!a?.canEdit||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Operação não autorizada."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>2000)return reply({error:"Solicitação muito grande."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(!b||!uuid(b.versionId)||!Number.isInteger(b.sequence)||b.sequence<1||b.sequence>2147483647)return reply({error:"Identificação inválida."},400);
 if(!process.env.BLOB_READ_WRITE_TOKEN&&!process.env.BLOB_STORE_ID)return reply({error:"Armazenamento privado não configurado."},503);
 const sql=automationSql();
 const [row]=await sql.query("SELECT d.cnpj,d.year,d.sequence FROM proar_rpa_dossier_versions v JOIN proar_rpa_dossiers d ON d.id=v.dossier_id AND d.company_id=v.company_id CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(v.payload->'documents')='array' THEN v.payload->'documents' ELSE '[]'::jsonb END) f WHERE v.company_id=$1 AND v.id=$2::uuid AND f->>'sequence'=$3::text LIMIT 1",[a.company,b.versionId,b.sequence]);
 if(!row)return reply({error:"Anexo não vinculado a esta versão."},404);
 const file=await fetchOfficialPdf(String(row.cnpj),Number(row.year),Number(row.sequence),b.sequence);
 const path=dossierPath(a.company,b.versionId,b.sequence,file.sha256);
 await saveOfficialPdf(path,file);
 const [saved]=await sql.query("SELECT proar_rpa_register_file($1,$2::uuid,$3,$4,$5,$6,$7) AS id",[a.company,b.versionId,b.sequence,file.sha256,file.size,path,a.actor]);
 return saved?.id?reply({success:true,id:saved.id,sha256:file.sha256}):reply({error:"Registro não confirmado. Tente novamente."},409);
 }catch{return reply({error:"Coleta não confirmada. Confira a origem, o formato PDF, o limite de 10 MB e o armazenamento."},503);}
}
