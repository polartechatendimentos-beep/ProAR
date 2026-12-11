import test from "node:test";
import assert from "node:assert/strict";
import {validateBtgPdvTest} from "../lib/automation-btg-pdv-test.ts";
const company="qa-btg-pdv",state=()=>({_companyId:company,customers:[{id:"C1",name:"Cliente teste"}],moduleRecords:{Produtos:[{id:"P1",name:"Produto teste",kind:"Produto",value:30,stockCurrent:10}],Serviços:[{id:"S1",name:"Serviço teste",kind:"Serviço",value:40}]}});
const proposal=()=>({items:[{id:"P1",quantity:2,unitPrice:30},{id:"S1",quantity:1,unitPrice:40}],customerId:"C1",structureId:"",discount:5,priceTable:"Padrão",paymentMethod:"PIX",plannedPayments:[{method:"PIX",amount:95}]});
test("valida total do carrinho de teste sem alterar ERP ou retornar proposta",()=>{
 const original=state(),before=structuredClone(original),p=proposal(),result=validateBtgPdvTest(original,company,p,false);
 assert.equal(result.amountCents,9500);assert.match(result.hash,/^[a-f0-9]{64}$/);assert.deepEqual(Object.keys(result).sort(),["amountCents","hash"]);assert.deepEqual(original,before);
 assert.deepEqual(validateBtgPdvTest(original,company,p,false),result);
 const revised={...p,discount:10,plannedPayments:[{method:"PIX",amount:90}]};assert.notEqual(validateBtgPdvTest(original,company,revised,false).hash,result.hash);
});
test("rejeita valores, preços, cadastro, meio de pagamento e empresa divergentes",()=>{
 const p=proposal(),run=(v=p,co=company)=>validateBtgPdvTest(state(),co,v,false);
 assert.throws(()=>run({...p,plannedPayments:[{method:"PIX",amount:94.99}]}),/Pix integral/);
 assert.throws(()=>run({...p,plannedPayments:[{method:"PIX",amount:90},{method:"Dinheiro",amount:5}]}),/Pix integral/);
 assert.throws(()=>run({...p,plannedPayments:[{method:"PIX",amount:96}]}));
 assert.throws(()=>run({...p,items:[{id:"P1",quantity:2,unitPrice:1}]}),/catálogo mudou/);
 assert.throws(()=>run({...p,customerId:"OTHER"}),/cadastro atual/);
 assert.throws(()=>run(p,"OTHER"),/Empresa/);
 assert.throws(()=>run({...p,items:[{id:"P1",quantity:1,unitPrice:1,priceOverride:true,priceOverrideReason:"Teste sem autorização"}]}),/não pode alterar/);
});
