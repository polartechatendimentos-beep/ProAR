import test from "node:test";
import assert from "node:assert/strict";
import {summarizeWorkMap,summarizeWorkPortfolio} from "../lib/automation-work-insight.ts";
const now=Date.parse("2026-12-09T12:00:00Z"),old="2026-11-01T12:00:00Z";
const unit=(id,status,updatedAt=old)=>({id,status,updatedAt});
const map=units=>({workId:"obra",name:"Obra teste",updatedAt:old,units,unitCount:units.length});
test("classifica etapas reais e sinaliza concentração sem atualização",()=>{const d=summarizeWorkMap(map([unit("1","AG. FRIGORÍGENA"),unit("2","AG FRIGORIGENA"),unit("3","FIM"),unit("4","INÍCIO DE OBRA","2026-12-08T12:00:00Z")]),now,7);assert.equal(d.completed,1);assert.equal(d.inProgress,2);assert.equal(d.notStarted,1);assert.equal(d.stale,2);assert.equal(d.completionPercent,25);assert.equal(d.bottleneck,"AG. FRIGORÍGENA");});
test("não presume atraso ou início para status e datas desconhecidos",()=>{const d=summarizeWorkMap(map([unit("1","desconhecido"),unit("2","AG. ACABAMENTO",""),unit("3","AG. EXAUSTOR","2027-01-01T12:00:00Z")]),now,7);assert.equal(d.unknown,1);assert.equal(d.missingDate,2);assert.equal(d.stale,0);assert.equal(d.completionPercent,null);});
test("não conta unidade duplicada, sem id ou fora da amostra",()=>{const m=map([unit("1","FIM"),unit("1","AG. ACABAMENTO"),unit("","FIM")]);const d=summarizeWorkMap({...m,unitCount:4},now,7);assert.equal(d.total,1);assert.equal(d.duplicate,1);assert.equal(d.invalid,1);assert.equal(d.truncated,true);assert.equal(d.completionPercent,null);});
test("janelas distintas e vazio são tratados sem previsão inventada",()=>{const m=map([unit("1","AG. ACABAMENTO","2026-11-29T12:00:00Z")]);assert.equal(summarizeWorkMap(m,now,7).stale,1);assert.equal(summarizeWorkMap(m,now,14).stale,0);assert.equal(summarizeWorkMap(map([]),now,7).completionPercent,null);assert.throws(()=>summarizeWorkMap(m,now,1));});

test("portfólio pondera pelas unidades e diferencia etapas de conclusões",()=>{
 const a=summarizeWorkMap({...map([unit("1","FIM")]),workId:"pequena"},now,7);
 const b=summarizeWorkMap({...map(Array.from({length:9},(_,i)=>unit(String(i),"AG. FRIGORÍGENA"))),workId:"grande"},now,7);
 const portfolio=summarizeWorkPortfolio([a,b],{sourceTruncated:false});
 assert.equal(portfolio.observedUnits,10);
 assert.equal(portfolio.executionPercent,23);
 assert.equal(portfolio.completedPercent,10);
 assert.equal(summarizeWorkPortfolio([a,b],{sourceTruncated:true,workId:"pequena"}).executionPercent,100);
 assert.equal(summarizeWorkPortfolio([a,b],{sourceTruncated:true}).executionPercent,null);
});

test("portfólio não estima percentual para mapa truncado, desconhecido ou com ID ambíguo",()=>{
 const a=summarizeWorkMap({...map([unit("1","FIM")]),unitCount:2},now,7);
 const b=summarizeWorkMap({...map([unit("2","?")]),workId:"segunda"},now,7);
 const portfolio=summarizeWorkPortfolio([a,b],{sourceTruncated:false});
 assert.equal(portfolio.expectedUnits,3);
 assert.equal(portfolio.observedUnits,2);
 assert.equal(portfolio.completedPercent,null);
 const ambiguous=summarizeWorkPortfolio([a,a,b],{sourceTruncated:false});
 assert.equal(ambiguous.ambiguous,1);
 assert.equal(ambiguous.observedUnits,1);
 assert.equal(ambiguous.executionPercent,null);
 assert.equal(summarizeWorkPortfolio([a],{sourceTruncated:false,workId:"inexistente"}).completedPercent,null);
});

test("mapa sem dados ou sem contagem verificável não aparece como progresso confirmado",()=>{
 const empty=summarizeWorkMap(map([]),now,7);
 assert.equal(summarizeWorkPortfolio([empty],{sourceTruncated:false}).executionPercent,null);
 const malformed=summarizeWorkMap({...map([unit("1","FIM")]),unitCount:0},now,7);
 assert.equal(malformed.executionPoints,null);
 assert.equal(malformed.completionPercent,null);
});
