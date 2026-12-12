import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {financeDay} from "@/lib/automation-finance-overview";
import {portfolioMarginEvidence,type PortfolioSelection} from "@/lib/automation-portfolio-margin";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"financeiro.visualizar")||!hasPermission(s,"os.visualizar")||!hasPermission(s,"licitacoes.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const p=request.nextUrl.searchParams,from=p.get("from"),to=p.get("to"),mode=p.get("mode");
 if(!financeDay(from)||!financeDay(to)||from>to||Date.parse(to)-Date.parse(from)>365*86400000)return reply({error:"Informe um período válido de até 366 dias."},400);
 const contractId=p.get("contractId")??"",customerId=p.get("customerId")??"",identifier=p.get("identifier")??"";
 const valid=(v:string)=>!!v&&v.length<=200&&v.trim()===v;
 let selection:PortfolioSelection;
 if(mode==="contract"&&valid(contractId))selection={mode,contractId};
 else if(mode==="pmoc"&&valid(customerId)&&valid(identifier))selection={mode,customerId,identifier};
 else return reply({error:"Seleção inválida."},400);
 const [r]=await automationSql().query("SELECT payload->'serviceOrders' AS orders,payload->'moduleRecords'->'Financeiro' AS titles,coalesce(payload->'moduleRecords'->'Certames','[]'::jsonb) AS contracts,coalesce(payload->'moduleRecords'->'Empenhos','[]'::jsonb) AS commitments FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||![r.orders,r.titles,r.contracts,r.commitments].every(v=>Array.isArray(v)&&v.length<=10000))return reply({error:"Fonte indisponível ou acima do limite."},503);
 try{return reply({evidence:portfolioMarginEvidence(r.titles,r.orders,r.contracts,r.commitments,selection,from,to),observedAt:new Date().toISOString()});}catch{return reply({error:"Seleção ou vínculos inconsistentes."},409);}
}catch{return reply({error:"Consulta indisponível."},503);}}
