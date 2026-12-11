import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const str=(v:unknown,min:number,max:number):v is string=>typeof v==="string"&&v.trim().length>=min&&v.trim().length<=max;
const date=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const amount=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=999999999999.99&&Math.abs(v*100-Math.round(v*100))<0.001;
const revision=(v:unknown):v is number=>typeof v==="number"&&Number.isInteger(v)&&v>0&&v<2147483647;
async function access(request:NextRequest){
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!(await validateCompanyAccess(company)).ok)return null;
 return {company,actor:s.username};
}
export async function GET(request:NextRequest){
 try{
 const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);
 const sql=automationSql(),[contracts,amendments,obligations,customers,employees,audit]=await Promise.all([
 sql.query('SELECT id,customer_id AS "customerId",contract_number AS "number",title,start_date::text AS "startDate",end_date::text AS "endDate",amount::text,responsible,status,revision FROM proar_private_contracts WHERE company_id=$1 ORDER BY created_at DESC LIMIT 500',[a.company]),
 sql.query('SELECT id,contract_id AS "contractId",old_end::text AS "oldEnd",new_end::text AS "newEnd",old_amount::text AS "oldAmount",new_amount::text AS "newAmount",reason,actor,created_at AS "createdAt" FROM proar_private_contract_amendments WHERE company_id=$1 ORDER BY created_at DESC LIMIT 500',[a.company]),
 sql.query('SELECT id,contract_id AS "contractId",title,due_date::text AS "dueDate",responsible,status,actor FROM proar_private_contract_obligations WHERE company_id=$1 ORDER BY due_date LIMIT 1000',[a.company]),
 sql.query("SELECT DISTINCT c->>'id' AS id,c->>'name' AS name FROM proar_state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'customers')='array' THEN s.payload->'customers' ELSE '[]'::jsonb END) c WHERE s.id=$1 AND coalesce(s.payload->>'_companyId',$1)=$1 AND lower(coalesce(c->>'status',''))<>'inativo' AND nullif(c->>'id','') IS NOT NULL ORDER BY name LIMIT 3000",[a.company]),
 sql.query('SELECT username,display_name AS "displayName" FROM proar_automation_employee_directory($1) ORDER BY display_name',[a.company]),
 sql.query('SELECT id,contract_id AS "contractId",entity,actor,created_at AS "createdAt" FROM proar_private_contract_audit WHERE company_id=$1 ORDER BY id DESC LIMIT 500',[a.company])]);
 return reply({contracts,amendments,obligations,customers,employees,audit});
 }catch{return reply({error:"Central de contratos indisponível."},503);}
}
export async function POST(request:NextRequest){
 try{
 const a=await access(request);if(!a||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso restrito."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>10000)return reply({error:"Solicitação muito grande."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(!b||typeof b!=="object")return reply({error:"Operação inválida."},400);
 const sql=automationSql();
 if(b.operation==="create"){
  if(!uuid(b.requestId)||!str(b.customerId,1,200)||!str(b.number,1,80)||!str(b.title,3,200)||!date(b.startDate)||!date(b.endDate)||b.endDate<b.startDate||!amount(b.amount)||!str(b.responsible,1,120))return reply({error:"Confira os dados do contrato."},400);
  const [r]=await sql.query("SELECT proar_private_contract_create($1,$2::uuid,$3,$4,$5,$6::date,$7::date,$8::numeric,$9,$10) AS id",[a.company,b.requestId,b.customerId,b.number,b.title,b.startDate,b.endDate,b.amount,b.responsible,a.actor]);
  return r?.id?reply({success:true,id:r.id}):reply({error:"Cliente, responsável ou número de contrato indisponível."},409);
 }
 if(b.operation==="status"){
  if(!uuid(b.id)||!revision(b.revision)||!["active","closed","cancelled"].includes(b.status))return reply({error:"Transição inválida."},400);
  const [r]=await sql.query("SELECT proar_private_contract_status($1,$2::uuid,$3,$4,$5) AS ok",[a.company,b.id,b.revision,b.status,a.actor]);
  return r?.ok?reply({success:true}):reply({error:"Contrato alterado ou transição indisponível."},409);
 }
 if(b.operation==="amend"){
  if(!uuid(b.id)||!uuid(b.requestId)||!revision(b.revision)||!date(b.endDate)||!amount(b.amount)||!str(b.reason,5,1000))return reply({error:"Aditivo inválido."},400);
  const [r]=await sql.query("SELECT proar_private_contract_amend($1,$2::uuid,$3::uuid,$4,$5::date,$6::numeric,$7,$8) AS ok",[a.company,b.id,b.requestId,b.revision,b.endDate,b.amount,b.reason,a.actor]);
  return r?.ok?reply({success:true}):reply({error:"Contrato alterado, inativo ou sem alteração efetiva."},409);
 }
 if(b.operation==="obligation"){
  if(!uuid(b.id)||!uuid(b.requestId)||!str(b.title,3,200)||!date(b.dueDate)||!str(b.responsible,1,120))return reply({error:"Obrigação inválida."},400);
  const [r]=await sql.query("SELECT proar_private_obligation_create($1,$2::uuid,$3::uuid,$4,$5::date,$6,$7) AS id",[a.company,b.id,b.requestId,b.title,b.dueDate,b.responsible,a.actor]);
  return r?.id?reply({success:true,id:r.id}):reply({error:"Contrato ou responsável indisponível."},409);
 }
 if(b.operation==="obligation_decide"){
  if(!uuid(b.id)||!["completed","cancelled"].includes(b.status))return reply({error:"Decisão inválida."},400);
  const [r]=await sql.query("SELECT proar_private_obligation_decide($1,$2::uuid,$3,$4) AS ok",[a.company,b.id,b.status,a.actor]);
  return r?.ok?reply({success:true}):reply({error:"Obrigação indisponível."},409);
 }
 return reply({error:"Operação inválida."},400);
 }catch{return reply({error:"Não foi possível confirmar a operação."},503);}
}
