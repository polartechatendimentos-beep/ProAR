import {isMarketingRefusal,revokeMarketingConsent} from "../lib/chatdesk-marketing-consent.ts";
import {chronologicalMessages,insertObservedMessage,isDelayedInbound} from "../lib/chatdesk-event-order.ts";
import {companyProfileFaq,configuredChatDepartment,configuredChatGreeting,welcomeMenuReply} from "../lib/chatdesk-company-profile.ts";
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import {canReplyToNewInbound, chatWebhookToken, validChatWebhookToken, parseEvolutionInbound, parseEvolutionOutbound, parseEvolutionDelivery} from '../lib/chatdesk-events.ts';
import {applyChatDeliveryReceipt, completeChatSend} from "../lib/chatdesk-delivery.ts";
import {authorizeAutomaticDelivery,markAutomaticReplyBlocked} from "../lib/chatdesk-automatic-hold.ts";
import {applyChatCommand, localTriage, matchChatAutomation, explainChatAutomationMatch, isRecentAutomaticReplyEcho, eventReplyPlan, pilotReplyPlan, businessHoursNotice, detectChatIntents, validateBusinessHours, handoffSupplementPlan, recordIntakeReply, updateServiceIntake, chatQueuePriority, chatQueueSummary} from '../lib/chatdesk-local.ts';
import {tenantSlugFromHost} from "../lib/tenant-host.ts";

test('first-response eligibility excludes old, future, media-only, and courtesy messages', () => {
  const now = Date.parse('2026-11-25T15:10:00Z');
  const input = {
    activatedAt: '2026-11-25T15:00:00Z', eventAt: '2026-11-25T15:09:00Z',
    phone: '5517999990000', text: 'Preciso de orçamento para instalação',
  };
  assert.equal(canReplyToNewInbound(input, now), true);
  for (const change of [
    {eventAt: '2026-11-25T14:59:59Z'}, {eventAt: '2026-11-25T15:00:00Z'},
    {eventAt: '2026-11-25T15:04:59Z'}, {eventAt: '2026-11-25T15:10:01Z'},
    {testPhone:'5517999990001'}, {text:'Muito obrigada!'}, {text:' '},
    {text:'Mensagem sem texto. Consulte o anexo no WhatsApp.'},
  ]) assert.equal(canReplyToNewInbound({...input, ...change}, now), false);
});

