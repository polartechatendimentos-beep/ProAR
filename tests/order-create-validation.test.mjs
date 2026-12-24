import test from "node:test";
import assert from "node:assert/strict";
import {orderCreationIssue} from "../lib/order-create-validation.ts";
test("new scheduled order needs client and date but not technician, equipment or catalog items",()=>{
 assert.equal(orderCreationIssue({client:"Cliente",date:"2026-10-28",draft:false}),null);
});
test("missing creation fields return actionable errors instead of a silent disabled button",()=>{
 assert.match(orderCreationIssue({client:"",date:"",draft:false}),/Selecione o cliente/);
 assert.match(orderCreationIssue({client:"Cliente",date:"",draft:false}),/data do atendimento/);
});
test("draft may omit schedule but cannot bypass a blocked customer",()=>{
 assert.equal(orderCreationIssue({client:"Cliente",date:"",draft:true}),null);
 for(const draft of [true,false])assert.match(orderCreationIssue({client:"Cliente",date:"2026-10-28",financialStatus:"Bloqueado",draft}),/bloqueado financeiramente/);
});

test("creation problems identify the missing field without removing draft support",async()=>{
 const {orderCreationProblem,orderScheduleProblem,shortOrderSchedule}=await import("../lib/order-create-validation.ts");
 assert.equal(orderCreationProblem({client:"",date:"",draft:false})?.field,"customer");
 assert.equal(orderCreationProblem({client:"Cliente",date:"",draft:false})?.field,"date");
 assert.equal(orderCreationProblem({client:"Cliente",date:"",draft:true}),null);
 const schedule={time:"08:00",tech:"Técnico",description:"",catalogCount:0};
 assert.equal(orderScheduleProblem({...schedule,time:""})?.field,"time");
 assert.equal(orderScheduleProblem({...schedule,tech:""})?.field,"technician");
 assert.equal(orderScheduleProblem(schedule)?.field,"service");
 assert.equal(orderScheduleProblem({...schedule,catalogCount:1}),null);
 assert.equal(orderScheduleProblem({...schedule,description:"Higienização"}),null);
 assert.equal(shortOrderSchedule("2026-11-30","08:00"),"30/11 às 08:00");
 assert.equal(shortOrderSchedule("2026-11-30",""),"");
});

test("OS agendada exige telefone com DDD do cliente; rascunho não",async()=>{
 const {orderContactProblem,hasReachablePhone}=await import("../lib/order-create-validation.ts");
 assert.equal(orderContactProblem({phone:"",whatsapp:"",draft:false})?.field,"contact");
 assert.equal(orderContactProblem({phone:"",whatsapp:"",draft:true}),null);
 assert.equal(orderContactProblem({phone:"(17) 99123-4567",draft:false}),null);
 assert.equal(orderContactProblem({whatsapp:"5517991234567",draft:false}),null);
 assert.equal(hasReachablePhone("1234"),false);
 assert.equal(hasReachablePhone("1733334444"),true);
});

 test("manual OS can be scheduled without a phone and never enables outbound messages",async()=>{
 const {orderContactPlan}=await import("../lib/order-create-validation.ts");
 const options={updates:true,reminder:true,statusUpdates:true,nps:true};
 for(const fields of [{},{phone:"1234"},{phone:"",whatsapp:""}])assert.deepEqual(orderContactPlan({...options,...fields}),{phone:"",available:false,whatsappUpdatesEnabled:false,whatsappAppointmentReminderEnabled:false,whatsappStatusUpdatesEnabled:false,npsEnabled:false});
 assert.deepEqual(orderContactPlan({...options,phone:"1234",whatsapp:"(17) 99123-4567"}),{phone:"(17) 99123-4567",available:true,whatsappUpdatesEnabled:true,whatsappAppointmentReminderEnabled:true,whatsappStatusUpdatesEnabled:true,npsEnabled:true});
 const off=orderContactPlan({...options,phone:"1733334444",updates:false,nps:false});
 assert.equal(off.whatsappUpdatesEnabled,false);assert.equal(off.whatsappAppointmentReminderEnabled,false);assert.equal(off.whatsappStatusUpdatesEnabled,false);assert.equal(off.npsEnabled,false);
 });

 test("desktop allows explicit manual confirmation but retains schedule and customer validation",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync(new URL("../app/page.tsx",import.meta.url),"utf8");
 const start=source.indexOf("const saveNewOrder = async");
 const end=source.indexOf("const [quickSectorBusy",start);
 const save=source.slice(start,end);
 assert.match(save,/orderCreationProblem\(/);assert.match(save,/orderScheduleProblem\(/);assert.match(save,/if\(!confirmed\)\{setReviewStatus\(status\);return;\}/);
 assert.match(save,/phone: orderContact\.phone/);assert.match(save,/whatsappUpdatesEnabled:orderContact\.whatsappUpdatesEnabled/);assert.match(save,/npsEnabled:orderContact\.npsEnabled/);
 assert.match(source,/Agendar sem telefone/);assert.match(source,/Agendamento sem telefone/);assert.match(source,/Cadastrar telefone/);
 });

 test("draft button submits directly and review is outside the clipped modal",async()=>{
 const {readFileSync}=await import("node:fs");const source=readFileSync(new URL("../app/page.tsx",import.meta.url),"utf8");
 assert.match(source,/saveNewOrder\("Rascunho",true\)/);
 assert.match(source,/<\/footer>\s*<\/section>\s*\{reviewStatus&&<div className="os-review-overlay"/);
 assert.match(source,/Feche ou salve o cadastro do cliente antes de salvar a OS/);
 });
