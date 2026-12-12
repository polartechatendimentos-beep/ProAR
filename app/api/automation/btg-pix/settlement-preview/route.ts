import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission,type Permission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {previewBtgSandboxSettlement,previewBtgSettlementBatch,BTG_BATCH_LIMIT,type SandboxReceipt} from "@/lib/automation-btg-settlement-preview";
import {OperationError,type ErpState} from "@/lib/operational-ledger";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=30;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function access(request:NextRequest){
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.companyId!==company||s.role!=="Administrador"||!hasPermission(s,"financeiro.visualizar")||!hasPermission(s,"financeiro.baixar")||!hasPermission(s,"financeiro.conciliar")||!(await validateCompanyAccess(company)).ok)return null;
 return {company,actor:{username:s.username,displayName:s.displayName,can:(p:string)=>hasPermission(s,p as Permission)}};
}
export async function GET(request:NextRequest){try{
 const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);
 const accounts=await automationSql().query("SELECT a->>'id' AS id,a->>'name' AS name FROM proar_state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'moduleRecords'->'Contas financeiras')='array' THEN s.payload->'moduleRecords'->'Contas financeiras' ELSE '[]'::jsonb END) a WHERE s.id=$1 AND s.payload->>'_companyId'=$1 AND a->>'status'='Ativo' AND a->>'type'='Banco' AND length(coalesce(a->>'id','')) BETWEEN 1 AND 200 ORDER BY a->>'name' LIMIT 100",[a.company]);
 return reply({accounts});
}catch{return reply({error:"Contas de simulação indisponíveis."},503);}}
export async function POST(request:NextRequest){try{
 const a=await access(request);
 if(!a||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso restrito."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>2000)return reply({error:"Solicitação muito grande."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(b&&Object.hasOwn(b,"ids")){
  const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
  if(b.confirm!==true||!Array.isArray(b.ids)||b.ids.length<1||b.ids.length>BTG_BATCH_LIMIT||!b.ids.every(uuid)||new Set(b.ids.map((id:string)=>id.toLowerCase())).size!==b.ids.length||typeof b.accountId!=="string"||!b.accountId||b.accountId.length>200)return reply({error:"Selecione até cinco cobranças distintas e confirme a simulação."},400);
  const ids:string[]=b.ids.map((id:string)=>id.toLowerCase());
  const rows=await automationSql().query("SELECT s.payload,p.id,p.title_id,p.amount_cents,p.status,p.end_to_end,p.bank_company FROM proar_btg_pix_sandbox p JOIN proar_state s ON s.id=p.company_id AND s.payload->>'_companyId'=p.company_id WHERE p.company_id=$1 AND p.id=ANY($2::uuid[]) AND p.status='paid' AND p.bank_company='30306294000145' AND p.end_to_end IS NOT NULL AND EXISTS(SELECT 1 FROM proar_btg_receivable_origins($1) o WHERE o.title_id=p.title_id AND o.balance_cents=p.amount_cents) ORDER BY p.id",[a.company,ids]);
  if(rows.length!==ids.length)return reply({error:"Uma ou mais cobranças não estão elegíveis. Atualize a seleção e confira os saldos."},409);
  const receipts:SandboxReceipt[]=rows.map(r=>({id:String(r.id),titleId:String(r.title_id),amountCents:Number(r.amount_cents),status:String(r.status),endToEnd:String(r.end_to_end),bankCompany:String(r.bank_company),environment:"sandbox"}));
  return reply({batch:previewBtgSettlementBatch(rows[0].payload as ErpState,a.company,receipts,b.accountId,a.actor)});
 }
 if(!b||b.confirm!==true||typeof b.id!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(b.id)||typeof b.accountId!=="string"||!b.accountId||b.accountId.length>200)return reply({error:"Confirme a simulação e selecione a conta."},400);
 const [r]=await automationSql().query("SELECT s.payload,p.id,p.title_id,p.amount_cents,p.status,p.end_to_end,p.bank_company FROM proar_btg_pix_sandbox p JOIN proar_state s ON s.id=p.company_id AND s.payload->>'_companyId'=p.company_id JOIN proar_btg_receivable_origins($1) o ON o.title_id=p.title_id AND o.balance_cents=p.amount_cents WHERE p.company_id=$1 AND p.id=$2::uuid AND p.status='paid' AND p.bank_company='30306294000145' AND p.end_to_end IS NOT NULL",[a.company,b.id]);
 if(!r)return reply({error:"Cobrança simulada, título ou saldo atual indisponível. Confira o Financeiro."},409);
 // Deliberately read-only: do not call database commit or the operations endpoint.
 const preview=previewBtgSandboxSettlement(r.payload as ErpState,a.company,{id:String(r.id),titleId:String(r.title_id),amountCents:Number(r.amount_cents),status:String(r.status),endToEnd:String(r.end_to_end),bankCompany:String(r.bank_company),environment:"sandbox"},b.accountId,a.actor);
 return reply({preview});
}catch(e){if(e instanceof OperationError)return reply({error:e.message},e.status);return reply({error:"Não foi possível validar a simulação."},503);}}
