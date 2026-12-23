import test from "node:test";
import assert from "node:assert/strict";
import {customerIdentityReview} from "../lib/chatdesk-customer-identity.ts";

test("candidatos por CPF/CNPJ válido, e-mail e telefones alternativos não retornam valores privados",()=>{
 const rows=[
  {id:"A",name:"Primeiro",doc:"529.982.247-25",whatsapp:"(17) 99100-0012",email:" CAIXA@example.test "},
  {id:"B",name:"Segundo",cpf:"52998224725",mobile:"+55 17 99100-0012",email:"caixa@example.test"},
  {id:"C",name:"Terceiro",cpf:"00000000000"}, {id:"D",name:"Quarto",cpf:"00000000000"}
 ];
 const report=customerIdentityReview(rows);
 assert.deepEqual(report.bySignal,{documento:1,email:1,telefone:1});
 assert.equal(report.affected,2);
 assert.deepEqual(report.sample[0].customers,[{id:"A",name:"Primeiro"},{id:"B",name:"Segundo"}]);
 assert.doesNotMatch(JSON.stringify(report),/529|99100|example/);
});

test("campos repetidos no próprio cadastro não são duplicidades e IDs repetidos são separados",()=>{
 const v=customerIdentityReview([{id:"A",phone:"17991000012",whatsapp:"5517991000012"},{id:"B",name:"Outro"},{id:"B",phone:"17991000012"}]);
 assert.equal(v.affected,0);
 assert.equal(v.repeatedIds,1);
 assert.deepEqual(v.sample,[]);
});

test("a amostra é limitada sem perder a contagem de grupos ou cadastros",()=>{
 const rows=Array.from({length:100},(_,i)=>({id:"a"+i,email:`grupo${Math.floor(i/2)}@example.test`}));
 const v=customerIdentityReview(rows);
 assert.equal(v.sample.length,20);
 assert.equal(v.bySignal.email,50);
 assert.equal(v.affected,100);
});

test("rota valida perfil e empresa e não aciona integração, fila ou gravação",async()=>{
 const [{readFile},{stripTypeScriptTypes},{runInNewContext},{CrmError}]=await Promise.all([
  import("node:fs/promises"),import("node:module"),import("node:vm"),import("../lib/chatdesk-crm.ts")
 ]);
 const source=stripTypeScriptTypes(await readFile(new URL("../app/api/atendimento/crm/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let admin=false, canSee=true, company="empresa-qa", reads=0;
 const dependencies={
  NextResponse:{json:Response.json},CrmError,customerIdentityReview,process:{env:{}},
  chatAccess:()=>({companyId:"empresa-qa",actor:{admin},session:{companySlug:"empresa-qa"}}),
  hasPermission:(_,permission)=>canSee&&permission==="clientes.visualizar",
  getState:async()=>{
   reads++;
   return Response.json({canonicalCompanyId:company,state:{_revision:1,customers:[{id:"A",email:"teste@example.test"},{id:"B",email:"teste@example.test"}],serviceOrders:[],moduleRecords:{}}});
  },
 };
 const get=runInNewContext(source+"\nGET",dependencies);
 const request={nextUrl:new URL("https://example.test/api/atendimento/crm?report=identity")};
 assert.equal((await get(request)).status,403);
 assert.equal(reads,0);
 admin=true;canSee=false;
 assert.equal((await get(request)).status,403);
 assert.equal(reads,0);
 canSee=true;company="outra";
 assert.equal((await get(request)).status,403);
 company="empresa-qa";
 const response=await get(request);
 assert.equal(response.status,200);
 assert.equal(response.headers.get("cache-control"),"private, no-store");
 const body=await response.json();
 assert.equal(body.companyId,company);
 assert.equal(body.report.affected,2);
 assert.doesNotMatch(JSON.stringify(body),/example/);
});
