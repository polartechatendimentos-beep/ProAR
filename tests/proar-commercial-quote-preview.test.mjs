import test from "node:test";
import assert from "node:assert/strict";
import {prepareCommercialQuote,commercialQuoteDraft,validateQuoteSelection} from "../lib/proar-commercial-quote-preview.ts";
const state={customers:[],serviceOrders:[],moduleRecords:{Produtos:[{id:"P1",name:"Cobre",status:"Ativo",unitOfMeasure:"m",value:12.35,stockCurrent:2.5,tablePrices:{Empresas:11.99},cost:2}],Serviços:[{id:"S1",name:"Instalação",status:"Ativo",value:650.01,tablePrices:{Empresas:600.01}}]}};
const allowed=["Produtos","Serviços"],items=[{id:"P1",quantity:1.5},{id:"S1",quantity:2}];
test("multi-item preview rounds each line to cents and applies the precise named table",()=>{
 const copy=structuredClone(state),result=prepareCommercialQuote(state,items,"Padrão",allowed,true);
 assert.equal(result.lines[0].totalCents,1853);assert.equal(result.lines[1].totalCents,130002);assert.equal(result.totalCents,131855);assert.equal(result.reviewRequired,false);
 const special=prepareCommercialQuote(state,items,"Empresas",allowed,true);assert.equal(special.lines[0].unitCents,1199);assert.equal(special.totalCents,121801);assert.equal(special.lines[1].priceRule,"Tabela Empresas");
 assert.match(commercialQuoteDraft(result,true),/R\$.*1\.318,55/);assert.equal(commercialQuoteDraft(result,false),null);assert.deepEqual(state,copy);assert.doesNotMatch(JSON.stringify(result),/"cost"/);
});
test("no available inventory claim or outbound draft for insufficient/unconfirmed stock",()=>{
 for(const [input,perm] of [[[{id:"P1",quantity:3}],true],[items,false]]){
  const q=prepareCommercialQuote(state,input,"Padrão",allowed,perm);assert.equal(q.reviewRequired,true);assert.equal(commercialQuoteDraft(q,true),null);
 }
 assert.equal(prepareCommercialQuote({...state,moduleRecords:{...state.moduleRecords,Produtos:[{...state.moduleRecords.Produtos[0],stockCurrent:undefined}]}},items,"Padrão",allowed,true).lines[0].stockCheck,"unconfirmed");
});
test("duplicate item ids, unknown/disabled catalog, invalid amount and missing table refuse calculation",()=>{
 assert.throws(()=>validateQuoteSelection([{id:"P1",quantity:1},{id:"P1",quantity:2}]),/repetidos/);
 assert.throws(()=>prepareCommercialQuote(state,items,"Varejo",allowed,true),/tabela selecionada/);
 assert.throws(()=>prepareCommercialQuote(state,items,"Padrão",["Serviços"],true),/catálogo autorizado/);
 assert.throws(()=>prepareCommercialQuote({...state,moduleRecords:{...state.moduleRecords,Produtos:[{...state.moduleRecords.Produtos[0],status:"Inativo"}]}} ,items,"Padrão",allowed,true),/não está ativo/);
 assert.throws(()=>prepareCommercialQuote(state,[{id:"S1",quantity:0.0001}],"Padrão",allowed,true),/quantidade/);
});
