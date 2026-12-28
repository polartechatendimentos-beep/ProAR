import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {pipelineIndicatorView} from "../lib/chatdesk-prospect-pipeline.ts";
const today="2026-12-27";
const lead=(id,extra={})=>({id,name:"Empresa "+id,city:"Mirassol",distance:5,source:"Site",status:"qualificado",...extra});
const plan=(id,segment,leads)=>({id,name:"Pesquisa "+id,segment,radius:60,leads});
const entry=(planId,leadId,stage,extra={})=>({planId,leadId,stage,nextAction:"nenhuma",dueDate:"",estimateCents:15000,note:"Informação interna",history:[{stage}],...extra});
test("indicadores usam ganhos e perdas registrados, não todos os leads, como denominador",()=>{
 const state={companyId:"test",revision:1,plans:[plan("p","Clínicas",[lead("a"),lead("b"),lead("c"),lead("d"),lead("e",{status:"revisar"})])],pipeline:[entry("p","a","ganho"),entry("p","b","perdido"),entry("p","c","proposta",{nextAction:"retorno",dueDate:"2026-12-26"})]};
 const before=JSON.stringify(state),view=pipelineIndicatorView(state,today);
 assert.deepEqual(view.total,{records:5,eligible:5,qualified:4,open:3,proposals:1,overdue:1,won:1,lost:1,excluded:0,closed:2,winRate:50,name:"Total da carteira",segment:"Todos",plans:1});
 assert.equal(view.plans[0].planId,"p");assert.equal(JSON.stringify(state),before);
 assert.ok(!JSON.stringify(view).includes("Informação interna"));assert.ok(!JSON.stringify(view).includes("15000"));
});
test("segmentos normalizados consolidam numeradores e denominadores, sem média de percentuais",()=>{
 const state={companyId:"test",revision:2,plans:[plan("p1","Clínicas médicas",[lead("a")]),plan("p2","clinicas medicas",[lead("b"),lead("c"),lead("d")]),plan("p3","Drogarias",[lead("e")])],pipeline:[entry("p1","a","ganho"),entry("p2","b","perdido"),entry("p2","c","perdido"),entry("p2","d","perdido")]};
 const view=pipelineIndicatorView(state,today);
 assert.equal(view.segments.length,2);assert.equal(view.segments[0].winRate,25);assert.equal(view.segments[0].plans,2);
 assert.equal(view.plans[0].winRate,100);assert.equal(view.plans[1].winRate,0);assert.equal(view.plans[2].winRate,null);
});
test("bloqueios persistidos, descarte e raio excluem registros dos indicadores ativos",()=>{
 const contact={website:"",phone:"551732365828",email:"",source:"Site",review:"revisado",notes:""};
 const state={companyId:"test",revision:3,plans:[plan("p","Drogarias",[lead("a",{contact}),lead("b",{status:"descartado"}),lead("c",{distance:90}),lead("d")])],blocks:[{key:"phone:551732365828",at:"2026-12-01T00:00:00Z",actor:"admin"}],pipeline:[entry("p","a","ganho"),entry("p","b","perdido"),entry("p","c","proposta"),entry("p","d","proposta")]};
 const result=pipelineIndicatorView(state,today).total;
 assert.equal(result.records,4);assert.equal(result.excluded,3);assert.equal(result.eligible,1);assert.equal(result.won,0);assert.equal(result.lost,0);assert.equal(result.proposals,1);assert.equal(result.winRate,null);
});
test("indicadores são consultivos, agregados e segregados por empresa",()=>{
 const route=readFileSync(new URL("../app/api/atendimento/prospeccao/funil/route.ts",import.meta.url),"utf8");
 const component=readFileSync(new URL("../app/atendimento/ProspectPipeline.tsx",import.meta.url),"utf8");
 const library=readFileSync(new URL("../app/atendimento/ProspectLibrary.tsx",import.meta.url),"utf8");
 assert.match(route,/if\(!access\?\.actor.admin\)return reply/);
 assert.match(route,/readProspectState\(access.companyId\)/);
 assert.match(route,/get\("view"\)==="indicadores"\?pipelineIndicatorView\(state,today\(\)\)/);
 assert.match(component,/não clientes únicos nem faturamento/);
 assert.match(component,/ganhos registrados ÷ encerramentos registrados/);
 assert.match(library,/onOpen=\{openIndicatorPlan\}/);
});
