import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {parseCampaignCommand,applyCampaignCommand,parseCampaignFields} from "../lib/chatdesk-campaign-library.ts";
const id="11111111-1111-4111-8111-111111111111",at="2026-12-09T12:00:00Z";
const fields={name:"Preventiva",message:"Quer saber mais? Responda PARAR para não receber.",segment:{sector:"Comercial"},plannedDate:"2026-12-20"};
const empty={companyId:"empresa",revision:0,campaigns:[]};
const act=(s,operation,extra={})=>applyCampaignCommand(s,parseCampaignCommand({revision:s.revision,id,operation,...extra}).command,"admin",at);
test("ciclo editorial é auditado, sem envio e sem alteração do original",()=>{
 const draft=act(empty,"create",{fields});assert.equal(draft.campaigns[0].status,"draft");assert.equal(empty.campaigns.length,0);
 assert.throws(()=>act(draft,"approve"));
 const review=act(draft,"review");assert.throws(()=>act(review,"edit",{fields}));
 const approved=act(review,"approve");assert.equal(approved.campaigns[0].status,"approved");assert.equal(approved.revision,3);
 assert.deepEqual(approved.campaigns[0].history.map(e=>e.action),["create","review","approve"]);
 const reopened=act(approved,"reopen");assert.equal(reopened.campaigns[0].status,"draft");
 assert.equal(act(reopened,"archive").campaigns[0].status,"archived");
});
test("valida dados e não aceita comandos de envio ou mudanças durante decisão",()=>{
 assert.throws(()=>parseCampaignCommand({revision:0,id,operation:"send"}));
 assert.throws(()=>parseCampaignCommand({revision:0,id,operation:"create",fields,companyId:"outra"}));
 assert.throws(()=>parseCampaignCommand({revision:0,id,operation:"approve",fields}));
 assert.throws(()=>parseCampaignFields({...fields,plannedDate:"2026-02-30"}));
 assert.throws(()=>parseCampaignFields({...fields,segment:{stage:"inválido"}}));
 const d=act(empty,"create",{fields:{...fields,message:"Olá cliente!"}});
 assert.throws(()=>act(act(d,"review"),"approve"));
 assert.throws(()=>act(d,"create",{fields}));
});
test("API usa sessão, revisão otimista e não tem mecanismo de disparo",()=>{
 const api=readFileSync(new URL("../app/api/atendimento/campanhas/route.ts",import.meta.url),"utf8");
 assert.match(api,/!access\?\.actor\.admin/);const store=readFileSync(new URL("../lib/chatdesk-campaign-store.ts",import.meta.url),"utf8");assert.match(store,/previous.companyId!==companyId/);assert.match(api,/readCampaignState\(access.companyId\)/);assert.match(api,/revision!==state.revision/);assert.match(api,/commitJsonState/);assert.doesNotMatch(api,/dispatchEvolutionJob|sendMessage|cron/);
});

test("conferência agendada requer aprovação, horário válido e consulta real; não duplica nem autoriza envio",()=>{
 const approved=act(act(act(empty,"create",{fields}),"review"),"approve");
 const command={operation:"schedule_check",id,scheduledAt:"2026-12-10T12:00:00.000Z"};
 const scheduled=applyCampaignCommand(approved,parseCampaignCommand({...command,revision:approved.revision}).command,"admin",at);
 assert.equal(scheduled.campaigns[0].check.status,"scheduled");
 assert.throws(()=>applyCampaignCommand(scheduled,command,"admin",at));
 assert.throws(()=>applyCampaignCommand(scheduled,{operation:"check_audience",id},"admin",at,{complete:true,eligible:3}));
 const checked=applyCampaignCommand(scheduled,{operation:"check_audience",id},"admin",command.scheduledAt,{complete:true,eligible:3});
 assert.equal(checked.campaigns[0].check.eligible,3);
 assert.throws(()=>applyCampaignCommand(checked,{operation:"check_audience",id},"admin",command.scheduledAt,{complete:true,eligible:3}));
 const blocked=applyCampaignCommand(scheduled,{operation:"check_audience",id},"admin",command.scheduledAt,{complete:false,eligible:null});
 assert.equal(blocked.campaigns[0].check.status,"blocked");
 assert.equal(act(scheduled,"reopen").campaigns[0].check.status,"cancelled");
 assert.equal(act(scheduled,"cancel_check").campaigns[0].check.status,"cancelled");
});
