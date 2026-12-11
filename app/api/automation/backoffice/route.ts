import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {validBankRow,classifyBatch,type PreviewLine} from "@/lib/automation-bank-preview";
import {createHmac} from "node:crypto";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=30;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
function destination(){try{const u=new URL(process.env.PROAR_AUTOMATION_OUTBOUND_URL||"");if(u.protocol!=="https:"||u.username||u.password||u.hash||u.port||!process.env.PROAR_AUTOMATION_OUTBOUND_SECRET||process.env.PROAR_AUTOMATION_OUTBOUND_SECRET.length<32)return null;return u;}catch{return null;}}
async function access(request:NextRequest){const s=sessionFromRequest(request),company=primaryAutomationCompany();if(!s||s.companyId!==company||s.role!=="Administrador"||!(await validateCompanyAccess(company)).ok)return null;return {company,actor:s.username,finance:hasPermission(s,"financeiro.conciliar")};}
export async function GET(request:NextRequest){try{const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);const sql=automationSql();const [fiscal,accounts,outbox]=await Promise.all([
sql.query('SELECT source_id AS "id",title,category,status FROM proar_fiscal_pending($1) LIMIT 500',[a.company]),
a.finance?sql.query("SELECT r->>'id' AS id,r->>'name' AS name FROM proar_state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'moduleRecords'->'Contas financeiras')='array' THEN s.payload->'moduleRecords'->'Contas financeiras' ELSE '[]'::jsonb END) r WHERE s.id=$1 AND coalesce(s.payload->>'_companyId',$1)=$1 AND nullif(r->>'id','') IS NOT NULL LIMIT 500",[a.company]):Promise.resolve([]),
sql.query('SELECT id,payload,status,http_status AS "httpStatus",actor,created_at AS "createdAt" FROM proar_automation_outbox WHERE company_id=$1 ORDER BY created_at DESC LIMIT 100',[a.company])]);return reply({fiscal,accounts,outbox,finance:a.finance,outboundEnabled:!!destination()});}catch{return reply({error:"Central indisponível."},503);}}
export async function POST(request:NextRequest){try{
const a=await access(request);if(!a||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso restrito."},403);
const raw=await request.text();if(Buffer.byteLength(raw)>8000)return reply({error:"Solicitação muito grande."},413);
let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
if(!b||typeof b!=="object")return reply({error:"Operação inválida."},400);
const sql=automationSql();
if(b.operation==="batch_preview"){
 if(!a.finance||typeof b.account!=="string"||!b.account||b.account.length>200||!Array.isArray(b.rows)||b.rows.length<1||b.rows.length>100||!b.rows.every(validBankRow))return reply({error:"Lote de extrato inválido."},400);
 const rows=b.rows.map((r:{date:string;amount:number})=>({date:r.date,amount:r.amount}));
 const candidates=await sql.query("SELECT line_no,candidates FROM proar_bank_batch_preview($1,$2,$3::jsonb)",[a.company,b.account,JSON.stringify(rows)]);
 if(candidates.length!==rows.length)return reply({error:"Conta financeira não encontrada."},409);
 return reply({preview:classifyBatch(candidates as PreviewLine[])});
}
if(b.operation==="match"){
 if(!a.finance||typeof b.account!=="string"||!b.account||b.account.length>200||typeof b.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(Date.parse(b.date))||new Date(b.date).toISOString().slice(0,10)!==b.date||typeof b.amount!=="number"||!Number.isFinite(b.amount)||Math.abs(b.amount)>1e12||!b.amount)return reply({error:"Dados de extrato inválidos."},400);
 const candidates=await sql.query('SELECT movement_id AS "id",title,movement_date::text AS "date",amount::text FROM proar_bank_candidates($1,$2,$3::date,$4::numeric) LIMIT 50',[a.company,b.account,b.date,b.amount]);return reply({candidates});
}
if(b.operation==="prepare"){
 if(!uuid(b.requestId))return reply({error:"Identificador inválido."},400);
 const [r]=await sql.query("SELECT proar_outbox_create($1,$2::uuid,$3) AS id",[a.company,b.requestId,a.actor]);return reply({success:true,id:r?.id});
}
if(b.operation==="send"){
 const url=destination();if(!url||b.confirm!==true||!uuid(b.id))return reply({error:"Destino não configurado ou envio não autorizado."},400);
 const [r]=await sql.query("SELECT proar_outbox_claim($1,$2::uuid) AS payload",[a.company,b.id]);if(!r?.payload)return reply({error:"Evento indisponível para envio."},409);
 const payload=JSON.stringify({id:b.id,...r.payload}),timestamp=String(Math.floor(Date.now()/1000)),signature="sha256="+createHmac("sha256",process.env.PROAR_AUTOMATION_OUTBOUND_SECRET!).update(timestamp+"."+payload).digest("hex");
 let status="uncertain",http:number|null=null;
 try{const response=await fetch(url,{method:"POST",redirect:"error",headers:{"Content-Type":"application/json","X-ProAR-Timestamp":timestamp,"X-ProAR-Signature":signature,"Idempotency-Key":b.id},body:payload,signal:AbortSignal.timeout(12000)});http=response.status;status=response.ok?"sent":"failed";await response.body?.cancel().catch(()=>{});}catch{}
 await sql.query("SELECT proar_outbox_finish($1,$2::uuid,$3,$4)",[a.company,b.id,status,http]);return reply({success:status==="sent",status,httpStatus:http});
}
return reply({error:"Operação inválida."},400);
}catch{return reply({error:"Operação não confirmada. Consulte o histórico antes de repetir."},503);}}
