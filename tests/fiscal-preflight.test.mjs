import test from "node:test";
import assert from "node:assert/strict";
import { fiscalCorrection, fiscalPreflight, fiscalReviewFromSavedState, isFiscalReviewCandidate } from "../lib/fiscal-preflight.ts";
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
 assert.deepEqual(invalid.issues.filter(i=>i.field.startsWith("items.")).map(x=>fiscalCorrection(x).label),["Item 1: NCM","Item 1: CFOP","Item 1: CST/CSOSN","Item 1: Vínculo com o produto"]);
 assert.equal(fiscalPreflight("NFCE",sale,[customer],[product],{company}).errors,2);
});

test("cadastros ambíguos não selecionam um CPF/CNPJ por aproximação",()=>{
 const result=fiscalPreflight("NFSE",{client:"Cliente",service:"Limpeza",value:180},[customer,{...customer,id:"CL-2"}],[],{company,nfse:{municipalityCode:"3509502",serviceCode:"01.01"}});
 assert.deepEqual(result.issues.map(x=>x.field),["customer.document","customer.address"]);
});

const nfseConfig={company,nfse:{municipalityCode:"3509502",serviceCode:"01.01"}};
const savedOrder={id:"OS-1",customerId:customer.id,service:"Instalação",total:200,status:"Concluída"};

test("conferência considera o registro salvo e recusa status alterado, repetição e documento já vinculado",()=>{
 const state={customers:[customer],serviceOrders:[savedOrder]};
 assert.equal(fiscalReviewFromSavedState("NFSE","OS-1",state,nfseConfig).valid,true);
 for(const serviceOrders of [[],[savedOrder,savedOrder],[{...savedOrder,status:"Cancelada"}],[{...savedOrder,invoiceNumber:"23"}],[{...savedOrder,status:"Não concluída"}]]){
  assert.throws(()=>fiscalReviewFromSavedState("NFSE","OS-1",{...state,serviceOrders},nfseConfig),/não está disponível/);
 }
 assert.throws(()=>fiscalReviewFromSavedState("NFSE","OS-1",{serviceOrders:[]},nfseConfig),/verificar os cadastros/);
 for(const status of ["Aguardando conferência","Estornada","Cancelada","Rascunho"])
  assert.equal(isFiscalReviewCandidate("NFCE",{id:"S-1",kind:"Produto",status}),false);
});

test("vínculos explícitos ausentes ou duplicados não são resolvidos por nome nem campos em cache",()=>{
 const order={...savedOrder,client:customer.name,doc:customer.doc,address:customer.address};
 for(const customers of [[{...customer,id:"OUTRO"}],[customer,{...customer,name:"Duplicado"}]]){
  const result=fiscalReviewFromSavedState("NFSE","OS-1",{customers,serviceOrders:[order]},nfseConfig);
  assert.equal(result.valid,false);
  assert.equal(result.issues.find(x=>x.code==="CUSTOMER_LINK_UNVERIFIED")?.field,"customer.link");
 }
 const item={kind:"Produto",description:"Cabo",productId:"P-1",quantity:1,unitValue:2,ncm:"39191000",cfop:"5102",cst:"00"};
 const sale={id:"S-1",purchaseItems:[item],customerId:customer.id};
 const state={customers:[customer],moduleRecords:{Vendas:[sale],Produtos:[{id:"P-1"},{id:"P-1"}]}};
 assert.equal(fiscalReviewFromSavedState("NFE","S-1",state,{company}).issues.find(x=>x.code==="PRODUCT_LINK_UNVERIFIED")?.field,"items.0.productLink");
});

test("valores explícitos ausentes ou não finitos não viram zero nem herdam outro total",()=>{
 for(const nfseValue of [0,Infinity,"Infinity",false]){
  const r=fiscalPreflight("NFSE",{...savedOrder,nfseValue},[customer],[],nfseConfig);
  assert.ok(r.issues.some(x=>x.code==="SERVICE_VALUE_INVALID"));
 }
 const item={kind:"Produto",description:"Cabo",quantity:1,ncm:"39191000",cfop:"5102",cst:"00"};
 const sale={id:"S-1",customerId:customer.id};
 for(const unitValue of [null,"","   ",Infinity,"Infinity",false]){
  const r=fiscalPreflight("NFE",{...sale,purchaseItems:[{...item,unitValue}]},[customer],[],{company});
  assert.ok(r.issues.some(x=>x.code==="ITEM_VALUE_INVALID"));
 }
 assert.equal(fiscalPreflight("NFE",{...sale,purchaseItems:[{...item,unitValue:0}]},[customer],[],{company}).valid,true);
});
