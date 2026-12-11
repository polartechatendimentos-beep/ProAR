import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {btgWebhookConfig} from "@/lib/automation-btg-webhook";
import {btgCompanySession} from "@/lib/automation-btg-session";
import {pixCents,createBtgSandboxCharge,observeBtgSandboxCharge} from "@/lib/automation-btg-pix";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=30;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
async function access(request:NextRequest){const s=sessionFromRequest(request),company=primaryAutomationCompany();if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"financeiro.visualizar")||!hasPermission(s,"financeiro.editar")||!(await validateCompanyAccess(company)).ok)return null;return {company,actor:s.username};}
export async function GET(request:NextRequest){try{
 const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);
 const sql=automationSql();
 const charges=await sql.query('SELECT id,reference,title_id AS "titleId",(pdv_test_hash IS NOT NULL) AS "pdvTest",(SELECT count(*)::int FROM proar_btg_sandbox_webhook_events e WHERE e.company_id=p.company_id AND e.charge_id=p.id) AS "webhookCount",(SELECT event_kind FROM proar_btg_sandbox_webhook_events e WHERE e.company_id=p.company_id AND e.charge_id=p.id ORDER BY received_at DESC LIMIT 1) AS "lastWebhook",poll_enabled AS "pollEnabled",poll_attempts AS "pollAttempts",poll_failures AS "pollFailures",poll_next_at AS "pollNextAt",poll_last_at AS "pollLastAt",poll_result AS "pollResult",amount_cents::text AS "amountCents",status,tx_id AS "txId",emv,(qr_url IS NOT NULL) AS "qrAvailable",end_to_end AS "endToEnd",created_at AS "createdAt",updated_at AS "updatedAt" FROM proar_btg_pix_sandbox p WHERE company_id=$1 ORDER BY created_at DESC LIMIT 100',[a.company]);
 const [titles,history]=await Promise.all([sql.query('SELECT title_id AS id,title,balance_cents::text AS "balanceCents",origin_kind AS "originKind",origin_id AS "originId",budget_id AS "budgetId" FROM proar_btg_receivable_origins($1) c WHERE NOT EXISTS(SELECT 1 FROM proar_btg_pix_sandbox p WHERE p.company_id=$1 AND p.title_id=c.title_id) ORDER BY title LIMIT 200',[a.company]),sql.query('SELECT charge_id AS "chargeId",old_status AS "oldStatus",new_status AS "newStatus",created_at AS "createdAt" FROM proar_btg_pix_sandbox_history WHERE company_id=$1 ORDER BY id DESC LIMIT 500',[a.company])]);
 const session=await btgCompanySession(a.company);
 return reply({configured:!!session.config,oauthConfigured:session.oauthConfigured,expiresAt:session.expiresAt,refreshConfigured:session.refreshConfigured,refreshStatus:session.refreshStatus,environment:"sandbox",webhookConfigured:!!btgWebhookConfig(),pollConfigured:process.env.PROAR_BTG_SANDBOX_POLL_ENABLED==="true",charges,titles,history});
}catch{return reply({error:"Central Pix de testes indisponível."},503);}}
export async function POST(request:NextRequest){try{
 const a=await access(request);if(!a||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso restrito."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>3000)return reply({error:"Solicitação muito grande."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 const sql=automationSql();
 if(b?.operation==="poll_toggle"){
  if(!uuid(b.id)||typeof b.enabled!=="boolean"||b.confirm!==true)return reply({error:"Solicitação inválida."},400);
  if(b.enabled&&(process.env.PROAR_BTG_SANDBOX_POLL_ENABLED!=="true"||!(await btgCompanySession(a.company)).config))return reply({error:"Consulta programada não configurada."},428);
  const [r]=await sql.query("SELECT proar_btg_poll_enable($1,$2::uuid,$3) AS ok",[a.company,b.id,b.enabled]);
  return r?.ok?reply({success:true}):reply({error:"Cobrança indisponível ou limite de consultas atingido."},409);
 }
 const {config}=await btgCompanySession(a.company);if(!config)return reply({error:"Sandbox BTG ainda não configurado."},428);
 if(b?.operation==="create"||b?.operation==="create_linked"){
 const cents=pixCents(b.amount);
 const linked=b.operation==="create_linked";
 if(b.confirm!==true||!uuid(b.requestId)||cents===null||(linked?(typeof b.titleId!=="string"||!b.titleId||b.titleId.length>200):(typeof b.reference!=="string"||!/^[A-Za-z0-9_.-]{3,100}$/.test(b.reference)||/^TESTE-(?:TITULO|PDV)-/i.test(b.reference))))return reply({error:"Dados inválidos."},400);
 const [row]=linked?await sql.query("SELECT * FROM proar_btg_pix_begin_linked($1,$2::uuid,$3,$4,$5,$6)",[a.company,b.requestId,b.titleId,cents,config.company,a.actor]):await sql.query("SELECT * FROM proar_btg_pix_begin($1,$2::uuid,$3,$4,$5,$6)",[a.company,b.requestId,b.reference,cents,config.company,a.actor]);
 if(!row?.charge_id)return reply({error:"Referência já utilizada, título indisponível ou saldo alterado. Atualize e consulte o histórico."},409);
 if(!row.created)return reply({id:row.charge_id,reused:true});
 try{
 const v=await createBtgSandboxCharge(config,String(row.charge_id),cents);
 const [saved]=await sql.query("SELECT proar_btg_pix_created($1,$2::uuid,$3,$4,$5,$6) AS ok",[a.company,row.charge_id,v.bankId,v.txId,v.locationId,v.emv]);
 if(!saved?.ok)throw Error("Registro não confirmado.");
 if(v.qrUrl)await sql.query("UPDATE proar_btg_pix_sandbox SET qr_url=$3 WHERE company_id=$1 AND id=$2::uuid AND location_id=$4",[a.company,row.charge_id,v.qrUrl,v.locationId]).catch(()=>{});
 return reply({id:row.charge_id,success:true});
 }catch{await sql.query("SELECT proar_btg_pix_uncertain($1,$2::uuid)",[a.company,row.charge_id]).catch(()=>{});return reply({error:"Criação não confirmada. Não repita a cobrança; confira o sandbox do BTG.",id:row.charge_id},503);}
 }
 if(b?.operation==="observe"){
 if(!uuid(b.id))return reply({error:"Identificador inválido."},400);
 const [r]=await sql.query("SELECT bank_company,bank_id,tx_id,location_id,amount_cents,status FROM proar_btg_pix_sandbox WHERE company_id=$1 AND id=$2::uuid",[a.company,b.id]);
 if(!r||r.bank_company!==config.company||!["active","review"].includes(String(r.status))||!r.bank_id||!r.tx_id||!r.location_id)return reply({error:"Cobrança indisponível para consulta."},409);
 const v=await observeBtgSandboxCharge(config,{company:config.company,cents:Number(r.amount_cents),bankId:String(r.bank_id),txId:String(r.tx_id),locationId:String(r.location_id)});
 const [saved]=await sql.query("SELECT proar_btg_pix_observe($1,$2::uuid,$3,$4,$5,$6,$7) AS ok",[a.company,b.id,config.company,r.tx_id,Number(r.amount_cents),v.status,v.endToEnd]);
 return saved?.ok?reply({success:true,status:v.status}):reply({error:"Observação não registrada."},409);
 }
 return reply({error:"Operação inválida."},400);
}catch{return reply({error:"Operação não confirmada. Consulte o histórico."},503);}}
