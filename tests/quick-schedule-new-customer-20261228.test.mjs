import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {inlineCustomerProblem,inlineOrderCustomerMatches,prepareInlineOrderCustomer,inlineOrderCustomerAddress} from "../lib/order-inline-customer.ts";
import {orderContactPlan} from "../lib/order-create-validation.ts";
const draft={name:"Cliente de teste",legalName:"Cliente de teste",tradeName:"Cliente de teste",doc:"",phone:"",email:"",city:"Mirassol",state:"SP",address:"Rua Exemplo, 1",organizationType:"Pessoa Física"};
test("cliente novo sem CPF, telefone ou email pode ter OS, sem comunicação automática",()=>{
 assert.equal(inlineCustomerProblem(draft,[]),null);
 const customer=prepareInlineOrderCustomer(draft,[],"request-12345678");
 assert.equal(customer.id,"CLI-OS-request-12345678");assert.equal(customer.phone,"");assert.equal(customer.address,draft.address);assert.equal(customer.personType,"PF");
 const contact=orderContactPlan({phone:customer.phone,updates:true,reminder:true,statusUpdates:true,nps:true});
 assert.equal(contact.available,false);assert.equal(contact.whatsappUpdatesEnabled,false);assert.equal(contact.npsEnabled,false);
});
test("telefone duplicado com DDD e país seleciona revisão, não cria um duplicado",()=>{
 const candidate={...draft,phone:"(17) 99123-4567"},existing=[{id:"x",name:"Outra grafia",phone:"+55 17 99123-4567"}];
 assert.equal(inlineOrderCustomerMatches(candidate,existing).length,1);
 assert.match(inlineCustomerProblem(candidate,existing),/Já existe/);
 assert.throws(()=>prepareInlineOrderCustomer(candidate,existing,"request-12345678"),/Já existe/);
 assert.match(inlineCustomerProblem({...draft,phone:"123"},[]),/telefone/);
 assert.match(inlineCustomerProblem({...draft,doc:"00000000000"},[]),/CPF/);
});
test("identificador de cliente é estável no mesmo pedido e endereço é preservado",()=>{
 const d={...draft,address:"",street:"Rua Exemplo",addressNumber:"s/n",neighborhood:"Centro"};
 const a=prepareInlineOrderCustomer(d,[],"request-12345678"),b=prepareInlineOrderCustomer(d,[],"request-12345678");
 assert.equal(a.id,b.id);assert.match(inlineOrderCustomerAddress(d),/Rua Exemplo, s\/n/);
 assert.throws(()=>prepareInlineOrderCustomer(d,[a],"request-12345678"),/Já existe|Cadastro já registrado/);
});
test("agenda manual independe da interpretação e revisão mantém nome telefone e data editáveis",()=>{
 const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const quick=file("components/QuickScheduleAssistant.tsx"),page=file("app/page.tsx"),draftSource=file("lib/order-create-draft.ts");
 assert.match(quick,/Preencher sem IA/);assert.match(quick,/Telefone \/ WhatsApp \(opcional\)/);assert.match(quick,/updateAppointment\(\{date:/);assert.match(quick,/updateIdentity/);
 assert.match(page,/pendingCustomer:quickCustomerDraft/);assert.match(page,/setQuickCustomerDraft\(\{\.\.\.field\.pendingCustomer,organizationType:field\.pendingCustomer\.organizationType\}\)/);
 assert.match(page,/prepareInlineOrderCustomer\(data.inlineCustomer,customerRecords,data.creationRequestId/);
 assert.match(page,/receipt.customers.some\(row=>row.id===inlineCreated.id\)/);
 assert.match(page,/if\(inlineCreated\)throw new Error\("Cliente e OS não foram confirmados/);
 assert.match(page,/Cadastrar e agendar/);assert.match(draftSource,/pendingCustomer\?: InlineOrderCustomerDraft/);
});
