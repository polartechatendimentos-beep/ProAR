import {createHash} from "node:crypto";
import {agendaToday} from "./agenda-calendar.ts";
import {uniqueAppointmentCustomer,type ActionState} from "./chatdesk-actions.ts";
import type {ProspectState} from "./chatdesk-prospect-plans.ts";
import {reviewedCrmPhone} from "./chatdesk-prospect-crm.ts";
export function prepareProspectQuote(state:ProspectState,operational:ActionState,planId:string,leadId:string,now=new Date()){
 const phone=reviewedCrmPhone(state,planId,leadId),plan=state.plans.find(p=>p.id===planId),lead=plan?.leads.find(l=>l.id===leadId);
 const record=state.pipeline?.find(r=>r.planId===planId&&r.leadId===leadId);
 if(!phone||!plan||!lead||!record||record.nextAction!=="proposta"||["ganho","perdido"].includes(record.stage))throw Error("Salve uma oportunidade qualificada com próxima tarefa de proposta e telefone revisado.");
 const customer=uniqueAppointmentCustomer(operational.customers,phone);
 if(!customer||typeof customer.id!=="string"||typeof customer.name!=="string"||!customer.name.trim()||/inativ|excluid|arquivad/i.test(String(customer.status)))throw Error("Confira o cadastro ativo e único no ERP.");
 const key=createHash("sha256").update(JSON.stringify([state.companyId,planId,leadId])).digest("hex");
 const id="ORC-PROS-"+key.slice(0,24).toUpperCase(),quotes=operational.moduleRecords["Orçamentos"]||[];
 const existing=quotes.filter(q=>q.id===id||q.prospectOpportunityKey===key);
 if(existing.length>1||existing.some(q=>q.id!==id||q.prospectOpportunityKey!==key||q.customerId!==customer.id))throw Error("Vínculo de orçamento inconsistente. Confira o ERP.");
 const similar=quotes.filter(q=>q.customerId===customer.id&&q.id!==id&&!/cancelad|recusad|rejeitad|convertid|expirad/i.test(String(q.status))).slice(0,10).map(q=>({id:String(q.id),status:String(q.status||"")}));
 const budget=existing[0]||{id,name:"Orçamento • "+customer.name,client:customer.name,customerId:customer.id,status:"Em elaboração",category:"Produtos e serviços",description:"Rascunho interno de prospecção. Revise escopo, itens, valores e validade antes de enviar.",reference:"Prospecção • "+plan.service,purchaseItems:[],date:agendaToday(now),createdAt:now.toISOString(),prospectOpportunityKey:key,prospectPlanId:planId,prospectLeadId:leadId};
 return {next:existing.length?operational:{...operational,moduleRecords:{...operational.moduleRecords,"Orçamentos":[budget,...quotes]}},id,key,customerId:customer.id,customerName:customer.name,leadName:lead.name,phone,service:plan.service,similar,replay:existing.length===1};
}
