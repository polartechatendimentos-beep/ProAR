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
