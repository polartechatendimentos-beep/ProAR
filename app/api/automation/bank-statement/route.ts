import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {bankAdapterConfig,statementPeriod,fetchBankStatement} from "@/lib/automation-bank-adapter";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=25;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function access(r:NextRequest){
 const s=sessionFromRequest(r),company=primaryAutomationCompany();
 return s?.companyId===company&&s.role==="Administrador"&&hasPermission(s,"financeiro.visualizar")&&hasPermission(s,"financeiro.conciliar")&&(await validateCompanyAccess(company)).ok?company:null;
}
async function accountExists(company:string,id:string){
 const [r]=await automationSql().query("SELECT EXISTS(SELECT 1 FROM proar_state s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.payload->'moduleRecords'->'Contas financeiras')='array' THEN s.payload->'moduleRecords'->'Contas financeiras' ELSE '[]'::jsonb END) a WHERE s.id=$1 AND s.payload->>'_companyId'=$1 AND a->>'id'=$2) AS ok",[company,id]);
 return r?.ok===true;
}
export async function GET(r:NextRequest){try{
 const company=await access(r);if(!company)return reply({error:"Acesso restrito."},403);
 const cfg=bankAdapterConfig();return reply({accountId:cfg&&await accountExists(company,cfg.accountId)?cfg.accountId:null});
 }catch{return reply({error:"Configuração indisponível."},503);}}
export async function POST(r:NextRequest){try{
 const company=await access(r);if(!company||r.headers.get("origin")!==r.nextUrl.origin)return reply({error:"Acesso restrito."},403);
 const raw=await r.text();if(Buffer.byteLength(raw)>2000)return reply({error:"Solicitação muito grande."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 const cfg=bankAdapterConfig(),period=statementPeriod(b?.from,b?.to);
 if(!cfg||b?.confirm!==true||b?.accountId!==cfg.accountId||!period||!await accountExists(company,cfg.accountId))return reply({error:"Conta não vinculada, período inválido ou consulta não autorizada."},400);
 return reply(await fetchBankStatement(company,cfg.accountId,period));
 }catch{return reply({error:"Consulta bancária não confirmada. Confira o adaptador contratado."},503);}}
