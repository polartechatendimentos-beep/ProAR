import test from "node:test";
import assert from "node:assert/strict";
import {crmItemsForChat,prepareCrmAction} from "../lib/chatdesk-crm.ts";
test("funil conta versões enviadas do mesmo orçamento com confirmação e mantém empresas separadas",()=>{
 const phone="5517999991234", now=new Date("2026-12-01T16:00Z"), at="2026-12-01T15:00Z";
 const chat={companyId:"demo",phone,name:"Teste",sector:"Comercial",stage:"Novo contato",requests:[],messages:[{id:"demand",text:"Orçamento para instalar um ar",direction:"in",at}]};
 const state={customers:[{id:"CLI-1",name:"Cliente QA",status:"Ativo",phone}],serviceOrders:[],moduleRecords:{},_companyId:"demo"};
 const caps={draft:true,convert:true,source:true};
 const item=crmItemsForChat(state,chat,caps,now)[0];
 const created=prepareCrmAction(state,chat,{action:"draft",phone,key:item.key},now);
 const send=(n,v,extra={})=>({id:String(n),direction:"out",at,text:"PDF fictício",status:"accepted",providerMessageId:"p"+n,budgetDocument:{id:created.budgetId,version:v.repeat(64)},...extra});
 const messages=[...chat.messages,send(1,"a"),send(2,"a"),send(3,"b",{deliveryStatus:"failed"}),send(4,"c",{providerMessageId:""}),send(5,"d",{at:"2027-01-01T00:00Z"})];
 const count=(conversation)=>crmItemsForChat(created.next,conversation,caps,now).find(row=>row.budgetId===created.budgetId)?.sentVersionCount;
 assert.equal(count({...chat,messages}),1);
 messages.push(send(6,"b"));
 assert.equal(count({...chat,messages}),2);
 assert.equal(count({...chat,messages,companyId:"outra"}),undefined);
});

test("intervalo do aceite à visita usa o dia de São Paulo e exige OS única do cliente com horário",()=>{
 const phone="5517999991234",now=new Date("2026-12-18T12:00Z");
 const chat={companyId:"demo",phone,sector:"Comercial",stage:"Novo contato",requests:[],messages:[{id:"d",text:"Orçamento para instalar um ar",direction:"in",at:"2026-12-15T14:00Z"}]};
 const state={customers:[{id:"CLI-1",name:"Cliente QA",status:"Ativo",phone}],serviceOrders:[],moduleRecords:{}};
 const caps={draft:true,convert:true,source:true};
 const key=crmItemsForChat(state,chat,caps,now)[0].key;
 const draft=prepareCrmAction(state,chat,{action:"draft",phone,key},now);
 const order={id:"OS-1",customerId:"CLI-1",sourceBudgetId:draft.budgetId,date:"2026-12-19",time:"09:30",status:"Agendada",crmAcceptedMessageAt:"2026-12-17T01:00Z"};
 const days=(orders)=>crmItemsForChat({...draft.next,serviceOrders:orders},chat,caps,now)[0].approvalVisitDays;
 assert.equal(days([order]),3);
 for(const change of [{customerId:"outro"},{time:""},{time:"25:70"},{date:"2026-12-15"},{status:"Cancelada"},{crmAcceptedMessageAt:undefined}]) assert.equal(days([{...order,...change}]),undefined);
 assert.equal(days([order,{...order,id:"OS-2"}]),undefined);
});
