import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {budgetAssistantDraft,resolveBudgetAssistantSeed,splitBudgetRequest,isBudgetPreparationRequest} from "../lib/proar-budget-assistant.ts";
const customers=[{id:"C1",name:"MARIA SILVA",status:"Ativo"},{id:"C2",name:"MARIA SILVA",status:"Ativo"},{id:"C3",name:"JOSE",status:"Inativo"}];
const catalog=[{id:"P1",name:"COBRE",kind:"Produto",value:100,unitOfMeasure:"m",tablePrices:{Empresas:90}},{id:"P2",name:"HIGIENIZAÇÃO",kind:"Serviço",value:180},{id:"P3",name:"SEM PREÇO",kind:"Produto"},{id:"P4",name:"INATIVO",kind:"Produto",value:20,status:"Inativo"}];
test("recognizes explicit preparation, not consultation or mutation",()=>{
 assert.equal(isBudgetPreparationRequest("Gerar orcamento para C1; 2 x P1"),true);
 assert.equal(isBudgetPreparationRequest("Orçamentos pendentes"),false);
 assert.equal(isBudgetPreparationRequest("Cancelar orçamento C1"),false);
 assert.deepEqual(splitBudgetRequest("Gerar orcamento para C1; 2 x P1; 2,5 x P2"),{customer:"C1",lines:"2 x P1\n2,5 x P2"});
});
test("price table is official and fallback is explicit, quantity supports decimal comma",()=>{
 const r=budgetAssistantDraft("C1","2 x COBRE\n2,5 x HIGIENIZAÇÃO","Empresas",customers,catalog);
 assert.equal(r.ready,true);assert.equal(r.subtotal,630);assert.equal(r.items[0].unitValue,90);assert.equal(r.items[0].priceRule,"Tabela Empresas");assert.equal(r.items[1].unitValue,180);assert.equal(r.items[1].priceRule,"Padrão");
});
test("ambiguous or missing data, guessed prices, invalid quantities and duplicates cannot produce a ready seed",()=>{
 for(const [client,lines] of [["MARIA SILVA","1 x P1"],["C3","1 x P1"],["C1","1 x P3"],["C1","1 x P4"],["C1","0 x P1"],["C1","2 x P1\n1 x COBRE"],["C1","1 x P2 R$50"],["C1","1 x P1\nsem quantidade"]]){
  assert.equal(budgetAssistantDraft(client,lines,"Padrão",customers,catalog).ready,false,client+" "+lines);
 }
 assert.equal(budgetAssistantDraft("C1","1 x P1","Padrão",customers,[...catalog,{...catalog[0]}]).ready,false);
});
test("handoff recalculates from current catalogue and rejects missing item or mismatched customer",()=>{
 const seed={requestId:"request",customerId:"C1",table:"Empresas",items:[{productId:"P1",quantity:2}]};
 assert.equal(resolveBudgetAssistantSeed(seed,customers,catalog).subtotal,180);
 assert.equal(resolveBudgetAssistantSeed(seed,customers,[{...catalog[0],tablePrices:{Empresas:95}}]).subtotal,190);
 assert.equal(resolveBudgetAssistantSeed(seed,customers,[]),null);
 assert.equal(resolveBudgetAssistantSeed({...seed,customerId:"C3"},customers,catalog),null);
});
test("handoff respects tenant, permission and existing budget; no write in assistant",()=>{
 const home=readFileSync(new URL("../app/page.tsx",import.meta.url),"utf8"),ui=readFileSync(new URL("../components/BudgetAssistant.tsx",import.meta.url),"utf8");
 assert.match(home,/aiBudgetSeed\?\.company===activeCompany\.id&&aiBudgetSeed\.username===authenticatedUser\.username/);
 assert.match(home,/current==="Orçamentos"\|\|modal\|\|selectedOrder/);
 assert.match(home,/initialAssistantSeed=\{activeAiBudgetSeed\}/);
 assert.doesNotMatch(ui,/\bfetch\(|localStorage|\/api\/state/);
});
