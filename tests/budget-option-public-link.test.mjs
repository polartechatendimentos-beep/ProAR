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
import {issueOptionPublicLink,publicOptionView,decideOptionPublicLink,optionPublicLinkId,readOptionPublicLink} from "../lib/budget-option-public-link.ts";
import {transitionOptionRelease} from "../lib/budget-option-release.ts";
const plan=prepareBudgetOptionsOffer(context),now="2027-01-01T12:00:00Z",token="a".repeat(32);
const release=transitionOptionRelease({companyId:row.companyId,budgetId:row.id,plan,prior:null,actor:"teste",now,action:"release",expectedVersion:plan.version,expectedRevision:0,confirmed:true}).record;
const issue={companyId:row.companyId,budgetId:row.id,plan,release,prior:null,version:plan.version,releaseRevision:1,confirmed:true,token};
const link=issueOptionPublicLink(issue).record;
const answer={version:plan.version,releaseRevision:1,confirmed:true,decision:"Aprovado",selectedTier:"melhor",name:"Cliente teste"};
test("link exige liberação vigente e confirmação; visão pública sem preço padrão ou dados internos",()=>{
 for(const p of [{release:null},{release:{...release,state:"revoked"}},{releaseRevision:2},{version:"outra"},{confirmed:false},{token:"inválido"}])assert.throws(()=>issueOptionPublicLink({...issue,...p}));
 assert.equal(issueOptionPublicLink({...issue,prior:link}).changed,false);
 const view=publicOptionView(link,plan,release);
 assert.deepEqual(view.options.map(o=>[o.label,o.total]),[["Bom",100],["Melhor",150],["Ótimo",200]]);
 for(const v of ["companyId","budgetId","reviewFingerprint","productId","Não divulgar","costMarginPercent","selectedTier","token"])assert.equal(JSON.stringify(view).includes(v),false);
 assert.equal(Object.hasOwn(view,"total"),false);
 assert.notEqual(optionPublicLinkId("a-b","c"),optionPublicLinkId("a","b-c"));
 assert.throws(()=>readOptionPublicLink(link,"outra",row.id));
});
test("aceite usa somente escolha explícita e valor do servidor; primeira decisão preservada",()=>{
 for(const p of [{selectedTier:null},{selectedTier:"recomendado"},{version:"velha"},{releaseRevision:0},{confirmed:false},{decision:"Recusado"},{name:""}])assert.throws(()=>decideOptionPublicLink(link,plan,release,{...answer,...p},now));
 const chosen=decideOptionPublicLink(link,plan,release,{...answer,total:1},now).record;
 assert.equal(chosen.decision.total,150);
 assert.equal(chosen.decision.selectedTier,"melhor");
 assert.equal(chosen.revision,2);
 assert.equal(decideOptionPublicLink(chosen,plan,release,answer,now).changed,false);
 assert.throws(()=>decideOptionPublicLink(chosen,plan,release,{...answer,selectedTier:"bom"},now));
 assert.throws(()=>publicOptionView({...chosen,decision:{...chosen.decision,total:0.01}},plan,release));
 assert.equal(decideOptionPublicLink(link,plan,release,{...answer,decision:"Recusado",selectedTier:null},now).record.decision.total,undefined);
 assert.equal(Object.hasOwn(chosen,"openWorkOrder"),false);
});
test("versão, margem ou revisão alterada invalidam o link; nova liberação não substitui resposta",()=>{
 for(const p of [{...plan,ready:false},{...plan,version:"multi-v1-"+"2".repeat(64)}])assert.throws(()=>publicOptionView(link,p,release));
 const renewed={...release,revision:3};
 assert.throws(()=>publicOptionView(link,plan,renewed));
 const rotated=issueOptionPublicLink({...issue,prior:link,release:renewed,releaseRevision:3,token:"b".repeat(32)}).record;
 assert.notEqual(rotated.token,link.token);
 assert.throws(()=>issueOptionPublicLink({...issue,prior:decideOptionPublicLink(link,plan,release,answer,now).record,release:renewed,releaseRevision:3,token:"b".repeat(32)}));
});
