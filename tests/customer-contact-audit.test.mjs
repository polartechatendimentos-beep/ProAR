import {test} from "node:test";
import assert from "node:assert/strict";
import {customerContactAudit,contactReviewRequired} from "../lib/customer-contact-review.ts";
const c=(id,extra={})=>({id,name:id,status:"Ativo",...extra});
test("revisão distingue ausência, formato incorreto, números alternativos e telefone compartilhado sem alterar cadastro",()=>{
 const customers=[c("A"),c("B",{phone:"sem número",whatsapp:"(17) 99999-1234"}),c("C",{phone:"+55 17 99999-1234",whatsapp:"17999991234"}),c("D",{status:"Inativo",phone:"1732641209"}),c("E",{phone:"(17) 3264-1209"}),c("F",{phone:"(17) 99999-7777",contacts:[{id:"F-1",name:"Contato",phone:"5517999997777"}]})];
 const snapshot=JSON.stringify(customers);
 const r=customerContactAudit(customers);
 assert.deepEqual(r.entries.get("A").flags,["missing"]);assert.deepEqual(r.entries.get("B").flags,["malformed","shared"]);
 assert.deepEqual(r.entries.get("C").flags,["shared"]);assert.deepEqual(r.entries.get("F").flags,[]);
 assert.equal(r.entries.get("E").shared[0].others,1);assert.equal(r.counts.all,4);assert.equal(r.counts.missing,1);assert.equal(r.counts.shared,3);
 assert.equal(JSON.stringify(customers),snapshot);assert.equal(contactReviewRequired(customers[1]),false);
 for(const phone of ["+1 2125551234","17+999991234","++55 17 99999-1234"])assert.deepEqual(customerContactAudit([c("INVALID",{phone})]).entries.get("INVALID").flags,["missing","malformed"]);
});
test("vínculos de prefeitura são evidências separadas, sem deduplicar nomes ou copiar números; hierarquia inconsistente é recusada",()=>{
 const customers=[c("P",{contacts:[{id:"R",name:"Responsável",phone:"17997889102"}]}),c("OUTRO",{phone:"17997889102"}),c("DUP"),c("DUP")];
 const structures=[{id:"S1",customerId:"P",name:"Saúde",phone:"1732641320",status:"Ativo"},{id:"S2",customerId:"P",parentId:"S1",name:"UBS",phone:"1732641320",status:"Ativo"},{id:"S3",customerId:"P",parentId:"FOREIGN",phone:"17999990000"},{id:"FOREIGN",customerId:"OUTRO"},{id:"S4",client:"P",phone:"17999990001"},{id:"A",customerId:"P",parentId:"B",phone:"17999990002"},{id:"B",customerId:"P",parentId:"A"},{id:"D1",customerId:"P",phone:"17999990003"},{id:"D1",customerId:"OUTRO",phone:"17999990004"}];
 const r=customerContactAudit(customers,structures),entry=r.entries.get("P");
 assert.deepEqual(entry.flags,["missing","linkedOnly","shared"]);assert.equal(entry.linked.length,3);
 assert.ok(entry.linked.some(x=>x.source==="Unidade/setor"&&x.name==="UBS"));
 assert.equal(entry.shared.length,1);assert.equal(entry.shared[0].number,"5517997889102");assert.deepEqual(r.entries.get("DUP").flags,["identity"]);
 assert.equal(r.counts.identity,2);assert.equal(customers[0].phone,undefined);
});
