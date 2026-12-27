import test from "node:test";
import assert from "node:assert/strict";
import {normalizeAttendanceIntent} from "../lib/proar-attendance-intent-normalization.ts";
import {localTriage} from "../lib/chatdesk-local.ts";
import {technicalDialoguePlan,technicalAnswerRecord} from "../lib/proar-technical-dialogue.ts";
const now=Date.parse("2026-12-26T21:00:00Z"),at=new Date(now).toISOString(),origin={channel:"principal",instance:"fixture",accountNumber:"5511999990123"};
const event=(id,text)=>({id,direction:"in",at,origin,text});
test("recognizes common informal spellings and prioritizes risk and opt-out",()=>{
 assert.equal(localTriage("Meu ar n ta gelando").sector,"Técnico");
 assert.equal(localTriage("Qto custa a intalacao?").sector,"Comercial");
 assert.equal(localTriage("disjutor tah desarmando").urgent,true);
 assert.equal(localTriage("Saiu fumassa e faizca").urgent,true);
 assert.equal(localTriage("n me mande mais mensagens").optOut,true);
 assert.equal(localTriage("n quero mais receber").optOut,true);
});
test("normalizes only for intent, not unknown abbreviations, reference numbers or model",()=>{
 assert.equal(normalizeAttendanceIntent("qto 2 N-120AC"),"qto 2 n-120ac");
 assert.equal(normalizeAttendanceIntent("Rua N 55"),"rua n 55");
 assert.equal(normalizeAttendanceIntent("Qto custa"),"quanto custa");
 const original="Meu ar n ta gelando";
 const messages=[event("a",original)];const plan=technicalDialoguePlan(messages,"a",now,true);
 assert.equal(plan.key,"tecnico:dialogo:frio:fluxo");assert.equal(messages[0].text,original);
});
test("abbreviated yes/no only answers a verified matching question, not arbitrary location",()=>{
 const incoming=event("a","Meu ar n gela"),question={id:"local:a",direction:"out",actor:"local-assistant",assistantReplyKey:"tecnico:dialogo:frio:fluxo",status:"accepted",at,origin,text:"Ventila normalmente?"},answer=event("b","s");
 const messages=[incoming,question,answer];
 assert.equal(technicalAnswerRecord(messages,answer).text,"s");
 assert.equal(technicalDialoguePlan(messages,"b",now,false).key,"tecnico:dialogo:frio:inicio");
 assert.equal(technicalAnswerRecord([incoming,{...question,assistantReplyKey:"tecnico:dialogo:frio:cidade"},answer],answer),null);
 assert.equal(technicalDialoguePlan([event("risk","disjutor tah desarmando")],"risk",now,true),null);
});
