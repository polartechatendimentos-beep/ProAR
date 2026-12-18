import test from "node:test";
import assert from "node:assert/strict";
import {learnedLocations,locationKey,routeTravel,travelLeg} from "../lib/route-travel-estimate.ts";
import {routeSequence} from "../lib/automation-workforce-planning.ts";

const at=(lat,lng,acc=20)=>({latitude:lat,longitude:lng,accuracy:acc,capturedAt:"2026-12-01T12:00:00.000Z"});
// Pontos em São Paulo: A centro, B ~5 km norte, C ~0,5 km do A
const A=[-23.5505,-46.6333],B=[-23.5055,-46.6333],C=[-23.5550,-46.6333];

test("coordenadas aprendidas só de check-ins confiáveis e consistentes",()=>{
 const orders=[
  {id:"h1",status:"Concluída",customerId:"C1",address:"Rua A, 1",checkInGps:at(...A)},
  {id:"h2",status:"Concluída",customerId:"C1",address:"Rua  A, 1",checkInGps:at(A[0]+0.0003,A[1])},
  {id:"h3",status:"Concluída",customerId:"C2",address:"Rua B, 2",checkInGps:at(...B,900)}, // imprecisa
  {id:"h4",status:"Concluída",customerId:"C3",address:"Rua C, 3",checkInGps:at(...C)},
  {id:"h5",status:"Concluída",customerId:"C3",address:"Rua C, 3",checkInGps:at(...B)}, // dispersa > 300 m
 ];
 const loc=learnedLocations(orders);
 assert.equal(loc.get(locationKey({customerId:"C1",address:"rua a, 1"})).samples,2);
 assert.equal(loc.has(locationKey({customerId:"C2",address:"Rua B, 2"})),false);
 assert.equal(loc.has(locationKey({customerId:"C3",address:"Rua C, 3"})),false);
 assert.equal(locationKey({customerId:"C1"}),null);
});

test("perna e intervalo insuficiente sem reordenar compromissos",()=>{
 const leg=travelLeg({latitude:A[0],longitude:A[1]},{latitude:B[0],longitude:B[1]});
 assert.ok(leg.km>6&&leg.km<7.5,String(leg.km));assert.ok(leg.minutes>=13&&leg.minutes<=16,String(leg.minutes));
 const loc=new Map([["a",{latitude:A[0],longitude:A[1],samples:1}],["b",{latitude:B[0],longitude:B[1],samples:1}],["c",{latitude:C[0],longitude:C[1],samples:1}]]);
 const t=routeTravel([{id:"1",start:480,end:540,key:"a"},{id:"2",start:545,end:600,key:"b"},{id:"3",start:660,end:700,key:"c"}],loc);
 assert.equal(t.legs[0].tight,true);assert.equal(t.tightLegs,1);
 assert.equal(t.suggestion,undefined);
 const partial=routeTravel([{id:"1",start:480,end:540,key:"a"},{id:"2",start:600,end:660,key:null}],loc);
 assert.equal(partial.scheduledKm,null);assert.equal(partial.legs[0].km,null);assert.equal(partial.unmeasuredLegs,1);
});

test("sequência do técnico inclui estimativa de deslocamento",()=>{
 const staff=[{id:"E1",status:"Ativo",name:"Ana"}];
 const orders=[
  {id:"h1",status:"Concluída",customerId:"C1",address:"Rua A, 1",checkInGps:at(...A),date:"2026-12-01"},
  {id:"h2",status:"Concluída",customerId:"C2",address:"Rua B, 2",checkInGps:at(...B),date:"2026-12-01"},
  {id:"o1",customerId:"C1",address:"Rua A, 1",status:"Agendada",date:"2026-12-15",time:"08:00",estimatedDurationMinutes:60,employeeId:"E1"},
  {id:"o2",customerId:"C2",address:"Rua B, 2",status:"Agendada",date:"2026-12-15",time:"10:00",estimatedDurationMinutes:60,employeeId:"E1"},
 ];
 const r=routeSequence(staff,orders,"E1","2026-12-15");
 assert.equal(r.travel.locatedStops,2);assert.equal(r.travel.legs[0].tight,false);assert.ok(r.travel.scheduledKm>6);
});

test("agenda preserva ordem e bloqueia itinerário com intervalo curto ou saída da jornada",()=>{
 const staff=[{id:"E1",status:"Ativo",workdayStart:"08:00",workdayEnd:"18:00"}];
 const visits=[
  {id:"A",customerId:"C1",address:"Rua A, 1, Mirassol",employeeId:"E1",date:"2026-12-15",status:"Agendada",time:"08:00",estimatedDurationMinutes:60},
  {id:"B",customerId:"C2",address:"Rua B, 2, Mirassol",employeeId:"E1",date:"2026-12-15",status:"Agendada",time:"09:05",estimatedDurationMinutes:60},
 ];
 const history=visits.map((o,i)=>({...o,id:"hist"+i,date:"2026-12-01",status:"Concluída",checkInGps:i?at(...B):at(...A)}));
 const route=(jobs)=>routeSequence(staff,[...history,...jobs],"E1","2026-12-15");
 const tight=route(visits);
 assert.equal(tight.routeState,"conflict");
 assert.equal(tight.travel.tightLegs,1);
 assert.equal(tight.navigationUrl,null);
 assert.deepEqual(tight.rows.map(r=>r.id),["A","B"]);
 const feasible=route([visits[0],{...visits[1],time:"09:30"}]);
 assert.equal(feasible.routeState,"estimated");
 assert.match(feasible.navigationUrl,/^https:\/\/www\.google\.com\/maps\/dir\//);
 assert.equal(feasible.persisted,false);
 const outside=route([visits[0],{...visits[1],time:"17:30"}]);
 assert.equal(outside.outsideShift,1);assert.equal(outside.navigationUrl,null);
 for(const address of ["0","Sem endereço","a confirmar","Rua A | endereço inserido"]){
  const invalid=route([visits[0],{...visits[1],time:"09:30",address}]);
  assert.equal(invalid.routeState,"review");assert.equal(invalid.missingAddress,1);assert.equal(invalid.navigationUrl,null);
 }
});

test("histórico ignora sessão incompleta, hora inexistente e nomes sem identificador",()=>{
 const base={address:"Rua A, 1, Mirassol",status:"Concluída",checkInGps:at(...A)};
 const data=[{...base,id:"1",client:"Cliente duplicado"},
  {...base,id:"2",customerId:"C2",status:"Agendada"},
  {...base,id:"3",customerId:"C3",checkInGps:{...at(...A),capturedAt:"2026-02-30T12:00:00.000Z"}}];
 assert.equal(learnedLocations(data).size,0);
});
