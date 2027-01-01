import test from "node:test";
import assert from "node:assert/strict";
import {captureBudgetOption,compareBudgetOptions,optionTermsFingerprint,reviewBudgetOptionMargin} from "../lib/budget-option-comparison.ts";
const scope="empresa/cliente/unidade/PIX";
const line={id:"I1",productId:"S1",description:"Serviço confirmado",quantity:1,unitValue:100,kind:"Serviço"};
const input=(tier="bom",items=[line],discount=0,surcharge=0,extra={})=>({tier,scope,description:"Proposta interna",items,discount,surcharge,confirmedFingerprint:optionTermsFingerprint(scope,items,discount,surcharge),...extra});
test("captura opção somente com preço explícito confirmado e cálculo exato; preserva linhas originais",()=>{
 const draft=input("bom",[{...line,quantity:1.5,unitValue:100,discountPercent:10}],5,2);
 const result=captureBudgetOption(draft);
 assert.equal(result.ok,true);assert.equal(result.option.subtotal,135);assert.equal(result.option.total,132);
 assert.notEqual(result.option.items,draft.items);
 assert.equal(captureBudgetOption({...draft,discount:6}).ok,false);
 for(const value of [undefined,NaN,-5,"100",0.001])assert.equal(captureBudgetOption(input("bom",[{...line,unitValue:value}])).ok,false);
 assert.equal(captureBudgetOption(input("bom",[line,line])).ok,false);
 assert.equal(captureBudgetOption(input("bom",[line],101,0)).ok,false);
});
test("comparação exige pelo menos duas opções, mesmo escopo e totais distintos e crescentes",()=>{
 const bom=captureBudgetOption(input()).option;
 const melhor=captureBudgetOption(input("melhor",[{...line,unitValue:150}])).option;
 assert.equal(compareBudgetOptions([bom,melhor],scope),null);
 assert.match(compareBudgetOptions([bom],scope),/duas/);
 assert.match(compareBudgetOptions([bom,melhor],"outro cliente"),/mudaram/);
 assert.match(compareBudgetOptions([bom,{...melhor,total:200}],scope),/mudaram/);
 const igual=captureBudgetOption(input("melhor",[line])).option;
 assert.match(compareBudgetOptions([bom,igual],scope),/crescente/);
});
test("cada composição usa custos atuais, não concede aprovação e não presume margem sem custo",()=>{
 const option=captureBudgetOption(input()).option;
 const cost=[{id:"S1",cost:90,costMarginPercent:20,costTaxPercent:5,costCardFeePercent:3,costExpensePercent:2}];
 assert.equal(reviewBudgetOptionMargin(option,cost).state,"manager-review");
 assert.equal(reviewBudgetOptionMargin(option,[]).state,"unknown-cost");
 const prior=reviewBudgetOptionMargin(option,[{...cost[0],cost:30}]);
 assert.equal(prior.state,"estimated");
 assert.equal(reviewBudgetOptionMargin(option,cost).state,"manager-review");
});
