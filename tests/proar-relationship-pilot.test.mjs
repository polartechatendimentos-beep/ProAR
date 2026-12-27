import test from "node:test";
import assert from "node:assert/strict";
import {planRelationshipNotice,reserveRelationshipNotice,relationshipStillAllowed,finishRelationshipNotice} from "../lib/proar-relationship-pilot.ts";
import {budgetVersion} from "../lib/budget-link.ts";
import {grantMarketingConsent} from "../lib/chatdesk-marketing-consent.ts";
import {publicServiceProjection} from "../lib/proar-service-tracking-proof.ts";
const now=new Date("2026-12-28T16:00:00Z"),t=new Date(now-3600000).toISOString(),complete=new Date(now-1800000).toISOString(),companyId="fixture",phone="5517999990000",origin={channel:"principal",instance:"fictional",accountNumber:"551721222806"},token="synthetic_tracking_token_1234";
const settings={companyId,botEnabled:true,botTestPhone:phone,botActivatedAt:new Date(now-86400000).toISOString(),autonomous:{enabled:true,relationshipNotifyEnabled:true},businessHours:[{day:1,opens:"08:00",closes:"18:00"}]};
const os={id:"OS1",customerId:"C1",client:"Fictício",service:"Limpeza",status:"Concluída",whatsappConsent:true,whatsappUpdatesEnabled:true,whatsappPhone:phone,npsEnabled:true,trackingToken:token,checkOutAt:complete,clientSignature:"fixture"};
const customer={id:"C1",phone,status:"Ativo"},state={_companyId:companyId,customers:[customer],serviceOrders:[os],moduleRecords:{}};
const chat={companyId,phone,orderId:"OS1",stage:"Em atendimento",messages:[{direction:"in",id:"i",origin,at:t,text:"Tudo bem"},{direction:"out",id:"link",origin,at:t,text:"Acompanhe a OS https://fixture.proar.online/os/"+token,status:"accepted",deliveryStatus:"delivered",providerMessageId:"fixture"}],optOut:false,assignee:"",botPaused:false};
test("NPS once with prior exact delivered link, current signed OS snapshot and unanswered survey",()=>{
 const evidence={slug:"fixture",tracking:{...publicServiceProjection(state,companyId,"OS1",token),revision:1},npsAnswers:[],budgets:[]};
 const n=planRelationshipNotice(state,settings,chat,origin,evidence,now);assert.equal(n.kind,"nps");assert.match(n.text,/0 a 10/);
 for(const patch of [{npsAnswers:[{companyId,orderId:"OS1",score:8,answeredAt:t}]},{npsAnswers:null},{tracking:{...evidence.tracking,status:"Agendada"}},{slug:"other"}])assert.equal(planRelationshipNotice(state,settings,chat,origin,{...evidence,...patch},now),null);
 const reserved=reserveRelationshipNotice(chat,n,now);assert.equal(relationshipStillAllowed(state,settings,reserved,n,evidence,now),true);
 assert.equal(relationshipStillAllowed(state,settings,{...reserved,optOut:true},n,evidence,now),false);
 const unknown=finishRelationshipNotice(reserved,n,"unknown");assert.equal(unknown.messages.at(-1).status,"unknown");assert.equal(planRelationshipNotice(state,settings,unknown,origin,evidence,now),null);
});
test("specific renewal opt-in can advise date but never renew and business/24h windows restrict sending",()=>{
 const c={id:"CT1",certameCustomerId:"C1",status:"Em vigência",date:"2026-01-01",endDate:"2027-01-10"};
 const s={...state,moduleRecords:{Certames:[c]}},e={slug:"fixture",budgets:[]},conversation={...chat,messages:[{...chat.messages[0],text:"AUTORIZO UM LEMBRETE DE RENOVAÇÃO DO CONTRATO CT1"},{...chat.messages[1],text:"Anotado."}]};
 const n=planRelationshipNotice(s,settings,conversation,origin,e,now);assert.equal(n.kind,"contract");assert.match(n.text,/Não foi feita renovação/);
 assert.equal(planRelationshipNotice(s,settings,chat,origin,e,now),null);
 assert.equal(planRelationshipNotice(s,{...settings,businessHours:[]},conversation,origin,e,now),null);
 assert.equal(planRelationshipNotice(s,settings,{...conversation,messages:[{...conversation.messages[0],at:new Date(now-25*3600000).toISOString()},conversation.messages[1]]},origin,e,now),null);
});

test("maintenance requires the exact reminder consent, date and destination",()=>{
 const maintenance={...os,npsEnabled:false,reminderEnabled:true,reminderDate:"2026-12-28",reminderStatus:"Agendado"};
 const reminder={id:"REM1",serviceOrderId:"OS1",date:"2026-12-28",status:"Agendado",whatsappConsent:true,category:phone};
 const s={...state,serviceOrders:[maintenance],moduleRecords:{Lembretes:[reminder]}},e={slug:"fixture",budgets:[]};
 const n=planRelationshipNotice(s,settings,chat,origin,e,now);assert.equal(n.kind,"maintenance");assert.equal(n.legacySourceId,"reminder:REM1:2026-12-28");
 assert.equal(planRelationshipNotice({...s,moduleRecords:{Lembretes:[{...reminder,whatsappConsent:false}]}},settings,chat,origin,e,now),null);
 assert.equal(planRelationshipNotice({...s,moduleRecords:{Lembretes:[{...reminder,category:"5517999998888"}]}},settings,chat,origin,e,now),null);
});
test("first quote return requires exact published delivered version, consent, no reply or decision",()=>{
 const at=new Date(now-3*3600000).toISOString(),start=new Date(now-4*3600000).toISOString(),q={id:"ORC1",crmSourceEventId:"quote-request",crmOriginChannel:"principal",crmOriginAccount:origin.accountNumber,crmOriginInstance:origin.instance,crmLeadKey:"lead1",customerId:"C1",client:"Fictício",status:"Enviado",endDate:"2027-01-10",value:100,purchaseItems:[{description:"Limpeza",quantity:1,unitValue:100}]},p={companyId,budgetId:q.id,version:budgetVersion(q),token:"synthetic_quote_token_1234",revision:1};
 const base={...chat,orderId:undefined,stage:"Orçamento",messages:[{direction:"in",id:"quote-request",text:"Quero orçamento",at:start,origin},{direction:"in",id:"consent",text:"Aceito receber ofertas e promoções pelo WhatsApp",at:start,origin}]};
 const consented=grantMarketingConsent(base,"consent","staff",start),c={...consented,messages:[...consented.messages,{direction:"out",id:"proposal",origin,at,status:"accepted",providerMessageId:"accepted",deliveryStatus:"delivered",text:"Orçamento ORC1: https://fixture.proar.online/orcamento/"+p.token}]},s={...state,serviceOrders:[],moduleRecords:{"Orçamentos":[q]}},e={slug:"fixture",budgets:[p]};
 assert.equal(planRelationshipNotice(s,settings,c,origin,e,now).kind,"quote");
 assert.equal(planRelationshipNotice(s,settings,{...c,marketingConsent:undefined},origin,e,now),null);
 assert.equal(planRelationshipNotice(s,settings,c,origin,{...e,budgets:[{...p,decision:{decision:"Aprovado"}}]},now),null);
 assert.equal(planRelationshipNotice(s,settings,c,origin,{...e,budgets:[{...p,version:"stale"}]},now),null);
 assert.equal(planRelationshipNotice(s,settings,{...c,messages:[...c.messages,{direction:"in",id:"new",origin,at:new Date(now-60000).toISOString(),text:"Não quero"}]},origin,e,now),null);
});
