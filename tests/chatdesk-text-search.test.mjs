import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyMessageFilters, matchesConversationSearch, matchesMessageFilters, matchesMessageSearch, savedAttendanceSearches } from "../lib/chatdesk-text-search.ts";
import { parseEvolutionInbound, parseEvolutionOutbound } from "../lib/chatdesk-events.ts";

test("a busca reconhece OS e dados de local e equipamento registrados na triagem", () => {
  const chat = {
    name: "Cliente fictício",
    phone: "5517991112222",
    orderId: "OS-42",
    intake: { address: "Rua Cristóvão", district: "Jardim União", site: "Unidade Azul", room: "Sala Técnica", appliance: "Elgin Eco", capacity: "12.000 BTUs" },
  };
  for (const query of ["os-42", "rua cristovao", "jardim uniao", "unidade azul", "sala tecnica", "elgin eco", "12.000 btus", "(17) 99111-2222"]) {
    assert.equal(matchesConversationSearch(chat, query), true, query);
  }
  assert.equal(matchesConversationSearch(chat, "outra unidade"), false);
});

test("remetente registrado combina com data local e tipo, sem incluir notas nem eventos", () => {
  const filters = { ...emptyMessageFilters, to: "2026-12-06", media: "documento", sender: "jose" };
  const message = { at: "2026-12-07T02:59:00Z", direction: "out", actor: "José", mediaKind: "documento" };
  assert.equal(matchesMessageFilters(message, filters), true);
  for (const direction of ["in", "note", "event"]) {
    assert.equal(matchesMessageFilters({ ...message, direction }, filters), false);
  }
  assert.equal(matchesMessageFilters({ ...message, at: "2026-12-07T03:00:00Z" }, filters), false);
  assert.equal(matchesMessageFilters({ ...message, mediaKind: "foto" }, filters), false);
});

test("nomes de documentos recebidos e enviados são pesquisáveis sem mudar o texto da mensagem", () => {
  for (const [fromMe, parse] of [[false, parseEvolutionInbound], [true, parseEvolutionOutbound]]) {
    const input = {
      instance: "fixture-a",
      event: "messages.upsert",
      data: {
        key: { id: "doc-id", fromMe, remoteJid: "5517991112222@s.whatsapp.net" },
        messageTimestamp: Date.now(),
        message: { documentWithCaptionMessage: { message: { documentMessage: { fileName: "pasta/Révisão.pdf" } } } },
      },
    };
    const [message] = parse(input, "fixture-a");
    assert.equal(message.mediaKind, "documento");
    assert.equal(message.mediaFileName, "Révisão.pdf");
    assert.equal(matchesMessageSearch(message, "revisao.pdf"), true);
    assert.equal(matchesMessageSearch(message, "pasta/"), false);
    assert.equal(message.text, "Mensagem sem texto. Consulte o anexo no WhatsApp.");
    assert.deepEqual(parse(input, "fixture-b"), []);
  }
});

test("buscas salvas valorizam a grafia original e removem termos repetidos ou inválidos", () => {
  assert.deepEqual(savedAttendanceSearches([" Orçamento ", true, "orcamento", "", "OS-42"]), ["Orçamento", "OS-42"]);
  assert.deepEqual(savedAttendanceSearches(null), []);
});

test("histórico de grupo exibe anexos e legendas uma vez, com autoria e horário corretos",async()=>{
 const {evolutionGroupHistory}=await import("../lib/chatdesk-events.ts");
 const group="123456@g.us",at=1700000000;
 const row=(id,message,fromMe=false)=>({key:{id,remoteJid:group,fromMe},message,messageTimestamp:at,pushName:"Pessoa fictícia"});
 const pdf=row("doc",{ephemeralMessage:{message:{documentWithCaptionMessage:{message:{documentMessage:{fileName:"pasta/Visita.pdf",caption:"Revisão da visita"}}}}}},true);
 const other={...pdf,key:{...pdf.key,id:"outro",remoteJid:"222222@g.us"}};
 const history=evolutionGroupHistory([other,pdf,{...pdf}, {...row("audio",{audioMessage:{}}),messageTimestamp:(at+1)*1000},row("oculto",{viewOnceMessage:{message:{imageMessage:{caption:"Privada"}}}})],group);
 assert.equal(history.length,3);
 const doc=history.find(item=>item.id==="doc");
 assert.deepEqual([doc.author,doc.mediaKind,doc.mediaFileName,doc.text],["Equipe","documento","Visita.pdf","Revisão da visita"]);
 assert.deepEqual([history.at(-1).mediaKind,history.at(-1).at,history.at(-1).author],["áudio",at+1,"Pessoa fictícia"]);
 assert.equal(history.find(item=>item.id==="oculto").text,"Anexo ou evento");
});

