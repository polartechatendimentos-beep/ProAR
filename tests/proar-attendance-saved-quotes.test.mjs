import test from "node:test";
import assert from "node:assert/strict";
import {savedQuoteContext,quoteContextDraft} from "../lib/proar-attendance-saved-quotes.ts";
const now=new Date("2026-12-27T02:00:00Z"),phone="5517999990142";
const customer={id:"c1",name:"CLIENTE",phone,status:"Ativo"},other={id:"c2",name:"CLIENTE",phone:"5517999990143",status:"Ativo"};
const budget={id:"ORC-1",customerId:"c1",client:"CLIENTE",status:"Enviado",value:100,endDate:"2027-01-01",unit:"Unidade A",token:"do-not-share",notes:"do-not-share"};
const state=(rows=[budget])=>({customers:[customer,other],serviceOrders:[],moduleRecords:{"Orçamentos":rows}});
test("saved quote lookup uses explicit customer ID and never projects public token or internal notes",()=>{
 const result=savedQuoteContext(state([budget,{...budget,id:"ORC-2",customerId:"c2"},{id:"OLD",client:"CLIENTE",status:"Enviado",value:900}]),phone,now);
 assert.equal(result.status,"found");assert.equal(result.count,1);assert.deepEqual(result.rows.map(b=>b.id),["ORC-1"]);assert.equal(result.rows[0].totalCents,10000);assert.doesNotMatch(JSON.stringify(result),/do-not-share/);assert.match(result.notice,/registros antigos/);
});
test("ambiguous phone and duplicate budget IDs block the result",()=>{
 assert.equal(savedQuoteContext({...state(),customers:[customer,{...other,phone}]},phone,now).status,"unresolved");
 assert.equal(savedQuoteContext(state([budget,{...budget,customerId:"c2"}]),phone,now).status,"needs_review");
 assert.equal(savedQuoteContext({...state(),moduleRecords:{}},phone,now).status,"needs_review");
});
test("status draft requires exact identity, current result, and no internal draft or price",()=>{
 const result=savedQuoteContext(state([budget,{...budget,id:"ORC-D",status:"Em elaboração"}]),phone,now);
 assert.equal(quoteContextDraft(result,"ORC-1",false,now.getTime()),null);
 assert.equal(quoteContextDraft(result,"ORC-1",true,now.getTime()+300001),null);
 assert.equal(quoteContextDraft(result,"ORC-D",true,now.getTime()),null);
 assert.equal(quoteContextDraft(result,"ORC-2",true,now.getTime()),null);
 assert.match(quoteContextDraft(result,"ORC-1",true,now.getTime()),/ORC-1.*Enviado/);
 assert.doesNotMatch(quoteContextDraft(result,"ORC-1",true,now.getTime()),/100|Unidade A|do-not-share/);
});
