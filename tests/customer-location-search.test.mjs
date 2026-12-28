import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {searchCustomerLocations} from "../lib/customer-location-search.ts";
const clients=[{id:"P",name:"PREFEITURA EXEMPLO",legalName:"MUNICIPIO EXEMPLO",phone:"17 3253-0000",whatsapp:"+55 (17) 90000-0000",doc:"12.345.678/0001-90",status:"Ativo"},{id:"C",name:"OUTRO CLIENTE",phone:"(17) 90000-0001",status:"Ativo"},{id:"I",name:"INATIVO",phone:"17900000000",status:"Inativo"}];
const structures=[{id:"U",name:"CEMITÉRIO MUNICIPAL",customerId:"P",hierarchyLevel:"Unidade",status:"Ativo"},{id:"S",name:"SECRETARIA EXEMPLO",customerId:"P",hierarchyLevel:"Setor",status:"Ativo"},{id:"R",name:"SALA 1",customerId:"P",parentId:"U",hierarchyLevel:"Sala",status:"Ativo"}];
test("telefone e documento localizam cliente principal, sem misturar unidades ou inativos",()=>{
 for(const input of ["17900000000","(17) 90000-0000","+5517900000000"]){
  const matches=searchCustomerLocations(clients,structures,input);
  assert.deepEqual(matches.map(m=>[m.customer.id,m.icon,m.match]),[["P","customer","phone"]]);
  assert.equal(matches[0].selection.structureId,undefined);
 }
 assert.deepEqual(searchCustomerLocations(clients,structures,"12.345.678/0001-90").map(m=>m.customer.id),["P"]);
 assert.deepEqual(searchCustomerLocations(clients,structures,"17900000002"),[]);
});
test("identidade da prefeitura, unidade e setor são pesquisáveis sem perder vínculo",()=>{
 assert.equal(searchCustomerLocations(clients,structures,"MUNICIPIO EXEMPLO")[0].customer.id,"P");
 const unit=searchCustomerLocations(clients,structures,"cemiterio municipal")[0];
 assert.equal(unit.selection.customerId,"P");assert.equal(unit.selection.structureId,"U");
 assert.equal(searchCustomerLocations(clients,structures,"secretaria exemplo")[0].selection.structureId,"S");
 const duplicate={...clients[0],id:"P2",name:"PREFEITURA OUTRA"};
 assert.equal(searchCustomerLocations([...clients,duplicate],structures,"17900000000").length,2);
 assert.equal(searchCustomerLocations(clients,structures,"17").length,0);
});
test("edição do campo invalida vínculo antigo; Enter só seleciona resultado único",async()=>{
 const source=await readFile(new URL("../components/CustomerLocationSearch.tsx",import.meta.url),"utf8");
 assert.match(source,/if\(value&&next!==value&&onClear\)\{editingSelection.current=true;onClear\(\);\}/);
 assert.match(source,/if\(options.length===1\)choose\(options\[0\]\)/);
 assert.match(source,/Telefone \/ WhatsApp localizado/);
});