test("anexo sem legenda tem texto pesquisável, preserva legenda e diferencia conteúdo desconhecido", async () => {
  const {conversationMessageText, matchesMessageSearch} = await import("../lib/chatdesk-text-search.ts");
  const text = "Mensagem sem texto. Consulte o anexo no WhatsApp.";
  const pdf = {text, mediaKind:"documento", mediaFileName:"Proposta revisão.pdf"};
  assert.equal(conversationMessageText(pdf), "Anexo de documento · Proposta revisão.pdf");
  assert.equal(matchesMessageSearch(pdf,"revisao"),true);
  assert.equal(matchesMessageSearch(pdf,"sem texto"),false);
  assert.equal(matchesMessageSearch({text,mediaKind:"áudio"},"audio"),true);
  assert.equal(conversationMessageText({...pdf,text:"Segue o orçamento"}),"Segue o orçamento");
  assert.match(conversationMessageText({text}),/indisponível/);
  assert.equal(conversationMessageText(), "");
});

test("grupo combina participante, legenda ou nome de arquivo com o tipo escolhido", async()=>{
  const {matchesGroupMessage}=await import("../lib/chatdesk-text-search.ts");
  const message={author:"Técnica Júlia",text:"Casa de máquinas",mediaKind:"documento",mediaFileName:"Revisão.pdf"};
  for(const term of ["tecnica julia","maquinas","revisao",""]) assert.equal(matchesGroupMessage(message,term,"documento"),true);
  assert.equal(matchesGroupMessage(message,"julia","foto"),false);
  assert.equal(matchesGroupMessage(message,"outro",""),false);
});

test("histórico de grupo acrescenta página antiga sem duplicar a borda nem substituir a mensagem mais recente", async()=>{
  const {mergeGroupMessages}=await import("../lib/chatdesk-text-search.ts");
  const loaded=[{id:"b",at:20,text:"atual"},{id:"c",at:30,text:"novo"}];
  const older=[{id:"b",at:20,text:"anterior"},{id:"a",at:10,text:"antigo"}];
  const merged=mergeGroupMessages(loaded,older);
  assert.deepEqual(merged,[older[1],...loaded]);
  assert.deepEqual(mergeGroupMessages(merged,older),merged);
  assert.deepEqual(mergeGroupMessages(merged,[]),merged);
});

test("fila distingue DDD, aceita número local e reconhece prefixos internacionais explícitos", () => {
  const chats = ["5517991112222", "5511991112222", "17991112222", "351219876543"].map(phone => ({phone,name:"Cliente"}));
  const found = query => chats.filter(chat => matchesConversationSearch(chat,query)).map(chat=>chat.phone);
  for (const query of ["(17) 99111-2222","+55 (17) 99111-2222","0055 17 99111 2222","5517991112222"]) {
    assert.deepEqual(found(query),[chats[0].phone,chats[2].phone]);
  }
  assert.deepEqual(found("99111-2222"),chats.slice(0,3).map(chat=>chat.phone));
  assert.deepEqual(found("+351 21 987 6543"),[chats[3].phone]);
  assert.deepEqual(found("+17 99111-2222"),[chats[2].phone]);
  assert.deepEqual(found("5517991112"),[]);
});

test("fila encontra contatos gravados com prefixo internacional 00", () => {
  const contacts = ["00 55 (17) 99111-2222", "0055 (11) 99111-2222", "00351 21 987 6543"];
  const found = query => contacts.filter(phone => matchesConversationSearch({phone, name:"Contato fictício"}, query));
  for (const query of ["+55 17 99111-2222", "005517991112222", "(17) 99111-2222"]) {
    assert.deepEqual(found(query), [contacts[0]]);
  }
  assert.deepEqual(found("99111-2222"), contacts.slice(0,2));
  assert.deepEqual(found("+351 21 987 6543"), [contacts[2]]);
  assert.deepEqual(found("+55 21 987 6543"), []);
});

test("cartão preserva legenda nos filtros e identifica o arquivo ou os dois campos encontrados", async () => {
  const {queueMessagePreview} = await import("../lib/chatdesk-text-search.ts");
  const doc = {text:"Visita à unidade sul", mediaKind:"documento", mediaFileName:"Visita revisão.pdf"};
  assert.equal(queueMessagePreview(doc,""),doc.text);
  assert.equal(queueMessagePreview(doc,"sul"),doc.text);
  assert.equal(queueMessagePreview(doc,"revisao"),doc.mediaFileName);
  assert.equal(queueMessagePreview(doc,"visita"),doc.text+" · "+doc.mediaFileName);
  assert.equal(queueMessagePreview({...doc,text:""},"visita"),"Anexo de documento · "+doc.mediaFileName);
});

test("a fila e o destaque encontram frases quebradas entre linhas sem perder o trecho original", async () => {
  const {messageMatches, queueMessageMatch, queueMessagePreview} = await import("../lib/chatdesk-text-search.ts");
  const text = "📎 Revisão\r\n  final e revisao\u00a0final";
  const query = " revisão   final ";
  const message = {text, direction:"in", at:"2026-12-19"};
  assert.equal(queueMessageMatch([message], query, emptyMessageFilters, false), message);
  assert.deepEqual(messageMatches(text,query).map(([a,b])=>text.slice(a,b)), ["Revisão\r\n  final","revisao\u00a0final"]);
  assert.equal(queueMessagePreview(message,query), text);
  assert.deepEqual(savedAttendanceSearches([query,"revisao final"]), [query.trim()]);
});
