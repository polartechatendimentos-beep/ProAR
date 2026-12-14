import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {contractualSlaState,incidentRows} from "@/lib/mobile-operational-review";
import {slaEscalation,type SlaEscalation} from "@/lib/contract-sla-policy";
import {financeDay} from "@/lib/automation-finance-overview";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
type Order={id?:unknown;status?:unknown;date?:unknown;employeeId?:unknown;techId?:unknown;fieldContractSla?:unknown;fieldIncidents?:unknown;checkOutAt?:unknown};
type Employee={id?:unknown;name?:unknown};
type Priority="overdue"|"today"|"undated"|"upcoming";
type QueueRow={id:string;status:string;date:string|null;technician:string|null;assignmentReview:boolean;priority:Priority;sla:ReturnType<typeof contractualSlaState>;escalation:SlaEscalation|null;openIncidents:number};
const validId=(x:unknown):x is string=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||!hasPermission(s,"os.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const [r]=await automationSql().query("SELECT payload->'serviceOrders' AS orders,payload->'moduleRecords'->'Funcionários' AS employees,jsonb_typeof(payload->'serviceOrders') AS orders_type,jsonb_typeof(payload->'moduleRecords'->'Funcionários') AS employees_type,(now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS today FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||r.orders_type!=="array"||r.employees_type!=="array"||!Array.isArray(r.orders)||!Array.isArray(r.employees)||r.orders.length>10000||r.employees.length>10000)return reply({error:"Fonte de OS ou equipe indisponível ou acima do limite."},503);
 const today=String(r.today),orders=r.orders as Order[],employees=r.employees as Employee[];
 if(!financeDay(today))return reply({error:"Data operacional indisponível."},503);
 const idCounts=new Map<string,number>();for(const o of orders)if(o&&validId(o.id))idCounts.set(o.id,(idCounts.get(o.id)??0)+1);
 const employeeCounts=new Map<string,number>(),employeeNames=new Map<string,string>();
 for(const e of employees)if(e&&validId(e.id))employeeCounts.set(e.id,(employeeCounts.get(e.id)??0)+1);
 for(const e of employees)if(e&&validId(e.id)&&employeeCounts.get(e.id)===1)employeeNames.set(e.id,typeof e.name==="string"?e.name.trim().slice(0,120)||e.id:e.id);
 let excluded=0,active=0,unassigned=0,late=0,dueToday=0,undated=0,conflicts=0,slaOverdue=0,slaDue=0,slaMissing=0,openIncidents=0,slaAlert=0,slaEscalated=0;const observedAt=new Date().toISOString();
 const rows:QueueRow[]=[];
 for(const o of orders){
  if(!o||!validId(o.id)||idCounts.get(o.id)!==1){excluded++;continue;}
  if(o.status!=="Agendada"&&o.status!=="Em andamento")continue;
  active++;
  const date=financeDay(o.date)?o.date:null,employee=validId(o.employeeId)?o.employeeId:null,tech=validId(o.techId)?o.techId:null;
  const conflict=Boolean(employee&&tech&&employee!==tech),assigned=employee&&tech?(employee===tech?employee:null):employee??tech;
  if(conflict)conflicts++;
  if(!assigned||!employeeNames.has(assigned))unassigned++;
  if(!date)undated++;else if(date<today)late++;else if(date===today)dueToday++;
  const sla=contractualSlaState(o,observedAt),incidents=incidentRows(o.fieldIncidents).filter(i=>i.status==="open").length;
  if(sla.state==="overdue")slaOverdue++;if(sla.state==="due")slaDue++;if(sla.state==="missing"||sla.state==="review")slaMissing++;openIncidents+=incidents;
  const escalation=slaEscalation({state:sla.state,dueAt:sla.dueAt,startAt:"startAt" in sla?sla.startAt:null,openIncidents:incidents},observedAt);
  if(escalation?.level===1)slaAlert++;if((escalation?.level??0)>=2)slaEscalated++;
  rows.push({sla,escalation,openIncidents:incidents,id:o.id,status:String(o.status),date,technician:assigned&&employeeNames.has(assigned)?employeeNames.get(assigned)??null:null,assignmentReview:!assigned||!employeeNames.has(assigned)||conflict,priority:!date?"undated":date<today?"overdue":date===today?"today":"upcoming"});
 }
 const rank:Record<Priority,number>={overdue:0,today:1,undated:2,upcoming:3};
 rows.sort((a,b)=>(b.escalation?.level??0)-(a.escalation?.level??0)||rank[a.priority]-rank[b.priority]||(a.date??"9999-12-31").localeCompare(b.date??"9999-12-31")||a.id.localeCompare(b.id));
 return reply({today,summary:{active,late,dueToday,undated,unassigned,conflicts,excluded,slaOverdue,slaDue,slaMissing,openIncidents,slaAlert,slaEscalated},rows:rows.slice(0,200),total:rows.length,limit:200,persisted:false});
}catch{return reply({error:"Central de operações indisponível."},503);}}
