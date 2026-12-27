import {NextRequest,NextResponse} from "next/server";
import {chatAccess} from "@/lib/chatdesk-store";
import {hasPermission} from "@/lib/permissions";
import {loadAutonomousState} from "@/lib/proar-autonomous-store";
import {BUDGET_PRICE_TABLES,type BudgetPriceTable} from "@/lib/pdv-price-tables";
import {autonomousServiceOptions,simulateAutonomousService,simulationScenarios,type SimulationScenario} from "@/lib/proar-autonomous-simulation";
import {serviceDurationEvidence} from "@/lib/proar-service-duration-evidence";
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});
function authorized(request:NextRequest){
 const a=chatAccess(request),company=request.headers.get("X-Proar-Company-ID");
 return a?.actor.admin&&a.companyId===company&&hasPermission(a.session,"comercial.editar")&&(!Array.isArray(a.session.entitledModules)||a.session.entitledModules.includes("Serviços"))?a:null;
}
export async function GET(request:NextRequest){
 const a=authorized(request);if(!a)return reply({error:"Catálogo restrito à administração da empresa."},403);
 const table=request.nextUrl.searchParams.get("table") as BudgetPriceTable;
 if(!BUDGET_PRICE_TABLES.includes(table))return reply({error:"Tabela inválida."},422);
 try{
  const {state}=await loadAutonomousState(a.companyId),rows=autonomousServiceOptions(state.moduleRecords.Serviços??[],table),now=new Date();
  const canReviewOrders=hasPermission(a.session,"os.visualizar")&&(!Array.isArray(a.session.entitledModules)||a.session.entitledModules.includes("Ordens de serviço"));
  const evidence=canReviewOrders?serviceDurationEvidence(a.companyId,rows.filter(r=>r.selectable).map(r=>r.id),state.serviceOrders,now):null;
  return reply({rows:rows.map(r=>({...r,...(evidence?.has(r.id)?{durationEvidence:evidence.get(r.id)}:{})})),table,checkedAt:now.toISOString()});
 }
 catch{return reply({error:"Catálogo indisponível. Nenhuma configuração foi alterada."},503);}
}
export async function POST(request:NextRequest){
 const a=authorized(request);if(!a)return reply({error:"Simulador restrito à administração da empresa."},403);
 let body;try{body=await request.json();}catch{return reply({error:"Simulação inválida."},422);}
 const serviceId=body?.serviceId,scenario=body?.scenario as SimulationScenario;
 if(typeof serviceId!=="string"||serviceId.length>100||!simulationScenarios.includes(scenario))return reply({error:"Selecione serviço e cenário válidos."},422);
 let rows;try{const {state}=await loadAutonomousState(a.companyId);rows=state.moduleRecords.Serviços??[];}catch{return reply({error:"Catálogo indisponível."},503);}
 try{return reply(simulateAutonomousService(rows,body.config,serviceId,scenario));}
 catch{return reply({error:"Não foi possível simular. Confira o serviço autorizado, o cadastro e a tabela."},422);}
}