test('authenticated arrival can answer immediately with the reminders switch off', async () => {
  const file = new URL('../app/api/whatsapp/web/events/[companyId]/route.ts', import.meta.url);
  const source = stripTypeScriptTypes(await readFile(file, 'utf8')).replace(/^import .*;$/gm, '').replace(/^export /gm, '');
  const secret = 'fixture-only-secret'.repeat(2);
  const tenant = 'fixture-a', instance = 'fixture-instance';
  const pilotPhone = '5517999990000', otherPhone = '5517999990001';
  const chats = new Map(), jobs = [];
  const now = Math.floor(Date.now() / 1000) - 4;
  let bookingFailure = false, appointmentHandled = false, failReservation = false, failDispatch = false;
  let beforeConnectorGate, afterConnectorGate;
  let settings = {botEnabled: true, botActivatedAt: new Date((now-30)*1000).toISOString(), botTestPhone: pilotPhone, companyName:'Empresa de teste'};
  const env = {PROAR_EVOLUTION_AUTOMATION_ENABLED:'true'};
  const handle = runInNewContext(source+'\nPOST', {
    NextResponse:{json:(body, init)=>({body,status:init?.status??200})},
    process:{env}, structuredClone, recordWhatsAppSync: async () => {}, chronologicalMessages, insertObservedMessage, isDelayedInbound, isMarketingRefusal,revokeMarketingConsent,companyProfileFaq,configuredChatDepartment,configuredChatGreeting,welcomeMenuReply, validChatWebhookToken, parseEvolutionInbound, parseEvolutionOutbound, parseEvolutionDelivery, applyChatDeliveryReceipt, completeChatSend, authorizeAutomaticDelivery, markAutomaticReplyBlocked, canReplyToNewInbound, localTriage, matchChatAutomation, explainChatAutomationMatch, isRecentAutomaticReplyEcho, eventReplyPlan, pilotReplyPlan, businessHoursNotice, handoffSupplementPlan, recordIntakeReply, updateServiceIntake,
    requiredSecret:()=>secret, assertActiveWhatsAppCompany:async id=>assert.equal(id,tenant),
    evolutionConnection:async()=>({config:{instance}}), chatSettings:async()=>settings,
    recordAppointmentReply:async()=>{if(bookingFailure)throw new Error("Sem agenda");return appointmentHandled;}, tenantEvolutionAutomationEnabled:async()=>false,
    changeChat:async (_, phone, change)=>{
      const previous=chats.get(phone)??null; const next=change(previous);
      if (next?.messages.at(-1)?.status === "processing" && failReservation) { failReservation=false; throw new Error("Fila indisponível"); }
      if(next) chats.set(phone,next);
      return {changed:!!next,chat:next??previous};
    },
    dispatchEvolutionJob:async (...args)=>{await beforeConnectorGate?.();if(args[4]&&!await args[4]())return {status:"blocked-context"};await afterConnectorGate?.();jobs.push(args);if(failDispatch)throw new Error('Envio incerto');return {status:'accepted',messageId:`fixture-accepted-${jobs.length}`};},
  });
  function webhook(body, token=chatWebhookToken(tenant,secret)) {
    return handle({headers:new Headers({'x-proar-webhook-secret':token}), text:async()=>JSON.stringify(body)}, {params:Promise.resolve({companyId:tenant})});
  }
  async function inbound(id, phone, messageTimestamp, text, token=chatWebhookToken(tenant,secret), replyToId) {
    const body = {event:'MESSAGES_UPSERT',instance,data:{
      key:{id,fromMe:false,remoteJid:phone+'@s.whatsapp.net'}, messageTimestamp,
      message:replyToId ? {extendedTextMessage:{text,contextInfo:{stanzaId:replyToId,quotedMessage:{conversation:"Boleto de outra conversa"}}}} : {conversation:text},
    }};
    return webhook(body, token);
  }
  assert.equal((await inbound('unsigned',pilotPhone,now,'Instalação','invalid')).status,401);
  const financePhone = "5517999990019";
  await inbound("finance-receipt", financePhone, now, "Preciso da segunda via do recibo");
  assert.equal(chats.get(financePhone).sector, "Financeiro");
  assert.equal(jobs.length, 0);
  const webPhone = '5517999990002';
  const outgoing = {event:'MESSAGES_UPSERT',instance,data:{
    key:{id:'external-1',fromMe:true,remoteJid:webPhone+'@s.whatsapp.net'},
    messageTimestamp:now,message:{conversation:'Resposta da equipe'},
  }};
  assert.equal((await webhook(outgoing,'invalid')).status,401);
  assert.equal((await webhook({...outgoing,instance:'other-instance'})).status,403);
  assert.equal(chats.has(webPhone),false);
  assert.equal((await webhook(outgoing)).status,200);
  assert.equal((await webhook(outgoing)).status,200);
  assert.equal(chats.get(webPhone).messages.length,1);
  assert.equal(chats.get(webPhone).messages[0].status,'observed');
  assert.equal(chats.get(webPhone).messages[0].direction,'out');
  assert.equal(jobs.length,0);
  await inbound("cliente-antes-da-resposta",webPhone,now-2,"Obrigado");
  await inbound("cliente-antes-da-resposta",webPhone,now-2,"Obrigado");
  assert.deepEqual(Array.from(chats.get(webPhone).messages, message => message.id), ["cliente-antes-da-resposta", "external-1"]);
  const olderOutgoing = {...outgoing,data:{...outgoing.data,key:{...outgoing.data.key,id:"saida-anterior"},messageTimestamp:now-3}};
  assert.equal((await webhook(olderOutgoing)).status,200);
  assert.deepEqual(Array.from(chats.get(webPhone).messages, message => message.id), ["saida-anterior","cliente-antes-da-resposta","external-1"]);
  assert.equal(jobs.length,0);
  const previousPilot = settings.botTestPhone;
  settings.botTestPhone = webPhone;
  const closed = chats.get(webPhone);
  closed.stage = "Concluído";
  closed.sector = "Técnico";
  await inbound("historica",webPhone,now-1,"Preciso de orçamento de instalação");
  await inbound("historica",webPhone,now-1,"Preciso de orçamento de instalação");
  assert.equal(chats.get(webPhone).stage,"Concluído");
  assert.equal(chats.get(webPhone).sector,"Técnico");
  assert.equal(chats.get(webPhone).messages.filter(message => message.id === "historica").length,1);
  assert.equal(jobs.length,0);
  settings.botTestPhone = previousPilot;
  const delayedPhone = "5517999990003";
  await inbound("newer",delayedPhone,now,"Manutenção do equipamento");
  chats.get(delayedPhone).stage = "Concluído";
  const beforeDelayed = jobs.length;
  await inbound("delayed",delayedPhone,now-1,"Orçamento de instalação");
  await inbound("delayed",delayedPhone,now-1,"Orçamento de instalação");
  assert.deepEqual(Array.from(chats.get(delayedPhone).messages, message => message.id),["delayed","newer"]);
  assert.equal(chats.get(delayedPhone).stage,"Concluído");
  assert.equal(jobs.length,beforeDelayed);
  await inbound('old',pilotPhone,now-200,'Orçamento de instalação');
  await inbound('other',otherPhone,now,'Orçamento de instalação');
  assert.equal(jobs.length,0);
  assert.equal(chats.get(pilotPhone).messages.length,1);
  assert.equal(chats.get(otherPhone).messages.length,1);
  await inbound('new',pilotPhone,now,'Orçamento de instalação');
  await inbound('new',pilotPhone,now,'Orçamento de instalação');
  assert.equal(jobs.length,1);
  assert.equal(jobs[0][2],pilotPhone);
  assert.match(jobs[0][3],/preparar seu orçamento/);
  assert.equal(chats.get(pilotPhone).messages.at(-1).status,'accepted');
  const receipt={event:'messages.update',instance,data:{keyId:'fixture-accepted-1',remoteJid:pilotPhone+'@s.whatsapp.net',fromMe:true,status:'DELIVERY_ACK'}};
  assert.equal(chats.get(pilotPhone).messages.at(-1).deliveryStatus,undefined);
  assert.equal((await webhook(receipt, chatWebhookToken("fixture-b",secret))).status,401);
  assert.equal((await webhook({...receipt,instance:"wrong"})).status,403);
  assert.equal((await webhook({...receipt,data:{...receipt.data,fromMe:false}})).body.receipts,0);
  await webhook({...receipt,data:{...receipt.data,remoteJid:otherPhone+'@s.whatsapp.net'}});
  await webhook({...receipt,data:{...receipt.data,status:'SERVER_ACK'}});
  assert.equal(chats.get(pilotPhone).messages.at(-1).deliveryStatus,undefined);
  assert.equal((await webhook(receipt)).body.receipts,1);
  await webhook(receipt);
  await webhook({...receipt,data:{...receipt.data,status:'ERROR'}});
  assert.equal(chats.get(pilotPhone).messages.at(-1).deliveryStatus,'delivered');
  assert.equal(jobs.length,1);

  await inbound('context',pilotPhone,now+1,'22 mil');
  assert.equal(jobs.length,2);
  assert.match(jobs[1][3],/qual cidade/);
  assert.doesNotMatch(jobs[1][3],/BTUs/);
  await inbound('repeated-context',pilotPhone,now+2,'22 mil');
  assert.equal(jobs.length,2);
  settings = {...settings,botTestPhone:''};
  chats.get(otherPhone).assignee = 'tecnico';
  await inbound('claimed',otherPhone,now,'Orçamento de instalação');
  assert.equal(jobs.length,2);
  chats.get(otherPhone).assignee = '';
  env.PROAR_EVOLUTION_AUTOMATION_ENABLED = 'false';
  await inbound('globally-disabled',otherPhone,now,'Orçamento de instalação');
  assert.equal(jobs.length,2);

  env.PROAR_EVOLUTION_AUTOMATION_ENABLED = 'true';
  settings = {...settings,botTestPhone:pilotPhone};
  chats.delete(pilotPhone);
  const instant = () => Math.floor(Date.now()/1000);
  await inbound('greeting',pilotPhone,instant(),'Oi');
  await inbound('leak-report',pilotPhone,instant(),'Ar condicionado pingando');
  await inbound('short-location',pilotPhone,instant(),'Dentro');
  await inbound('short-location',pilotPhone,instant(),'Dentro');
  assert.equal(jobs.length,5);
  assert.match(jobs[3][3],/várias causas.*Recomendo uma visita técnica/);
  assert.match(jobs[3][3],/unidade de dentro ou da unidade de fora/);
  assert.match(jobs[4][3],/pingando pela unidade de dentro/);
  await inbound('town-and-neighborhood',pilotPhone,instant(),'Sou de Bálsamo bairro Centro');
  await inbound('institution',pilotPhone,instant(),'Escola municipal');
  await inbound('institution',pilotPhone,instant(),'Escola municipal');
  await inbound('unit-name',pilotPhone,instant(),'escola modesto de bálsamo');
  await inbound('room-number',pilotPhone,instant(),'3');
  assert.match(jobs[8][3],/Desde quando/);
  await inbound('details',pilotPhone,instant(),'Desde ontem, é um Elgin');
  assert.equal(jobs.length,10);
  assert.match(jobs[2][3],/^Assistente virtual/);
  assert.doesNotMatch(jobs[5][3],/cidade|bairro|Assistente virtual/);
  assert.match(jobs[6][3],/Qual é o nome da escola ou o endereço/);
  assert.equal(jobs[7][3],'Em qual sala ou setor fica o aparelho?');
  assert.match(jobs[9][3],/encaminhei para nossa equipe/);
  const handoff = chats.get(pilotPhone);
  assert.equal(handoff.sector,'Técnico');
  assert.equal(handoff.intake.city,'Bálsamo');
  assert.equal(handoff.intake.district,'Centro');
  assert.equal(handoff.intake.site,'escola modesto de bálsamo');
  assert.equal(handoff.intake.room,'3');
  assert.equal(handoff.intake.since,'Desde ontem');
  assert.equal(handoff.botPaused,true);
  assert.equal(chatQueuePriority(chatQueueSummary(handoff),Date.now()).handoff,true);
  await inbound('on-handoff',pilotPhone,instant(),'Tem como vir amanhã?');
  assert.match(jobs.at(-1)[3],/Ainda não há horário confirmado/);
  jobs.pop();
  assert.equal(chats.get(pilotPhone).botPaused,true);
  await inbound('nudge-on-handoff',pilotPhone,instant(),'.');
  assert.equal(jobs.length,10);
  const schoolQuestionId = chats.get(pilotPhone).messages.find(m=>m.assistantReplyKey==='leak:school').providerMessageId;
  await inbound('school-post-handoff',pilotPhone,instant(),'Escola modesto',undefined,schoolQuestionId);
  assert.equal(jobs.length,11);
  assert.equal(jobs.at(-1)[3],'Anotei o nome da escola na ficha para a equipe.');
  assert.equal(chats.get(pilotPhone).intake.site,'Escola modesto');
  await inbound('school-post-handoff',pilotPhone,instant(),'Escola modesto',undefined,schoolQuestionId);
  await inbound('repeated-school-data',pilotPhone,instant(),'Escola modesto',undefined,schoolQuestionId);
  assert.equal(jobs.length,11);
  jobs.pop();

  // Reproduce the live timeline: the school name was received before the
  // release and not replied to. Only the fresh point may trigger a reply.
  const chat = chats.get(pilotPhone);
  const at = (minutes) => new Date((instant()-60*minutes)*1000).toISOString();
  const row = (id,text,minutes,fields={})=>({id,text,at:at(minutes),direction:"in",...fields});
  Object.assign(chat,{messages:[
    row('symptom','Ar condicionado pingando',37),
    row('old-question','A água está saindo da unidade de dentro ou da unidade de fora?',37,{direction:"out",actor:"local-assistant",status:"accepted",assistantReplyKey:"leak:where"}),
    row('where','Dentro',37),
    row('recent-symptom','Ar condicionado pingando',27),
    row('place','Sou de Bálsamo bairro Centro',27),
    row('school-type','Escola municipal',27),
    row('school-name','Escola modesto de bálsamo',20),
  ],botPaused:false,assistantHandoffAt:undefined,intake:undefined});
  settings = {...settings,botActivatedAt:at(14)};
  await inbound('unmatched-nudge',pilotPhone,instant(),'.',undefined,'elsewhere');
  assert.equal(jobs.length,10);
  await inbound('school-nudge',pilotPhone,instant(),'.',undefined,'school-name');
  await inbound('school-nudge',pilotPhone,instant(),'.',undefined,'school-name');
  await inbound('new-punctuation',pilotPhone,instant(),'…');
  assert.equal(jobs.length,11);
  assert.equal(jobs[10][3],'Em qual sala ou setor fica o aparelho?');
  assert.equal(chats.get(pilotPhone).messages.find(m=>m.id==='school-nudge').replyToId,'school-name');
  await inbound('short-room-after-nudge',pilotPhone,instant(),'3');
  assert.equal(jobs.length,12);
  assert.match(jobs[11][3],/Desde quando/);
  await inbound('details-after-nudge',pilotPhone,instant(),'Não sei a marca');
  assert.equal(jobs.length,13);
  assert.match(jobs[12][3],/encaminhei para nossa equipe/);

  chats.delete(pilotPhone);
  const mediaWebhook={event:'MESSAGES_UPSERT',instance,data:{
    key:{id:'pilot-photo',fromMe:false,remoteJid:pilotPhone+'@s.whatsapp.net'}, messageTimestamp:instant(),
    message:{imageMessage:{mimetype:"image/jpeg"}},
  }};
  await webhook(mediaWebhook);
  await webhook(mediaWebhook);
  assert.equal(jobs.length,14);
  assert.match(jobs[13][3],/se ela mostra a etiqueta ou o problema/);
  assert.equal(chats.get(pilotPhone).intake.media,"foto");
  assert.equal(chats.get(pilotPhone).intake.symptom,undefined);
  await inbound('vague',pilotPhone,instant(),'Isso aí');
  assert.match(jobs[14][3],/contar um pouco mais/);
  await inbound('still-vague',pilotPhone,instant(),'Aquilo lá');
  assert.match(jobs[15][3],/encaminhei para nossa equipe/);

  chats.delete(pilotPhone);
  bookingFailure=true;
  assert.equal((await inbound('booking-failure',pilotPhone,instant(),'CONFIRMAR OS-123')).status,200);
  assert.match(jobs[16][3],/Não consegui concluir a confirmação/);
  assert.equal(chats.get(pilotPhone).botPaused,true);
  bookingFailure=false;
  appointmentHandled=true;
  chats.delete(pilotPhone);
  await inbound('booking-success',pilotPhone,instant(),'CONFIRMAR OS-123');
  assert.match(jobs[17][3],/Registrei sua resposta/);
  assert.doesNotMatch(jobs[17][3],/agendado|reservado/);
  await inbound('booking-success',pilotPhone,instant(),'CONFIRMAR OS-123');
  assert.equal(jobs.length,18);
  appointmentHandled=false;
  await inbound('unknown-price',pilotPhone,instant(),'Quanto custa para instalar?');
  assert.match(jobs[18][3],/confirmar essa informação com a equipe/);
  assert.doesNotMatch(jobs[18][3],/R\$/);
  chats.delete(pilotPhone);
  await inbound('schedule-request',pilotPhone,instant(),'Quero agendar uma visita');
  assert.match(jobs[19][3],/Nenhum horário foi reservado/);
  chats.delete(pilotPhone);
  await inbound('unplug-risk',pilotPhone,instant(),'Tem água perto da tomada');
  assert.match(jobs[20][3],/apenas se puder fazer isso sem contato com água/);
  assert.equal(chatQueuePriority(chatQueueSummary(chats.get(pilotPhone)),Date.now()).handoff,true);

  chats.delete(pilotPhone);
  failReservation=true;
  const stamp=instant();
  assert.equal((await inbound('repairable',pilotPhone,stamp,'Oi')).status,503);
  assert.equal(jobs.length,21);
  assert.equal(chats.get(pilotPhone).messages.length,1);
  assert.equal((await inbound('repairable',pilotPhone,stamp,'Oi')).status,200);
  assert.equal(jobs.length,22);
  assert.match(jobs[21][3],/Como posso ajudar/);

  failDispatch=true;
  assert.equal((await inbound('do-not-retry',pilotPhone,instant(),'Quero instalar um ar')).status,200);
  assert.equal(chats.get(pilotPhone).messages.at(-1).status,'unknown');
  await inbound('do-not-retry',pilotPhone,instant(),'Quero instalar um ar');
  assert.equal(jobs.length,23);
  assert.equal(chatQueuePriority(chatQueueSummary(chats.get(pilotPhone)),Date.now()).deliveryIssue,'uncertain');
  const actor={username:"humano",displayName:"Equipe",role:"Atendente",admin:true,writeSectors:[],sectors:[]};
  const operator=(command)=>chats.set(pilotPhone,applyChatCommand(chats.get(pilotPhone),actor,command,new Date().toISOString()).chat);
  failDispatch=false;chats.delete(pilotPhone);
  const before=jobs.length;
  beforeConnectorGate=()=>{
    operator({requestId:"b3a5d6a5-bcbb-4f1f-a786-97dbabb931c4",action:"claim"});
    // Releasing again does not replay the already cancelled inbound turn.
    operator({requestId:"b3a5d6a5-bcbb-4f1f-a786-97dbabb931c5",action:"bot",paused:false});
  };
  await inbound("hold-before-connector",pilotPhone,instant(),"Quero instalar um ar");
  beforeConnectorGate=undefined;
  await inbound("hold-before-connector",pilotPhone,instant(),"Quero instalar um ar");
  assert.equal(jobs.length,before);
  const blocked=chats.get(pilotPhone).messages.find(m=>m.id==="local:hold-before-connector");
  assert.equal(blocked.direction,"event");
  assert.equal(blocked.status,"blocked-human");
  assert.match(blocked.text,/não enviada/);

  chats.delete(pilotPhone);
  const questionTime = instant();
  beforeConnectorGate = async () => {
    const external = {...outgoing, data:{...outgoing.data,
      key:{...outgoing.data.key,id:"resposta-externa",remoteJid:pilotPhone+"@s.whatsapp.net"},
      messageTimestamp:questionTime+1}};
    assert.equal((await webhook(external)).status,200);
  };
  await inbound("pergunta-respondida",pilotPhone,questionTime,"Quero instalar um ar");
  beforeConnectorGate = undefined;
  assert.equal(jobs.length,before);
  assert.equal(chats.get(pilotPhone).messages.find(m=>m.id==="local:pergunta-respondida").status,"blocked-context");
  chats.delete(pilotPhone);
  afterConnectorGate=()=>{
    const dispatching=chats.get(pilotPhone).messages.find(m=>m.id==="local:hold-after-connector");
    assert.equal(dispatching.status,"dispatching");
    operator({requestId:"b3a5d6a5-bcbb-4f1f-a786-97dbabb931c6",action:"send",text:"Vou atender por aqui."});
  };
  await inbound("hold-after-connector",pilotPhone,instant(),"Quero instalar um ar");
  afterConnectorGate=undefined;
  await inbound("hold-after-connector",pilotPhone,instant(),"Quero instalar um ar");
  assert.equal(jobs.length,before+1);
  const after=chats.get(pilotPhone);
  assert.equal(after.assignee,actor.username);
  assert.equal(after.messages.find(m=>m.id==="local:hold-after-connector").status,"accepted");
  assert.equal(after.messages.find(m=>m.actor===actor.username&&m.direction==="out").status,"processing");
  assert.equal(after.intake.lastQuestion,undefined);


  // With the pilot allowlist unset, a real inbound may use the configured menu.
  chats.delete(otherPhone);
  settings={...settings,botTestPhone:undefined,profile:{welcomeMenu:true,departments:["Geral","Técnico"]}};
  const beforeMenu=jobs.length;
  await inbound("welcome-menu",otherPhone,instant(),"Olá!");
  assert.equal(jobs.length,beforeMenu+1);
  assert.match(jobs.at(-1)[3],/Seja bem-vindo/);
  const menuText=jobs.at(-1)[3];
  chats.get(otherPhone).stage = "Concluído";
  await inbound("automatic-echo",otherPhone,instant(),menuText);
  assert.equal(jobs.length,beforeMenu+1);
  assert.equal(chats.get(otherPhone).messages.at(-1).id,"automatic-echo");
  assert.equal(chats.get(otherPhone).stage,"Concluído");
  chats.delete(otherPhone);
  await inbound("welcome-menu-again",otherPhone,instant(),"Olá!");
  await inbound("valid-choice",otherPhone,instant(),"3");
  assert.match(jobs.at(-1)[3],/acontecendo com o aparelho/);
  assert.equal(chats.get(otherPhone).sector,"Técnico");
  await inbound("marketing-refusal",otherPhone,instant(),"Não quero receber promoções");
  assert.equal(chats.get(otherPhone).marketingConsent.status,"revoked");



});

