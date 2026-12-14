import test from "node:test";
import assert from "node:assert/strict";
import {assetInventory} from "../lib/automation-asset-inventory.ts";
const today="2026-12-12";
const a={id:"A",name:"Split A",customerId:"C",permanentLabelCode:"PT-ABC123",nextMaintenanceDate:"2026-12-01"};
const assets=[a,{...a,id:"B",name:"Split B",permanentLabelCode:"pt-abc123",nextMaintenanceDate:today},{...a,id:"D",name:"Inativo",status:"Inativo",permanentLabelCode:"PT-XYZ999"},{id:"X",name:"Sem cadastro"},{id:"Q"},{id:"Q"}];
const orders=[{id:"1",status:"Agendada",customerId:"C",equipmentId:"A",equipmentIds:["A"]},{id:"2",status:"Em andamento",customerId:"OUTRO",equipmentId:"B"},{id:"3",status:"Agendada",customerId:"C",equipmentId:"D"},{id:"4",status:"Concluída",customerId:"C",equipmentId:"A"}];
test("inventário distingue etiquetas duplicadas, datas e vínculos por cliente",()=>{
 const before=structuredClone({assets,orders}),r=assetInventory(assets,orders,today,"all","",1);
 assert.equal(r.summary.eligible,3);assert.equal(r.summary.inactive,1);assert.equal(r.summary.excluded,2);assert.equal(r.summary.overdue,1);assert.equal(r.summary.today,1);assert.equal(r.summary.undated,1);assert.equal(r.summary.labelReview,3);assert.equal(r.summary.linkReview,2);assert.equal(r.summary.invalidOrderLinks,2);
 assert.equal(r.rows.find(x=>x.id==="A").activeOrders,1);assert.equal(r.rows.find(x=>x.id==="B").activeOrders,0);assert.equal(r.rows.find(x=>x.id==="B").labelStatus,"duplicate");assert.equal(r.persisted,false);assert.deepEqual({assets,orders},before);
});
test("filtros, pesquisa e paginação limitam dados sem alterar totais",()=>{
 assert.equal(assetInventory(assets,orders,today,"overdue","split",1).matching,1);
 assert.equal(assetInventory(assets,orders,today,"link_review","",1).matching,2);
 const many=Array.from({length:51},(_,i)=>({id:"X"+i,name:"Ativo "+i}));
 assert.equal(assetInventory(many,[],today,"all","",1).rows.length,50);
 assert.equal(assetInventory(many,[],today,"all","",2).rows.length,1);
 assert.throws(()=>assetInventory(assets,orders,today,"invalid","",1));
});
test("etiqueta repetida em registro excluído não é validada",()=>{
 const r=assetInventory([a,{id:"D",permanentLabelCode:a.permanentLabelCode},{id:"D"}],[],today,"all","",1);
 assert.equal(r.rows[0].labelStatus,"duplicate");
});
