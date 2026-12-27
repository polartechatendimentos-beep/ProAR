import test from "node:test";
import assert from "node:assert/strict";
import {estimateResidentialCapacity,capacityDraft,capacitySource,capacityCatalogSearch} from "../lib/proar-residential-capacity.ts";
const room={area:12,height:2.7,people:2,electronics:1,sun:"none",space:"single-residential"};
test("residential screening follows documented formula and explains its limits",()=>{
 const r=estimateResidentialCapacity(room);
 assert.equal(r.status,"preliminary");assert.equal(r.low,8400);assert.equal(r.high,8400);assert.equal(r.reference,capacitySource);
 assert.equal(capacityDraft(r,false),null);assert.match(capacityDraft(r,true),/8\.400 BTU\/h/);assert.match(capacityDraft(r,true),/não dimensionamento definitivo/);
});
test("direct sun adds a bounded estimate, not a guarantee or product selection",()=>{
 const r=estimateResidentialCapacity({...room,sun:"direct"});assert.equal(r.status,"preliminary");assert.equal(r.low,9200);assert.equal(r.high,9400);assert.match(capacityDraft(r,true),/9\.200 a 9\.400/);
});
test("missing or complex conditions require professional review",()=>{
 for(const change of [{area:NaN},{height:3.5},{people:0},{people:2.5},{electronics:-1},{sun:""},{space:"complex"},{area:74},{height:NaN}]){
  const result=estimateResidentialCapacity({...room,...change});assert.equal(result.status,"review");assert.equal(capacityDraft(result,true),null);
 }
});

test("capacity catalog hint is a confirmed upward class lookup only",()=>{
 const base=estimateResidentialCapacity(room);
 assert.equal(capacityCatalogSearch(base,false),null);
 assert.deepEqual(capacityCatalogSearch(base,true),{capacity:9000,query:"ar condicionado 9000"});
 assert.deepEqual(capacityCatalogSearch(estimateResidentialCapacity({...room,sun:"direct"}),true),{capacity:12000,query:"ar condicionado 12000"});
 assert.equal(capacityCatalogSearch(estimateResidentialCapacity({...room,space:"complex"}),true),null);
 assert.equal(capacityCatalogSearch({status:"preliminary",low:30000,high:30001,notice:"",reference:""},true),null);
 assert.equal(capacityCatalogSearch({status:"preliminary",low:NaN,high:18000,notice:"",reference:""},true),null);
 assert.equal(capacityCatalogSearch({status:"preliminary",low:18000,high:12000,notice:"",reference:""},true),null);
});

test("requests for sizing open the estimation tool without guessing equipment",async()=>{
 const {commercialSeed}=await import("../lib/proar-attendance-commercial.ts");
 for(const phrase of ["Quantos BTUs preciso para meu quarto?", "Qual a capacidade para a sala?", "Qual ar condicionado ideal para 15 m²?", "Dimensionamento para clínica"]){
  assert.deepEqual(commercialSeed(phrase),{relevant:true,query:"",quantity:"1"});
 }
 assert.equal(commercialSeed("qual o valor da instalação de ar condicionado 12.000 BTUs").query,"instalacao 12000");
});
