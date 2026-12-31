import test from "node:test";import assert from "node:assert/strict";
import {PROJECT_COST_MODULE,validProjectCostRevision,verifyProjectCostRevision,projectCostHistory,contractCostEvidence,projectCostForecast} from "../lib/project-cost-control.ts";
import {projectOperationalState,mergeOperationalView} from "../lib/state-access.ts";
import {prepareOperationalState} from "../lib/operational-ledger.ts";
const revision={id:"PCOST-one",scope:"work",projectId:"W1",supersedesId:null,plannedRevenue:11000,costBudget:8000,remainingCost:5500,manualActualCost:3000,manualEarnedRevenue:4000,remainingConfirmed:true,reason:"Custos documentados",asOf:"2026-12-23",createdAt:"2026-12-24T03:00:00Z",status:"Ativo"};
test("project forecast warns about overruns and never assumes missing actual cost or remaining expenses",()=>{
 const result=projectCostForecast(revision,3000,true,4000);
 assert.equal(result.available,5000);assert.equal(result.projected,8500);assert.equal(result.projectedProfit,2500);assert.equal(result.actualResult,1000);assert.equal(result.overBudget,true);
 assert.equal(projectCostForecast(revision,3000,false,4000).projected,null);
 assert.equal(projectCostForecast({...revision,remainingConfirmed:false},3000,true,4000).projected,null);
 assert.equal(projectCostForecast(revision,null,true,4000).actualResult,null);
});
test("project revisions are scoped, immutable, require valid previous version and cannot manually duplicate contract actual costs",()=>{
 assert.equal(validProjectCostRevision(revision),true);
 const changed={...revision,id:"PCOST-two",supersedesId:revision.id,costBudget:9000};
 assert.equal(projectCostHistory([changed,revision],"work","W1").latest.id,"PCOST-two");
 assert.equal(projectCostHistory([changed,revision],"contract","W1").latest,null);
 assert.equal(projectCostHistory([changed,revision,{...changed,id:"PCOST-three"}],"work","W1").conflict,true);
 assert.throws(()=>verifyProjectCostRevision({...changed,supersedesId:null},[revision],[],new Date("2026-12-24T05:00Z")),/atualizado/);
 const contract={...revision,scope:"contract",projectId:"C1",manualActualCost:null,manualEarnedRevenue:null};
 assert.throws(()=>verifyProjectCostRevision(contract,[],[],new Date("2026-12-24T05:00Z")),/Certame/);
 assert.doesNotThrow(()=>verifyProjectCostRevision(contract,[],[{id:"C1"}],new Date("2026-12-24T05:00Z")));
 assert.equal(validProjectCostRevision({...contract,manualActualCost:100}),false);
});
test("contract costs only use exact linked OS with complete costs and exclude cancelled or another certame",()=>{
 const order={id:"OS1",certameId:"C1",status:"Concluída",total:200,materialCost:20,laborCost:50,travelCost:10,otherCosts:0,commission:0};
 const output=contractCostEvidence("C1",[order,{...order,id:"OS2",laborCost:undefined},{...order,id:"OS3",certameId:"C2"},{...order,id:"OS4",status:"Cancelada"},{...order,id:"OS5",status:"Aberta"}],[],[],[]);
 assert.equal(output.count,2);assert.equal(output.complete,1);assert.equal(output.knownCost,80);assert.equal(output.open,1);assert.equal(output.costComplete,false);
 assert.equal(projectCostForecast(revision,output.knownCost,output.costComplete,null).projected,null);
});
test("project cost records require finance edit and remain hidden from field technician",()=>{
 const base={customers:[],serviceOrders:[],moduleRecords:{[PROJECT_COST_MODULE]:[]}};
 const candidate=structuredClone(base);candidate.moduleRecords[PROJECT_COST_MODULE]=[revision];
 assert.throws(()=>prepareOperationalState(base,candidate,{username:"work",can:p=>p==="obras.visualizar"||p==="obras.editar"}),e=>e.status===403);
 const actor={username:"tech",role:"Técnico",permissions:["financeiro.visualizar"]};
 assert.equal(projectOperationalState(candidate,actor,()=>true).moduleRecords[PROJECT_COST_MODULE],undefined);
 assert.deepEqual(mergeOperationalView(candidate,{moduleRecords:{[PROJECT_COST_MODULE]:[]}},actor,()=>true).moduleRecords[PROJECT_COST_MODULE],[revision]);
});

test("V127 compares total planned and projected margins without treating partial realized revenue as final",()=>{
 const result=projectCostForecast(revision,3000,true,4000);
 assert.equal(result.plannedMargin,27.27);assert.equal(result.projectedMargin,22.73);assert.equal(result.projectedMarginGap,-4.55);assert.equal(result.actualMargin,25);
 assert.equal(projectCostForecast(revision,3000,false,4000).actualMargin,null);
 assert.equal(projectCostForecast(revision,3000,true,0).actualMargin,null);
 assert.equal(projectCostForecast(revision,3000,true,null).actualMargin,null);
 assert.equal(projectCostForecast({...revision,plannedRevenue:0},3000,true,4000).plannedMargin,null);
 assert.equal(projectCostForecast({...revision,costBudget:null},3000,true,4000).projectedMarginGap,null);
 assert.equal(projectCostForecast({...revision,remainingConfirmed:false},3000,true,4000).projectedMarginGap,null);
 assert.equal(projectCostForecast(revision,6000,true,4000).actualMargin,-50);
 assert.equal(projectCostForecast(null,null,false,null).plannedMargin,null);
});