test('provisioning verifies the tenant origin and leaves other provider instances unchanged', async () => {
  const file = new URL('../app/api/atendimento/recebimento/route.ts', import.meta.url);
  const source = stripTypeScriptTypes(await readFile(file, 'utf8')).replace(/^import .*;$/gm, '').replace(/^export /gm, '');
  let lastWebhook, writeCount=0;
  const handle = runInNewContext(source+'\nPOST', {
    URL, process:{env:{PROAR_WHATSAPP_WEBHOOK_BASE_URL:'https://proar.online'}}, tenantSlugFromHost, chatWebhookToken,
    NextResponse:{json:(body, init)=>({body,status:init?.status??200})},
    chatAccess:()=>({companyId:'fixture-a',actor:{admin:true},session:{companySlug:'empresa-a'}}),
    assertActiveWhatsAppCompany:async id=>assert.equal(id,'fixture-a'),
    evolutionConnection:async id=>({config:{id}}), requiredSecret:()=> 'fixture-secret'.repeat(3),
    evolutionRequestWithConfig:async (config,action,payload)=>{
      assert.equal(config.id,'fixture-a');
      if(action==='webhook/set'){lastWebhook=payload.webhook;writeCount++;}
      return {webhook:lastWebhook};
    },
  });
  function configure(origin) {
    return handle({nextUrl:new URL(origin),headers:new Headers({origin,'sec-fetch-site':'same-origin'})});
  }
  assert.equal((await configure('https://empresa-b.proar.online')).status,403);
  assert.equal(writeCount,0);
  assert.equal((await configure('https://empresa-a.proar.online')).status,200);
  assert.equal(lastWebhook.url,'https://empresa-a.proar.online/api/whatsapp/web/events/fixture-a');
  assert.deepEqual(Array.from(lastWebhook.events),['MESSAGES_UPSERT','MESSAGES_UPDATE']);
  assert.equal((await configure('https://proar.online')).status,200);
  assert.equal(lastWebhook.url,'https://proar.online/api/whatsapp/web/events/fixture-a');
  assert.equal(writeCount,2);
});

