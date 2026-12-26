import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {OperationError} from "../lib/operational-ledger.ts";
import {prepareWorkStageWithdrawal} from "../lib/work-stage-withdrawal.ts";
import {emptyWorkMaterialPlanning} from "../lib/work-material-estimate.ts";
const source=stripTypeScriptTypes(readFileSync(new URL("../app/api/work-stage-stock/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
const company="tenant-a",workId="work-a",mapKey="workmap-tenant-a-work-a",now="2026-12-26T17:00:00Z";
const plan={...emptyWorkMaterialPlanning(),quantitiesConfirmed:true,inventoryLocationId:"loc",remainingExhaustPipeHouses:1,exhaustPipeMetersPerHouse:6,exhaustPipePriceMeter:10,materialCoverage:{exhaustPipe:{reserved:0,incoming:0,catalogProductId:"p"}}};
const work={companyId:company,revision:2,projects:[{id:workId,blocks:[{block:"A",houses:1}],materialPlanning:plan}]};
const map={companyId:company,workId,revision:4,houses:[{id:"A-01",block:"A",lot:1,status:"AG. ACABAMENTO EXAUSTÃO",history:[{id:"event",previousStatus:"AG. TUBULAÇÃO FORÇADA",status:"AG. ACABAMENTO EXAUSTÃO",createdAt:now}]}]};
const state={_revision:8,_companyId:company,customers:[],serviceOrders:[],moduleRecords:{Produtos:[{id:"p",name:"TUBO",unitOfMeasure:"m",stockCurrent:10,status:"Ativo"}],Obras:[{id:"loc",name:"Reserva"}],Estoque:[],"Livro de estoque":[{id:"OPEN-STOCK-p",productId:"p",kind:"Abertura",quantity:10},{id:"transfer",productId:"p",kind:"Transferência",quantity:0,transferQuantity:10,sourceType:"Estoque central",destinationType:"Obra",destinationId:"loc"}]}};
const body={companyId:company,workId,workRevision:2,mapRevision:4,operationalRevision:8,unitId:"A-01",stageId:"tubulacao",eventId:"event",confirmed:true,previousConsumptionChecked:true,note:"Conferido",actual:{exhaustPipe:5}};
function fixture(allowed=true){
 const states=new Map([["workprojects",structuredClone(work)],[mapKey,structuredClone(map)],["main",structuredClone(state)]]),writes=[];
 const databaseFetch=async(url,init={})=>{
  const q=new URL(url).searchParams,id=q.get("id").slice(3),previous=states.get(id);
  if((init.method??"GET")==="GET")return Response.json(previous?[{payload:structuredClone(previous)}]:[]);
  if(!previous||q.get("payload->>_revision")!=="eq."+previous._revision)return Response.json([]);
  const {payload}=JSON.parse(init.body);states.set(id,payload);writes.push(id);return Response.json([{payload}]);
 };
 const session={username:"gestor",role:allowed?"Administrador":"Operador",permissions:allowed?["*"]:[]};
 const api=runInNewContext(source+"\n({POST})",{NextResponse:Response,requirePermission:()=>({ok:true,session}),hasPermission:()=>allowed,sessionCompany:(_s,c)=>c===company?{ok:true,companyId:company}:{ok:false,status:403,error:"Empresa inválida"},resolveTenantDb:async()=>({url:"https://fixture.invalid",key:"fixture",dedicated:true}),masterDatabaseConfig:()=>({url:"https://master.invalid",key:"fixture"}),tenantHeaders:()=>({}),databaseFetch,PRIMARY_DATABASE_URL:"https://neon.invalid",commitNeonOperationalState:()=>{throw Error("unexpected")},independentOperationalRows:()=>[],OperationError,projectOperationalState:s=>s,prepareWorkStageWithdrawal});
 return {states,writes,post:b=>api.POST({json:async()=>b})};
}
test("route rejects unauthorized, cross-tenant and stale revisions before writing",async()=>{
 const denied=fixture(false);assert.equal((await denied.post(body)).status,403);assert.deepEqual(denied.writes,[]);
 const f=fixture();assert.equal((await f.post({...body,companyId:"other"})).status,403);
 assert.equal((await f.post({...body,operationalRevision:7})).status,409);
 assert.equal((await f.post({...body,confirmed:false})).status,422);assert.deepEqual(f.writes,[]);
});
test("concurrent confirmations yield one atomic stock posting and duplicate retry is blocked",async()=>{
 const f=fixture(),results=await Promise.all([f.post(body),f.post(body)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.deepEqual(f.writes,["main"]);
 const stored=f.states.get("main");assert.equal(stored.moduleRecords["Livro de estoque"].at(-1).quantity,-5);
 assert.equal(stored.moduleRecords.Produtos[0].stockCurrent,5);
 assert.equal((await f.post({...body,operationalRevision:9})).status,409);
 assert.deepEqual(f.states.get(mapKey),map);assert.deepEqual(f.states.get("workprojects"),work);
});
