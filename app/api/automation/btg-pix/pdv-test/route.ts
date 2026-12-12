import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {btgCompanySession} from "@/lib/automation-btg-session";
import {createBtgSandboxCharge,observeBtgSandboxCharge} from "@/lib/automation-btg-pix";
import {validateBtgPdvTest} from "@/lib/automation-btg-pdv-test";
import {PdvDraftValidationError} from "@/lib/pdv-offline";
import type {ErpState} from "@/lib/operational-ledger";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=30;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
async function access(request:NextRequest){
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.companyId!==company||s.role!=="Administrador"||!hasPermission(s,"comercial.editar")||!hasPermission(s,"financeiro.visualizar")||!hasPermission(s,"financeiro.editar")||!(await validateCompanyAccess(company)).ok)return null;
 return {company,actor:s.username,canOverride:hasPermission(s,"comercial.preco.alterar")};
}
export async function GET(request:NextRequest){try{
 const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);
 const id=request.nextUrl.searchParams.get("requestId");
 if(!id)return reply({configured:!!(await btgCompanySession(a.company)).config});
 if(!uuid(id))return reply({error:"Identificador inválido."},400);
 const [charge]=await automationSql().query('SELECT id,reference,status,amount_cents::text AS "amountCents",emv,(qr_url IS NOT NULL) AS "qrAvailable" FROM proar_btg_pix_sandbox WHERE company_id=$1 AND request_id=$2::uuid AND actor=$3 AND pdv_test_hash IS NOT NULL',[a.company,id,a.actor]);
 return charge?reply({charge}):reply({error:"Teste não localizado."},404);
}catch{return reply({error:"Consulta de teste indisponível."},503);}}
export async function POST(request:NextRequest){try{
 const a=await access(request);if(!a||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso restrito."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>65536)return reply({error:"Carrinho muito grande."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(!b||!uuid(b.requestId)||b.confirm!==true)return reply({error:"Confirmação de teste necessária."},400);
 const {config}=await btgCompanySession(a.company);if(!config)return reply({error:"Sandbox BTG não configurado."},428);
 const sql=automationSql();
 if(b.operation==="create"){
 const [row]=await sql.query("SELECT payload FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[a.company]);
 if(!row)return reply({error:"Catálogo indisponível."},409);
 const v=validateBtgPdvTest(row.payload as ErpState,a.company,b.proposal,a.canOverride);
 const [job]=await sql.query("SELECT * FROM proar_btg_pix_begin_pdv($1,$2::uuid,$3,$4,$5,$6)",[a.company,b.requestId,v.hash,v.amountCents,config.company,a.actor]);
 if(!job?.charge_id)return reply({error:"Solicitação já vinculada a outro carrinho. Confira o teste anterior."},409);
 if(!job.created)return reply({id:job.charge_id,reused:true});
 try{
 const result=await createBtgSandboxCharge(config,String(job.charge_id),v.amountCents);
 const [saved]=await sql.query("SELECT proar_btg_pix_created($1,$2::uuid,$3,$4,$5,$6) AS ok",[a.company,job.charge_id,result.bankId,result.txId,result.locationId,result.emv]);
 if(!saved?.ok)throw Error("Criação não confirmada.");
 if(result.qrUrl)await sql.query("UPDATE proar_btg_pix_sandbox SET qr_url=$3 WHERE company_id=$1 AND id=$2::uuid AND location_id=$4",[a.company,job.charge_id,result.qrUrl,result.locationId]).catch(()=>{});
 return reply({success:true,id:job.charge_id});
 }catch{await sql.query("SELECT proar_btg_pix_uncertain($1,$2::uuid)",[a.company,job.charge_id]).catch(()=>{});return reply({error:"Criação não confirmada. Consulte o mesmo teste; não repita a cobrança."},503);}
 }
 if(b.operation==="observe"){
 const [r]=await sql.query("SELECT id,bank_id,bank_company,tx_id,location_id,amount_cents,status FROM proar_btg_pix_sandbox WHERE company_id=$1 AND request_id=$2::uuid AND actor=$3 AND pdv_test_hash IS NOT NULL",[a.company,b.requestId,a.actor]);
 if(!r||r.bank_company!==config.company||!["active","review"].includes(String(r.status))||!r.bank_id||!r.tx_id||!r.location_id)return reply({error:"Teste indisponível para consulta."},409);
 const v=await observeBtgSandboxCharge(config,{company:config.company,cents:Number(r.amount_cents),bankId:String(r.bank_id),txId:String(r.tx_id),locationId:String(r.location_id)});
 const [saved]=await sql.query("SELECT proar_btg_pix_observe($1,$2::uuid,$3,$4,$5,$6,$7) AS ok",[a.company,r.id,config.company,r.tx_id,Number(r.amount_cents),v.status,v.endToEnd]);
 return saved?.ok?reply({success:true}):reply({error:"Consulta não registrada."},409);
 }
 return reply({error:"Operação inválida."},400);
}catch(e){if(e instanceof PdvDraftValidationError)return reply({error:e.message},422);return reply({error:"Teste não confirmado. Consulte o histórico antes de tentar novamente."},503);}}
