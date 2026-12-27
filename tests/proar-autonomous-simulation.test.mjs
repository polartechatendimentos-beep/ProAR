import test from "node:test";
import assert from "node:assert/strict";
import {autonomousServiceOptions,simulateAutonomousService} from "../lib/proar-autonomous-simulation.ts";
const service={id:"S1",name:"HIGIENIZAÇÃO 12.000 BTUS",value:180,status:"Ativo",estimatedMinutes:60};
const variant={...service,id:"S2",name:"INSTALAÇÃO 9.000 BTUS",value:600,tablePrices:{Empresas:550},estimatedMinutes:120};
const cfg={enabled:false,bookingEnabled:false,table:"Padrão",serviceIds:["S1"],serviceQualifications:[{serviceId:"S1",serviceType:"Higienização"}]},now=new Date("2026-12-26T20:00:00Z");
test("selector refuses duplicate IDs, missing active status and unconfirmed prices in a selected table",()=>{
 const rows=autonomousServiceOptions([service,variant,{...service,id:"S3",status:""},{...service,id:"S4",estimatedMinutes:0},{...variant,id:"dup"},{...variant,id:"dup"}],"Empresas");
 assert.equal(rows.find(r=>r.id==="S1").price,null);
 assert.equal(rows.find(r=>r.id==="S2").price,550);
 assert.equal(rows.find(r=>r.id==="S3").selectable,false);
 assert.ok(rows.filter(r=>r.id==="dup").every(r=>!r.selectable));
 const regular=autonomousServiceOptions([{...service,estimatedMinutes:0},variant],"Padrão");
 assert.equal(regular.find(r=>r.id==="S1").selectable,true);
 assert.equal(regular.find(r=>r.id==="S1").bookingReady,false);
});
test("simulation uses current catalog but never changes the configuration or source data",()=>{
 const rows=[service,variant],before=structuredClone(rows),config=structuredClone(cfg);
 const p=simulateAutonomousService(rows,config,"S1","preco",now);
 assert.equal(p.result,"proar-ia:price");assert.match(p.reply,/180,00/);
 assert.match(p.notice,/não grava OS/);
 assert.deepEqual(rows,before);assert.deepEqual(config,cfg);
 assert.throws(()=>simulateAutonomousService(rows,config,"S2","preco",now),/Selecione/);
 assert.throws(()=>simulateAutonomousService(rows,{...config,table:"Empresas"},"S1","preco",now),/preço/);
});
test("simulation explicitly demonstrates offer, confirmation, occupied agenda, human intervention and opt-out",()=>{
 assert.equal(simulateAutonomousService([service],cfg,"S1","agendamento",now).result,"proar-ia:offer");
 const confirmed=simulateAutonomousService([service],cfg,"S1","confirmacao",now);
 assert.match(confirmed.confirmation,/apenas em memória/);
 assert.equal(simulateAutonomousService([service],cfg,"S1","ocupado",now).result,"proar-ia:no-slot");
 for(const scenario of ["humano","optout"])assert.equal(simulateAutonomousService([service],cfg,"S1",scenario,now).reply,null);
});

test("conflict after an offer blocks the confirmation and does not prepare an OS",()=>{
 const rows=[service],before=structuredClone(rows);
 const result=simulateAutonomousService(rows,cfg,"S1","horario_alterado",now);
 assert.equal(result.result,"proar-ia:booking-review");assert.equal(result.handoff,true);assert.equal(result.simulatedOrders,0);assert.match(result.confirmation,/Horário ocupado depois da oferta/);
 assert.deepEqual(rows,before);
});
test("simulated replay recognizes one OS and rejects a cancelled OS without creating another",()=>{
 const rows=[service],before=structuredClone(rows),config=structuredClone(cfg);
 const repeated=simulateAutonomousService(rows,cfg,"S1","confirmacao_repetida",now);
 assert.equal(repeated.result,"simulacao:sem-duplicidade");assert.equal(repeated.simulatedOrders,1);assert.match(repeated.confirmation,/nenhuma segunda OS/);assert.equal(repeated.handoff,false);
 const cancelled=simulateAutonomousService(rows,cfg,"S1","os_cancelada",now);
 assert.equal(cancelled.result,"proar-ia:booking-review");assert.equal(cancelled.simulatedOrders,1);assert.equal(cancelled.handoff,true);assert.match(cancelled.confirmation,/OS cancelada antes da repetição/);
 assert.deepEqual(rows,before);assert.deepEqual(cfg,config);
});

