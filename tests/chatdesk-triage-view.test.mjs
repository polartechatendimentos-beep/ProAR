import {test} from "node:test";
import assert from "node:assert/strict";
import {chatAttachmentPreview,chatTriageState,matchesChatTriage} from "../lib/chatdesk-triage-view.ts";

const now=Date.parse("2026-12-03T20:00:00Z");
const recent="2026-12-03T19:55:00Z";
const earlier="2026-12-03T19:45:00Z";
const incoming=(text="Preciso de uma visita",at=recent,extra={})=>({id:at,direction:"in",text,at,...extra});
const row=(values={})=>({phone:"5517999999999",name:"Contato",stage:"Novo",sector:"Geral",assignee:"",updatedAt:recent,messages:[incoming()],...values});

test("triagem é somente leitura: ação e sem responsável preservam pedidos abertos",()=>{
 const item=row();
 const baseline=structuredClone(item);
 assert.deepEqual(chatTriageState(item,now),{resolved:false,action:true,unassigned:true});
 assert.equal(matchesChatTriage(row({assignee:"vendas"}),"mine",now,"vendas"),true);
 assert.equal(matchesChatTriage(row({assignee:"vendas"}),"unassigned",now,"vendas"),false);
 assert.deepEqual(item,baseline);
});

test("agradecimento isolado não esconde pedido anterior, confirmação breve, anexo ou falha de entrega",()=>{
 assert.equal(chatTriageState(row({messages:[incoming("Muito obrigado! 👍")]}),now).resolved,true);
 assert.equal(chatTriageState(row({messages:[incoming("Quero agendar",earlier),incoming("Obrigado!")]}),now).action,true);
 for(const message of [incoming("Ok"),incoming("Sim"),incoming("Obrigado",recent,{mediaKind:"foto"})]){
  assert.equal(chatTriageState(row({messages:[message]}),now).action,true);
 }
 const item=row({messages:[incoming("Obrigado!",earlier),{id:"out",direction:"out",text:"retorno",at:recent,deliveryStatus:"failed"}]});
 assert.equal(chatTriageState(item,now).action,true);
});

test("conversa concluída e dispensa de uma mensagem são separadas sem ocultar a próxima",()=>{
 assert.equal(chatTriageState(row({stage:"Concluído"}),now).resolved,true);
 assert.equal(chatTriageState(row({markedAsAnswered:{inboundId:recent}}),now).resolved,true);
 assert.equal(chatTriageState(row({markedAsAnswered:{inboundId:earlier},messages:[incoming("pedido antigo",earlier),incoming("novo pedido")]}),now).action,true);
});

test("somente metadados de anexos: sem endereço, miniatura remota ou texto inventado",()=>{
 assert.deepEqual(chatAttachmentPreview(incoming("Mensagem sem texto. Consulte o anexo.",recent,{mediaKind:"vídeo"})),{label:"Vídeo",caption:""});
 assert.deepEqual(chatAttachmentPreview(incoming("Etiqueta do aparelho",recent,{mediaKind:"foto",url:"https://example.test/privado"})),{label:"Foto",caption:"Etiqueta do aparelho"});
 assert.equal(chatAttachmentPreview(incoming()),null);
});
