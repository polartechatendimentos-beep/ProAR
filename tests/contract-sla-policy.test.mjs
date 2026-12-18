import test from "node:test";
import assert from "node:assert/strict";
import {computeSlaDue,easterSunday,nationalHolidays,isBusinessDate,slaEscalation,formatBrasilia} from "../lib/contract-sla-policy.ts";
import {applyOperationalReview,contractualSlaState} from "../lib/mobile-operational-review.ts";

test("feriados nacionais móveis e fixos",()=>{
 assert.equal(easterSunday(2026),"2026-04-05");
 assert.equal(easterSunday(2027),"2027-03-28");
 const h=nationalHolidays(2026);
 for(const d of ["2026-02-16","2026-02-17","2026-04-03","2026-06-04","2026-11-20","2026-12-25"])assert.ok(h.has(d),d);
 assert.equal(isBusinessDate("2026-12-14"),true);
 assert.equal(isBusinessDate("2026-12-19"),false);
});

test("horas corridas e horas úteis em UTC−03:00",()=>{
 assert.equal(computeSlaDue("2026-12-14T12:00:00.000Z",{hours:4,calendar:"continuous"}),"2026-12-14T16:00:00.000Z");
 // seg 14/12 09:00 BRT + 4 h úteis = 13:00 BRT
 assert.equal(computeSlaDue("2026-12-14T12:00:00.000Z",{hours:4,calendar:"business"}),"2026-12-14T16:00:00.000Z");
 // sex 18/12 16:00 BRT + 4 h úteis = 2 h na sexta + 2 h na segunda 21/12 → 10:00 BRT
 assert.equal(computeSlaDue("2026-12-18T19:00:00.000Z",{hours:4,calendar:"business"}),"2026-12-21T13:00:00.000Z");
 // qui 24/12 17:00 BRT + 2 h úteis: pula Natal (25) e fim de semana → seg 28/12 09:00 BRT
 assert.equal(computeSlaDue("2026-12-24T20:00:00.000Z",{hours:2,calendar:"business"}),"2026-12-28T12:00:00.000Z");
 // abertura de madrugada começa às 08:00
 assert.equal(computeSlaDue("2026-12-14T05:00:00.000Z",{hours:1,calendar:"business"}),"2026-12-14T12:00:00.000Z");
 assert.throws(()=>computeSlaDue("x",{hours:4,calendar:"business"}));
 assert.throws(()=>computeSlaDue("2026-12-14T12:00:00.000Z",{hours:0,calendar:"business"}));
 assert.equal(formatBrasilia("2026-12-14T16:00:00.000Z"),"14/12/2026 13:00");
});

test("escalonamento consultivo por janela restante, atraso e ocorrência",()=>{
 const base={state:"scheduled",dueAt:"2026-12-20T12:00:00.000Z",startAt:"2026-12-10T12:00:00.000Z"};
 assert.equal(slaEscalation(base,"2026-12-12T12:00:00.000Z").level,0);
 assert.equal(slaEscalation(base,"2026-12-18T12:00:00.000Z").level,1); // menos de 25% da janela
 assert.equal(slaEscalation({...base,state:"overdue"},"2026-12-20T13:00:00.000Z").level,2);
 assert.equal(slaEscalation({...base,state:"overdue",openIncidents:1},"2026-12-20T13:00:00.000Z").level,3);
 assert.equal(slaEscalation({...base,state:"overdue"},"2026-12-21T13:00:00.000Z").level,3);
 assert.equal(slaEscalation({state:"due",dueAt:"2026-12-20T12:00:00.000Z"},"2026-12-20T09:00:00.000Z").level,1); // 4 h mínimas
 assert.equal(slaEscalation({state:"met",dueAt:base.dueAt},"2026-12-21T13:00:00.000Z"),null);
 assert.equal(slaEscalation({state:"missing",dueAt:null},"2026-12-21T13:00:00.000Z"),null);
});

test("gestão registra prazo calculado com histórico; técnico não",()=>{
 const order={id:"O1",status:"Agendada",fieldVersion:2};
 const cmd={action:"apply-sla-policy",requestId:"R1",policy:{hours:8,calendar:"business"},date:"2026-12-14",time:"14:00",reason:"Contrato 12/2026 cláusula 4.2"};
 assert.throws(()=>applyOperationalReview(order,cmd,"tecnico",false,"2026-12-14T18:00:00.000Z"),/gestão/);
 const next=applyOperationalReview(order,cmd,"gestor",true,"2026-12-14T18:00:00.000Z");
 // seg 14:00 + 4 h (até 18:00) + 4 h na terça → 12:00 BRT
 assert.equal(next.fieldContractSla.dueAt,"2026-12-15T15:00:00.000Z");
 assert.deepEqual(next.fieldContractSla.policy,{hours:8,calendar:"business",startAt:"2026-12-14T17:00:00.000Z"});
 assert.equal(contractualSlaState(next,"2026-12-15T10:00:00.000Z").startAt,"2026-12-14T17:00:00.000Z");
 const again=applyOperationalReview(next,{...cmd,policy:{hours:24,calendar:"continuous"}},"gestor",true,"2026-12-14T18:00:00.000Z");
 assert.equal(again.fieldSlaHistory.length,1);
 assert.throws(()=>applyOperationalReview(order,{...cmd,policy:{hours:9999,calendar:"business"}},"gestor",true,"2026-12-14T18:00:00.000Z"),/2160/);
 assert.throws(()=>applyOperationalReview(order,{...cmd,date:"2026-12-30"},"gestor",true,"2026-12-14T18:00:00.000Z"),/futuro/);
});

