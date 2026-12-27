import test from "node:test";
import assert from "node:assert/strict";
import {planAppointmentReminder,reserveAppointmentReminder,appointmentReminderStillAllowed,finishAppointmentReminder} from "../lib/proar-appointment-reminder-pilot.ts";
import {appointmentOriginAllowed,appointmentRecipientFingerprint} from "../lib/proar-appointment-origin.ts";
import {appointmentSource,appointmentReplyAllowed,parseAppointmentReply} from "../lib/chatdesk-actions.ts";
import {verifiedSenderSource} from "../lib/evolution-verified-sender.ts";
const now=new Date("2026-12-28T12:30:00Z"),at=new Date(now-3600000).toISOString(),companyId="fixture",phone="5517999990000",origin={channel:"2",instance:"fixture-2",accountNumber:"551721222806"},settings={companyId,botEnabled:true,botActivatedAt:new Date(now-86400000).toISOString(),botTestPhone:phone,autonomous:{enabled:true,appointmentReminderPilotEnabled:true},businessHours:[{day:1,opens:"08:00",closes:"18:00"}]},customer={id:"C1",phone,status:"Ativo"},order={id:"15562",customerId:"C1",status:"Agendada",appointmentConfirmation:"Pendente",date:"2026-12-29",time:"09:00",whatsappPhone:phone,whatsappConsent:true,whatsappUpdatesEnabled:true,whatsappAppointmentReminderEnabled:true,appointmentReminderHours:24},state={customers:[customer],serviceOrders:[order]},chat={companyId,phone,orderId:order.id,channelId:"2",stage:"Em atendimento",botPaused:false,optOut:false,assignee:"",messages:[{id:"in",direction:"in",origin,at,text:"Bom dia"},{id:"out",direction:"out",origin,at,text:"Bom dia!",status:"accepted",providerMessageId:"fixture"}]};
test("one reminder for configured due time, exact OS consent, original physical number and active customer",()=>{
 const p=planAppointmentReminder(state,settings,chat,origin,now);assert.ok(p);assert.match(p.text,/CONFIRMAR 15562/);assert.equal(parseAppointmentReply("CONFIRMAR 15562").orderId,"15562");
 assert.equal(planAppointmentReminder({...state,serviceOrders:[{...order,whatsappAppointmentReminderEnabled:false}]},settings,chat,origin,now),null);
 assert.equal(planAppointmentReminder({...state,serviceOrders:[{...order,appointmentConfirmation:"Confirmado"}]},settings,chat,origin,now),null);
 assert.equal(planAppointmentReminder(state,settings,chat,{...origin,accountNumber:"5517999996666"},now),null);
 const reserved=reserveAppointmentReminder(chat,p,now);assert.equal(appointmentReminderStillAllowed(state,settings,reserved,p,now),true);assert.equal(appointmentReminderStillAllowed(state,settings,{...reserved,optOut:true},p,now),false);
 const finished=finishAppointmentReminder(reserved,p,"unknown");assert.equal(finished.messages.at(-1).status,"unknown");assert.equal(planAppointmentReminder(state,settings,finished,origin,now),null);
});
test("additional account reply proof is bound to original job source and exact recipient; legacy cannot cross channels",()=>{
 const original=appointmentSource(order),job={status:"accepted",providerMessageId:"fixture",sourceId:verifiedSenderSource(original,origin),appointmentSourceId:original,appointmentOrigin:origin,appointmentRecipientFingerprint:appointmentRecipientFingerprint(phone),createdAt:at};
 assert.equal(appointmentOriginAllowed(job,origin,phone),true);
 assert.equal(appointmentOriginAllowed(job,{...origin,channel:"3"},phone),false);
 assert.equal(appointmentOriginAllowed({...job,appointmentSourceId:undefined,sourceId:original},origin,phone),false);
 assert.equal(appointmentOriginAllowed({...job,sourceId:"forged"},origin,phone),false);
 assert.equal(appointmentReplyAllowed(order,customer,phone,now.toISOString(),job,now),true);
 assert.equal(appointmentReplyAllowed({...order,date:"2026-12-30"},customer,phone,now.toISOString(),job,now),false);
});

test("exact accepted provider echo clears temporary hold, never a newer human pause",()=>{
 const plan=planAppointmentReminder(state,settings,chat,origin,now),reserved=reserveAppointmentReminder({...chat,revision:12},plan,now);
 const echo={id:"provider-echo",providerMessageId:"provider-echo",origin,direction:"out",actor:"WhatsApp",text:plan.text,at:now.toISOString(),deliveryStatus:"delivered"};
 const pending={...reserved,revision:13,botPaused:true,assistantEchoHold:{providerId:echo.id,botId:plan.id,revision:13},messages:[...reserved.messages,echo]};
 const done=finishAppointmentReminder(pending,plan,"accepted",echo.id);
 assert.equal(done.botPaused,false);assert.equal(done.assistantEchoHold,undefined);assert.equal(done.messages.at(-1).deliveryStatus,"delivered");
 const manual=finishAppointmentReminder({...pending,revision:14,assignee:"operador"},plan,"accepted",echo.id);
 assert.equal(manual.botPaused,true);
});
