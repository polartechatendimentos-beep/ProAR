import test from "node:test";
import assert from "node:assert/strict";
import {chatdeskCatalog} from "../lib/chatdesk-commercial-context.ts";
const state={customers:[],serviceOrders:[],moduleRecords:{
 "Produtos":[{id:"P1",name:"Tubo de cobre",value:10,kind:"Produto",stockCurrent:12,unitOfMeasure:"m",wholesalePrice:8,wholesaleMinimumQuantity:5,status:"Ativo",cost:2},{id:"P2",name:"Tubo inativo",value:10,status:"Inativo"},{id:"P3",name:"Tubo sem preço",status:"Ativo"}],
 "Serviços":[{id:"S1",name:"Instalação de tubo",value:100,status:"Ativo"}],
 "Financeiro":[{id:"F1",name:"Tubo",value:500}]
}};
test("consulta comercial usa apenas módulos permitidos, preços de quantidade e estoque registrado",()=>{
 const rows=chatdeskCatalog(state,"tubo",5,["Produtos"]);
 assert.equal(rows.length,2);
 assert.equal(rows[0].unitPrice,8);
 assert.equal(rows[0].total,40);
 assert.equal(rows[0].stock,12);
 assert.equal(rows[0].unit,"m");
 assert.equal(rows[0].cost,undefined);
 assert.equal(rows[1].unitPrice,null);
 assert.equal(rows[1].stock,null);
 assert.equal(chatdeskCatalog(state,"tubo",1,["Serviços"])[0].total,100);
 assert.deepEqual(chatdeskCatalog(state,"tubo",1,["Financeiro"]),[]);
 assert.deepEqual(chatdeskCatalog(state,"",1,["Produtos"]),[]);
});
test("quantidade inválida é rejeitada",()=>{
 for(const value of [0,-1,Infinity,NaN,10001,0.0001])assert.throws(()=>chatdeskCatalog(state,"tubo",value,["Produtos"]));
});
