import test from "node:test";
import assert from "node:assert/strict";
import {captureBudgetOption,compareBudgetOptions,optionTermsFingerprint,reviewBudgetOptionMargin,budgetOptionScope,normalizeStoredBudgetOptions,validateBudgetOptionsTransition,hasPendingBudgetOptions} from "../lib/budget-option-comparison.ts";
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

test("rascunhos têm versão e escopo persistido; servidor recalcula cada composição e rejeita preço adulterado",()=>{
 const record={id:"ORC-1",customerId:"C1",structureId:"U1",paymentMethod:"PIX",budgetPriceTable:"Padrão",endDate:"2027-01-15",status:"Em elaboração"};
 const scoped=budgetOptionScope(record);
 const option=captureBudgetOption({...input(),scope:scoped,confirmedFingerprint:optionTermsFingerprint(scoped,[line],0,0)}).option;
 const data={version:1,scope:scoped,options:[option]};
 const parsed=normalizeStoredBudgetOptions(data,record);
 assert.equal(parsed.options[0].total,100);
 assert.throws(()=>normalizeStoredBudgetOptions({...data,options:[{...option,total:900}]},record),/Preço/);
 assert.throws(()=>normalizeStoredBudgetOptions({...data,options:[option,option]},record),/repetida/);
 for(const patch of [{customerId:"C2"},{structureId:"U2"},{paymentMethod:"Cartão"},{budgetPriceTable:"Outra"},{endDate:"2027-01-16"}])assert.throws(()=>normalizeStoredBudgetOptions(data,{...record,...patch}),/outro cliente/);
 const draft={...record,quoteOptionsDraft:data};
 validateBudgetOptionsTransition(undefined,draft);
 assert.equal(hasPendingBudgetOptions(draft),true);
 assert.throws(()=>validateBudgetOptionsTransition({...record,status:"Enviado"},draft),/nova proposta/);
 assert.throws(()=>validateBudgetOptionsTransition(undefined,{...draft,clientApproval:{decision:"Aprovado"}}),/nova proposta/);
 assert.throws(()=>validateBudgetOptionsTransition(draft,{...draft,status:"Enviado"}),/rascunho/);
 assert.throws(()=>validateBudgetOptionsTransition(draft,{...record}),/descarte explícito/);
 const cleared={...record,quoteOptionsDraft:null};
 validateBudgetOptionsTransition(draft,cleared);
 validateBudgetOptionsTransition(cleared,{...cleared,status:"Enviado"});
 assert.equal(hasPendingBudgetOptions(cleared),false);
});
