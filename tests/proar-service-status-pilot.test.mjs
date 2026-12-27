import test from "node:test";
import assert from "node:assert/strict";
import {planServiceStatusNotice,reserveServiceStatus,serviceStatusStillAllowed,completeServiceStatus} from "../lib/proar-service-status-pilot.ts";
const now=new Date("2026-12-28T13:00:00Z"),at=new Date(now.getTime()-120000).toISOString(),companyId="fixture",phone="5517999990000",origin={channel:"2",instance:"fictional",accountNumber:"551721222806"};
const settings={companyId,botEnabled:true,botActivatedAt:new Date(now.getTime()-86400000).toISOString(),botTestPhone:phone,autonomous:{enabled:true,serviceStatusNotifyEnabled:true}};
const customer={id:"C1",phone,name:"Fictício",status:"Ativo"},order={id:"OS1",customerId:"C1",status:"Técnico a caminho",onTheWayAt:at,whatsappConsent:true,whatsappUpdatesEnabled:true,whatsappStatusUpdatesEnabled:true,whatsappPhone:phone};
const chat={companyId,phone,orderId:"OS1",channelId:"2",stage:"Em atendimento",messages:[{id:"in",direction:"in",at,text:"OS?",origin},{id:"out",direction:"out",actor:"local-assistant",at,text:"Vou conferir",origin,status:"accepted",providerMessageId:"prior"}],assignee:"",optOut:false,botPaused:false};
const state={customers:[customer],serviceOrders:[order]};
test("status notice requires exact consent, account, active customer, fresh event and no pending human reply",()=>{
 const n=planServiceStatusNotice(state,settings,chat,origin,now);assert.equal(n.kind,"on_way");assert.match(n.text,/não há previsão/);
 for(const patch of [{whatsappConsent:false},{whatsappPhone:"5517999998888"},{customerId:"C2"},{onTheWayAt:"2026-12-01T00:00:00Z"},{checkInAt:at}])assert.equal(planServiceStatusNotice({...state,serviceOrders:[{...order,...patch}]},settings,chat,origin,now),null);
 assert.equal(planServiceStatusNotice(state,settings,{...chat,assignee:"operator"},origin,now),null);
 assert.equal(planServiceStatusNotice(state,settings,{...chat,messages:[...chat.messages,{id:"new",direction:"in",origin,at,text:"Urgente"}]},origin,now),null);
 assert.equal(planServiceStatusNotice(state,settings,chat,{...origin,instance:"other"},now),null);
 const reserved=reserveServiceStatus(chat,n,now);assert.equal(serviceStatusStillAllowed(state,settings,reserved,n,now),true);
 assert.equal(serviceStatusStillAllowed({...state,serviceOrders:[{...order,status:"Cancelada"}]},settings,reserved,n,now),false);
 const uncertain=completeServiceStatus(reserved,n,"unknown");assert.equal(uncertain.messages.at(-1).status,"unknown");assert.equal(planServiceStatusNotice(state,settings,uncertain,origin,now),null);
});
test("parts, late and completed notices use real narrow status evidence without guesses",()=>{
 const parts={...order,status:"Aguardando peça",timeline:[{id:"evt-1",status:"Aguardando peça",previousStatus:"Em atendimento",createdAt:at,whatsappQueued:true,internalNote:"SECRET"}]};
 const n=planServiceStatusNotice({...state,serviceOrders:[parts]},settings,chat,origin,now);assert.equal(n.kind,"parts");assert.doesNotMatch(n.text,/SECRET/);
 assert.equal(planServiceStatusNotice({...state,serviceOrders:[{...parts,timeline:[]}]},settings,chat,origin,now),null);
 const late={...order,status:"Agendada",date:"2026-12-28",time:"08:00"};
 assert.equal(planServiceStatusNotice({...state,serviceOrders:[late]},settings,chat,origin,now).kind,"late");
 const completed={...order,status:"Concluída",checkOutAt:at,clientSignature:"fictional"};
 assert.equal(planServiceStatusNotice({...state,serviceOrders:[completed]},settings,chat,origin,now).kind,"completed");
 assert.equal(planServiceStatusNotice({...state,serviceOrders:[{...completed,clientSignature:""}]},settings,chat,origin,now),null);
});
