import test from "node:test";
import assert from "node:assert/strict";
import { fiscalCorrection, fiscalOrderAmount, fiscalPreflight } from "../lib/fiscal-preflight.ts";
const customer={id:"CL-1",name:"Cliente",doc:"12.345.678/0001-90",address:"Rua dos Testes, 50"};
const company={municipalRegistration:"123",stateRegistration:"123"};

test("prévia de NFS-e usa configuração de serviço e orienta a correção do município",()=>{
 const os={customerId:customer.id,service:"Instalação",total:200};
 const cfg={company,nfse:{municipalityCode:"3509502",serviceCode:"01.01"}};
 assert.equal(fiscalPreflight("NFSE",os,[customer],[],cfg).valid,true);
 const invalid=fiscalPreflight("NFSE",os,[customer],[],{company,nfse:{serviceCode:"01.01"}});
 assert.equal(invalid.valid,false);
 assert.match(fiscalCorrection(invalid.issues.find(x=>x.code==="NFSE_MUNICIPALITY_REQUIRED")).label,/IBGE/);
});

test("produto herda cadastro referenciado; erros exibem item e tela corretos",()=>{
 const sale={customerId:customer.id,purchaseItems:[{kind:"Produto",productId:"PRO-1",description:"Fita",quantity:1,unitValue:10},{kind:"Serviço",description:"Mão de obra"}]};
 const config={company,nfce:{cscConfigured:true,cscId:"1"}};
 const product={id:"PRO-1",ncm:"39191000",cfop:"5102",csosn:"102"};
 assert.equal(fiscalPreflight("NFCE",sale,[customer],[product],config).valid,true);
 const invalid=fiscalPreflight("NFCE",sale,[customer],[],config);
 assert.deepEqual(invalid.issues.filter(i=>i.field.startsWith("items.")).map(x=>fiscalCorrection(x).label),["Item 1: NCM","Item 1: CFOP","Item 1: CST/CSOSN"]);
 assert.equal(fiscalPreflight("NFCE",sale,[customer],[product],{company}).errors,2);
});

test("cadastros ambíguos não selecionam um CPF/CNPJ por aproximação",()=>{
 const result=fiscalPreflight("NFSE",{client:"Cliente",service:"Limpeza",value:180},[customer,{...customer,id:"CL-2"}],[],{company,nfse:{municipalityCode:"3509502",serviceCode:"01.01"}});
 assert.deepEqual(result.issues.map(x=>x.field),["customer.document","customer.address"]);
});

test("fila fiscal distingue valor não confirmado de zero e aceita apenas valor registrado",()=>{
 assert.equal(fiscalOrderAmount({total:0,catalogItems:[{price:1349.97}]}).value,null);
 assert.equal(fiscalOrderAmount({total:0,nfseValue:1349.97}).value,1349.97);
 assert.equal(fiscalOrderAmount({total:1349.97,nfseValue:1500}).value,null);
 assert.equal(fiscalOrderAmount({value:200}).value,200);
 const cfg={company,nfse:{municipalityCode:"3509502",serviceCode:"01.01"}};
 for(const values of [{total:0},{total:1349.97,nfseValue:1500}]){
   const review=fiscalPreflight("NFSE",{...values,customerId:customer.id,service:"Instalação"},[customer],[],cfg);
   assert.equal(review.valid,false);
   assert.ok(review.issues.some(i=>i.field==="service.value"&&i.severity==="error"));
 }
});
