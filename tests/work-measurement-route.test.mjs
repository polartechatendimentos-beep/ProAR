import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {commitJsonState} from "../lib/state-commit.ts";
import {measurementUnits,measurementAvailable,measurementUnitMatches,mutateWorkMeasurement} from "../lib/work-measurement.ts";
const source=stripTypeScriptTypes(readFileSync(new URL("../app/api/work-measurements/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
const company="tenant-a",workId="work-a",mapKey="workmap-tenant-a-work-a",measurementKey="workmeasurement:"+JSON.stringify([company,workId]),now="2026-12-26T17:00:00Z";
const project={companyId:company,revision:2,projects:[{id:workId,blocks:[{block:"A",houses:1}]}]};
const map={companyId:company,workId,revision:4,houses:[{id:"A-01",block:"A",lot:1,status:"SERVIÇO CONCLUÍDO",history:[{id:"e1",status:"SERVIÇO CONCLUÍDO",createdAt:now,completedAt:now}]}]};
const create={companyId:company,workId,baseRevision:0,workRevision:2,mapRevision:4,action:"measurement_create",measurementId:"m1",unitIds:["A-01"],note:"Medição"};
function fixture(review=false){
 const states=new Map([["workprojects",structuredClone(project)],[mapKey,structuredClone(map)]]),writes=[];
 const databaseFetch=async(url,init={})=>{
  const query=new URL(url).searchParams,method=init.method??"GET";
  if(method==="GET"){const value=states.get(query.get("id").slice(3));return Response.json(value?[{payload:structuredClone(value)}]:[]);}
  const body=JSON.parse(init.body),id=method==="PATCH"?query.get("id").slice(3):body.id,existing=states.get(id);
  if(method==="POST"&&existing||method==="PATCH"&&(!existing||query.get("payload->>revision")!=="eq."+existing.revision))return Response.json([]);
  writes.push(id);states.set(id,structuredClone(body.payload));return Response.json([{payload:body.payload}]);
 };
 const session={username:"fixture",role:"Operador",permissions:review?["aprovacoes.aprovar"]:[]};
 const api=runInNewContext(source+"\n({GET,POST})",{NextResponse:Response,requirePermission:()=>({ok:true,session}),sessionCompany:(_s,c)=>c===company?{ok:true,companyId:company}:{ok:false,status:403,error:"Empresa inválida"},resolveTenantDb:async()=>({url:"https://tenant.invalid",key:"fixture",dedicated:true}),masterDatabaseConfig:()=>({url:"https://master.invalid",key:"fixture"}),tenantHeaders:()=>({}),databaseFetch,commitJsonState,measurementUnits,measurementAvailable,measurementUnitMatches,mutateWorkMeasurement});
 return {states,writes,get:(id=workId,c=company)=>api.GET({nextUrl:new URL("https://tenant.invalid?company="+c+"&workId="+id)}),post:body=>api.POST({json:async()=>body})};
}
test("measurement route isolates tenant and work and writes only separate measurement data",async()=>{
 const f=fixture();assert.equal((await f.get(workId,"other")).status,403);assert.equal((await f.get("other")).status,404);
 assert.equal((await f.post({...create,mapRevision:3})).status,409);
 assert.equal((await f.post(create)).status,200);assert.deepEqual(f.writes,[measurementKey]);assert.deepEqual(f.states.get(mapKey),map);assert.deepEqual(f.states.get("workprojects"),project);
 assert.equal((await f.post({...create,baseRevision:1,action:"measurement_review",reason:"ok"})).status,403);
 const data=await(await f.get()).json();assert.equal(data.available.length,0);
});
test("concurrent measurements have one winner and newly reopened unit cannot be approved",async()=>{
 const f=fixture(true);
 const results=await Promise.all([f.post(create),f.post({...create,measurementId:"m2"})]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const winner=f.states.get(measurementKey).records[0];
 f.states.set(mapKey,{...map,revision:5,houses:[{...map.houses[0],status:"AG. EXAUSTOR"}]});
 const result=await f.post({...create,baseRevision:1,mapRevision:5,measurementId:winner.id,action:"measurement_review",reason:"ok"});
 assert.equal(result.status,409);assert.deepEqual(f.writes,[measurementKey]);
 const view=await(await f.get()).json();assert.deepEqual(view.changedIds,[winner.id]);
});
