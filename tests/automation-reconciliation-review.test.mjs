import test from "node:test";
import assert from "node:assert/strict";
import {reconciliationReview} from "../lib/automation-reconciliation-review.ts";
const accounts=[{id:"A"},{id:"B"}];
const m={id:"M",accountId:"A",kind:"Baixa",createdAt:"2026-12-10T12:00:00Z",signedValue:100};
const r={id:"R",accountId:"A",movementId:"M",reference:"FIT001",date:"2026-12-11",bankEvidence:{date:"2026-12-11",amount:100}};
const review=(ledger,recs)=>reconciliationReview(accounts,ledger,recs,"A","2026-12-01","2026-12-31",1);
test("distingue evidência compatível, legado e movimento sem conciliação",()=>{
 const data=review([m,{...m,id:"N",signedValue:-20},{...m,id:"P",signedValue:50}],[r,{id:"S",accountId:"A",movementId:"N",reference:"FIT002"}]);
 assert.equal(data.total,3);assert.equal(data.rows.find(x=>x.id==="M").status,"verified_evidence");assert.equal(data.rows.find(x=>x.id==="N").status,"legacy");assert.equal(data.rows.find(x=>x.id==="P").status,"unreconciled");assert.equal(data.summary.find(x=>x.status==="legacy").payCents,2000);assert.equal(data.bankBalanceConfirmed,false);assert.equal(data.persisted,false);
});
test("sinaliza evidência divergente, duplicidade e vínculos entre contas",()=>{
 assert.equal(review([m],[{...r,bankEvidence:{date:"2026-12-11",amount:200}}]).rows[0].status,"review");
 assert.equal(review([m],[r,{...r,id:"S",movementId:"AUSENTE"}]).rows[0].status,"review");
 assert.equal(review([m],[{...r,accountId:"B"}]).rows[0].status,"review");
 assert.equal(review([m,m],[r]).excluded,2);
 assert.throws(()=>reconciliationReview(accounts,[m],[r],"X","2026-12-01","2026-12-31",1));
});
