import {uniqueAppointmentCustomer,chatCustomerContext,type ActionState} from "./chatdesk-actions.ts";
import {matchesServiceOrderFilter} from "./dashboard-order-filters.ts";
import {agendaToday} from "./agenda-calendar.ts";
import {localTriage,type ChatConversation} from "./chatdesk-local.ts";
type Row=Record<string,unknown>;
const clean=(v:unknown)=>typeof v==="string"?v.trim().slice(0,150):"";
const norm=(v:unknown)=>clean(v).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
const active=(v:unknown)=>!["inativo","inativa","cancelado","cancelada"].includes(norm(v));
export function verifiedContextEvent(chat:ChatConversation,company:string,channel:string,account:string,eventId:string){
 if(chat.companyId!==company||(chat.channelId??"principal")!==channel||chat.optOut||chat.stage==="Concluído"||!eventId||!account)return false;
 const last=chat.messages.filter(m=>m.direction==="in"||m.direction==="out").at(-1);
 return Boolean(last?.direction==="in"&&last.id===eventId&&!last.hiddenLocally&&!localTriage(last.text).optOut&&last.origin?.channel===channel&&last.origin.accountNumber===account&&last.origin.instance);
}
export type AssistantOrder={id:string;service:string;status:string;date:string;time:string;unit:string;late:boolean};
export type AttendanceSystemContext={status:"found"|"unresolved";customer?:{id:string;name:string};orders:AssistantOrder[];count?:number;openCount?:number;lateCount?:number;linkedOrderId?:string;equipmentCount?:number;notice:string;checkedAt:string};
function orderRow(r:Row):AssistantOrder{return {id:clean(r.id),service:clean(r.service),status:clean(r.status),date:clean(r.date),time:clean(r.time),unit:clean(r.unit),late:r.late===true};}
export function buildAttendanceSystemContext(state:ActionState,chat:ChatConversation,now=new Date()):AttendanceSystemContext{
 const noMatch={status:"unresolved" as const,orders:[],notice:"Não foi possível identificar um cadastro único e ativo pelo telefone. Revise o cadastro antes de abrir outra OS.",checkedAt:now.toISOString()};
 const customer=uniqueAppointmentCustomer(state.customers,chat.phone);
 if(!customer||!active(customer.status)||state.customers.filter(c=>c.id===customer.id).length!==1)return noMatch;
 // Only explicit customer IDs can be used by this assistant; do not infer
 // historic matches by contact or company name.
 const owned=state.serviceOrders.filter(r=>r.customerId===customer.id&&clean(r.id));
 const duplicate=owned.some((row,index)=>owned.findIndex(x=>x.id===row.id)!==index||state.serviceOrders.filter(x=>x.id===row.id).length!==1);
 if(duplicate)return {...noMatch,notice:"Há registros de OS com identificação duplicada. Consulte o ERP antes de prosseguir."};
 const explicitEquipment=(state.moduleRecords.Equipamentos??[]).filter(r=>r.customerId===customer.id);
 const filtered={...state,serviceOrders:owned,moduleRecords:{...state.moduleRecords,Equipamentos:explicitEquipment}};
 const result=chatCustomerContext(filtered,chat.phone,{linkedOrderId:chat.orderId},now);
 if(!result.customer||!result.customer.id)return noMatch;
 const today=agendaToday(now);
 const open=owned.filter(r=>!["rascunho","em elaboracao"].includes(norm(r.status))&&matchesServiceOrderFilter({status:clean(r.status),date:clean(r.date),tech:clean(r.tech),checkInAt:clean(r.checkInAt),checkOutAt:clean(r.checkOutAt)},"Em aberto",today));
 const combined=[...(result.linkedOrder?[result.linkedOrder]:[]),...result.upcoming,...result.orders];
 const orders=[...new Map(combined.map(r=>[r.id,orderRow(r)])).values()].filter(r=>r.id).slice(0,8);
 return {status:"found",customer:{id:clean(result.customer.id),name:clean(result.customer.name)},orders,count:owned.length,openCount:open.length,lateCount:open.filter(r=>matchesServiceOrderFilter({status:clean(r.status),date:clean(r.date),tech:clean(r.tech)},"Atrasadas",today)).length,linkedOrderId:result.linkedOrder?clean(result.linkedOrder.id):undefined,equipmentCount:result.equipmentCount,notice:"Somente OS com vínculo explícito ao cadastro e visíveis ao seu perfil. Confirme o cliente, unidade e equipamento antes de usar o resultado.",checkedAt:now.toISOString()};
}
/** Text may only be inserted after a person confirms identity and selects an exact row. */
export function statusDraftForOrder(context:AttendanceSystemContext,id:string,identityConfirmed:boolean){
 if(!identityConfirmed||context.status!=="found")return null;
 const matches=context.orders.filter(r=>r.id===id);
 if(matches.length!==1||!matches[0].status||norm(matches[0].status)==="rascunho")return null;
 const order=matches[0];
 // Never promise a date, payment, repair or attendance. Only status already recorded.
 return "Localizei a ordem de serviço "+order.id+". A situação registrada no sistema é: "+order.status+". Se precisar, podemos conferir os detalhes com a equipe.";
}
