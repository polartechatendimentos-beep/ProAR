import test from "node:test";import assert from "node:assert/strict";
import {campaignComparisonSide,compareSavedCampaigns} from "../lib/chatdesk-campaign-comparison.ts";
const at="2026-12-23T12:00:00.000Z",scheduledAt="2026-12-23T11:00:00.000Z",now=Date.parse("2026-12-24T12:00:00Z");
const fixture=(id,eligible,sector="Comercial")=>{const check={status:"checked",scheduledAt,checkedAt:at,eligible};return {id,name:id,status:"approved",message:"Mensagem",segment:{sector},plannedDate:"",updatedAt:at,check,history:[{action:"check_audience",actor:"test",at,check:{...check}}]};};
test("comparison uses only exact verified saved checks and separates segments",()=>{
 const a=fixture("a",0),b=fixture("b",7,"PMOC");const x=compareSavedCampaigns([a,b],"a","b",now);assert.equal(x.a.eligible,0);assert.equal(x.b.eligible,7);assert.equal(x.delta,7);assert.equal(x.sameSegment,false);assert.equal(x.sameText,true);
 assert.equal(compareSavedCampaigns([a,b],"a","a",now),null);assert.equal(compareSavedCampaigns([a,a,b],"a","b",now),null);
});
test("missing or altered evidence remains unknown, not zero",()=>{
 const a=fixture("a",5),b=fixture("b",10);
 for(const changed of [{...a,history:[]},{...a,check:{...a.check,eligible:6}},{...a,status:"draft"},{...a,history:[...a.history,{action:"edit",actor:"test",at}]}]){const r=compareSavedCampaigns([changed,b],"a","b",now);assert.equal(r.a.eligible,null);assert.equal(r.delta,null);}
 assert.equal(campaignComparisonSide(a,Date.parse("2026-12-22T12:00Z")).eligible,null);
});
