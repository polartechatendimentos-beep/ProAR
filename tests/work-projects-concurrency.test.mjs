import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {commitJsonState} from "../lib/state-commit.ts";
import {estimateWorkMaterials,emptyWorkMaterialPlanning} from "../lib/work-material-estimate.ts";
import {mutateWorkRequisition} from "../lib/work-material-requisition.ts";
import {workCompositionErrors,workCompositionHouseIds} from "../lib/work-stage-composition.ts";
import {materialPlanningHistory} from "../lib/work-material-history.ts";
import {mutateWorkExternalAccess} from "../lib/work-external-access.ts";
const source=stripTypeScriptTypes(readFileSync(new URL("../app/api/work-projects/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
const fixtureAccess={id:"fixture-access",name:"Engenheiro",role:"Engenheiro",username:"fixture",passwordHash:"a".repeat(64),active:true,createdAt:"2026-01-01T00:00:00Z"};
const seed={companyId:"test-company",revision:3,projects:[{id:"work",name:"Obra",externalAccess:[fixtureAccess]}]};
function fixture(initial=seed){
 let stored=initial===null?null:structuredClone(initial),writes=0;
 const databaseFetch=async (url,init={})=>{
  const query=new URL(url).searchParams,method=init.method||"GET";
  if(method==="GET")return Response.json(stored?[{payload:structuredClone(stored)}]:[]);
  writes++;
  const body=JSON.parse(init.body);
  if(method==="POST"&&stored)return Response.json([]);
  if(method==="PATCH"&&(!stored||query.get("payload->>revision")!=="eq."+stored.revision))return Response.json([]);
  assert.match(init.headers.Prefer,/ignore-duplicates/);
  stored=structuredClone(body.payload);return Response.json([{payload:stored}]);
 };
 const api=runInNewContext(source+"\n({GET,PUT,PATCH,POST})",{NextResponse:Response,requirePermission:()=>({ok:true,session:{username:"fixture-admin"}}),sessionCompany:(_session,company)=>company==="test-company"?{ok:true,companyId:company}:{ok:false,status:403,error:"Empresa inválida"},resolveTenantDb:async()=>({url:"https://fixture.invalid",key:"fixture",dedicated:true}),tenantHeaders:()=>({}),estimateWorkMaterials,workCompositionErrors,workCompositionHouseIds,materialPlanningHistory,mutateWorkRequisition,mutateWorkExternalAccess,commitJsonState,databaseFetch});
 const request=body=>({json:async()=>body});
 return {summary:()=>api.GET({nextUrl:{searchParams:new URLSearchParams({company:"test-company",summary:"1"})}}),put:body=>api.PUT(request(body)),patch:body=>api.PATCH(request(body)),post:body=>api.POST(request(body)),state:()=>stored,writes:()=>writes};
}
test("two simultaneous work updates cannot overwrite the winning revision",async()=>{
 const f=fixture(),body={companyId:"test-company",baseRevision:3};
 const results=await Promise.all([f.put({...body,projects:[{...seed.projects[0],name:"A"}]}),f.put({...body,projects:[{...seed.projects[0],name:"B"}]})]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 assert.equal(f.state().revision,4);
 const conflict=await results.find(r=>r.status===409).json();
 assert.equal(conflict.state.projects[0].name,f.state().projects[0].name);
 assert.equal(f.state().updatedBy,"fixture-admin");
});
test("first simultaneous creation does not replace the other work list",async()=>{
 const f=fixture(null),body={companyId:"test-company",baseRevision:0};
 const responses=await Promise.all([f.put({...body,projects:[{id:"a"}]}),f.put({...body,projects:[{id:"b"}]})]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);assert.equal(f.state().revision,1);
 assert.equal((await responses.find(r=>r.status===409).json()).state.projects[0].id,f.state().projects[0].id);
});
test("work planning and external access changes use the same revision gate",async()=>{
 const f=fixture(),body={companyId:"test-company",baseRevision:3};
 const results=await Promise.all([f.put({...body,projects:[{...seed.projects[0],name:"Nova descrição"}]}),f.patch({...body,action:"external_access_toggle",workId:"work",accessId:fixtureAccess.id,active:false})]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal(f.state().revision,4);
 assert.equal(f.state().projects[0].name==="Nova descrição"||f.state().projects[0].externalAccess[0].active===false,true);
});
test("invalid or ambiguous project list cannot silently clear existing works",async()=>{
 const f=fixture(),body={companyId:"test-company",baseRevision:3};
 for(const projects of [undefined,null,[{id:""}],[{id:"work"},{id:"work"}]])assert.equal((await f.put({...body,projects})).status,422);
 assert.equal(f.writes(),0);assert.deepEqual(f.state(),seed);
});
test("initial work screen loads persisted winner and rejects unconfirmed local seed",()=>{
 const page=readFileSync(new URL("../app/page.tsx",import.meta.url),"utf8");
 assert.match(page,/\(save.status===409\|\|save.ok&&saved.saved===true\)&&Array.isArray\(saved.state\?\.projects\)/);
 assert.match(page,/Outro aparelho inicializou as obras/);
 assert.match(page,/Não foi possível confirmar o cadastro inicial de obras/);
});

test("purchase coverage uses the same revision and validation gate as work planning",async()=>{
 const f=fixture(),body={companyId:"test-company",baseRevision:3};
 const project={...seed.projects[0],blocks:[{houses:5}],materialPlanning:{...emptyWorkMaterialPlanning(),materialCoverage:{pp:{reserved:2,incoming:3}}}};
 const rejected=await f.put({...body,projects:[{...project,materialPlanning:{...project.materialPlanning,materialCoverage:{pp:{reserved:-1,incoming:3}}}}]});
 assert.equal(rejected.status,422);assert.equal(f.writes(),0);
 const result=await f.put({...body,projects:[project]});
 assert.equal(result.status,200);assert.deepEqual(f.state().projects[0].materialPlanning.materialCoverage,{pp:{reserved:2,incoming:3}});
 assert.equal((await f.put({...body,projects:[project]})).status,409);
});

test("server records authenticated material changes, rejects forged history and preserves it on unrelated edit",async()=>{
 const plan={...emptyWorkMaterialPlanning(),materialCoverage:{pp:{reserved:5,incoming:4,purchaseRef:"OC-TESTE",expectedDate:"2027-01-05"}}};
 const work={...seed.projects[0],blocks:[{houses:5}],materialPlanning:plan};
 const f=fixture({...seed,projects:[work]});
 const next={...plan,materialCoverage:{pp:{...plan.materialCoverage.pp,reserved:7,incoming:2}}};
 const first=await f.put({companyId:"test-company",baseRevision:3,projects:[{...work,materialPlanning:next,materialPlanningHistory:[{author:"forjado"}]}]});
 assert.equal(first.status,200);
 const result=f.state().projects[0];
 assert.equal(result.materialPlanningHistory.length,1);
 const entry=result.materialPlanningHistory[0];
 assert.equal(entry.author,"fixture-admin");assert.equal(entry.revision,4);
 assert.deepEqual(entry.changes.map(c=>[c.label,c.before,c.after]),[["Cabo PP (m) · reservado","5","7"],["Cabo PP (m) · a receber","4","2"]]);
 const retry=await f.put({companyId:"test-company",baseRevision:3,projects:[{...work,materialPlanning:next}]});
 assert.equal(retry.status,409);assert.equal(f.state().projects[0].materialPlanningHistory.length,1);
 const {materialPlanning,materialPlanningHistory:ignored,...withoutPlan}=result;
 const unrelated=await f.put({companyId:"test-company",baseRevision:4,projects:[{...withoutPlan,name:"Nova descrição",materialPlanningHistory:[]}]});
 assert.equal(unrelated.status,200);assert.deepEqual(f.state().projects[0].materialPlanning,next);assert.deepEqual(f.state().projects[0].materialPlanningHistory,[entry]);
});

test("the same ERP inventory location cannot be attached to two work plans",async()=>{
 const materialPlanning={...emptyWorkMaterialPlanning(),inventoryLocationId:"obra-erp-1"};
 const a={...seed.projects[0],blocks:[{houses:5}],materialPlanning};
 const b={id:"second",blocks:[{houses:5}],materialPlanning};
 const f=fixture();
 const result=await f.put({companyId:"test-company",baseRevision:3,projects:[a,b]});
 assert.equal(result.status,422);assert.equal(f.writes(),0);
 assert.equal((await f.put({companyId:"test-company",baseRevision:3,projects:[a,{...b,materialPlanning:{...materialPlanning,inventoryLocationId:"obra-erp-2"}}]})).status,200);
});

test("work requisition must use POST with revision protection and cannot be forged or deleted by ordinary PUT",async()=>{
 const plan={...emptyWorkMaterialPlanning(),remainingExhaustPipeHouses:2,exhaustPipeMetersPerHouse:6,exhaustPipePriceMeter:7,quantitiesConfirmed:true};
 const work={...seed.projects[0],blocks:[{block:"A",houses:5}],materialPlanning:plan};
 const f=fixture({...seed,projects:[work]});
 const fake=await f.put({companyId:"test-company",baseRevision:3,projects:[{...work,materialRequisitions:[{id:"fake",status:"Aprovada"}]}]});
 assert.equal(fake.status,200);assert.equal(f.state().projects[0].materialRequisitions,undefined);
 const request={companyId:"test-company",baseRevision:4,workId:"work",action:"requisition_create",requisitionId:"req",scope:"obra",reference:"",note:"Material",items:[{material:"exhaustPipe",quantity:3}]};
 assert.equal((await f.post(request)).status,200);
 assert.equal(f.state().projects[0].materialRequisitions[0].status,"Pendente");
 assert.equal((await f.post(request)).status,409);
 const blocked=await f.post({...request,baseRevision:5,action:"requisition_approve",reason:"ok"});
 assert.equal(blocked.status,403);
 assert.equal((await f.put({companyId:"test-company",baseRevision:5,projects:[]})).status,422);
 const rename=await f.put({companyId:"test-company",baseRevision:5,projects:[{...work,name:"Renomeada",materialRequisitions:[]}]});
 assert.equal(rename.status,200);assert.equal(f.state().projects[0].materialRequisitions.length,1);
});

test("work report projects count comes from actual work state and never exposes external access",async()=>{
 const f=fixture();const response=await f.summary();assert.equal(response.status,200);assert.deepEqual(await response.json(),{projectCount:1});assert.equal(f.writes(),0);
 assert.deepEqual(await (await fixture(null).summary()).json(),{projectCount:null});
 assert.deepEqual(await (await fixture({...seed,projects:[]}).summary()).json(),{projectCount:0});
 assert.deepEqual(await (await fixture({...seed,projects:[seed.projects[0],seed.projects[0]]}).summary()).json(),{projectCount:null});
});
