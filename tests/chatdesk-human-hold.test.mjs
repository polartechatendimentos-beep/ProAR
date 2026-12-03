import test from "node:test";
import assert from "node:assert/strict";
import {applyChatCommand} from "../lib/chatdesk-local.ts";
import {authorizeAutomaticDelivery,markAutomaticReplyBlocked} from "../lib/chatdesk-automatic-hold.ts";
import {applyChatDeliveryReceipt,completeChatSend} from "../lib/chatdesk-delivery.ts";
const now="2026-12-01T15:02:00.000Z";
const at="2026-12-01T15:00:00.000Z";
const actor={username:"equipe",displayName:"Equipe",role:"Atendente",admin:true,sectors:[],writeSectors:[]};
const row=(id,fields={})=>({id,direction:"out",text:"Resposta",actor:"local-assistant",status:"processing",at,...fields});
const empty=()=>({companyId:"empresa",phone:"5517999990000",name:"Cliente sintético",sector:"Geral",stage:"Novo contato",assignee:"",revision:5,botPaused:false,optOut:false,messages:[],requests:[],updatedAt:at});
const issue=(chat,action,fields={})=>applyChatCommand(chat,actor,{requestId:"e7a90657-aeb0-43ca-9013-a4424f475355",action,...fields},now).chat;

test("operator takeover actions cancel only unsent automatic replies; notes and manual/in-flight sends stay intact",()=>{
 const messages=[row("pending",{hoursNoticeFor:"exterior"}),row("manual",{actor:"outro"}),row("in-flight",{status:"dispatching"}),row("accepted",{status:"accepted",providerMessageId:"receipt"}),row("unknown",{status:"unknown"})];
 for(const [action,fields] of [["claim",{}],["bot",{paused:true}],["transfer",{sector:"Técnico"}],["stage",{stage:"Concluído"}],["send",{text:"Seguir com a equipe."}],["consent",{text:"Cliente solicitou novamente."}]]){
  const chat=issue({...empty(),botPaused:true,assistantHandoffAt:at,messages},action,fields);
  assert.equal(chat.assistantHandoffAt,undefined);
  assert.equal(chat.messages[0].status,"blocked-human");
  assert.equal(chat.messages[0].direction,"event");
  assert.equal(chat.messages[0].hoursNoticeFor,undefined);
  assert.deepEqual(chat.messages.slice(1,messages.length),messages.slice(1));
  assert.equal(authorizeAutomaticDelivery(chat,"pending"),null);
  assert.equal(completeChatSend(chat,"pending","unknown"),null);
  assert.equal(markAutomaticReplyBlocked(chat,"pending","blocked-context"),null);
 }
 assert.equal(issue({...empty(),messages},"note",{text:"Anotação interna."}).messages[0].status,"processing");
});

test("assistant-generated handoffs permit only a reservation bound to the same open, unassigned handoff",()=>{
 const chat={...empty(),botPaused:true,assistantHandoffAt:at,messages:[row("supplement",{assistantReplyKey:"suplemento:sala"})]};
 assert.equal(authorizeAutomaticDelivery(chat,"supplement"),null);
 assert.equal(authorizeAutomaticDelivery(chat,"supplement",now),null);
 for(const stopped of [{assignee:"atendente"},{optOut:true},{stage:"Concluído"},{assistantHandoffAt:undefined}]){
  assert.equal(authorizeAutomaticDelivery({...chat,...stopped},"supplement",at),null);
 }
 const inFlight=authorizeAutomaticDelivery(chat,"supplement",at,now);
 assert.equal(inFlight.messages[0].status,"dispatching");
 assert.equal(authorizeAutomaticDelivery(inFlight,"supplement",at),null);
});

test("early provider receipts and acceptance survive a human pause after dispatch authorization",()=>{
 const message=row("dispatch",{at:"2026-12-01T14:00:00.000Z"});
 const state=authorizeAutomaticDelivery({...empty(),messages:[message]},"dispatch",undefined,now);
 const paused=issue(state,"claim");
 const receipt=applyChatDeliveryReceipt(paused,{providerMessageId:"provider-1",deliveryStatus:"delivered"},Date.parse(now));
 const confirmed=completeChatSend(receipt,"dispatch","accepted","provider-1",Date.parse(now));
 assert.equal(confirmed.messages[0].status,"accepted");
 assert.equal(confirmed.messages[0].deliveryStatus,"delivered");
 assert.equal(confirmed.assignee,actor.username);
});
