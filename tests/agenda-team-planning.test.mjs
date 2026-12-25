import test from "node:test";import assert from "node:assert/strict";
import {planTeamAssignment} from "../lib/agenda-team-planning.ts";
const serviceType="Higienização",day="2026-12-29";
const staff=[{id:"a",name:"Ana",status:"Ativo",serviceCompetencies:[serviceType]},{id:"b",name:"Bia",status:"Ativo",serviceCompetencies:[serviceType]}];
const base={client:"Cliente",unit:"",service:"Limpeza",status:"Agendada",tone:"",date:day,time:"08:00",estimatedDurationMinutes:60,serviceType,companyId:"c"};
const target={...base,id:"t",tech:"",customerId:"C1",address:"Rua A 1"};
const customers=[{id:"C1",address:"Rua A 1",city:"Mirassol",state:"SP"},{id:"C2",address:"Rua B 2",city:"Mirassol",state:"SP"},{id:"C3",address:"Rua C 3",city:"Jaci",state:"SP"}];
const os=(id,employeeId,tech,customerId,address,extra={})=>({...base,id,employeeId,tech,customerId,address,...extra});
const run=(others,extra={})=>planTeamAssignment({companyId:"c",staff,orders:[target,...others],customers,target,date:day,time:"09:30",durationMinutes:60,...extra});
test("prefers confirmed same-city adjacent visit and reports gap, never inferred travel time",()=>{
 const result=run([os("1","a","Ana","C2","Rua B 2"),os("2","b","Bia","C3","Rua C 3")]);
 assert.equal(result.candidates[0].name,"Ana");assert.equal(result.candidates[0].sameArea,1);assert.equal(result.candidates[0].previous.gapMinutes,30);assert.equal(result.candidates[0].previous.region,"Mirassol / SP");
 assert.equal(result.candidates[0].previous.travelMinutes,undefined);
 const mismatch=run([os("1","a","Ana","C2","Outra unidade"),os("2","b","Bia","C3","Rua C 3")]);
 assert.equal(mismatch.candidates.find(c=>c.id==="a").sameArea,0);assert.equal(mismatch.candidates.find(c=>c.id==="a").previous.region,null);
});
test("excludes conflicting and uncertain technicians from priority",()=>{
 const r=run([os("1","a","Ana","C2","Rua B 2",{time:"09:00"})]);assert.equal(r.candidates[0].name,"Bia");assert.equal(r.candidates.find(c=>c.id==="a").conflict,true);
 const x=run([os("1","a","Ana","C2","Rua B 2",{techId:"b"})]);assert.ok(x.candidates.every(c=>c.uncertain));
 const y=run([os("1","a","Ana","C2","Rua B 2",{estimatedDurationMinutes:undefined})]);assert.equal(y.candidates.find(c=>c.id==="a").uncertain,true);
});
test("requires unique active profiles, explicit service competency, company and valid slot",()=>{
 assert.equal(run([],{staff:[staff[0],{...staff[1],name:"Ana"}]}).candidates.length,0);
 assert.equal(run([],{staff:[{...staff[0],status:"Férias"}, {...staff[1],serviceCompetencies:[]}]}).candidates.length,0);
 assert.equal(run([os("1","a","Ana","C2","Rua B 2",{companyId:"other"})]).valid,false);
 assert.equal(run([],{time:"23:45"}).valid,false);
 assert.equal(run([],{orders:[target,target]}).valid,false);
});