test('leak follow-up advances the conversation immediately without repeating the same response', () => {
  const start = Date.parse("2026-11-25T15:00:00Z");
  const now = start + 10_000, since = new Date(start).toISOString();
  const at = n => new Date(start + n*1000).toISOString();
  const incoming = (id,text,n) => ({id,text,direction:"in",at:at(n)});
  const automated = (id,plan,n) => ({id,text:plan.reply,direction:"out",actor:"local-assistant",at:at(n),assistantReplyKey:plan.key});
  const list = [incoming("a","Meu ar está pingando",1)];
  const a = eventReplyPlan(list,"a",since,now);
  assert.equal(localTriage(list[0].text).sector,"Técnico");
  assert.match(a.reply,/unidade de dentro ou da unidade de fora/);
  list.push(automated("reply-a",a,2),incoming("b","Preciso de ajuda, meu ar está pingando",3));
  assert.equal(eventReplyPlan(list,"b",since,now),null);
  list.push(incoming("c","É pela unidade de dentro",4));
  const c = eventReplyPlan(list,"c",since,now);
  assert.equal(c.first,false);
  assert.match(c.reply,/pingando pela unidade de dentro/);
  assert.doesNotMatch(c.reply,/^Olá!|unidade de dentro ou/);
  list.push(automated("reply-c",c,5),incoming("d","É um Elgin, estou em Mirassol no bairro Centro",6));
  const d = eventReplyPlan(list,"d",since,now);
  assert.equal(d.key,"leak:complete");
  assert.doesNotMatch(d.reply,/Elgin|Mirassol|horário/);
  list.push(automated("reply-d",d,7),incoming("e","Tem cheiro de queimado",8));
  assert.match(eventReplyPlan(list,"e",since,now).reply,/interrompa o uso/);
  const chase = incoming("f", "Não esquece de mim! Algum retorno?", 9);
  assert.equal(eventReplyPlan([chase], "f", since, now), null);
});

