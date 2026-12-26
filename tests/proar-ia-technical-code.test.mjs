import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {catalogCodeLookup,codeQuestion,isTechnicalCodeQuestion} from "../lib/proar-technical-code-lookup.ts";
import {answerTechnicalQuestion} from "../lib/field/technical-knowledge.ts";
test("only an explicitly listed full model can produce a code interpretation",()=>{
 const exact=catalogCodeLookup({brand:"Gree",model:"GULD36ZD1/A-S",code:"E4"});
 assert.equal(exact.status,"matched");assert.equal(exact.kind,"protection");assert.match(exact.answer,/temperatura de descarga elevada/i);assert.ok(exact.references[0].url.startsWith("https://"));
 const carrier=catalogCodeLookup({brand:"Carrier",model:"40KVQOD12",code:"E4"});assert.equal(carrier.status,"matched");assert.match(carrier.answer,/sensor T1/i);
 for(const query of [{brand:"Gree",model:"G-Top",code:"E4"},{brand:"Gree",model:"GULD36ZD1/A-S-X",code:"E4"},{brand:"Gree",model:"GULD36ZD1",code:"E4"},{brand:"LG",model:"LG desconhecido",code:"CH05"},{brand:"Daikin",model:"ABQ-A",code:"E4"}]){
  const r=catalogCodeLookup(query);assert.equal(r.status,"unverified",JSON.stringify(query));assert.doesNotMatch(r.answer,/descarga elevada|pressão baixa|comunicação irregular/);assert.ok(r.references.length);
 }
});
test("incomplete and unmatched codes remain unresolved, not guesses across brands",()=>{
 assert.equal(catalogCodeLookup({brand:"",model:"",code:"E4"}).status,"incomplete");
 assert.equal(catalogCodeLookup({brand:"Gree",model:"",code:"E4"}).status,"incomplete");
 assert.equal(catalogCodeLookup({brand:"Elgin",model:"GULD36ZD1/A-S",code:"E4"}).status,"unverified");
 assert.equal(catalogCodeLookup({brand:"Gree",model:"GULD36ZD1/A-S",code:"ZZ999"}).status,"not_found");
});
test("natural question fills only explicit or uniquely exact model, without claiming family match",()=>{
 assert.deepEqual(codeQuestion("Erro E4 Gree GULD36ZD1/A-S"),{brand:"Gree",model:"GULD36ZD1/A-S",code:"E4"});
 assert.deepEqual(codeQuestion("Erro E4 Gree"),{brand:"Gree",model:"",code:"E4"});
 assert.equal(codeQuestion("Erro E4 Gree GULD36ZD1/A-S-X").model,"");
 assert.equal(codeQuestion("Código E4 Elgin modelo PVFI48C2DA").model,"PVFI48C2DA");
 assert.equal(isTechnicalCodeQuestion("Erro E4 Gree"),true);
 assert.equal(isTechnicalCodeQuestion("Agenda de amanhã"),false);
});
test("existing Acervo helper distinguishes documentary code from confirmed diagnosis",()=>{
 const result=answerTechnicalQuestion({brand:"Gree",model:"GULD36ZD1/A-S",code:"E4",symptoms:"Código no display"});
 assert.match(result.answer,/Proteção acionada/);assert.equal(result.diagnosticStatus,"NOT_CONFIRMED");assert.equal(result.needsTechnicianVerification,true);
 const unknown=answerTechnicalQuestion({brand:"Gree",model:"Outro",code:"E4",symptoms:"Vazamento"});
 assert.match(unknown.answer,/cobertura comprovada/);assert.doesNotMatch(unknown.answer,/nitrogênio/);
});
const source=stripTypeScriptTypes(readFileSync(new URL("../app/api/technical-base/code-lookup/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
test("route validates tenant and authorization before lookup and keeps response private",async()=>{
 const fixture=(access)=>runInNewContext(source+"\n({POST})",{NextResponse:Response,technicalBaseAccess:()=>access,catalogCodeLookup});
 const body={companyId:"a",brand:"Gree",model:"GULD36ZD1/A-S",code:"E4"};
 const request=b=>({text:async()=>JSON.stringify(b)});
 const deny=fixture({ok:false,status:403,error:"Sem acesso"});assert.equal((await deny.POST(request(body))).status,403);
 const ok=fixture({ok:true,companyId:"a",session:{companySlug:"a"}});assert.equal((await ok.POST(request({...body,companyId:"b"}))).status,403);
 const r=await ok.POST(request(body));assert.equal(r.status,200);assert.equal(r.headers.get("Cache-Control"),"private, no-store");assert.equal((await r.json()).status,"matched");
});
