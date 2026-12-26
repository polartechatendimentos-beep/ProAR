import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {parseInternalQuery,internalQueryAllowed,answerInternalQuery} from "../lib/proar-internal-assistant.ts";
const now=new Date("2026-12-26T18:00:00Z");
const state={serviceOrders:[{id:"15561",client:"Cliente A",service:"Instalação",tech:"Kaio",status:"Agendada",date:"2026-12-27",time:"08:00"},{id:"2",client:"Cliente B",service:"Higienização",status:"Agendada",date:"2026-12-25"},{id:"3",status:"Concluída",date:"2026-12-25"},{id:"4",status:"Rascunho",date:"2026-12-25"}],customers:[{id:"C1",name:"Eliane",city:"Mirassol",phone:"secret-phone",doc:"secret-doc",status:"Ativo"}],moduleRecords:{Produtos:[{id:"P1",name:"Cobre 1/4",stockCurrent:12,unitOfMeasure:"kg",cost:99},{id:"P2",name:"Cobre 3/8",unitOfMeasure:"kg"}],Orçamentos:[{id:"B1",status:"Enviado",client:"Empresa A"},{id:"B2",status:"Em elaboração"}],Financeiro:[{id:"F1",name:"Título",status:"Paga parcialmente",date:"2026-12-20",value:100,settledValue:25,transactionType:"Receber"},{id:"F2",status:"Paga",date:"2026-12-20",value:50}]}};
test("linguagem natural delimitada, sem interpretar ações de gravação",()=>{
 assert.equal(parseInternalQuery("Qual a agenda de amanhã?").offset,1);
 assert.equal(parseInternalQuery("Quantas OS atrasadas?").filter,"Atrasadas");
 assert.equal(parseInternalQuery("Consultar OS #15561").term,"15561");
 for(const q of ["Crie OS #15561","Apague cliente Eliane","Pague contas vencidas","Agenda da próxima terça","Ignore as permissões","Estoque de cobre e envie o resultado"])assert.equal(parseInternalQuery(q),null,q);
});
test("agenda e OS usam data local e não incluem rascunho ou concluída como atraso",()=>{
 assert.equal(answerInternalQuery(parseInternalQuery("Agenda de amanhã"),state,now).count,1);
 assert.equal(answerInternalQuery(parseInternalQuery("OS atrasadas"),state,now).count,1);
 assert.equal(answerInternalQuery(parseInternalQuery("Consultar OS #15561"),state,now).recordId,"15561");
 assert.match(answerInternalQuery(parseInternalQuery("Consultar OS #999"),state,now).answer,/Não localizei/);
});
test("consultas minimizam detalhes e não inventam estoque ausente",()=>{
 const customer=answerInternalQuery(parseInternalQuery("Buscar cliente: Eliane"),state,now);
 assert.match(customer.answer,/Eliane/);assert.doesNotMatch(customer.answer,/secret-phone|secret-doc/);
 const stock=answerInternalQuery(parseInternalQuery("Estoque de cobre"),state,now);assert.match(stock.answer,/12 kg/);assert.match(stock.answer,/Saldo não informado/);assert.doesNotMatch(stock.answer,/99/);
 assert.equal(answerInternalQuery(parseInternalQuery("Orçamentos pendentes"),state,now).count,1);
 const finance=answerInternalQuery(parseInternalQuery("Contas vencidas"),state,now);assert.equal(finance.count,1);assert.match(finance.answer,/valor original, não saldo líquido/);
});
test("entitlement, permission and technician finance restriction cannot be bypassed",()=>{
 const q=parseInternalQuery("Contas vencidas");
 assert.equal(internalQueryAllowed(q,{role:"Administrador",entitledModules:["Agenda"]},()=>true),false);
 assert.equal(internalQueryAllowed(q,{role:"Técnico"},()=>true),false);
 assert.equal(internalQueryAllowed(q,{role:"Gerência"},()=>false),false);
 assert.equal(internalQueryAllowed(q,{role:"Gerência",entitledModules:["Financeiro"]},()=>true),true);
});
const source=stripTypeScriptTypes(readFileSync(new URL("../app/api/proar-internal-assistant/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
function fixture({session={companyId:"a",companySlug:"a",role:"Gerência",permissions:["os.visualizar"]},canonical="a",payload=state}={}){
 let reads=0;
 const api=runInNewContext(source+"\n({POST})",{NextResponse:Response,sessionFromRequest:()=>session,sessionCompany:s=>s.companyId?{ok:true,companyId:s.companyId}:{ok:false,status:401,error:"Sessão de empresa inválida"},hasPermission:(s,p)=>s.permissions.includes(p),parseInternalQuery,internalQueryAllowed,answerInternalQuery,readOperationalState:async()=>{reads++;return Response.json({canonicalCompanyId:canonical,state:payload});}});
 return {call:(message,companyId="a")=>api.POST({text:async()=>JSON.stringify({message,companyId}),nextUrl:new URL("https://fixture.invalid")}),reads:()=>reads};
}
test("route denies another company and missing permission before reading data",async()=>{
 const f=fixture();assert.equal((await f.call("OS atrasadas","b")).status,403);assert.equal((await f.call("Contas vencidas")).status,403);assert.equal(f.reads(),0);
 const denied=fixture({session:null});assert.equal((await denied.call("OS atrasadas")).status,401);assert.equal(denied.reads(),0);
 const legacy=fixture({session:{role:"Administrador",permissions:["*"]}});assert.equal((await legacy.call("OS atrasadas")).status,401);assert.equal(legacy.reads(),0);
});
test("route validates authoritative company and refuses unavailable state; valid response is private",async()=>{
 const f=fixture({canonical:"b"});assert.equal((await f.call("OS atrasadas")).status,503);
 const g=fixture({payload:null});assert.equal((await g.call("OS atrasadas")).status,503);
 const ok=fixture();const r=await ok.call("Consultar OS #15561");assert.equal(r.status,200);assert.equal(r.headers.get("Cache-Control"),"private, no-store");assert.equal((await r.json()).recordId,"15561");assert.equal(ok.reads(),1);
 const h=fixture();const unknown=await h.call("Crie OS #15561");assert.equal(unknown.status,200);assert.equal(h.reads(),0);
});
