import test from "node:test";
import assert from "node:assert/strict";
import {budgetOptionScope,captureBudgetOption,optionTermsFingerprint} from "../lib/budget-option-comparison.ts";
import {prepareBudgetOptionsOffer,previewBudgetOptionsOffer,resolveBudgetOptionChoice} from "../lib/budget-option-offer.ts";
import {budgetVersion,currentPublicBudget} from "../lib/budget-link.ts";
const row={id:"ORC-F",companyId:"EMP-F",customerId:"C-F",client:"CLIENTE FICTÍCIO",structureId:"U-F",status:"Em elaboração",paymentMethod:"PIX",budgetPriceTable:"Padrão",endDate:"2027-01-15",notes:"Condições confirmadas",purchaseItems:[{id:"X",description:"Origem",quantity:1,unitValue:99}],value:99};
const scope=budgetOptionScope(row);
function option(tier,price){
 const items=[{id:"I",productId:"S",description:"Serviço fictício",quantity:1,unitValue:price,kind:"Serviço"}];
 return captureBudgetOption({tier,scope,description:"Não divulgar descrição interna",items,discount:0,surcharge:0,confirmedFingerprint:optionTermsFingerprint(scope,items,0,0)}).option;
}
const draft={...row,quoteOptionsDraft:{version:1,scope,options:[option("melhor",150),option("bom",100),option("otimo",200)]}};
const cost={id:"S",cost:30,costTaxPercent:5,costMarginPercent:15,costCardFeePercent:0,costExpensePercent:5};
const context={company:{id:"EMP-F",name:"Empresa fictícia"},budgets:[draft],customers:[{id:"C-F",status:"Ativo"}],budgetId:row.id,today:"2027-01-01",catalog:[cost],discountLimit:10};
test("alternativas preparadas em ordem, sem preço ou escolha padrão, sem vazar custo e sem ativar link",()=>{
 const original=structuredClone(draft),legacy=budgetVersion(row);
 const plan=prepareBudgetOptionsOffer(context),visible=previewBudgetOptionsOffer(context);
 assert.equal(plan.ready,true);assert.match(plan.version,/^multi-v1-/);
 assert.deepEqual(visible.options.map(t=>[t.label,t.total]),[["Bom",100],["Melhor",150],["Ótimo",200]]);
 assert.equal(Object.hasOwn(visible,"total"),false);assert.equal(Object.hasOwn(visible,"selectedTier"),false);
 for(const secret of ["reviewFingerprint","Não divulgar","productId","costMarginPercent","customerId","structureId"])assert.equal(JSON.stringify(visible).includes(secret),false);
 assert.deepEqual(draft,original);assert.equal(budgetVersion(row),legacy);
 assert.throws(()=>currentPublicBudget(context.budgets,context.customers,row.id,context.today),/rascunho/);
 assert.equal(resolveBudgetOptionChoice(context,{version:visible.version,selectedTier:"melhor",total:1}).total,150);
 for(const selectedTier of [undefined,"","recomendado","MELHOR"])assert.throws(()=>resolveBudgetOptionChoice(context,{version:visible.version,selectedTier}),/explicitamente/);
 assert.throws(()=>resolveBudgetOptionChoice(context,{version:legacy,selectedTier:"bom"}),/mudou/);
});
test("versão muda com todas as condições, identidade e evidência atual de custo; margem desconhecida ou abaixo do alvo bloqueia",()=>{
 const version=prepareBudgetOptionsOffer(context).version;
 for(const changed of [{...context,catalog:[{...cost,cost:31}]},{...context,discountLimit:11},{...context,company:{...context.company,name:"Nova razão"}},{...context,budgets:[{...draft,notes:"Nova condição"}]},{...context,budgets:[{...draft,quoteOptionsDraft:{...draft.quoteOptionsDraft,options:[option("bom",100),option("melhor",155),option("otimo",200)]}}]}]){
  assert.notEqual(prepareBudgetOptionsOffer(changed).version,version);
  assert.throws(()=>resolveBudgetOptionChoice(changed,{version,selectedTier:"bom"}),/mudou/);
 }
 for(const catalog of [[],[{...cost,cost:95}],[cost,cost],[{...cost,costTaxPercent:undefined}]]){
  const changed={...context,catalog};assert.equal(prepareBudgetOptionsOffer(changed).ready,false);
  assert.throws(()=>previewBudgetOptionsOffer(changed),/margem/);
  assert.throws(()=>resolveBudgetOptionChoice(changed,{version,selectedTier:"bom"}),/margem/);
 }
});
test("empresa, cliente, validade, preço adulterado e aceite anterior não podem liberar a comparação",()=>{
 for(const changed of [{...context,company:{id:"EMP-X",name:"Outra"}},{...context,customers:[{id:"C-F",status:"Inativo"}]},{...context,customers:[...context.customers,...context.customers]},{...context,today:"2027-01-16"},{...context,budgets:[draft,draft]},{...context,budgets:[{...draft,clientApproval:{decision:"Aprovado"}}]},{...context,budgets:[{...draft,status:"Enviado"}]},{...context,budgets:[{...draft,quoteOptionsDraft:{...draft.quoteOptionsDraft,options:[{...option("bom",100),total:1},option("melhor",150)]}}]}])assert.throws(()=>prepareBudgetOptionsOffer(changed));
});