test("o feriado local explícito adia o prazo útil sem mudar outros contratos",()=>{
 const start="2026-12-18T20:00:00.000Z";
 const base={hours:3,calendar:"business"};
 assert.equal(computeSlaDue(start,base),"2026-12-21T13:00:00.000Z");
 assert.equal(computeSlaDue(start,{...base,localHolidays:["2026-12-21"]}),"2026-12-22T13:00:00.000Z");
 assert.equal(computeSlaDue(start,base),"2026-12-21T13:00:00.000Z");
 assert.throws(()=>computeSlaDue(start,{...base,localHolidays:["2026-02-30"]}));
 assert.throws(()=>computeSlaDue(start,{...base,localHolidays:["2026-12-21","2026-12-21"]}));
 assert.throws(()=>computeSlaDue(start,{...base,calendar:"continuous",localHolidays:["2026-12-21"]}));
});

test("a pausa só suspende a contagem dentro do relógio aplicável",()=>{
 const start="2026-12-18T19:00:00.000Z";
 const pause={startAt:"2026-12-18T20:00:00.000Z",endAt:"2026-12-21T12:00:00.000Z"};
 assert.equal(computeSlaDue(start,{hours:4,calendar:"business",pause}),"2026-12-21T15:00:00.000Z");
 assert.equal(computeSlaDue(start,{hours:1,calendar:"business",pause}),"2026-12-18T20:00:00.000Z");
 assert.equal(computeSlaDue(start,{hours:4,calendar:"continuous",pause}),"2026-12-21T15:00:00.000Z");
 const nonWorking={startAt:"2026-12-20T11:00:00.000Z",endAt:"2026-12-20T13:00:00.000Z"};
 assert.equal(computeSlaDue(start,{hours:4,calendar:"business",pause:nonWorking}),"2026-12-21T13:00:00.000Z");
 assert.throws(()=>computeSlaDue(start,{hours:4,calendar:"business",pause:{...pause,endAt:pause.startAt}}));
});

test("gestor registra calendário e pausa encerrada sem perder o SLA anterior",()=>{
 const now="2026-12-21T14:00:00.000Z", order={id:"A",status:"Aberta",fieldVersion:2};
 const prior=applyOperationalReview(order,{action:"record-contract-sla",requestId:"R0",date:"2026-12-21",time:"11:00",reason:"Contrato 12/2026, versão inicial"},"supervisor",true,now);
 const pause={startAt:"2026-12-18T20:00:00.000Z",endAt:"2026-12-21T12:00:00.000Z"};
 const cmd={action:"apply-sla-policy",requestId:"R1",date:"2026-12-18",time:"16:00",reason:"Contrato 12/2026, pausa autorizada",policy:{hours:4,calendar:"business",localHolidays:["2026-12-21"],pause}};
 assert.throws(()=>applyOperationalReview(prior,cmd,"tecnico",false,now),/gestão/);
 assert.throws(()=>applyOperationalReview(prior,{...cmd,policy:{...cmd.policy,pause:{...pause,endAt:"2026-12-21T15:00:00.000Z"}}},"supervisor",true,now),/encerrada/);
 assert.throws(()=>applyOperationalReview(prior,{...cmd,policy:{...cmd.policy,pause:{...pause,startAt:"2026-12-18T18:00:00.000Z"}}},"supervisor",true,now),/abertura/);
 const result=applyOperationalReview(prior,cmd,"supervisor",true,now);
 assert.equal(result.fieldContractSla.dueAt,"2026-12-22T14:00:00.000Z");
 assert.equal(contractualSlaState(result,"2026-12-22T14:00:00.000Z").state,"due");
 assert.equal(contractualSlaState(result,"2026-12-22T14:00:00.001Z").state,"overdue");
 assert.deepEqual(result.fieldContractSla.policy,{...cmd.policy,startAt:"2026-12-18T19:00:00.000Z"});
 assert.deepEqual(result.fieldSlaHistory,[prior.fieldContractSla]);
 assert.equal(result.fieldVersion,4);
});
