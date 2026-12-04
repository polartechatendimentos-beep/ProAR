import test from "node:test";
import assert from "node:assert/strict";
import {equipmentWorkRows,updateEquipmentWork,equipmentCompletionRequired,usesEquipmentWork} from "../lib/order-equipment-checklist.ts";
import {applyEquipmentLabelPhoto} from "../lib/order-equipment-label-evidence.ts";

test("checklists of 3 units keep before/after, label and measurements separate",()=>{
 let order={status:"Em atendimento",service:"Instalação split",equipmentIds:["a","b","c"],photos:{Antes:["foto geral"]}};
 for (const [id,name] of [["a","Recepção"],["b","Sala 1"],["c","Sala 2"]]) {
   order=applyEquipmentLabelPhoto(order,id,"etiqueta-"+id);
   order=updateEquipmentWork(order,id,name,"before","antes-"+id);
   order=updateEquipmentWork(order,id,name,"after","depois-"+id);
   order=updateEquipmentWork(order,id,name,"vacuum",{state:"feito",note:"vácuo-"+id});
   order=updateEquipmentWork(order,id,name,"tightness",{state:"feito",note:"teste registrado"});
   order=updateEquipmentWork(order,id,name,"drain",{state:"feito",note:"teste registrado"});
   order=updateEquipmentWork(order,id,name,"test",{state:"feito",note:"teste-"+id});
 }
 order=updateEquipmentWork(order,"a","Recepção","electrical",{state:"feito",note:"220 V"});
 order=updateEquipmentWork(order,"b","Sala 1","electrical",{state:"na",note:"Ponto não integrante desta OS"});
 const rows=equipmentWorkRows(order);
 assert.deepEqual(rows.map(r=>r.complete),[true,true,false]);
 assert.deepEqual(rows[2].missing,["Conferência elétrica"]);
 assert.deepEqual(rows.map(r=>r.steps[0].photo),["antes-a","antes-b","antes-c"]);
 assert.equal(rows[1].steps[1].note,"vácuo-b");
 assert.equal(order.photos.Antes[0],"foto geral");
 assert.equal(updateEquipmentWork(order,"outra","Outra","test",{state:"feito",note:"ok"}),order);
 assert.equal(equipmentCompletionRequired(order,{...order,status:"Concluída"}),true);
 assert.equal(equipmentCompletionRequired({...order,status:"Concluída"},{...order,status:"Concluída"}),false);
});

test("legacy grouped evidence is not assigned to a device and non-installation stays unchanged",()=>{
 const old={service:"Desinstalação",equipmentIds:["a"],photos:{Etiqueta:["foto geral"],Antes:["geral"]}};
 assert.equal(usesEquipmentWork(old),false);
 assert.ok(equipmentWorkRows(old)[0].missing.includes("Etiqueta"));
 assert.equal(usesEquipmentWork({...old,service:"OS",catalogItems:[{kind:"Serviço",name:"Reinstalação de split"}]}),true);
});

test("report labels separate assets and keep old unlinked photos",async()=>{
 const {serviceOrderDocumentData}=await import("../lib/mobile-order-records.ts");
 const image="data:image/jpeg;base64,ZGF0YQ==";
 let order={id:"OS-1",service:"Instalação",equipmentIds:["a","b"],photos:{Antes:[image]}};
 order=updateEquipmentWork(order,"a","Recepção","before",image);
 order=updateEquipmentWork(order,"b","Sala 1","vacuum",{state:"feito",note:"Registrado na Sala 1"});
 const report=serviceOrderDocumentData(order);
 assert.deepEqual(report.equipmentWork.map(item=>item.title),["Recepção","Sala 1"]);
 assert.match(report.equipmentWork[1].results.find(v=>v.startsWith("Registro do vácuo")),/Registrado na Sala 1/);
 assert.deepEqual(report.photos.map(item=>item.label),["Recepção · Foto antes do serviço","Antes 1"]);
});