test('installation follow-up uses a new BTU detail instead of asking for it again', () => {
  const since="2026-11-25T15:00:00Z", now=Date.parse("2026-11-25T15:01:00Z");
  const initial={id:"i",direction:"in",at:"2026-11-25T15:00:05Z",text:"Vocês fazem instalação?"};
  const first=eventReplyPlan([initial],"i",since,now);
  assert.match(first.reply,/capacidade do aparelho em BTUs/);
  const messages=[initial,{id:"out",direction:"out",actor:"local-assistant",text:first.reply,assistantReplyKey:first.key,at:"2026-11-25T15:00:06Z"},{id:"j",direction:"in",text:"22 mil",at:"2026-11-25T15:00:07Z"}];
  const second=eventReplyPlan(messages,"j",since,now);
  assert.match(second.reply,/cidade e o bairro/);
  assert.doesNotMatch(second.reply,/BTUs|^Olá!/);
});

test('short answers are grounded in the immediately preceding accepted assistant question', () => {
  const since="2026-11-25T22:00:00Z", now=Date.parse("2026-11-25T22:30:20Z");
  const at = (n) => new Date(now-8000+n).toISOString();
  const input = (id,text,n) => ({id,text,direction:"in",at:at(n)});
  const prompt = (key,n,props={}) => ({id:"reply"+n,text:"Pergunta",direction:"out",at:at(n),actor:"local-assistant",assistantReplyKey:key,status:"accepted",...props});
  const a = input("start","Ar condicionado pingando",1);
  const where = prompt("leak:where",250);
  const short = input("short","Dentro!",200);
  assert.equal(eventReplyPlan([a,where,short],"short",since,now).key,"leak:inside");
  assert.equal(eventReplyPlan([a,where,{...short,text:"Fora"}],"short",since,now).key,"leak:outside");
  assert.equal(eventReplyPlan([a,where,{...short,text:"Nas duas"}],"short",since,now).key,"leak:both");
  assert.equal(eventReplyPlan([a,where,{...short,text:"Sim"}],"short",since,now).key,"leak:clarify");
  assert.equal(eventReplyPlan([a,where,{...short,at:at(-1001)}],"short",since,now),null);
  assert.equal(eventReplyPlan([a,{...where,deliveryStatus:"failed"},short],"short",since,now),null);
  assert.equal(eventReplyPlan([a,where,input("other","Vocês fazem instalação?",270),short],"short",since,now),null);
  assert.equal(eventReplyPlan([short],"short",since,now),null);
  const done = input("place","É um Elgin, estou em Mirassol no bairro Centro",400);
  assert.equal(eventReplyPlan([a,where,short,prompt("leak:inside",300),done],"place",since,now).key,"leak:complete");
  const outside = {...short,text:"Fora"};
  const on = input("timing","Só ligado",400);
  assert.equal(eventReplyPlan([a,where,outside,prompt("leak:outside",300),on],"timing",since,now).key,"leak:place");
  const install = input("install","Instalação de 12 mil em Mirassol",1);
  const yes = input("yes","Sim",400);
  const plan = eventReplyPlan([install,prompt("installation:110",300),yes],"yes",since,now);
  assert.equal(plan.key,"installation:111");
  assert.doesNotMatch(plan.reply,/preço|horário confirmado/i);
});

test('town, neighborhood and site details progress separately in natural service messages', () => {
  const since="2026-11-25T22:00:00Z", now=Date.parse("2026-11-25T22:01:00Z");
  const m = (id,text,offset) => ({id,text,direction:"in",at:new Date(now-30000+offset*1000).toISOString()});
  const a=m("symptom","Está pingando pela unidade interna",1), b=m("town","Bálsamo",2), c=m("district","Centro",3), d=m("school","Escola municipal",4), e=m("room","Sala 12",5);
  const idea = (messages,turn) => eventReplyPlan(messages,turn.id,since,now);
  assert.equal(idea([a,b],b).key,"leak:neighborhood");
  assert.equal(idea([a,c],c).key,"leak:city");
  assert.equal(idea([a,b,c],c).key,"leak:brand");
  assert.equal(idea([a,b,c,d],d).reply,"Qual é o nome da escola?");
  assert.equal(idea([a,b,c,{...d,text:"Escola Municipal Aurora"},e],e).key,"leak:complete");
  assert.equal(idea([d],d).key,"sector:Geral");
});

test('an unknown needed detail or explicit request for a person flags a real handoff, not a repeated question', () => {
  const since="2026-11-25T22:00:00Z", now=Date.parse("2026-11-25T22:01:00Z");
  const a={id:"ask",direction:"out",actor:"local-assistant",assistantReplyKey:"leak:school",status:"accepted",at:"2026-11-25T22:00:02Z",text:"Qual é o nome da escola?"};
  const b={id:"answer",direction:"in",at:"2026-11-25T22:00:04Z",text:"Não lembro o nome"};
  assert.equal(eventReplyPlan([a,b],b.id,since,now).handoff,true);
  assert.equal(eventReplyPlan([{...b,text:"Pode me ligar?"}],b.id,since,now).handoff,true);
  assert.equal(eventReplyPlan([a,{...b,text:"Pode parar de enviar mensagens?"}],b.id,since,now),null);
});

