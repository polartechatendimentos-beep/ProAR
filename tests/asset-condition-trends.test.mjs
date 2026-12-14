import test from "node:test";
import assert from "node:assert/strict";
import {nameplateNumber,nameplateLimits,conditionTrend,assetConditionTrends} from "../lib/asset-condition-trends.ts";
import {assetMeasurementHistory} from "../lib/automation-asset-measurement-history.ts";

const series=(key,unit,values,start="2026-09-01")=>({key,label:key,unit,points:values.map((v,i)=>({at:new Date(Date.parse(start+"T12:00:00Z")+i*30*86400000).toISOString(),value:v}))});
const now="2026-12-14T12:00:00.000Z";

test("parâmetros de placa",()=>{
 assert.equal(nameplateNumber("220/380 V"),220);assert.equal(nameplateNumber("7,5 A"),7.5);assert.equal(nameplateNumber(""),null);
 assert.deepEqual(nameplateLimits({voltage:"220V"},"voltage"),{min:198,max:242,attention:null,source:"Placa 220 V ±10%"});
 assert.equal(nameplateLimits({current:"10"},"current").attention,9);
 assert.equal(nameplateLimits({},"pressure"),null);
});

test("alerta, atenção por tendência e dados insuficientes",()=>{
 assert.equal(conditionTrend(series("voltage","V",[220,215,190]),{voltage:"220"},now).level,"alert");
 const current=conditionTrend(series("current","A",[6,7,8,8.5]),{current:"10"},now);
 assert.equal(current.level,"attention");assert.ok(current.daysToLimit>0&&current.daysToLimit<=180,String(current.daysToLimit));
 assert.ok(current.slopePer30Days>0.7);
 const pressure=conditionTrend(series("pressure","psi",[120,118,95]),{},now);
 assert.equal(pressure.level,"attention");assert.match(pressure.reasons.join(),/Variação/);
 assert.equal(conditionTrend(series("temperature","°C",[10,11]),{},now).level,"insufficient");
 assert.equal(conditionTrend(series("temperature","°C",[10,10.2,10.1]),{},now).level,"ok");
 const all=assetConditionTrends([series("voltage","V",[220,221,219]),series("current","A",[11,11,11])],{voltage:"220",current:"10"},now);
 assert.equal(all.level,"alert");assert.equal(all.technicalReviewRequired,true);
});

test("histórico de medições do ativo inclui condição",()=>{
 const assets=[{id:"A1",customerId:"C1",voltage:"220",current:"10"}];
 const orders=[0,1,2].map(i=>({id:"O"+i,customerId:"C1",equipmentIds:["A1"],status:"Concluída",checkOutAt:new Date(Date.parse("2026-10-01T12:00:00Z")+i*20*86400000).toISOString(),fieldMeasurements:{current:String(8+i)}}));
 const h=assetMeasurementHistory(assets,orders,"A1",now);
 assert.equal(h.condition.trends.find(t=>t.key==="current").samples,3);
 assert.equal(h.condition.level,"attention");
 assert.equal(h.predictionValidated,false);
});
