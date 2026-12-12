import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {financeOverview,hybridBillingReadiness,type FinanceTitle} from "@/lib/automation-finance-overview";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function access(request:NextRequest){
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"financeiro.visualizar")||!(await validateCompanyAccess(company)).ok)return null;
 return company;
}
async function source(company:string){
 const [r]=await automationSql().query("SELECT payload->'moduleRecords'->'Financeiro' AS titles,(now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS today FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||!Array.isArray(r.titles)||r.titles.length>10000)throw Error("Fonte financeira indisponível ou acima do limite.");
 return {titles:r.titles as FinanceTitle[],today:String(r.today)};
}
export async function GET(request:NextRequest){try{
 const company=await access(request);if(!company)return reply({error:"Acesso restrito."},403);
 const {titles,today}=await source(company);
 return reply({overview:financeOverview(titles,today),observedAt:new Date().toISOString()});
}catch{return reply({error:"Indicadores financeiros indisponíveis."},503);}}
export async function POST(request:NextRequest){try{
 const company=await access(request);if(!company||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso restrito."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>1000)return reply({error:"Solicitação muito grande."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(b?.confirm!==true||typeof b.titleId!=="string"||!b.titleId.trim()||b.titleId.length>200)return reply({error:"Informe o identificador do título e confirme a prévia."},400);
 const {titles,today}=await source(company);
 try{return reply({preview:hybridBillingReadiness(titles,b.titleId,today)});}
 catch{return reply({error:"Título não elegível, duplicado ou vencimento a conferir."},409);}
}catch{return reply({error:"Prévia indisponível."},503);}}
