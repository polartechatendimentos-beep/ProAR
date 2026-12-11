import {NextRequest,NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {get} from "@vercel/blob";
import {sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {readPdf,saveOfficialPdf} from "@/lib/automation-dossier-files";
import {fileSignatureMatches} from "@/lib/bidding-documents";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function access(request:NextRequest){const s=sessionFromRequest(request),company=primaryAutomationCompany();if(!s||s.companyId!==company||s.role!=="Administrador"||!(await validateCompanyAccess(company)).ok)return null;return {company,actor:s.username};}
export async function GET(request:NextRequest){try{
 const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);
 const sql=automationSql(),id=request.nextUrl.searchParams.get("id");
 if(id){if(!uuid(id))return reply({error:"Arquivo inválido."},400);const [r]=await sql.query("SELECT pathname,sha256,size_bytes FROM proar_contract_files WHERE company_id=$1 AND id=$2::uuid",[a.company,id]);if(!r)return reply({error:"Arquivo não encontrado."},404);
 const blob=await get(String(r.pathname),{access:"private",useCache:false});if(!blob||blob.statusCode!==200)return reply({error:"Arquivo indisponível."},503);
 const f=await readPdf(blob.stream);if(f.sha256!==r.sha256||f.size!==Number(r.size_bytes))return reply({error:"Integridade divergente."},409);
 return new NextResponse(new Uint8Array(f.bytes),{headers:{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="contrato.pdf"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"sandbox; default-src 'none'"}});
 }
 const contract=request.nextUrl.searchParams.get("contract");if(!uuid(contract))return reply({error:"Contrato inválido."},400);
 const files=await sql.query('SELECT id,label,sha256,size_bytes AS size,actor,created_at AS "createdAt" FROM proar_contract_files WHERE company_id=$1 AND contract_id=$2::uuid ORDER BY created_at DESC LIMIT 100',[a.company,contract]);return reply({files});
}catch{return reply({error:"GED indisponível."},503);}}
export async function POST(request:NextRequest){try{
 const a=await access(request);if(!a||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Operação não autorizada."},403);
 const size=Number(request.headers.get("content-length")||0);if(size>3000000)return reply({error:"Arquivo acima do limite."},413);
 const raw=await request.text();if(Buffer.byteLength(raw)>3000000)return reply({error:"Arquivo acima do limite."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(!b||!uuid(b.contractId)||typeof b.label!=="string"||b.label.trim().length<1||b.label.trim().length>200||typeof b.base64!=="string"||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.base64))return reply({error:"Dados inválidos."},400);
 const bytes=Buffer.from(b.base64,"base64");if(bytes.length>2097152||!fileSignatureMatches(bytes,"application/pdf"))return reply({error:"Envie PDF válido de até 2 MB."},422);
 if(!process.env.BLOB_READ_WRITE_TOKEN&&!process.env.BLOB_STORE_ID)return reply({error:"Armazenamento privado não configurado."},503);
 const sql=automationSql();const [contract]=await sql.query("SELECT id FROM proar_private_contracts WHERE company_id=$1 AND id=$2::uuid",[a.company,b.contractId]);if(!contract)return reply({error:"Contrato não encontrado."},404);
 const sha256=createHash("sha256").update(bytes).digest("hex"),path="proar-private/contracts/"+createHash("sha256").update(a.company).digest("hex")+"/"+b.contractId+"/"+sha256+".pdf";
 await saveOfficialPdf(path,{bytes,size:bytes.length,sha256});
 const [r]=await sql.query("SELECT proar_contract_file_register($1,$2::uuid,$3,$4,$5,$6,$7) AS id",[a.company,b.contractId,b.label,sha256,bytes.length,path,a.actor]);return r?.id?reply({success:true,id:r.id}):reply({error:"Registro não confirmado."},409);
}catch{return reply({error:"Arquivo não confirmado. Nenhuma versão anterior foi sobrescrita."},503);}}
