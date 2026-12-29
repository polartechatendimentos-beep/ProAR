import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
const page=readFileSync("app/page.tsx","utf8");
test("generic module navigations isolate active tab, filters and modals by module",()=>{
 assert.match(page,/<GenericModule key=\{current\} name=\{current\}/);
});
test("manual finance titles explicitly choose payable or receivable; no text heuristic",()=>{
 const general=page.indexOf('{!isCatalogRegistration && <label>{requestedModule === "Fornecedores"');
 const kind=page.indexOf('aria-label="Tipo de lançamento"');
 assert.ok(general>=0&&kind>general&&kind-general<1000);
 assert.match(page,/requestedModule === "Financeiro" \? !recordName \|\| !financeTransactionType/);
 assert.match(page,/transactionType:requestedModule==="Financeiro"\?financeTransactionType\|\|undefined:undefined/);
 assert.match(page,/moduleName==="Financeiro"&&data\.transactionType!=="Pagar"&&data\.transactionType!=="Receber"/);
 assert.match(page,/transactionType: moduleName === "Financeiro" \? data\.transactionType : undefined/);
});
test("generic noncatalog document and telephone fields update the saved data",()=>{
 assert.match(page,/<input value=\{doc\} onChange=\{event=>setDoc\(event\.target\.value\)\} placeholder="Código, CPF, CNPJ ou número interno"/);
 assert.match(page,/<input value=\{phone\} onChange=\{event=>setPhone\(event\.target\.value\)\} placeholder="\(00\) 00000-0000"/);
});
