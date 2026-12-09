import test from "node:test";
import assert from "node:assert/strict";
import {deskCatalog,deskAgendaCheck} from "../lib/chatdesk-operational-assist.ts";
import {parseEvolutionInbound} from "../lib/chatdesk-events.ts";
const state={customers:[{id:"C1",name:"Cliente",status:"Ativo",phone:"5517999990000",address:"Rua de teste"}],serviceOrders:[],moduleRecords:{"Funcionários":[{id:"T1",name:"Técnico",status:"Ativo"}],"Serviços":[{id:"S1",name:"Higienização split",value:180,status:"Ativo"},{id:"S2",name:"Higienização antiga",value:90,status:"Inativo"},{id:"S3",name:"Higienização sem preço",cost:10}],"Produtos":[]}};
test("catalog returns current base price, omits inactive items and never substitutes cost",()=>{
 const rows=deskCatalog(state,"higienizacao");assert.equal(rows.length,2);assert.equal(rows[0].price,180);assert.equal(rows[1].price,null);assert.equal("cost" in rows[1],false);assert.deepEqual(deskCatalog(state,""),[]);
});
test("agenda simulation uses existing conflict checks without persisting records",()=>{
 const input={phone:"5517999990000",date:"2030-01-02",time:"10:00",duration:60,tech:"T1"},now=new Date("2030-01-01T12:00:00Z");
 assert.equal(deskAgendaCheck(state,input,now).available,true);assert.equal(state.serviceOrders.length,0);
 const occupied={...state,serviceOrders:[{id:"OS1",status:"Agendada",customerId:"C1",employeeId:"T1",date:input.date,time:"09:30",durationMinutes:60}]};
 assert.equal(deskAgendaCheck(occupied,input,now).available,false);assert.equal(occupied.serviceOrders.length,1);
 assert.equal(deskAgendaCheck({...state,customers:[...state.customers,{...state.customers[0],id:"C2"}]},input,now).available,false);
});
test("provider captions and visible interactive selections are parsed, not fabricated transcripts",()=>{
 const event=message=>({instance:"test",event:"messages.upsert",data:{key:{id:"A1",remoteJid:"5517999990000@s.whatsapp.net",fromMe:false},messageTimestamp:Math.floor(Date.now()/1000),message}});
 const video=parseEvolutionInbound(event({videoMessage:{caption:"Veja o vazamento"}}),"test")[0];assert.equal(video.text,"Veja o vazamento");assert.equal(video.mediaKind,"vídeo");
 const doc=parseEvolutionInbound(event({documentMessage:{caption:"Segue o orçamento"}}),"test")[0];assert.equal(doc.text,"Segue o orçamento");assert.equal(doc.mediaKind,"documento");
 const audio=parseEvolutionInbound(event({audioMessage:{}}),"test")[0];assert.match(audio.text,/Mensagem sem texto/);
 assert.equal(parseEvolutionInbound(event({listResponseMessage:{title:"Financeiro",singleSelectReply:{selectedRowId:"internal"}}}),"test")[0].text,"Financeiro");
});
