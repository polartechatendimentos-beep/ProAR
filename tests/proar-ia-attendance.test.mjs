import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {attendanceCopilot} from "../lib/proar-attendance-copilot.ts";
const number="551721222806",other="5517996736274",company="a",at="2026-12-26T18:00:00Z";
const message=(id,text,origin={channel:"principal",instance:"primary",accountNumber:number},direction="in",extra={})=>({id,text,origin,direction,at,...extra});
const chat=messages=>({companyId:company,phone:"5517999990000",name:"Cliente",sector:"Técnico",stage:"Novo",assignee:"",revision:1,botPaused:true,optOut:false,messages,requests:[],updatedAt:at});
test("context uses only verified instance, channel and owner; legacy/latest mismatch blocks drafting",()=>{
 const c=chat([message("1","Rua errada, Mirassol",{channel:"principal",instance:"primary",accountNumber:other}),message("2","Ar não gela")]);
 const r=attendanceCopilot(c,company,"principal",number);
 assert.equal(r.state,"ready");assert.equal(r.used,1);assert.doesNotMatch(r.summary,/Rua errada|Mirassol/);
 assert.equal(attendanceCopilot(c,"b","principal",number).state,"blocked");
 assert.equal(attendanceCopilot(c,company,"2",number).state,"blocked");
 assert.equal(attendanceCopilot(chat([message("1","Ar não gela",{})]),company,"principal",number).state,"blocked");
 assert.equal(attendanceCopilot({...c,optOut:true},company,"principal",number).state,"blocked");
});
test("requires new inbound and refuses hidden, opt-out and unknown media",()=>{
 const replied=chat([message("1","Ar não gela"),message("2","Em qual cidade?",undefined,"out")]);
 assert.equal(attendanceCopilot(replied,company,"principal",number).state,"none");
 assert.equal(attendanceCopilot(chat([message("1","Pare de mandar mensagens")]),company,"principal",number).state,"blocked");
 assert.equal(attendanceCopilot(chat([message("1","Ar não gela",undefined,"in",{hiddenLocally:{at,by:"gestor"}})]),company,"principal",number).state,"blocked");
 const media=attendanceCopilot(chat([message("1","Mensagem sem texto.",undefined,"in",{mediaKind:"áudio"})]),company,"principal",number);
 assert.match(media.reason,/não analisado/);assert.match(media.reply,/resumir por texto/);
});
test("triage recalls verified details and never invents code meaning, diagnosis or schedule confirmation",()=>{
 const c=chat([message("1","Ar não gela desde ontem"),message("2","Mirassol"),message("3","bairro Centro")]);
 const r=attendanceCopilot(c,company,"principal",number);
 assert.match(r.summary,/Mirassol/);assert.doesNotMatch(r.reply,/qual cidade|desde quando/i);
 const issue=attendanceCopilot(chat([message("1","Erro E4 Gree")]),company,"principal",number);
 assert.equal(issue.technicalLookup,true);assert.match(issue.reply,/modelo exato/i);
 const risk=attendanceCopilot(chat([message("1","Cheiro de queimado")]),company,"principal",number);
 assert.match(risk.reply,/Disjuntor|disjuntor/);
 const schedule=attendanceCopilot(chat([message("1","Quero agendar amanhã")]),company,"principal",number);
 assert.match(schedule.reply,/antes de confirmar/);
});
test("additional number works with same protections and suggestions remain drafts",()=>{
 const c={...chat([message("1","Obrigado",{channel:"2",instance:"commercial",accountNumber:other})]),channelId:"2"};
 assert.match(attendanceCopilot(c,company,"2",other).reply,/disposição/);
 assert.equal(attendanceCopilot(c,company,"2",number).state,"blocked");
 const ui=readFileSync(new URL("../app/atendimento/AttendanceCopilot.tsx",import.meta.url),"utf8");
 assert.doesNotMatch(ui,/\bfetch\(|command\(|\/api\/whatsapp/);assert.match(ui,/onDraft\(result.reply/);
 const global=readFileSync(new URL("../components/GlobalProarAssistant.tsx",import.meta.url),"utf8");
 assert.match(global,/if\(!eligible\|\|identity\?\.path!==path\)return null/);
});
