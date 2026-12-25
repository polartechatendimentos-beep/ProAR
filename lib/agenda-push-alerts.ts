import {agendaToday} from "./agenda-calendar.ts";
import {agendaOrderNotices,type OrderAlertCategory} from "./agenda-order-notices.ts";
export type {OrderAlertCategory} from "./agenda-order-notices.ts";
import {createHash} from "node:crypto";
type Row=Record<string,unknown>;
type Signal={key:string;category:OrderAlertCategory};
const validKey=(key:string)=>/^[a-f0-9]{64}$/.test(key);
export function agendaPushSignals(payload:unknown,companyId:string,now:number):Signal[]{
 if(!payload||typeof payload!=="object"||!companyId||!Number.isFinite(now))throw Error("Agenda indisponível");
 const state=payload as Row;
 if(state._companyId!==companyId||!Array.isArray(state.serviceOrders))throw Error("Agenda não confirmada para esta empresa");
 const today=agendaToday(new Date(now));
 return agendaOrderNotices(state.serviceOrders,now).flatMap(row=>row.categories.map(category=>({category,key:createHash("sha256").update(JSON.stringify([category,companyId,row.id,row.date,row.time,category==="today"?today:""])).digest("hex")})));
}
export function newAgendaPush(previous:readonly string[],current:readonly Signal[]){
 const seen=new Set(previous.filter(validKey)),counts={today:0,upcoming:0,overdue:0};
 for(const row of current){if(!validKey(row.key)||seen.has(row.key))continue;seen.add(row.key);counts[row.category]++;}
 return {counts,changed:counts.today+counts.upcoming+counts.overdue>0,keys:[...seen].slice(-2000)};
}
