import test from "node:test";
import assert from "node:assert/strict";
import {commercialDraftGroups,commercialDraftText,commercialLine,duplicateCommercialService,editCommercialLine} from "../lib/chatdesk-commercial-draft.ts";

const service=commercialLine({id:"S-1",name:"Higienização",kind:"Serviço",unit:"aparelho",unitPrice:180,stock:null,quantity:1,priceRule:"Tabela padrão",total:180},"line-1");
const material=commercialLine({id:"P-1",name:"Capacitor",kind:"Produto",unit:"peça",unitPrice:90,stock:5,quantity:1,priceRule:"Tabela padrão",total:90},"line-2");

test("agrupa mão de obra e material por unidade, sala ou equipamento sem alterar o preço de origem",()=>{
 const room=editCommercialLine(material,{groupKind:"Sala",groupLabel:"Sala de emergência",quantity:2});
 const equipment=editCommercialLine(service,{groupKind:"Equipamento",groupLabel:"Split 01"});
 const groups=commercialDraftGroups([room,equipment]);
 assert.deepEqual(groups.map(group=>[group.kind,group.label,group.total]),[["Sala","Sala de emergência",180],["Equipamento","Split 01",180]]);
 assert.equal(room.priceRule,"Tabela padrão");
 assert.equal(room.quantity,2);
 assert.equal(room.total,180);
});

test("duplica apenas serviço para outro aparelho e permite ajustar somente a quantidade",()=>{
 const duplicate=editCommercialLine(duplicateCommercialService(service,"line-3"),{groupLabel:"Split 02",quantity:2});
 assert.equal(duplicate.id,service.id);
 assert.equal(duplicate.unitPrice,service.unitPrice);
 assert.equal(duplicate.groupKind,"Equipamento");
 assert.equal(duplicate.groupLabel,"Split 02");
 assert.equal(duplicate.quantity,2);
 assert.equal(duplicate.total,360);
 assert.throws(()=>duplicateCommercialService(material,"line-4"),/Somente serviços/);
});

test("combina mão de obra, material e deslocamento com unidade comercial e subtotais explícitos",()=>{
 const travel=editCommercialLine(commercialLine({...service,id:"S-2",name:"Deslocamento",unit:"visita",unitPrice:100,total:100},"line-4"),{costKind:"Deslocamento"});
 const text=commercialDraftText([service,material,travel]);
 assert.match(text,/Mão de obra • Higienização • 1 aparelho/);
 assert.match(text,/Material • Capacitor • 1 peça/);
 assert.match(text,/Deslocamento • Deslocamento • 1 visita/);
 assert.match(text,/Total estimado: R\$\s?370,00/);
 assert.match(text,/Nenhum pedido, estoque ou horário foi reservado/);
});

test("rejeita quantidade fracionária além de três casas e mantém preço a confirmar",()=>{
 assert.throws(()=>editCommercialLine(service,{quantity:1.0001}),/quantidade válida/i);
 const pending=commercialLine({...service,unitPrice:null,total:null},"line-5");
 assert.equal(editCommercialLine(pending,{quantity:2}).total,null);
 assert.match(commercialDraftText([pending]),/a confirmar/);
});
