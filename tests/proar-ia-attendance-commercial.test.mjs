import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {commercialSeed,contextualCatalog,commercialDraft} from "../lib/proar-attendance-commercial.ts";
import {verifiedContextEvent} from "../lib/proar-attendance-system-context.ts";
import {canReadChat} from "../lib/chatdesk-local.ts";
import {BUDGET_PRICE_TABLES} from "../lib/pdv-price-tables.ts";
const state={customers:[],serviceOrders:[],moduleRecords:{Serviços:[{id:"S1",name:"HIGIENIZAÇÃO DE AR CONDICIONADO 12.000 BTUS",value:180,status:"Ativo",tablePrices:{Empresas:160},cost:70},{id:"S2",name:"INSTALAÇÃO 12.000 BTUs",value:600,status:"Ativo"},{id:"S3",name:"DESINSTALAÇÃO 12.000 BTUs",value:150,status:"Ativo"}],Produtos:[{id:"P1",name:"TUBO DE COBRE 1/4",value:100,stockCurrent:2,unitOfMeasure:"m",status:"Ativo"},{id:"P2",name:"COBRE",status:"Ativo"},{id:"P3",name:"COBRE",value:60,status:"Inativo"}]}};
test("extracts the requested service and explicit capacity/quantity without guessing price",()=>{
 assert.deepEqual(commercialSeed("Qual o valor de 2x higienização de ar condicionado 12.000 BTUs?"),{relevant:true,query:"higienizacao 12000",quantity:"2"});
 assert.equal(commercialSeed("Preço da desinstalação").query,"desinstalacao");
 assert.equal(commercialSeed("Preço instalação e higienização").query,"");
 assert.equal(commercialSeed("Obrigado").relevant,false);
});
test("matches complete tokens, no wrong service; raises no unregistered price, stock and cost remain separate",()=>{
 const h=contextualCatalog(state,"higienizacao 12000",2,"Empresas",["Serviços"],false);
 assert.equal(h.length,1);assert.equal(h[0].total,320);assert.equal(h[0].priceRule,"Tabela Empresas");assert.equal(h[0].stock,null);assert.doesNotMatch(JSON.stringify(h),/"cost"/);
 const i=contextualCatalog(state,"instalacao 12000",1,"Padrão",["Serviços"],false);assert.equal(i.length,1);assert.equal(i[0].id,"S2");
 const p=contextualCatalog(state,"cobre",3,"Padrão",["Produtos"],true);assert.equal(p.length,2);assert.equal(p.find(x=>x.id==="P2").unitPrice,null);assert.equal(commercialDraft(p.find(x=>x.id==="P1"),true),null);
 assert.equal(contextualCatalog(state,"cobre",1,"Padrão",["Serviços"],true).length,0);
 assert.equal(contextualCatalog(state,"cobre",1,"Padrão",["Produtos"],false).find(x=>x.id==="P1").stock,null);
 assert.equal(commercialDraft(h[0],false),null);assert.match(commercialDraft(h[0],true),/320,00.*Nenhum serviço ou produto reservado/);
});
const source=stripTypeScriptTypes(readFileSync(new URL("../app/api/atendimento/ia-catalog/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
const company="a",phone="5517999990000",account="551721222806",eventId="event";
const chat={companyId:company,phone,sector:"Comercial",stage:"Em atendimento",optOut:false,messages:[{id:eventId,direction:"in",text:"Quanto custa higienização 12.000 BTUs?",origin:{channel:"principal",instance:"a",accountNumber:account}}]};
function fixture({role="Gerência",allowed=true,canonical=company,actor={admin:true,sectors:[]}}={}){
 let reads=0;const api=runInNewContext(source+"\n({GET})",{NextResponse:Response,chatAccess:()=>({companyId:company,actor,session:{role,permissions:[]}}),canReadChat,hasPermission:()=>allowed,readChat:async()=>chat,verifiedContextEvent,contextualCatalog,commercialSeed,BUDGET_PRICE_TABLES,getState:async()=>{reads++;return Response.json({canonicalCompanyId:canonical,state});}});
 return {get:overrides=>api.GET({nextUrl:new URL("https://fixture.invalid/?"+new URLSearchParams({companyId:company,phone,channel:"principal",accountNumber:account,eventId,...overrides}))}),reads:()=>reads};
}
test("commercial route checks role, tenant, sector and inbound before ERP query",async()=>{
 const no=fixture({role:"Técnico"});assert.equal((await no.get({})).status,403);assert.equal(no.reads(),0);
 const f=fixture();assert.equal((await f.get({companyId:"b"})).status,403);assert.equal((await f.get({eventId:"other"})).status,409);assert.equal(f.reads(),0);
 const g=fixture({actor:{admin:false,sectors:["Técnico"]}});assert.equal((await g.get({})).status,404);assert.equal(g.reads(),0);
 const r=await f.get({table:"Empresas",quantity:"2"});assert.equal(r.status,200);assert.equal(r.headers.get("Cache-Control"),"private, no-store");assert.equal((await r.json()).rows[0].total,320);
});
