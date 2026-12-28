import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {pipelineTaskSuggestions,parsePipelineTaskBatch,applyPipelineTaskBatch} from "../lib/chatdesk-prospect-pipeline.ts";
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const today="2026-12-25",at="2026-12-25T12:00:00Z";
const contact=n=>({website:"",email:"empresa"+n+"@example.org",phone:"",source:"Site",review:"revisado",notes:""});
const lead=(n,ex={})=>({id:id(n),name:"Empresa "+n,city:"Mirassol",distance:5,source:"Site",status:"qualificado",contact:contact(n),...ex});
const plan=(n,leads)=>({id:id(n),name:"Pesquisa "+n,segment:"Drogarias",radius:60,leads});
const entry=(p,n,stage,ex={})=>({planId:id(p),leadId:id(n),stage,nextAction:"nenhuma",dueDate:"",estimateCents:12345,note:"Conservar observação",history:[{stage}],...ex});
test("simulação agrupa por etapa, exige qualificação, propõe próximo dia útil sem agendar visita",()=>{
 const state={companyId:"t",revision:5,plans:[plan(100,[lead(1),lead(2),lead(3),lead(4,{contact:{...contact(4),review:"pendente"}}),lead(5,{status:"revisar"}),lead(6),lead(7)])],pipeline:[entry(100,2,"proposta"),entry(100,3,"visita_planejada"),entry(100,4,"negociacao"),entry(100,6,"proposta",{nextAction:"retorno",dueDate:"2026-12-30"}),entry(100,7,"ganho")]};
 const before=JSON.stringify(state),view=pipelineTaskSuggestions(state,today);
 assert.equal(view.dueDate,"2026-12-28");assert.equal(view.mode,"internal-tasks-only");
 assert.deepEqual(view.rows.map(r=>[r.leadId,r.nextAction]),[[id(1),"revisao"],[id(2),"retorno"],[id(3),"visita"],[id(4),"revisao"]]);
 assert.equal(JSON.stringify(state),before);
 assert.match(view.rows[2].reason,/sem reservar horário/);
});
test("repetições entre pesquisas, bloqueios persistidos, fora do raio e histórico lotado ficam de fora",()=>{
 const a=lead(1),b=lead(2,{contact:a.contact}),c=lead(3),d=lead(4,{distance:90}),e=lead(5);
 const state={companyId:"t",revision:1,plans:[plan(100,[a,c,d,e]),plan(200,[b])],blocks:[{key:"email:"+c.contact.email,at,actor:"admin"}],pipeline:[entry(100,5,"negociacao",{history:Array(30).fill({stage:"negociacao"})})]};
 const view=pipelineTaskSuggestions(state,today);
 assert.equal(view.rows.length,0);assert.equal(view.duplicateSkipped,2);assert.equal(view.historySkipped,1);
});
test("lote aplica apenas sugestões selecionadas e preserva etapa, estimativa e nota",()=>{
 const state={companyId:"t",revision:5,plans:[plan(100,[lead(1),lead(2),lead(3)])],pipeline:[entry(100,2,"proposta")]};
 const cmd={revision:5,referenceDate:today,items:[{planId:id(100),leadId:id(1)},{planId:id(100),leadId:id(2)}]};
 const before=JSON.stringify(state),next=applyPipelineTaskBatch(state,cmd,"admin",at,today);
 assert.equal(JSON.stringify(state),before);assert.equal(next.revision,6);assert.equal(next.pipeline.length,2);
 const row=next.pipeline.find(r=>r.leadId===id(2));assert.equal(row.stage,"proposta");assert.equal(row.nextAction,"retorno");assert.equal(row.dueDate,"2026-12-28");assert.equal(row.estimateCents,12345);assert.equal(row.note,"Conservar observação");assert.equal(row.history.length,2);
 assert.equal(pipelineTaskSuggestions(next,today).rows.length,1);
 assert.throws(()=>applyPipelineTaskBatch(next,{...cmd,revision:6},"admin",at,today),/não está mais disponível/);
 assert.throws(()=>applyPipelineTaskBatch(next,cmd,"admin",at,today),/carteira ou a data mudou/);
});
test("seleção inválida, data antiga, duplicada ou adulterada é recusada integralmente",()=>{
 const state={companyId:"t",revision:4,plans:[plan(100,[lead(1)])]};
 const good={planId:id(100),leadId:id(1)},bad={planId:id(100),leadId:id(7)};
 const cmd={revision:4,referenceDate:today,items:[good,bad]};
 const before=JSON.stringify(state);
 assert.throws(()=>applyPipelineTaskBatch(state,cmd,"admin",at,today),/Nenhuma tarefa foi criada/);
 assert.equal(JSON.stringify(state),before);
 assert.throws(()=>parsePipelineTaskBatch({...cmd,items:[good,good]}),/duplicada/);
 assert.throws(()=>parsePipelineTaskBatch({...cmd,items:[{...good,nextAction:"retorno"}]}),/inválida/);
 assert.throws(()=>parsePipelineTaskBatch({...cmd,items:Array(21).fill(good)}),/1 a 20/);
 assert.throws(()=>applyPipelineTaskBatch(state,{...cmd,items:[good],referenceDate:"2026-12-24"},"admin",at,today),/data mudou/);
});
test("rota separada exige autorização, origem válida e gravação otimista; tela confirma lote",()=>{
 const route=readFileSync(new URL("../app/api/atendimento/prospeccao/funil/tarefas/route.ts",import.meta.url),"utf8");
 const component=readFileSync(new URL("../app/atendimento/ProspectPipeline.tsx",import.meta.url),"utf8");
 const library=readFileSync(new URL("../app/atendimento/ProspectLibrary.tsx",import.meta.url),"utf8");
 assert.match(route,/if\(!access\?\.actor.admin\)return reply/);
 assert.match(route,/readProspectState\(access.companyId\)/);
 assert.match(route,/commitJsonState\(databaseFetch,db.url,headers,id,previous,next\)/);
 assert.match(route,/get\("sec-fetch-site"\)!=="same-origin"/);
 assert.match(component,/window.confirm\("Criar "\+selectedRows.length/);
 assert.match(component,/items:selectedRows.map/);
 assert.match(library,/disabled=\{busy\|\|searchBusy\|\|Boolean\(pipelinePlan\)\|\|dirty\}/);
 assert.doesNotMatch(route,/broadcast|sendMessage|evolution/);
});
