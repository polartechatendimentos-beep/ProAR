import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {customerCreditReview,type CreditCustomer} from "@/lib/automation-credit-review";
import {financeCents,type FinanceTitle} from "@/lib/automation-finance-overview";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function access(request:NextRequest){
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 return s&&s.role==="Administrador"&&s.companyId===company&&hasPermission(s,"financeiro.visualizar")&&hasPermission(s,"clientes.visualizar")&&(await validateCompanyAccess(company)).ok?company:null;
}
export async function GET(request:NextRequest){try{
 const company=await access(request);if(!company)return reply({error:"Acesso restrito."},403);
 const query=(request.nextUrl.searchParams.get("q")||"").trim();
 if(query.length<2||query.length>100)return reply({error:"Informe entre 2 e 100 caracteres."},400);
 const rows=await automationSql().query("SELECT c->>'id' AS id,c->>'name' AS name FROM proar_state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'customers')='array' THEN s.payload->'customers' ELSE '[]'::jsonb END) c WHERE s.id=$1 AND s.payload->>'_companyId'=$1 AND nullif(c->>'id','') IS NOT NULL AND nullif(c->>'name','') IS NOT NULL AND (strpos(lower(c->>'name'),lower($2))>0 OR c->>'id'=$2) ORDER BY c->>'name',c->>'id' LIMIT 51",[company,query]);
 return reply({customers:rows.slice(0,50),truncated:rows.length>50});
}catch{return reply({error:"Busca indisponível."},503);}}
export async function POST(request:NextRequest){try{
 const company=await access(request);if(!company||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso restrito."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>1000)return reply({error:"Solicitação muito grande."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 const proposed=financeCents(b?.proposed);
 if(typeof b?.customerId!=="string"||!b.customerId.trim()||b.customerId.length>200||proposed===null)return reply({error:"Selecione cliente e valor válido."},400);
 const [r]=await automationSql().query("SELECT payload->'customers' AS customers,payload->'moduleRecords'->'Financeiro' AS titles,(now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS today FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||!Array.isArray(r.customers)||!Array.isArray(r.titles)||r.customers.length>10000||r.titles.length>10000)return reply({error:"Fonte indisponível ou acima do limite."},503);
 try{return reply({review:customerCreditReview(r.customers as CreditCustomer[],r.titles as FinanceTitle[],String(r.today),b.customerId,proposed),observedAt:new Date().toISOString()});}
 catch{return reply({error:"Cliente ou dados de crédito inconsistentes."},409);}
}catch{return reply({error:"Conferência indisponível."},503);}}
