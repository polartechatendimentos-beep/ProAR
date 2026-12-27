import test from "node:test";
import assert from "node:assert/strict";
import {complaintIntent} from "../lib/proar-attendance-complaint.ts";
import {localTriage,pilotReplyPlan,reviewChatRouting,chatQueuePriority} from "../lib/chatdesk-local.ts";
const now=Date.parse("2026-12-27T15:00:00Z"),at=new Date(now).toISOString(),origin={channel:"principal",instance:"fixture",accountNumber:"551721222806"};
const fixture=text=>({companyId:"fixture",phone:"5517999990000",name:"Teste",sector:"Geral",stage:"Novo contato",assignee:"",revision:1,botPaused:false,optOut:false,messages:[{id:"msg",direction:"in",text,at,origin}],requests:[],updatedAt:at});
test("complaint has human priority without false electrical danger or robotic sales reply",()=>{
 for(const text of ["Quero registrar uma reclamação","Paguei e não resolveu","Ninguém me responde","O serviço não resolveu, quanto custa?"]){
  assert.equal(complaintIntent(text),true);
  const c=fixture(text),p=pilotReplyPlan(c.messages,"msg",new Date(now-1000).toISOString(),now);
  assert.equal(p.key,"complaint");assert.equal(p.handoff,true);assert.equal(localTriage(text).urgent,false);assert.equal(reviewChatRouting(c).kind,"complaint");assert.equal(chatQueuePriority(c,now).band,1);
 }
 for(const text of ["Não tenho reclamações","Sem reclamações","Meu ar não gela","Qual valor?"])assert.equal(complaintIntent(text),false);
 const risk=fixture("Quero reclamar, está saindo fumaça");assert.equal(pilotReplyPlan(risk.messages,"msg",new Date(now-1000).toISOString(),now).key,"urgent");
});
