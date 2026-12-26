import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {commitJsonState} from "../lib/state-commit.ts";
import {workCountOptions,mutateWorkCount} from "../lib/work-inventory-count.ts";
import {emptyWorkMaterialPlanning} from "../lib/work-material-estimate.ts";
const source=stripTypeScriptTypes(readFileSync(new URL("../app/api/work-inventory/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
const company="company-a",workId="work-a",countKey="workinventory:"+JSON.stringify([company,workId]);
const plan={...emptyWorkMaterialPlanning(),inventoryLocationId:"loc-a",materialCoverage:{pp:{reserved:0,incoming:0,catalogProductId:"p1"}}};
const base={_companyId:company,_revision:8,moduleRecords:{Produtos:[{id:"p1",name:"Cabo",unitOfMeasure:"m",status:"Ativo"}],Obras:[{id:"loc-a",name:"Local"}],"Livro de estoque":[{id:"m1",productId:"p1",kind:"Entrada",quantity:10,destinationType:"Obra",destinationId:"loc-a"}]}};
const work={companyId:company,revision:4,projects:[{id:workId,materialPlanning:plan}]};
const create={companyId:company,workId,baseRevision:0,workRevision:4,operationalRevision:8,action:"count_create",countId:"count-a",material:"pp",counted:8,note:"Conferência"};
function fixture({stock=true,review=false}={}){
 const states=new Map([["workprojects",structuredClone(work)],["main",structuredClone(base)]]),writes=[];
 const databaseFetch=async(url,init={})=>{
  const query=new URL(url).searchParams,method=init.method??"GET";
  if(method==="GET"){const value=states.get(query.get("id").slice(3));return Response.json(value?[{payload:structuredClone(value)}]:[]);}
  const body=JSON.parse(init.body),id=method==="PATCH"?query.get("id").slice(3):body.id;
  const existing=states.get(id);
  if(method==="POST"&&existing||method==="PATCH"&&(!existing||query.get("payload->>revision")!=="eq."+existing.revision))return Response.json([]);
  writes.push(id);states.set(id,structuredClone(body.payload));return Response.json([{payload:body.payload}]);
 };
 const session={username:"fixture",role:"Operador",permissions:review?["estoque.ajustar","aprovacoes.aprovar"]:[]};
 const api=runInNewContext(source+"\n({GET,POST})",{NextResponse:Response,requirePermission:(_r,p)=>p==="estoque.visualizar"&&!stock?{ok:false,status:403,error:"Acesso negado"}:{ok:true,session},sessionCompany:(_s,c)=>c===company?{ok:true,companyId:company}:{ok:false,status:403,error:"Empresa inválida"},resolveTenantDb:async()=>({url:"https://fixture.invalid",key:"fixture",dedicated:true}),tenantHeaders:()=>({}),databaseFetch,commitJsonState,workCountOptions,mutateWorkCount});
 return {states,writes,get:(id=workId,c=company)=>api.GET({nextUrl:new URL("https://fixture.invalid?company="+c+"&workId="+id)}),post:body=>api.POST({json:async()=>body})};
}
test("inventory route gates stock access, tenant and exact work, without writing operational state",async()=>{
 const denied=fixture({stock:false});assert.equal((await denied.get()).status,403);assert.equal((await denied.post(create)).status,403);
 const f=fixture();assert.equal((await f.get(workId,"company-b")).status,403);assert.equal((await f.get("other-work")).status,404);
 assert.equal((await f.get()).status,200);assert.equal((await f.post({...create,operationalRevision:7})).status,409);
 assert.equal((await f.post(create)).status,200);assert.deepEqual(f.writes,[countKey]);assert.deepEqual(f.states.get("main"),base);assert.deepEqual(f.states.get("workprojects"),work);
 const result=await (await f.get()).json();assert.equal(result.records[0].difference,-2);assert.equal(result.revision,1);
 assert.equal((await f.post({...create,baseRevision:1,action:"count_review",reason:"ok"})).status,403);
});
test("competing counts have one CAS winner; authorized review changes inventory history only",async()=>{
 const f=fixture({review:true});
 const results=await Promise.all([f.post(create),f.post({...create,countId:"count-b"})]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const winner=f.states.get(countKey).records[0];
 assert.equal((await f.post({...create,baseRevision:1,countId:winner.id,action:"count_review",reason:"Conferido"})).status,200);
 assert.equal(f.states.get(countKey).records[0].status,"Liberada para análise de ajuste");
 assert.deepEqual(f.writes,[countKey,countKey]);assert.deepEqual(f.states.get("main"),base);
});