test("simulator requires configured service competency before offering a schedule",()=>{
 const unmapped={...cfg,serviceQualifications:[]};
 assert.equal(simulateAutonomousService([service],unmapped,"S1","preco",now).result,"proar-ia:price");
 const result=simulateAutonomousService([service],unmapped,"S1","agendamento",now);
 assert.equal(result.result,"proar-ia:competency-review");assert.equal(result.handoff,true);assert.equal(result.simulatedOrders,null);
});

test("catalog simulation uses exact selected name despite overlapping capacity rows, and never invents duration",()=>{
 const named={...service,name:"HIGIENIZAÇÃO SPLIT 12.000 BTUS",value:200};
 const ranged={...service,id:"range",name:"HIGIENIZAÇÃO SPLIT 9.000/12.000 BTUS",value:260};
 const rows=[named,ranged],before=structuredClone(rows);
 const price=simulateAutonomousService(rows,cfg,"S1","preco",now);
 assert.equal(price.result,"proar-ia:price");assert.match(price.reply,/200,00/);
 const noduration=simulateAutonomousService([{...named,estimatedMinutes:undefined},ranged],cfg,"S1","agendamento",now);
 assert.equal(noduration.result,"proar-ia:schedule-info");assert.equal(noduration.handoff,true);
 assert.deepEqual(rows,before);
});

test("explicit allowlisted service title works even without a hard-coded commercial keyword",()=>{
 const custom={...service,name:"BRASAGEM",value:100};
 const p=simulateAutonomousService([custom],cfg,"S1","preco",now);
 assert.equal(p.result,"proar-ia:price");assert.match(p.reply,/100,00/);
});


test("exact normalized duplicate names are blocked before authorizing services; even inactive legacy aliases are ambiguous",()=>{
 const rows=[service,{...service,id:"S2",name:"higienizacao 12 000 btus",status:"Inativo"},{...service,id:"S3",name:"INSTALAÇÃO 18.000 BTUS"}];
 const before=structuredClone(rows), options=autonomousServiceOptions(rows,"Padrão");
 assert.deepEqual(options.filter(r=>["S1","S2"].includes(r.id)).map(r=>r.blockReason),["duplicate_title","duplicate_title"]);
 assert.ok(options.filter(r=>["S1","S2"].includes(r.id)).every(r=>!r.selectable&&!r.bookingReady));
 assert.equal(options.find(r=>r.id==="S3").selectable,true);
 assert.throws(()=>simulateAutonomousService(rows,cfg,"S1","preco",now),/cadastro/);
 assert.deepEqual(rows,before);
});
test("catalog explains missing prices, invalid IDs, inactive services and missing duration without inventing values",()=>{
 const options=autonomousServiceOptions([{...service,id:"bad|id"},{...service,id:"inactive",name:"Desinstalação",status:"Inativo"},{...service,id:"no-price",name:"Reparo",value:0},{...service,id:"no-duration",name:"Inspeção",estimatedMinutes:0}],"Padrão");
 assert.equal(options.find(r=>r.id==="bad|id").blockReason,"invalid_record");
 assert.equal(options.find(r=>r.id==="inactive").blockReason,"inactive");
 assert.equal(options.find(r=>r.id==="no-price").blockReason,"missing_price");
 assert.equal(options.find(r=>r.id==="no-duration").blockReason,null);
 assert.equal(options.find(r=>r.id==="no-duration").bookingReady,false);
});
