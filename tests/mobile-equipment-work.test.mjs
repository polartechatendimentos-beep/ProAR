import test from "node:test";
import assert from "node:assert/strict";
import {applyFieldOrder} from "../lib/mobile-workday.ts";
import {equipmentWorkApplies,equipmentWorkStatus,equipmentWorkView,mobileEquipmentWorkMissing,applyMobileEquipmentWork,maxEquipmentWorkPhotosPerSend} from "../lib/mobile-equipment-work.ts";
import {completionEvidenceHash,requestCompletionReview,decideCompletionReview,assertCompletionReview} from "../lib/mobile-completion-review.ts";
import {workPhotoKey} from "../lib/order-equipment-checklist.ts";

const now="2026-12-14T12:00:00Z";
const img="data:image/jpeg;base64,QUJD";
const session={username:"tecnico",displayName:"Técnico",role:"Técnico",employeeId:"E1",permissions:["os.editar"]};
const order={id:"O1",status:"Em andamento",employeeId:"E1",customerId:"C1",service:"Instalação de split",equipmentIds:["A1","A2"],checkInAt:now,diagnosis:"Local preparado",executedService:"Instalação executada",
 photos:{before:["x"],after:["y"],Etiqueta:["z"]},customerSignature:img,customerSignatureName:"Cliente",fieldVersion:1,
 mobileChecklist:{checkin:true,equipmentLabel:true,beforePhoto:true,executedService:true,afterPhoto:true,signature:true,vacuum:true,tightness:true,voltage:true,drain:true,finalTest:true}};
const equipment=[{id:"A1",customerId:"C1",name:"Split sala"},{id:"A2",customerId:"C1",name:"Split quarto"}];
const steps={vacuum:{state:"feito",note:"500 mícrons"},tightness:{state:"feito",note:"Sem vazamento"},electrical:{state:"feito",note:"220 V"},drain:{state:"na",note:"Dreno existente do cliente"},test:{state:"feito",note:"Funcionando"}};
const full={A1:{steps,photos:{before:img,after:img}},A2:{steps,photos:{before:img,after:img}}};
const command=(action,equipmentWork)=>({requestId:"req-12345678",action,orderId:"O1",expectedVersion:1,equipmentWork});

test("aplicativo só usa checklist individual em instalação com equipamento vinculado",()=>{
 assert.equal(equipmentWorkApplies("Instalação de split",[],["A1"]),true);
 assert.equal(equipmentWorkApplies("Manutenção preventiva",[],["A1"]),false);
 assert.equal(equipmentWorkApplies("Visita técnica",["Reinstalação de evaporadora"],["A1"]),true);
 assert.equal(equipmentWorkApplies("Instalação de split",[],[]),false);
});

test("conclusão e pedido de revisão ficam bloqueados até cada equipamento ter suas etapas",()=>{
 assert.throws(()=>applyFieldOrder(order,command("request-review"),session,now,equipment),/checklist de cada equipamento/);
 assert.throws(()=>applyFieldOrder(order,command("finish",{A1:full.A1}),session,now,equipment),/Split quarto/);
 const reviewed=applyFieldOrder(order,command("request-review",full),session,now,equipment);
 assert.equal(reviewed.fieldCompletionReview.status,"pending");
 assert.deepEqual(mobileEquipmentWorkMissing(reviewed),[]);
 assert.equal(reviewed.photos[workPhotoKey("A1","before")][0],img);
 assert.equal(reviewed.equipmentWork.A1.title,"Split sala");
 const finished=applyFieldOrder(order,command("finish",full),session,now,equipment);
 assert.equal(finished.status,"Concluída");
});

test("registro parcial é salvo e continua de onde parou",()=>{
 const saved=applyFieldOrder(order,command("save",{A1:full.A1}),session,now,equipment);
 assert.equal(saved.status,"Em andamento");
 const pending=mobileEquipmentWorkMissing(saved);
 assert.equal(pending.length,1);assert.equal(pending[0].id,"A2");
 const view=equipmentWorkView(saved);
 assert.equal(view[0].steps.before.hasPhoto,true);
 assert.equal(JSON.stringify(view).includes("base64"),false,"projeção não envia imagens ao aparelho");
 const status=equipmentWorkStatus(["A1","A2"],view,{A2:{steps}});
 assert.equal(status[0].complete,true);
 assert.deepEqual(status[1].missing,["Foto antes do serviço","Foto após o serviço"]);
});

test("entradas inválidas são recusadas pelo servidor",()=>{
 assert.throws(()=>applyFieldOrder(order,command("save",{OUTRO:{steps}}),session,now,equipment),/não está vinculado/);
 assert.throws(()=>applyFieldOrder(order,command("save",{A1:{steps:{vacuum:{state:"talvez",note:"x"}}}}),session,now,equipment),/Etapa do equipamento inválida/);
 assert.throws(()=>applyFieldOrder(order,command("save",{A1:{photos:{before:"http://exemplo"}}}),session,now,equipment),/Imagem inválida/);
 assert.throws(()=>applyFieldOrder({...order,service:"Preventiva"},command("save",{A1:full.A1}),session,now,equipment),/não usa checklist individual/);
 const many=Object.fromEntries(["A1","A2"].map(id=>[id,{photos:{before:img,after:img}}]));
 assert.doesNotThrow(()=>applyMobileEquipmentWork(order,many,v=>String(v)));
 assert.ok(maxEquipmentWorkPhotosPerSend>=4);
 // sem passo "feito" com nota vazia
 const blank=applyFieldOrder(order,command("save",{A1:{steps:{vacuum:{state:"feito",note:" "}}}}),session,now,equipment);
 assert.ok(mobileEquipmentWorkMissing(blank)[0].missing.includes("Registro do vácuo"));
});

test("alterar o checklist por equipamento invalida a aprovação do supervisor",()=>{
 const filled=applyFieldOrder(order,command("save",full),session,now,equipment);
 const pending={...filled,fieldCompletionReviewRequired:true,fieldCompletionReview:requestCompletionReview(filled,"tecnico",now)};
 const accepted={...pending,fieldCompletionReview:decideCompletionReview(pending,"supervisor",true,"Evidências conferidas",now)};
 const changed={...accepted,equipmentWork:{...accepted.equipmentWork,A1:{...accepted.equipmentWork.A1,steps:{...accepted.equipmentWork.A1.steps,vacuum:{state:"feito",note:"Outro valor"}}}}};
 assert.notEqual(completionEvidenceHash(accepted),completionEvidenceHash(changed));
 assert.throws(()=>assertCompletionReview(accepted,changed));
 assert.doesNotThrow(()=>assertCompletionReview(accepted,{...accepted,status:"Concluída"}));
});
