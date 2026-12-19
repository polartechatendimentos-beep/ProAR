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

const now=Date.parse("2026-12-18T23:00:00Z");
const measured=(id,day,value,extra={})=>({...completed,id,checkOutAt:`2026-12-${day}T12:00:00.000Z`,fieldMeasurements:{voltage:value},...extra});
const voltage=result=>result.condition.series.find(item=>item.key==="voltage");

test("medições usam somente OS concluídas, do aparelho e local certos, com check-out válido nos últimos 90 dias",()=>{
 const rows=[measured("LATEST","18","224,5"),measured("MIDDLE","12",221),measured("FIRST","08",220),
  measured("SHARED","17",999,{equipmentIds:["EQ1","EQ2"]}),measured("OTHER","17",999,{customerId:"C2"}),
  measured("ELSEWHERE","17",999,{unitId:"U2"}),measured("MISSING","17",999,{unitId:undefined}),
  measured("OPEN","17",999,{status:"Aberta"}),measured("NO_TIMESTAMP","17",999,{checkOutAt:undefined,date:"2026-12-17"}),
  measured("FUTURE","19",999),measured("DUP","17",999),measured("DUP","17",998),measured("INVALID","16",1100),
  measured("INVALID_DAY","16",999,{checkOutAt:"2026-11-31T12:00:00Z"}),
  measured("TOO_OLD","16",999,{checkOutAt:"2026-09-01T12:00:00Z"}),measured("LEGACY","15",999,{equipmentIds:[]})];
 const result=fieldEquipmentPassport({...e,historicalServiceOrderIds:["LEGACY"]},current,rows,now);
 assert.equal(result.condition.reviewAvailable,true);
 assert.equal(voltage(result).variation,4.5);
 assert.deepEqual(voltage(result).points.map(point=>point.orderId),["LATEST","MIDDLE","FIRST"]);
 assert.equal(fieldEquipmentPassport(e,{...current,customerId:undefined},rows,now).condition.reviewAvailable,false);
});

test("leituras repetidas no mesmo dia, ou concentradas em poucos dias, não habilitam comparação",()=>{
 const recent=[measured("A","18",220),measured("B","17",218),measured("C","17",219,{checkOutAt:"2026-12-18T01:00:00Z"})];
 const result=fieldEquipmentPassport(e,current,recent,now);
 assert.deepEqual(voltage(result).points.map(point=>point.orderId),["A","C"]);
 assert.equal(result.condition.reviewAvailable,false);
 assert.equal(voltage(fieldEquipmentPassport(e,current,[...recent,measured("D","16",216)],now)).variation,null);
});

test("preparo para revisão não confunde variação zero com ausência de dados",()=>{
 const result=fieldEquipmentPassport(e,current,[measured("A","18",220),measured("B","12",220),measured("C","08",220)],now);
 assert.equal(result.condition.reviewAvailable,true);
 assert.equal(voltage(result).variation,0);
});
