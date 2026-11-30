import assert from "node:assert/strict";
import test from "node:test";
import { orderCreateDraftKey, parseOrderCreateDraft, writeOrderCreateDraft, clearOrderCreateDraft, orderCreationIdentityProblem } from "../lib/order-create-draft.ts";
import { prepareOperationalState } from "../lib/operational-ledger.ts";

const fields = {
  selectedClient:"",selectedClientId:"",unit:"",sector:"",room:"",tech:"",date:"",time:"",description:"Verificar gotejamento",
  orderPriority:"Normal",orderServiceType:"Manutenção corretiva",orderChecklist:"Diagnóstico corretivo",orderTag:"",orderExternalCode:"",
  orderCheckInRequirement:"Obrigatório por GPS no local",orderEstimatedDuration:"02:00",orderAddressOverride:null,hierarchyLocation:null,
  orderPmocRepeat:false,orderNpsEnabled:true,orderWhatsappEnabled:true,orderWhatsappReminderEnabled:true,orderWhatsappStatusEnabled:true,
  orderReminderHours:24,orderDiscount:0,catalogQuantities:{},selectedEquipmentIds:[],selectedCatalogIds:[],
};
const id="6bdfe94f-9c45-46a0-9374-baefb43d7f21";
const tokenKey=orderCreateDraftKey("scope-a-user-a");
const memory=()=>{ const values=new Map(); return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)}; };

test("guarda formulário incompleto e recupera o mesmo identificador, isolado da fila e de outra conta",()=>{
  const store=memory();
  const first=writeOrderCreateDraft(store,tokenKey,null,id,fields);
  assert.deepEqual(parseOrderCreateDraft(store.getItem(tokenKey)),{version:1,id,fields});
  assert.equal(store.getItem(orderCreateDraftKey("scope-a-user-b")),null);
  assert.equal(store.getItem(orderCreateDraftKey("scope-b-user-a")),null);
  assert.equal(store.getItem("os-draft:scope-a-user-a"+id),null);
  const latest=writeOrderCreateDraft(store,tokenKey,first,id,{...fields,time:"08:00",orderReminderHours:6});
  assert.equal(parseOrderCreateDraft(latest).id,id);
  assert.equal(parseOrderCreateDraft(latest).fields.orderReminderHours,6);
});

test("uma aba não sobrescreve nem apaga versão atualizada de outra aba",()=>{
  const store=memory();
  const initial=writeOrderCreateDraft(store,tokenKey,null,id,fields);
  const second=writeOrderCreateDraft(store,tokenKey,initial,id,{...fields,description:"Revisar instalação"});
  assert.throws(()=>writeOrderCreateDraft(store,tokenKey,initial,id,fields),/mudou em outra aba/);
  assert.equal(clearOrderCreateDraft(store,tokenKey,initial),false);
  assert.equal(clearOrderCreateDraft(store,tokenKey,second),true);
  assert.equal(store.getItem(tokenKey),null);
});

test("não inventa ID ao recuperar rascunho corrompido nem escreve snapshot inválido",()=>{
  const store=memory();
  assert.throws(()=>parseOrderCreateDraft('{"version":0}'));
  assert.throws(()=>writeOrderCreateDraft(store,tokenKey,null,id,{...fields,selectedCatalogIds:[null]}));
  assert.equal(store.getItem(tokenKey),null);
});

test("servidor mantém identidade em edições e rejeita repetir o token em outra OS",()=>{
  const old={id:"#OS-15500",creationRequestId:id};
  const another={id:"#OS-15501",creationRequestId:id};
  assert.equal(orderCreationIdentityProblem([old],[{...old,tech:"Equipe A"},{id:"#OS-15502"}]),null);
  assert.match(orderCreationIdentityProblem([old],[{id:old.id}]),/não pode ser alterado/);
  assert.match(orderCreationIdentityProblem([old],[another]),/já pertence/);
  assert.match(orderCreationIdentityProblem([],[old,another]),/já pertence/);
  const previous={customers:[],serviceOrders:[old],moduleRecords:{}};
  assert.throws(()=>prepareOperationalState(previous,{...previous,serviceOrders:[old,another]},{username:"teste",can:()=>true}),
    e=>e.status===409&&e.code==="OS_CREATION_IDENTITY");
});
