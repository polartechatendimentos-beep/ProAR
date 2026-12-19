import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {materialPlanHistory,parseWorkMaterialPlan,RESERVA_MATERIAL_PLANNING,sameMaterialPlan} from "../lib/work-material-plan.ts";

const source=stripTypeScriptTypes(await readFile(new URL("../app/api/work-projects/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
function setup({canEdit=true}={}){
 let current={revision:4,companyId:"empresa-a",projects:[{id:"obra-a",materialPlanning:RESERVA_MATERIAL_PLANNING},{id:"obra-b",name:"Sem alterar"}]};
 const readIds=[],written=[];
 const patch=runInNewContext(source+"\nPATCH;",{
  URL,NextResponse:{json:(body,{status=200}={})=>({body,status})},
  requirePermission:()=>canEdit?({ok:true,session:{username:"planejador",companyId:"empresa-a"}}):({ok:false,error:"Sem permissão",status:403}),
  sessionCompany:(session,company)=>company===session.companyId?({ok:true,companyId:company}):({ok:false,error:"Empresa inválida",status:403}),
  resolveTenantDb:async()=>({url:"https://test.invalid",key:"test-only",dedicated:false}),
  tenantHeaders:()=>({}),
  databaseFetch:async(url,opts={})=>{
   const params=new URL(url).searchParams;
   assert.equal(params.get("id"),"eq.workprojects-empresa-a");
   if(opts.method!=="PATCH"){readIds.push(params.get("id"));const read=structuredClone(current);return {ok:true,json:async()=>[{payload:read}]};}
   if(params.get("payload->>revision")!=="eq."+current.revision)return {ok:true,json:async()=>[]};
   const {payload}=JSON.parse(opts.body);current=payload;written.push(payload);
   return {ok:true,json:async()=>[{id:"workprojects-empresa-a"}]};
  },
  materialPlanHistory,parseWorkMaterialPlan,RESERVA_MATERIAL_PLANNING,sameMaterialPlan,
 });
 const request=(next,extra={})=>({json:async()=>({action:"material_planning_save",companyId:"empresa-a",workId:"obra-a",previous:RESERVA_MATERIAL_PLANNING,next,...extra})});
 return {patch,request,written,readIds};
}
test("planejamento concorrente mantém uma revisão, preserva a outra obra e devolve conflito",async()=>{
 const {patch,request,written}=setup();
 const a={...RESERVA_MATERIAL_PLANNING,lossPercent:2},b={...RESERVA_MATERIAL_PLANNING,lossPercent:3};
 const results=await Promise.all([patch(request(a)),patch(request(b))]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 assert.equal(written.length,1);
 assert.equal(written[0].revision,5);
 assert.equal(written[0].projects[0].materialPlanningHistory[0].author,"planejador");
 assert.deepEqual(written[0].projects[1],{id:"obra-b",name:"Sem alterar"});
 assert.equal((await patch(request(written[0].projects[0].materialPlanning))).status,200);
 assert.equal(written.length,1);
});
test("permissão, empresa e valores inválidos bloqueiam o planejamento antes de consultar a base",async()=>{
 const {patch,request,readIds}=setup();
 assert.equal((await patch(request(RESERVA_MATERIAL_PLANNING,{companyId:"empresa-b"}))).status,403);
 assert.equal((await patch(request({...RESERVA_MATERIAL_PLANNING,lossPercent:-1}))).status,400);
 const denied=setup({canEdit:false});
 assert.equal((await denied.patch(denied.request(RESERVA_MATERIAL_PLANNING))).status,403);
 assert.equal(readIds.length+denied.readIds.length,0);
});
