import type {ProspectState} from "./chatdesk-prospect-plans.ts";
import {reviewedCrmPhone} from "./chatdesk-prospect-crm.ts";
import {uniqueAppointmentCustomer,prepareDeskAction,parseDeskAction,type ActionState} from "./chatdesk-actions.ts";
export type VisitInput={planId:string;leadId:string;date:string;time:string;duration:number;tech:string;address:string};
export function prospectVisitContext(state:ProspectState,planId:string,leadId:string,operational:ActionState){
 const phone=reviewedCrmPhone(state,planId,leadId);
 const plan=state.plans.find(p=>p.id===planId),lead=plan?.leads.find(l=>l.id===leadId),record=state.pipeline?.find(r=>r.planId===planId&&r.leadId===leadId);
 if(!phone||!plan||!lead||!record||record.nextAction!=="visita"||!record.dueDate||["ganho","perdido"].includes(record.stage))throw Error("Selecione uma oportunidade qualificada com tarefa de visita salva e telefone revisado.");
 const customer=uniqueAppointmentCustomer(operational.customers,phone);
 if(!customer||/inativ/i.test(String(customer.status)))throw Error("Não há cadastro ativo e único para o telefone revisado. Confira o cadastro no ERP antes de agendar.");
 const technicians=(operational.moduleRecords["Funcionários"]||[]).filter(r=>typeof r.id==="string"&&r.id&&!/inativ/i.test(String(r.status))).map(r=>({id:String(r.id),name:String(r.name||r.employeeName||r.id)}));
 return {leadName:lead.name,customerId:String(customer.id),customerName:String(customer.name||""),phone,address:String(customer.address||""),date:record.dueDate,service:plan.service,technicians};
}
export function checkProspectVisit(state:ProspectState,operational:ActionState,input:VisitInput,requestId:string,now=new Date()){
 const context=prospectVisitContext(state,input.planId,input.leadId,operational);
 if(!context.technicians.some(t=>t.id===input.tech))throw Error("Selecione um técnico da lista.");
 const service="Visita comercial - "+context.service;
 const parts=[context.customerId,input.date,input.time,String(input.duration),input.tech,service,input.address.trim()];
 if(parts.some(p=>p.includes("|")))throw Error("Retire o caractere separador dos campos.");
 const prepared=prepareDeskAction(operational,parseDeskAction(["agendar",...parts].join(" | ")),requestId,now);
 return {available:true,reserved:false,summary:prepared.summary,customerId:context.customerId,customerName:context.customerName,phone:context.phone,date:input.date,time:input.time,duration:input.duration,tech:input.tech,address:input.address.trim(),service};
}
