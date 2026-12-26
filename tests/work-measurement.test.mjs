import test from "node:test";
import assert from "node:assert/strict";
import {measurementUnits,measurementAvailable,mutateWorkMeasurement} from "../lib/work-measurement.ts";
const now="2026-12-26T17:00:00Z",project={blocks:[{block:"A",houses:3}]};
const house=(lot,status="SERVIÇO CONCLUÍDO",eventId="e"+lot)=>({id:"A-"+String(lot).padStart(2,"0"),block:"A",lot,status,history:[{id:eventId,status,completedAt:now,createdAt:now,responsible:"Equipe"}]});
const units=measurementUnits(project,{houses:[house(1),house(2),house(3,"AG. EXAUSTOR")]});
const body={action:"measurement_create",measurementId:"m1",unitIds:["A-01","A-02"],note:"Medição dezembro"};
const mutate=(records,b,live=units,review=false)=>mutateWorkMeasurement(records,live,b,"operador",now,review);
test("only exact registered completed houses with latest completion record qualify",()=>{
 assert.deepEqual(units.map(x=>x.id),["A-01","A-02"]);
 const incomplete={...house(1),history:[]},bad={...house(2),history:[{...house(2).history[0],completedAt:""}]};
 assert.deepEqual(measurementUnits(project,{houses:[incomplete,bad,house(4),{...house(3),kind:"common"}]}),[]);
 assert.deepEqual(measurementUnits(project,{houses:[house(1),house(1)]}),[]);
});
test("measurement snapshots completion by unit and ignores forged approval, dates or prices",()=>{
 const result=mutate([],{...body,status:"Conferida internamente",createdBy:"fake",value:5000});
 assert.equal(result.ok,true);const r=result.records[0];assert.equal(r.status,"Pendente");assert.equal(r.createdBy,"operador");assert.equal(r.value,undefined);assert.equal(r.units[0].eventId,"e1");
 assert.equal(mutate([],{...body,unitIds:["A-03"]}).ok,false);assert.equal(mutate([],{...body,unitIds:["A-01","A-01"]}).ok,false);
});
test("pending and approved houses cannot be measured a second time",()=>{
 const result=mutate([],body);
 assert.deepEqual(measurementAvailable(result.records,units),[]);
 assert.equal(mutate(result.records,{...body,measurementId:"m2",unitIds:["A-01"]}).status,409);
 const approved=mutate(result.records,{action:"measurement_review",measurementId:"m1",reason:"Conferido"},units,true);
 assert.equal(approved.records[0].status,"Conferida internamente");
 assert.equal(mutate(approved.records,{...body,measurementId:"m3"}).status,409);
});
test("review requires authorization and unchanged completion events; reopened house blocks acceptance",()=>{
 const a=mutate([],body),decision={action:"measurement_review",measurementId:"m1",reason:"Conferido"};
 assert.equal(mutate(a.records,decision).status,403);assert.equal(mutate(a.records,decision,[units[0]],true).status,409);
 assert.equal(mutate(a.records,decision,[{...units[0],eventId:"changed"},units[1]],true).status,409);
 assert.equal(mutate(a.records,decision,units,true).records[0].review.by,"operador");
});
test("rejected measurement preserves history and permits replacement",()=>{
 const a=mutate([],body);
 const r=mutate(a.records,{action:"measurement_reject",measurementId:"m1",reason:"Rever"},units,true);
 assert.equal(r.records[0].status,"Rejeitada");assert.equal(mutate(r.records,{...body,measurementId:"m2"}).records.length,2);
});
