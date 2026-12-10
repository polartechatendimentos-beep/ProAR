import test from "node:test";
import assert from "node:assert/strict";
import {webmailResponseTemplates,webmailSalesContext} from "../lib/webmail-sales.ts";
test("context requires one exact sender and contains only the linked customer's permitted orders",()=>{
 const customer={id:"C-1",name:"Cliente teste",email:"compras@example.com",phone:"não deve aparecer"};
 const other={...customer,id:"C-2",name:"Outro"};
 const orders=[{id:"OS-1",customerId:"C-1",status:"Aberta",date:"2026-12-07",address:"não deve aparecer"},
 {id:"OS-2",customerId:"C-2",status:"Concluída",date:"2026-12-08"}];
 assert.deepEqual(webmailSalesContext(" COMPRAS@example.com ",[customer],orders),{kind:"matched",customer:{id:"C-1",name:"Cliente teste"},orders:[{id:"OS-1",status:"Aberta"}]});
 assert.deepEqual(webmailSalesContext("compras@example.com",[customer,other],orders),{kind:"ambiguous"});
 assert.deepEqual(webmailSalesContext("compras@example.com.evil",[customer],orders),{kind:"none"});
 assert.deepEqual(webmailSalesContext("compras@example.com",[customer],[]).orders,[]);
});
test("templates are distinct reviewable drafts with no price or booking promises",()=>{
 assert.equal(new Set(webmailResponseTemplates.map(template=>template.id)).size,4);
 assert.ok(webmailResponseTemplates.every(template=>template.text.length<300&&!/R\$|agendad[oa]|enviei|confirmado/.test(template.text)));
});
