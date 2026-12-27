import test from "node:test";
import assert from "node:assert/strict";
import {codeQuestion,naturalTechnicalLookup,technicalLedPattern,catalogCodeLookup} from "../lib/proar-technical-code-lookup.ts";
import {technicalDialoguePlan} from "../lib/proar-technical-dialogue.ts";
const origin={channel:"principal",instance:"fixture",accountNumber:"5511999990140"},now=Date.parse("2026-12-26T22:00:00Z"),at=new Date(now).toISOString();
test("natural-language query recognizes a literal brand, code and exact model without requiring menu",()=>{
 const query=codeQuestion("Gree E4 modelo GULD36ZD1/A-S");
 assert.deepEqual(query,{brand:"Gree",code:"E4",model:"GULD36ZD1/A-S"});
 assert.equal(naturalTechnicalLookup("Gree E4 modelo GULD36ZD1/A-S").status,"matched");
 assert.equal(naturalTechnicalLookup("Gree E4").status,"incomplete");
 assert.equal(naturalTechnicalLookup("Gree E4 modelo GULD36ZD1/A-S-OUTRO").status,"unverified");
 assert.notEqual(naturalTechnicalLookup("Gree E4 E6 modelo GULD36ZD1/A-S").status,"matched");
});
test("TCL count corresponds only to exact models in the cited manual; preserve INV suffix",()=>{
 const q="TCL modelo TAC-12CSA INV piscando 2 vezes";
 assert.deepEqual(codeQuestion(q),{brand:"TCL",code:"PISCA 2X",model:"TAC-12CSA INV"});
 const result=naturalTechnicalLookup(q);assert.equal(result.status,"matched");assert.match(result.references[0].url,/#page=31/);assert.match(result.answer,/sensor/i);
 assert.equal(naturalTechnicalLookup("TCL modelo TAC-12CSA INV-A piscando 2 vezes").status,"unverified");
 assert.equal(naturalTechnicalLookup("TCL modelo TAC-12CSA piscando 4 vezes").status,"not_found");
 assert.equal(catalogCodeLookup({brand:"TCL",model:"TAC-12CHSA INV",code:"PISCA 6X"}).status,"matched");
});
test("multiple or named LEDs demand specific pattern, no inferred code; common power wording is not LED error",()=>{
 assert.equal(technicalLedPattern("acabou a luz"),null);
 assert.equal(naturalTechnicalLookup("acabou a luz"),null);
 for(const query of ["TCL modelo TAC-12CSA INV timer pisca 2 vezes","TCL modelo TAC-12CSA INV pisca 2 vezes e pisca 6 vezes","Gree LED verde piscando 4 vezes"]){
  assert.equal(technicalLedPattern(query).kind,"complex");assert.equal(naturalTechnicalLookup(query).status,"incomplete");
 }
 const signal={id:"led",direction:"in",origin,at,text:"TCL modelo TAC-12CSA INV timer pisca 2 vezes"};
 const question=technicalDialoguePlan([signal],"led",now,false);assert.equal(question.key,"tecnico:dialogo:erro:codigo");assert.match(question.reply,/luz|modelo/);
 const prior={id:"local:led",direction:"out",origin,at,actor:"local-assistant",status:"accepted",assistantReplyKey:question.key,text:question.reply},again={...signal,id:"again"};
 assert.equal(technicalDialoguePlan([signal,prior,again],"again",now,true).handoff,true);
});
