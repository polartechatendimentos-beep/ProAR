import test from "node:test";
import assert from "node:assert/strict";
import {scanCrmPipeline,matchesCrmPipelineFilter,summarizeCrmItems,boundedCrmSearch} from "../lib/chatdesk-crm-pipeline-summary.ts";
const item=(key,stage="contact",extra={})=>({key,stage,phone:"5517999999999",customerName:"CLIENTE",service:"Instalação",source:"WhatsApp",...extra});
const all={search:"",source:"Todas",recoveryOnly:false};
test("summary counts authorized rows across pages, applies same filters and sums exact cents",async()=>{
 const pages=[{items:[item("a","sent",{value:10.1}),item("b","closed",{source:"Site",value:99})],hasMore:true,nextOffset:2},{items:[item("c","converted",{evidenceStage:"completed",value:0.2})],hasMore:false,nextOffset:3}];
 const s=await scanCrmPipeline(async offset=>pages[offset===0?0:1],i=>[i],{...all,source:"WhatsApp"});
 assert.deepEqual(s,{total:2,active:1,sent:1,completed:1,valueCents:1030,complete:true,visibleChats:3});
});
test("partial scans and repeated records do not claim a total or double count",async()=>{
 const s=await scanCrmPipeline(async offset=>({items:[item("same")],hasMore:offset===0,nextOffset:1}),i=>[i],all);
 assert.equal(s.total,1);assert.equal(s.complete,false);
 const limited=await scanCrmPipeline(async offset=>({items:[item(String(offset))],hasMore:true,nextOffset:offset+1}),i=>[i],all,2);
 assert.equal(limited.total,2);assert.equal(limited.complete,false);
});
test("recovery filter, search and absent amounts do not invent revenue",()=>{
 assert.equal(matchesCrmPipelineFilter(item("a","sent",{followUpOverdue:true,budgetId:"Q"}),{...all,search:"instalação",recoveryOnly:true}),true);
 assert.equal(matchesCrmPipelineFilter(item("a","sent",{followUpOverdue:true}),{...all,recoveryOnly:true}),false);
 assert.equal(summarizeCrmItems([item("a"),item("b","sent",{value:NaN})]).valueCents,0);
});

test("normalized searches match accented names, service and formatted Brazilian phone consistently",async()=>{
 const lead=item("a","qualified",{customerName:"JOÃO  GONÇALVES",phone:"5517992434646",service:"Higienização"});
 const other=item("b","qualified",{customerName:"MARIA FICTÍCIA",phone:"5511999990044",service:"Instalação"});
 for(const search of ["joao goncalves","  Higienizacao  ","(17) 99243-4646","+55 17 99243-4646"]){
  const filter={...all,search};
  assert.equal(matchesCrmPipelineFilter(lead,filter),true);
  assert.equal(matchesCrmPipelineFilter(other,filter),false);
  const summary=await scanCrmPipeline(async()=>({items:[lead,other],hasMore:false,nextOffset:2}),i=>[i],filter);
  assert.equal(summary.total,1);
 }
 assert.equal(matchesCrmPipelineFilter(lead,{...all,search:"joao 4646"}),false);
 assert.equal(matchesCrmPipelineFilter(lead,{...all,search:"higienizacao",source:"Site"}),false);
 assert.equal(boundedCrmSearch("a".repeat(130)).length,120);
});
