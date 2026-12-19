import test from "node:test";
import assert from "node:assert/strict";
import {commercialReview} from "../lib/commercial-review.ts";
import {installationsWithConfirmedCompletion} from "../lib/commercial-opportunities.ts";

const today="2026-12-18",old="2026-11-01T15:00:00Z",id="CLI";
const customers=[{id,status:"Ativo",name:"Nome não exibido"}];
const install={id:"OS-1",customerId:id,status:"Concluída",service:"Instalação split",checkOutAt:old,client:"Nome não exibido"};
const o=(extra)=>({...install,...extra});
const suggestions=(orders,plans=[],people=customers)=>installationsWithConfirmedCompletion(orders,plans,today,people);

test("venda cruzada: conclusão vinculada e data real de execução são necessárias",()=>{
 assert.equal(suggestions([install]).length,1);
 for(const invalid of [{customerId:undefined},{checkOutAt:undefined,date:"2026-11-01"},{service:"Desinstalação"},{status:"Agendada"},{checkOutAt:"2026-09-31T12:00:00Z"}]){
  assert.equal(suggestions([o(invalid)]).length,0);
 }
 assert.equal(suggestions([install,install]).length,0);
 assert.equal(suggestions([install],[],[...customers,...customers]).length,0);
});
test("venda cruzada: PMOC, atendimento posterior ou pendente bloqueiam recomendação",()=>{
 assert.equal(suggestions([install],[{id:"p",customerId:id,status:"Ativo"}]).length,0);
 assert.equal(suggestions([install,o({id:"OS-2",service:"Limpeza",checkOutAt:"2026-11-10T12:00:00Z"})]).length,0);
 assert.equal(suggestions([install,o({id:"OS-2",service:"Limpeza",status:"Agendada",checkOutAt:""})]).length,0);
 assert.equal(suggestions([install,o({id:"OS-2",service:"Limpeza",checkOutAt:"2026-10-28T12:00:00Z"})]).length,1);
});
test("revisão comercial usa dados mínimos e não vaza detalhes, contatos nem os desfechos brutos",()=>{
 const quotes=[{id:"ORC",customerId:id,status:"Enviado",value:100,endDate:"2026-12-31",date:"2026-12-10",observations:"sigilo"}];
 const result=commercialReview({orders:[install],customers,quotes},today,"0",false);
 assert.equal(result.planning.rate,0);
 assert.equal(result.recommendations.length,0);
 assert.equal(result.canUseFiscal,false);
 assert.equal(result.priorities[0].id,"ORC");
 assert.doesNotMatch(JSON.stringify(result),/sigilo|Nome não exibido|outcomes/);
 const fallback=commercialReview({},today,"101",true);
 assert.equal(fallback.invalidRate,true);
 assert.equal(fallback.planning.scenario,null);
});

import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";

const route=stripTypeScriptTypes(await readFile(new URL("../app/api/automation/commercial-review/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
function api(session,source,permission=()=>true,companyOk=true){
 const queries=[];
 const get=runInNewContext(route+"\nGET",{
  NextResponse:{json:(body,options)=>({body,...options})},
  sessionFromRequest:()=>session,
  primaryAutomationCompany:()=>"authorized",
  hasPermission:(_session,name)=>permission(name),
  validateCompanyAccess:async()=>({ok:companyOk}),
  automationSql:()=>({query:async(sql,params)=>{queries.push({sql,params:Array.from(params)});return source?[source]:[];}}),
  agendaToday:()=>today, commercialReview, process:{env:{}},
 });
 return {get:(search="")=>get({nextUrl:new URL("https://app.test/route"+search)}),queries};
}
test("API: outro tenant, perfil e empresa sem autorização são bloqueados antes da consulta",async()=>{
 for(const client of [api(null,{}),api({role:"Administrador",companyId:"other"},{}),api({role:"Comercial",companyId:"authorized"},{}),api({role:"Administrador",companyId:"authorized"},{},()=>false),api({role:"Administrador",companyId:"authorized"},{},()=>true,false)]){
  assert.equal((await client.get("?companyId=authorized")).status,403);
  assert.equal(client.queries.length,0);
 }
});
test("API: consulta só a base canônica e não usa tenant da URL; sem acesso fiscal não mostra a previsão",async()=>{
 const session={role:"Administrador",companyId:"authorized"};
 const client=api(session,{quotes:[]},name=>name!=="fiscal.consultar");
 const result=await client.get("?companyId=other&monthRate=50");
 assert.equal(result.status,200);
 assert.equal(result.headers["Cache-Control"],"private, no-store");
 assert.equal(result.body.planning.rate,50);
 assert.equal(result.body.canUseFiscal,false);
 assert.equal(client.queries.length,1);
 assert.match(client.queries[0].sql,/WHERE id=\$1 AND payload->>'_companyId'=\$1/);
 assert.deepEqual(client.queries[0].params,["authorized"]);
 assert.equal((await api(session,null).get()).status,503);
});
