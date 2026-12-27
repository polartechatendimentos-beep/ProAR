import test from "node:test";
import assert from "node:assert/strict";
import {prepareOperationalState} from "../lib/operational-ledger.ts";
import {planOrderNote,persistedOrderNote} from "../lib/proar-attendance-order-note.ts";
const now=new Date("2026-12-27T15:00:00Z"),phone="5517999992222",account="5517999991111",eventId="synthetic-in",text="A água começou a pingar de novo.";
const fixture=()=>({state:{customers:[{id:"C1",phone,name:"Teste",status:"Ativo"}],serviceOrders:[{id:"OS-1",customerId:"C1",status:"Em atendimento",tech:"Teste",total:180,date:"2026-12-27",timeline:[]}],moduleRecords:{}},chat:{companyId:"tenant-fake",phone,revision:1,name:"Teste",sector:"Técnico",stage:"Novo contato",assignee:"",botPaused:false,optOut:false,requests:[],updatedAt:now.toISOString(),messages:[{id:eventId,direction:"in",text,at:now.toISOString(),origin:{accountNumber:account,channel:"principal",instance:"fake"}}]}});
test("verified report appends one internal event; status, schedule and total unchanged; repeated event idempotent",()=>{
 const {state,chat}=fixture(),p=planOrderNote(state,chat,account,"principal",eventId,"OS-1",text,now);
 assert.equal(p.next.serviceOrders[0].status,"Em atendimento");assert.equal(p.next.serviceOrders[0].total,180);assert.equal(state.serviceOrders[0].timeline.length,0);
 assert.equal(persistedOrderNote(p.next.serviceOrders,"OS-1",p.id,p.note),true);
 assert.equal(planOrderNote(p.next,chat,account,"principal",eventId,"OS-1",text,now).replay,true);
 const actor={username:"test",displayName:"Teste",can:()=>true},base=prepareOperationalState(state,state,actor,now.toISOString());
 const planned=planOrderNote(base,chat,account,"principal",eventId,"OS-1",text,now);
 const validated=prepareOperationalState(base,planned.next,actor,now.toISOString());
 assert.equal(persistedOrderNote(validated.serviceOrders,"OS-1",planned.id,planned.note),true);
});
test("report refuses unrelated OS, altered/hidden message and confidential text",()=>{
 for(const change of ["account","customer","edited","secret","closed","stale","linked"]){
  const {state,chat}=fixture();let input=text;
  if(change==="account")chat.messages[0].origin.accountNumber="5517999993333";
  if(change==="customer")state.serviceOrders[0].customerId="C2";
  if(change==="edited")chat.messages[0].editedAt=now.toISOString();
  if(change==="secret"){input="Minha senha é teste";chat.messages[0].text=input;}
  if(change==="closed")state.serviceOrders[0].status="Concluída";
  if(change==="stale")chat.messages[0].at="2026-12-25T15:00:00Z";
  if(change==="linked")chat.orderId="OS-2";
  assert.throws(()=>planOrderNote(state,chat,account,"principal",eventId,"OS-1",input,now));
 }
});
