import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {autoAssignmentEligible,autoDistributionPlan,autoClosePlan} from "../lib/chatdesk-auto-distribution.ts";
import {validateServiceLevel} from "../lib/chatdesk-service-level.ts";
const now=Date.parse("2026-12-16T15:00:00Z");
const settings=validateServiceLevel({autoDistribute:true,autoCloseDays:3,agents:[{username:"agent.a",sectors:["Financeiro"]},{username:"agent.b",sectors:["Financeiro"]}]});
const waiting={phone:"1",sector:"Financeiro",stage:"Novo contato",assignee:"",botPaused:true,optOut:false,messages:[{id:"m",direction:"in",text:"boleto",at:"2026-12-16T13:00:00Z"}],requests:[],updatedAt:""};
test("auto distribution accounts for existing assignments without reassigning",()=>{
 const assigned={...waiting,phone:"2",assignee:"agent.a"};
 assert.deepEqual(autoDistributionPlan([waiting,assigned],now,settings,true).map(p=>[p.phone,p.username]),[["1","agent.b"]]);
 assert.equal(autoAssignmentEligible(assigned,now,true),false);
 for(const changed of [{...waiting,stage:"Concluído"},{...waiting,optOut:true},{...waiting,botPaused:false}])assert.equal(autoAssignmentEligible(changed,now,true),false);
});
test("auto close rejects newly received replies and pending follow-up",()=>{
 const stale={...waiting,messages:[{id:"o",direction:"out",text:"retorno",at:"2026-12-10T10:00:00Z"}]};
 assert.deepEqual(autoClosePlan([stale],now,settings),["1"]);
 assert.deepEqual(autoClosePlan([{...stale,messages:[...stale.messages,...waiting.messages]}],now,settings),[]);
 assert.deepEqual(autoClosePlan([{...stale,followUpTask:{status:"Pendente"}}],now,settings),[]);
 const route=readFileSync(new URL("../app/api/atendimento/route.ts",import.meta.url),"utf8");
 assert.match(route,/previous && autoClosePlan\(\[previous\]/);
 assert.match(route,/previous && previous.sector === step.sector && autoAssignmentEligible\(previous/);
});