test('a plain point uses the latest pending service but does not start an unrelated or handled chat', () => {
  const since="2026-11-25T22:22:00Z", now=Date.parse("2026-11-25T22:36:00Z");
  const m=(id,text,minute,fields={})=>({id,text,direction:"in",at:new Date(now-minute*60000).toISOString(),...fields});
  const point=m("p",".",0);
  const details=[m("report","Está pingando pela unidade de dentro",27),m("location","Sou de Bálsamo bairro Centro",27),m("school","Escola Modesto de Bálsamo",20)];
  const plan=(rows,event=point)=>eventReplyPlan([...rows,event],event.id,since,now);
  assert.equal(plan(details).key,"leak:site-room");
  assert.equal(plan([]),null);
  assert.equal(plan([m("note","Oi",3)]),null);
  assert.equal(plan([m("old","Ar condicionado pingando",46)]),null);
  assert.equal(plan([...details,m("human","Qual a sala?",1,{direction:"out",actor:"atendente"})]),null);
  const answered=m("asked","Em qual sala ou setor fica o aparelho?",2,{direction:"out",actor:"local-assistant",assistantReplyKey:"leak:site-room",providerMessageId:"wa-asked",status:"accepted"});
  assert.equal(plan([...details,answered],{...point,replyToId:"wa-asked"}).key,"leak:site-room");
  assert.equal(plan([...details,{...answered,assistantNudge:true}]),null);
  assert.equal(plan([...details,m("unrelated","Preciso instalar um ar de 12 mil",1)],{...point,replyToId:"school"}),null);
});

test('technical intake advances terse turns without repeating collected location data', () => {
  const now = Date.parse("2026-11-25T22:55:00Z"), since="2026-11-25T22:50:00Z";
  const messages=[];
  let intake;
  const step=(id,text,mediaKind)=>{
    const at=new Date(now-30_000+messages.length*1000).toISOString();
    messages.push({id,text,mediaKind,at,direction:"in"});
    intake=updateServiceIntake(intake,messages,id);
    const plan=pilotReplyPlan(messages,id,since,now,false,false,intake);
    if(plan) messages.push({id:"r"+id,text:plan.reply,at,direction:"out",actor:"local-assistant",status:"accepted",assistantReplyKey:plan.key});
    return plan;
  };
  assert.match(step("1","Meu ar não gela").reply,/Desde quando/);
  assert.match(step("2","Desde ontem").reply,/qual cidade/);
  assert.match(step("3","Sou de Bálsamo, bairro Centro").reply,/endereço ou o nome da unidade/);
  assert.match(step("4","Rua Central, 171").reply,/marca ou o modelo/);
  assert.equal(step("5","É Elgin").handoff,true);
  assert.equal(intake.appliance,"elgin");
  assert.equal(intake.city,"Bálsamo");
  assert.equal(intake.district,"Centro");
  assert.deepEqual(intake.pending,[]);
});

test('the real photo, room and quoted school reply stay attached to the correct questions', () => {
  const now=Date.parse("2026-11-25T23:03:30Z"), since="2026-11-25T22:59:30Z";
  const messages=[];
  let intake;
  const step=(id,text,fields={})=>{
    const at=new Date(now-20_000+messages.length*1000).toISOString();
    messages.push({id,text,at,direction:"in",...fields});
    intake=updateServiceIntake(intake,messages,id);
    const plan=pilotReplyPlan(messages,id,since,now,false,false,intake);
    if(plan) messages.push({id:"r"+id,providerMessageId:"wa-"+id,text:plan.reply,at,direction:"out",actor:"local-assistant",status:"accepted",assistantReplyKey:plan.key});
    return plan;
  };
  step("1","Ar condicionado pingando");
  step("2","Dentro");
  step("3","Bairro centro Bálsamo");
  assert.match(step("4","Escola municipal de bálsamo").reply,/nome da escola ou o endereço/);
  const photo=step("5","Mensagem sem texto. Consulte o anexo no WhatsApp.",{mediaKind:"foto"});
  assert.equal(photo.key,"anexo:foto");
  assert.ok(intake.pending.includes("endereço ou nome da unidade"));
  assert.match(step("6","Sala infantil 1").reply,/Anotei a sala.*nome da escola/);
  assert.equal(intake.room,"Sala infantil 1");
  assert.match(step("7","Escola modesto",{replyToId:"wa-4"}).reply,/Desde quando/);
  assert.equal(intake.site,"Escola modesto");
  assert.equal(intake.district,"centro");
  assert.equal(intake.city,"Bálsamo");
});

test('a follow-up acknowledgement is limited to a fresh, unclaimed transfer', () => {
  const now=Date.parse("2026-11-25T23:04:00Z");
  const oldAt=new Date(now-1000).toISOString(), at=new Date(now).toISOString();
  const event={id:"quoted-name",direction:"in",text:"Modesto",replyToId:"a-real-question",at};
  const chat={botPaused:true,assistantHandoffAt:oldAt,stage:"Novo contato",messages:[
    {id:"q",providerMessageId:"a-real-question",direction:"out",actor:"local-assistant",assistantReplyKey:"leak:school",status:"accepted",at:oldAt,text:"Qual é o nome da escola?"},
    event,
  ]};
  assert.equal(handoffSupplementPlan(chat,event.id,now).key,"suplemento:unidade");
  for (const fields of [{assignee:"tecnico"},{optOut:true},{assistantHandoffAt:undefined},{stage:"Concluído"}]) {
    assert.equal(handoffSupplementPlan({...chat,...fields},event.id,now),null);
  }
  const staff={id:"staff",direction:"out",actor:"staff",at:oldAt,text:"Estou acompanhando."};
  assert.equal(handoffSupplementPlan({...chat,messages:[chat.messages[0],staff,event]},event.id,now),null);
  assert.equal(handoffSupplementPlan({...chat,messages:[chat.messages[0],{...event,replyToId:"unknown"}]},event.id,now),null);
});

