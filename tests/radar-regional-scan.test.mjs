import test from "node:test";
import assert from "node:assert/strict";
import {regionalScanBatch} from "../lib/procurement/regional-scan.ts";
import {municipalityDistances} from "../lib/municipality-distances.ts";
import {hvacCategory,hvacRelevant} from "../lib/procurement/search-relevance.ts";
test("regional scan traverses each eligible municipality exactly once, including Monte Aprazível",()=>{
 const codes=[];let offset=0;let total=0;
 do {const batch=regionalScanBatch(200,offset);total=batch.total;for(const city of batch.cities){assert.ok(city.distance<=200);assert.equal(city.distance,municipalityDistances[city.ibge]);codes.push(city.ibge);}offset=batch.nextOffset;}while(offset!==null);
 assert.equal(codes.length,total);assert.equal(new Set(codes).size,total);
 assert.ok(codes.includes("3531407"));assert.ok(codes.includes("3530300"));
 assert.ok(codes.every((code,index)=>index===0||municipalityDistances[codes[index-1]]<=municipalityDistances[code]));
});
test("HVAC category separates core services, equipment and fleet-management objects",()=>{
 assert.equal(hvacCategory("Contratação de empresa para instalação e manutenção de aparelhos de ar-condicionado"),"servicos");
 assert.equal(hvacCategory("Aquisição de defletores para aparelhos de ar condicionado tipo cassete"),"equipamentos");
 assert.equal(hvacCategory("Gerenciamento informatizado de frota para manutenção de automóveis e refrigeração de equipamentos"),"revisao");
 assert.equal(hvacCategory("Credenciamento para higienização e recarga de gás refrigerante"),"servicos");
});

test("radar HVAC rejeita alimentos e cassete de laboratório sem descartar lotes mistos pertinentes",()=>{
 for(const text of ["Fornecimento de refeições e refrigerantes","Fornecimento de leite fluido pasteurizado refrigerado","Cassete para processamento de tecidos em polioximetileno"])assert.equal(hvacRelevant(text),false,text);
 for(const text of ["Aquisição de mobiliário e aparelhos de ar condicionado","Refrigeração de equipamentos industriais","Instalação de cassete 60.000 BTUs","Manutenção de ar condicionado em restaurantes"])assert.equal(hvacRelevant(text),true,text);
});
