import test from "node:test";
import assert from "node:assert/strict";
import {createBudgetPdf} from "../lib/proar-budget-pdf.ts";
const quote={companyName:"PolarTech Fixture",companyCnpj:"00.000.000/0000-00",client:"CLIENTE FICTICIO",version:"v2-fixture",reference:"PROPOSTA TESTE",createdAt:"2026-12-26",validUntil:"2027-01-10",total:7000,notes:"Somente dados publicos do orcamento.",items:Array.from({length:70},(_,i)=>({description:"SERVICO FICTICIO "+(i+1),quantity:1,unitValue:100,total:100})),token:"secret-token-should-not-appear",budgetId:"private-id",companyId:"tenant-private"};
test("actual branded A4 PDF pages, no bearer link or tenant IDs",()=>{
 const result=createBudgetPdf(quote,{legalName:"EMPRESA FICTICIA",cnpj:"00.000.000/0000-00",logo:"https://example.invalid/never-fetch"});
 const raw=Buffer.from(result.bytes).toString("latin1");
 assert.match(raw,/^%PDF-/);assert.ok(result.pages>=2);
 assert.match(raw,/EMPRESA FICTICIA/);assert.match(raw,/CLIENTE FICTICIO/);assert.match(raw,/SERVICO FICTICIO 70/);assert.match(raw,/TOTAL/);
 assert.doesNotMatch(raw,/secret-token-should-not-appear|private-id|tenant-private|example.invalid/);
});
test("invalid quote is not silently rendered as a valid commercial proposal",()=>{
 for(const variant of [{total:NaN},{total:0},{items:[]},{items:[{description:"INVALIDO",quantity:1,unitValue:Infinity,total:1}]}])assert.throws(()=>createBudgetPdf({...quote,...variant}),/limite/);
});