test('keeps the technical request through a side question and updates corrected customer facts', () => {
  const now=Date.parse("2026-11-26T00:00:00Z"), activatedAt="2026-11-25T23:50:00Z";
  const messages=[];
  let intake;
  const step=(id,text)=>{
    const at=new Date(now-50_000+messages.length*1000).toISOString();
    messages.push({id,text,at,direction:"in"});
    intake=updateServiceIntake(intake,messages,id);
    const plan=pilotReplyPlan(messages,id,activatedAt,now,false,false,intake);
    if(plan){
      messages.push({id:"r"+id,text:plan.reply,at,direction:"out",actor:"local-assistant",status:"accepted",assistantReplyKey:plan.key});
      intake=recordIntakeReply(intake,plan.key,plan.reply,at,plan.handoff);
    }
    return plan;
  };
  assert.match(step("a","Meu ar está pingando").reply,/visita técnica/);
  assert.equal(step("b","Dentro").reply.split("?").length-1,1);
  const aside=step("c","Vocês também fazem instalação?");
  assert.match(aside.reply,/fazemos instalação.*Voltando.*qual cidade/);
  assert.equal(intake.service,"Avaliação técnica");
  assert.match(intake.symptom,/pingando/);
  assert.match(step("d","Bálsamo").reply,/qual bairro/);
  step("e","Centro");
  assert.match(step("f","Corrigindo, cidade de Mirassol").reply,/atualizei a cidade.*qual bairro/);
  assert.equal(intake.city,"Mirassol");
  assert.equal(intake.district,undefined);
  assert.match(step("g","Estou preocupado").reply,/Entendo a sua preocupação.*qual bairro/);
  assert.ok(intake.responses.map(row=>row.key).includes("assunto:retomar"));
  assert.match(intake.lastQuestion,/qual bairro/i);
});

test('pilot installation collects separate turns instead of treating the city as a complete address', () => {
  const now=Date.parse("2026-11-26T00:00:00Z"), activation="2026-11-25T23:50:00Z";
  const history=[];
  let intake;
  const run=(text)=>{
    const id="i"+history.length,at=new Date(now-30_000+history.length*1000).toISOString();
    history.push({id,text,at,direction:"in"});
    intake=updateServiceIntake(intake,history,id);
    const p=pilotReplyPlan(history,id,activation,now,false,false,intake);
    if(p)history.push({id:"out"+id,text:p.reply,at,direction:"out",actor:"local-assistant",assistantReplyKey:p.key,status:"accepted"});
    return p;
  };
  assert.match(run("Preciso de orçamento de instalação").reply,/BTUs/);
  assert.match(run("12 mil").reply,/cidade/);
  assert.match(run("Bálsamo").reply,/bairro/);
  assert.match(run("Centro").reply,/tubulação de cobre/);
  assert.equal(run("Não").handoff,true);
  assert.equal(intake.capacity,"12 mil");
  assert.equal(intake.infrastructure,"Não informada como existente");
});

test('triage separates licitação, maintenance and scheduling with no promises', () => {
  const text="Meu ar está pingando e quero agendar. Vocês participam de licitação?";
  assert.deepEqual(detectChatIntents(text),["Licitação","Agendamento","Manutenção"]);
  const now=Date.parse("2026-11-25T23:05:30Z");
  const messages=[{id:"mixed-pilot",text,at:new Date(now-1000).toISOString(),direction:"in"}];
  const intake=updateServiceIntake(undefined,messages,"mixed-pilot");
  assert.deepEqual(intake.intents,detectChatIntents(text));
  const plan=pilotReplyPlan(messages,"mixed-pilot","2026-11-25T23:00:00Z",now,false,false,intake);
  assert.match(plan.reply,/licitação.*agenda.*vazamento.*visita técnica/);
  assert.match(plan.reply,/Nenhuma visita foi reservada/);
  assert.equal(plan.handoff,true);
});

test('after-hours reply uses saved Brasília hours and never assumes an unconfigured schedule', () => {
  const hours = validateBusinessHours([{day:3,opens:"08:00",closes:"18:00"},{day:6,opens:"08:00",closes:"12:00"}]);
  assert.equal(businessHoursNotice(undefined,new Date("2026-11-25T23:00:00Z")),null);
  assert.equal(businessHoursNotice(hours,new Date("2026-11-25T17:00:00Z")),null);
  assert.match(businessHoursNotice(hours,new Date("2026-11-25T23:00:00Z")).text,/sábado às 08:00/);
  assert.match(businessHoursNotice(hours,new Date("2026-11-25T10:00:00Z")).text,/hoje às 08:00/);
  assert.throws(()=>validateBusinessHours([{day:2,opens:"21:00",closes:"08:00"}]),/Horário inválido/);
});


test('cooling issue accepts a short duration and continues without restarting intake', () => {
  const now=Date.parse("2026-11-26T18:10:00Z"), activatedAt="2026-11-26T18:00:00Z";
  const messages=[];
  let intake;
  function step(id,text,fields={}) {
    const at=new Date(now-20_000+messages.length*1000).toISOString();
    messages.push({id,text,at,direction:"in",...fields});
    intake=updateServiceIntake(intake,messages,id);
    const plan=pilotReplyPlan(messages,id,activatedAt,now,false,false,intake);
    if(plan) messages.push({id:"r"+id,providerMessageId:"wa-"+id,text:plan.reply,at,direction:"out",actor:"local-assistant",status:"accepted",assistantReplyKey:plan.key});
    return plan;
  }
  assert.match(step("hello","Oi").reply,/Como posso ajudar/);
  assert.equal(step("symptom","Não está gelando").key,"tecnico:inicio");
  assert.equal(step("duration","Uma semana").key,"tecnico:cidade");
  assert.equal(intake.since,"Uma semana");
  assert.ok(!intake.pending.includes("quando começou"));
  step("correction","3 dias.",{replyToId:"wa-symptom"});
  assert.equal(intake.since,"3 dias");
  assert.equal(step("town","Mirassol").key,"tecnico:bairro");
  step("different-question","Uma semana");
  assert.equal(intake.since,"3 dias");
});

test('tá gelando wording is classified as maintenance, not equipment or a new topic', () => {
  assert.ok(detectChatIntents("Meu ar condicionado não tá gelando").includes("Manutenção"));
});

test('preserves captions and quoted references for wrapped media in both directions', () => {
  for (const fromMe of [false, true]) {
    const parse = fromMe ? parseEvolutionOutbound : parseEvolutionInbound;
    const row = { key: { id: 'media-1', remoteJid: '5517999990000@s.whatsapp.net', fromMe },
      messageTimestamp: Math.floor(Date.now() / 1000) };
    const payload = { instance: 'test', event: 'messages.upsert', data: { ...row,
      message: { ephemeralMessage: { message: { documentWithCaptionMessage: { message: {
        documentMessage: { caption: 'Segue a ordem de serviço', fileName: 'os.pdf', contextInfo: { stanzaId: 'quote-1' } },
      } } } } } } };
    assert.equal(parse(payload, 'another-tenant').length, 0);
    const [document] = parse(payload, 'test');
    assert.equal(document.text, 'Segue a ordem de serviço');
    assert.equal(document.mediaKind, 'documento');
    assert.equal(document.mediaFileName, 'os.pdf');
    assert.equal(document.replyToId, 'quote-1');
    const [video] = parse({ ...payload, data: { ...row, message: {
      conversation: ' ', videoMessage: { caption: 'Vídeo do equipamento' },
    } } }, 'test');
    assert.equal(video.text, 'Vídeo do equipamento');
    assert.equal(video.mediaKind, 'vídeo');
    const [option] = parse({ ...payload, data: { ...row, message: {
      listResponseMessage: { title: 'Agendar visita', singleSelectReply: { selectedRowId: 'internal-id' } },
    } } }, 'test');
    assert.equal(option.text, 'Agendar visita');
  }
});

