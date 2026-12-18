import test from "node:test";
import assert from "node:assert/strict";
import {readTechnicalEquipmentScan} from "../lib/mobile-equipment-scan.ts";
import {fieldEquipmentPassport,technicalEquipmentForOrder} from "../lib/mobile-equipment-passport.ts";
import {workPhotoKey} from "../lib/order-equipment-checklist.ts";

const e={id:"EQ1",customerId:"C1",unitId:"U1",name:"Acervo",brand:"Marca",model:"Modelo",permanentLabelCode:"PT-000001",warrantyUntil:"",internalCosts:123};
const current={id:"NOW",customerId:"C1",unitId:"U1"};
const completed={id:"OLD",customerId:"C1",unitId:"U1",status:"Concluída",equipmentIds:["EQ1"],executedService:"Higienização",catalogItems:[{kind:"Produto",name:"Filtro novo",quantity:1,price:100}],total:100,privateNote:"oculto"};
const before="data:image/png;base64,AAAA",linked="data:image/png;base64,BBBB";

test("scanner reconhece etiquetas em formato conhecido sem abrir links arbitrários",()=>{
 for(const raw of ["pt-000001","/equipamento/PT-000001","https://polartech.proar.online/etiqueta/PT-000001"])assert.equal(readTechnicalEquipmentScan(raw,"https://proar.test"),"PT-000001");
 for(const raw of ["https://mal.example/equipamento/PT-000001","javascript:alert(1)","/outro/PT-000001","https://x@polartech.proar.online/etiqueta/PT-000001"])assert.equal(readTechnicalEquipmentScan(raw,"https://proar.test"),null);
});
test("etiquetas não escolhem equipamento com colisão ou cliente sem vínculo estável",()=>{
 assert.throws(()=>technicalEquipmentForOrder(current,[e,{...e,id:"EQ-SAME"}],{label:"PT-000001"},"empresa","secret"),/não disponível/);
 assert.throws(()=>technicalEquipmentForOrder({id:"NOW",client:"Nome"},[{...e,customerId:"",client:"Nome"}],{label:"PT-000001"},"empresa","secret"),/não disponível/);
});
test("ficha nunca mistura dados financeiros, clientes, unidades ou fotos de outro aparelho",()=>{
 const shared={...completed,id:"SHARED",equipmentIds:["EQ1","EQ2"],photos:{before:[before],[workPhotoKey("EQ1","before")]:[linked]}};
 const candidate={...e,historicalServiceOrderIds:["LEGADO","DIVERGE"]};
 const orders=[completed,shared,{...completed,id:"OUTRO",unitId:"U2"},{...completed,id:"OUTRO-CLI",customerId:"C2"},
  {...completed,id:"ABERTA",status:"Aberta"},{...completed,id:"LEGADO",equipmentIds:[]},{...completed,id:"DIVERGE",equipmentIds:["EQ9"]}];
 const result=fieldEquipmentPassport(candidate,current,orders);
 assert.deepEqual(result.history.map(r=>r.id),["OLD","SHARED","LEGADO"]);
 assert.deepEqual(result.history[0].products,[{name:"Filtro novo",quantity:1}]);
 assert.equal(result.history[1].before,linked);assert.equal(result.history[1].report,"");assert.deepEqual(result.history[1].products,[]);
 const serialized=JSON.stringify(result);
 for(const excluded of ["oculto","internalCosts","total","price","AAAA"])assert.ok(!serialized.includes(excluded));
});
