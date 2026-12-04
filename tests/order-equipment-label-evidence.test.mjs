import assert from "node:assert/strict";
import test from "node:test";
import {applyEquipmentLabelPhoto,equipmentLabelCategory,equipmentLabelProgress} from "../lib/order-equipment-label-evidence.ts";

test("as fotos de três aparelhos continuam independentes e cada ausência tem motivo",()=>{
 const ids=["recepcao","sala-1","sala-2"];
 const initial={equipmentIds:ids,photos:{Etiqueta:["foto-legada"]},equipmentLabelMissing:{"sala-2":"placa removida"}};
 const first=applyEquipmentLabelPhoto(initial,"recepcao","foto A");
 const second=applyEquipmentLabelPhoto(first,"sala-1","foto B");
 assert.equal(equipmentLabelProgress(ids,first.photos,first.equipmentLabelMissing).ready,false);
 assert.deepEqual(equipmentLabelProgress(ids,second.photos,second.equipmentLabelMissing).entries.map(x=>[x.id,x.photo,x.reason]),[
  ["recepcao","foto A",""],["sala-1","foto B",""],["sala-2","","placa removida"]]);
 assert.equal(equipmentLabelProgress(ids,second.photos,second.equipmentLabelMissing).ready,true);
 const replaced=applyEquipmentLabelPhoto(second,"sala-2","foto C");
 assert.equal(replaced.equipmentLabelMissing["sala-2"],undefined);
 assert.equal(replaced.photos[equipmentLabelCategory("sala-1")][0],"foto B");
 assert.equal(replaced.photos.Etiqueta[0],"foto-legada");
});

test("não transfere foto de aparelho desvinculado e conserva leitura antiga para OS simples",()=>{
 const photos={Etiqueta:["legada"],[equipmentLabelCategory("fora")]:["não vale"]};
 assert.equal(equipmentLabelProgress(["a","b"],photos).ready,false);
 assert.equal(equipmentLabelProgress(["a"],photos).ready,true);
 assert.equal(equipmentLabelProgress([],photos).ready,true);
 const order={equipmentIds:["a"],photos};
 assert.equal(applyEquipmentLabelPhoto(order,"fora","nova"),order);
});