test("a mesma saída do WhatsApp Web aparece uma vez por empresa, mesmo com telefone e ID iguais", async () => {
  const file = new URL('../app/api/whatsapp/web/events/[companyId]/route.ts', import.meta.url);
  const source = stripTypeScriptTypes(await readFile(file, 'utf8')).replace(/^import .*;$/gm, '').replace(/^export /gm, '');
  const chats = new Map();
  const secret = "fixture-segura".repeat(4);
  const handler = runInNewContext(source+'\nPOST', {
    NextResponse: {json: (body, init) => ({body, status:init?.status ?? 200})},
    validChatWebhookToken, parseEvolutionInbound, parseEvolutionOutbound, parseEvolutionDelivery,
    chronologicalMessages, insertObservedMessage, structuredClone, requiredSecret: () => secret,
    assertActiveWhatsAppCompany: async () => {}, recordWhatsAppSync: async () => {},
    evolutionConnection: async company => ({config:{instance:company}}),
    changeChat: async (company, phone, change) => {
      const key = company + "/" + phone;
      const next = change(chats.get(key));
      if (next) chats.set(key,next);
      return {chat:next || chats.get(key),changed:Boolean(next)};
    },
  });
  function observe(company, instance, text) {
    const body = {event:"MESSAGES_UPSERT", instance, data:{key:{id:"fixture-external",fromMe:true,remoteJid:"5517999990000@s.whatsapp.net"},messageTimestamp:1797100000,message:{conversation:text}}};
    return handler({headers:new Headers({"x-proar-webhook-secret":chatWebhookToken(company,secret)}),text:async()=>JSON.stringify(body)}, {params:{companyId:company}});
  }
  assert.equal((await observe("alfa","beta","Instância incorreta")).status,403);
  for (const company of ["alfa","beta"]) {
    for (let attempt=0; attempt<2; attempt++) {
      const response = await observe(company,company,company);
      assert.equal(response.status,200);
      assert.equal(response.body.outgoing,1);
      assert.equal(response.body.outgoingInserted,attempt === 0 ? 1 : 0);
    }
    const messages=chats.get(company+"/5517999990000").messages;
    assert.equal(messages.length,1);
    const [message]=messages;
    assert.deepEqual([message.direction,message.actor,message.text,message.providerMessageId],["out","WhatsApp Web",company,"fixture-external"]);
  }
  assert.equal(chats.size,2);
});

test("lote misto conserva entradas, saídas externas e recibos após a posição 50", () => {
  const instance = "empresa-ficticia";
  const rows = Array.from({ length: 64 }, (_, i) => ({
    key: { id: "lote-" + i, remoteJid: "5517999990000@s.whatsapp.net", fromMe: i % 2 === 1 },
    message: { conversation: "Mensagem fictícia " + i },
    messageTimestamp: 1797100000 + i
  }));
  const event = { instance, event: "messages.upsert", data: rows };
  const incoming = parseEvolutionInbound(event, instance);
  const outgoing = parseEvolutionOutbound(event, instance);
  assert.equal(incoming.length, 32);
  assert.equal(outgoing.length, 32);
  assert.equal(incoming.at(-1).id, "lote-62");
  assert.equal(outgoing.at(-1).id, "lote-63");
  assert.equal(parseEvolutionInbound(event, "outra-empresa").length, 0);
  const receipts = parseEvolutionDelivery({ ...event, event: "messages.update",
    data: rows.map(row => ({ key: row.key, status: "READ" })) }, instance);
  assert.equal(receipts.length, 32);
  assert.equal(receipts.at(-1).providerMessageId, "lote-63");
});

test("103 classifica documentos e acertos financeiros preservando urgências e outros assuntos", () => {
  for (const text of ["segunda via da fatura", "aguardando reembolso", "estorno em aberto", "notas fiscais"]) {
    assert.equal(localTriage(text).sector, "Financeiro");
  }
  assert.equal(localTriage("segunda via do contrato").sector, "PMOC");
  assert.equal(localTriage("estorno e cheiro de queimado").sector, "Técnico");
});

test("179: pedido posterior à confirmação restaura o status da visita e preserva horário e histórico", async () => {
  const actions = await import("../lib/chatdesk-actions.ts");
  const source = stripTypeScriptTypes(await readFile(new URL("../lib/chatdesk-appointment-reply.ts", import.meta.url),"utf8"))
    .replace(/^import .*;$/gm,"").replace(/^export /gm,"");
  const companyId = "fixture-agenda", phone = "5517999990000";
  const now = Date.now(), at = offset => new Date(now + offset).toISOString();
  let state = {_companyId:companyId,_revision:1, customers:[{id:"C",phone}],moduleRecords:{},serviceOrders:[{
    id:"OS-A",customerId:"C",date:at(3*86400000).slice(0,10),time:"10:00",status:"Reagendada"
  }]};
  const job = {companyId,sourceId:actions.appointmentSource(state.serviceOrders[0]),status:"accepted",createdAt:at(-60000)};
  const record = runInNewContext(source+"\nrecordAppointmentReply",{
    ...actions,structuredClone,PRIMARY_DATABASE_URL:"fixture:primary",resolveTenantDb:async()=>({url:"fixture:rest",key:"fixture"}),
    tenantHeaders:()=>({}),evolutionJobId:()=>"fixture-job",
    prepareOperationalState:(previous,next,actor)=>{assert.equal(actor.can("os.editar"),true);assert.equal(actor.can("clientes.editar"),false);return next;},
    databaseFetch:async(url,options)=>{
      if(options.method==="PATCH"){assert.ok(url.includes("eq."+state._revision));state=JSON.parse(options.body).payload;return {ok:true,json:async()=>[state]};}
      return {ok:true,json:async()=>[{payload:url.includes("fixture-job")?job:state}]};
    }
  });
  const event = (id,verb,offset) => ({id,phone,text:verb+" #OS-A",at:at(offset)});
  assert.equal(await record(companyId,event("1","CONFIRMAR",-10000)),true);
  assert.equal(state.serviceOrders[0].status,"Cliente confirmado");
  const change = event("2","REAGENDAR",-5000);
  assert.equal(await record(companyId,change),true);
  const os = state.serviceOrders[0];
  assert.deepEqual([os.status,os.time,os.appointmentConfirmation],["Reagendada","10:00","Reagendamento solicitado"]);
  assert.deepEqual(os.timeline.map(row=>row.status),["Cliente confirmado","Reagendada"]);
  assert.equal(await record(companyId,change),false);
  assert.equal(await record(companyId,event("3","CONFIRMAR",-8000)),false);
  assert.equal(state._revision,3);
});
