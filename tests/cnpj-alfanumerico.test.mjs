import test from "node:test";
import assert from "node:assert/strict";
import {validCpf,validCnpj,normalizeBrazilDocument} from "../lib/document-validation.ts";
import {formatCnpjInput,formatCpfCnpjInput} from "../lib/erp-presentation.ts";
import {validateCustomer,findDuplicateCustomers} from "../lib/customer-validation.ts";
import {prepareInlineOrderCustomer,inlineOrderCustomerMatches} from "../lib/order-inline-customer.ts";
import {searchCustomerLocations} from "../lib/customer-location-search.ts";
import {validateFiscalPayload} from "../lib/fiscal-validation.ts";
const sample="12.ABC.345/01DE-35", raw="12ABC34501DE35";
test("Exemplo sintético oficial: CNPJ alfanumérico preserva letras, máscara e dígitos verificadores",()=>{
  for(const input of [sample,raw,raw.toLowerCase()]){
    assert.equal(normalizeBrazilDocument(input),raw);
    assert.equal(formatCnpjInput(input),sample);
    assert.equal(formatCpfCnpjInput(input),sample);
    assert.equal(validCnpj(input),true);
  }
  assert.equal(validCnpj("12.ABC.345/01DE-36"),false);
  assert.equal(validCnpj("12.ABC.345/01DE-3A"),false);
  assert.equal(validCpf("529.982.247-25"),true);
  assert.equal(validCpf("A529.982.247-25"),false);
  assert.equal(validCnpj("45.823.828/0001-88"),true);
});
test("Cadastro fictício e busca exata não confundem documentos que compartilham números",()=>{
  const input={name:"Empresa fictícia",legalName:"Empresa fictícia",tradeName:"",doc:sample,phone:"",email:"",city:"",state:"",address:"",organizationType:"Empresa"};
  assert.equal(validateCustomer(input).valid,true);
  const record=prepareInlineOrderCustomer(input,[],"test-cnpj-12345");
  const stored=JSON.parse(JSON.stringify(record));
  assert.equal(stored.doc,raw);
  const other={...stored,id:"other",name:"Outra",doc:"12XYZ34501QQ35"};
  assert.equal(inlineOrderCustomerMatches({...input,name:"Sem coincidência"},[other,stored]).length,1);
  assert.deepEqual(findDuplicateCustomers({...input,id:"new"},[other,stored]).map(r=>r.id),[stored.id]);
  assert.deepEqual(searchCustomerLocations([other,stored],[],sample.toLowerCase()).map(r=>r.customer.id),[stored.id]);
});
test("Adaptação fiscal ainda não homologada é bloqueada explicitamente",()=>{
  const result=validateFiscalPayload({kind:"NFSE",customer:{document:sample,address:"Rua fictícia"},service:{description:"simulação",value:10,serviceCode:"123"}});
  assert.equal(result.valid,false);
  assert.ok(result.issues.some(i=>i.code==="CUSTOMER_ALPHANUMERIC_PENDING"));
});
