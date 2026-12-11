import type {Advanced} from "./automation-advanced";
export type Branch="onTrue"|"onFalse";
export function reorderAutomationStep(value:Advanced,branch:Branch,from:number,to:number):Advanced{
 const items=value[branch];if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=items.length||to>=items.length||from===to)return value;
 const next=[...items];const [step]=next.splice(from,1);next.splice(to,0,step);return {...value,[branch]:next};
}
export type ReportRun={id:string;flowId:string;mode:string;status:string;title:string;createdAt:string;dueAt?:string;overdue?:boolean;responsible?:string};
export function operationalRunReport(runs:ReportRun[],flowId="",mode="live",status=""){
 const rows=runs.filter(r=>(!flowId||r.flowId===flowId)&&(mode==="all"||r.mode===mode)&&(!status||r.status===status));
 const groups=Array.from(new Set(rows.map(r=>r.responsible||"Sem responsável"))).sort().map(responsible=>{
  const items=rows.filter(r=>(r.responsible||"Sem responsável")===responsible);
  return {responsible,total:items.length,completed:items.filter(r=>r.status==="completed").length,overdue:items.filter(r=>r.overdue===true).length,pending:items.filter(r=>["pending_task","awaiting_approval"].includes(r.status)).length};
 });
 return {rows,groups,completed:rows.filter(r=>r.status==="completed").length,overdue:rows.filter(r=>r.overdue===true).length};
}
const cell=(v:unknown)=>{let s=String(v??"");if(/^[\s]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
export function operationalReportCsv(rows:ReportRun[],name:(id:string)=>string){
 return "\ufeff"+[["Fluxo","Modo","Situação","Responsável","Criada em","Prazo","Atrasada"],...rows.map(r=>[name(r.flowId),r.mode,r.status,r.responsible||"",r.createdAt,r.dueAt||"",r.overdue?"Sim":"Não"])].map(row=>row.map(cell).join(";")).join("\r\n");
}
