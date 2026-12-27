import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {pipelineAgendaView} from "../lib/chatdesk-prospect-pipeline.ts";
const today="2026-12-27";
const lead=(id,extra={})=>({id,name:"Empresa "+id,city:"Mirassol",distance:5,source:"Site",status:"qualificado",...extra});
const plan=(id,leads)=>({id,name:"Pesquisa "+id,radius:60,leads});
const entry=(planId,leadId,dueDate,extra={})=>({planId,leadId,stage:"negociacao",nextAction:"retorno",dueDate,estimateCents:10000,note:"Nota interna",history:[],...extra});
test("agenda consolida prazos em pesquisas diferentes, ordenados pela urgência e sem tarefa",()=>{
 const a=plan("a",[lead("1"),lead("2"),lead("3")]),b=plan("b",[lead("4"),lead("5"),lead("6")]);
 const state={companyId:"test",revision:7,plans:[a,b],pipeline:[entry("b","4","2027-01-05"),entry("a","2",today),entry("b","5","2027-01-03"),entry("a","1","2026-12-26"),entry("a","3","2026-12-28"),entry("b","6","",{nextAction:"nenhuma"})]};
 const result=pipelineAgendaView(state,today);
 assert.equal(result.nextSeven,"2027-01-03");
 assert.deepEqual(result.rows.map(r=>r.leadId),["1","2","3","5","4","6"]);
 assert.deepEqual(result.counts,{atrasadas:1,hoje:1,proximas:2,futuras:1,semTarefa:1});
 assert.equal(result.revision,7);
});
test("agenda não reativa oportunidade suspensa ou encerrada nem inclui qualificação não efetuada",()=>{
 const contact={website:"",phone:"551732365828",email:"",source:"Site",review:"revisado",notes:""};
 const rows=[lead("bloqueio",{contact}),lead("descartado",{status:"descartado"}),lead("fora",{distance:80}),lead("ganho"),lead("perdido"),lead("novo",{status:"revisar"}),lead("semTarefa")];
 const state={companyId:"test",revision:2,plans:[plan("p",rows)],blocks:[{key:"phone:551732365828",at:"2026-12-01T00:00:00Z",actor:"admin"}],pipeline:[entry("p","bloqueio",today),entry("p","descartado",today),entry("p","fora",today),entry("p","ganho","",{stage:"ganho",nextAction:"nenhuma"}),entry("p","perdido","",{stage:"perdido",nextAction:"nenhuma"})]};
 const view=pipelineAgendaView(state,today);
 assert.equal(view.suspended,3);
 assert.deepEqual(view.rows.map(r=>r.leadId),["semTarefa"]);
 assert.equal(view.counts.semTarefa,1);
});
test("agenda considera retorno válido em novo e não expõe contato, observação ou histórico",()=>{
 const contact={website:"",phone:"551732365828",email:"contato@example.org",source:"Site",review:"revisado",notes:"Interno"};
 const state={companyId:"test",revision:4,plans:[plan("p",[lead("a",{status:"revisar",contact})])],pipeline:[entry("p","a",today,{stage:"novo",nextAction:"revisao",note:"Confidencial",history:[{note:"histórico"}]})]};
 const before=JSON.stringify(state),view=pipelineAgendaView(state,today);
 assert.equal(view.counts.hoje,1);assert.equal(JSON.stringify(state),before);
 for(const key of ["contact","note","history","estimateCents"])assert.ok(!(key in view.rows[0]));
 assert.ok(!JSON.stringify(view).includes("551732365828"));assert.ok(!JSON.stringify(view).includes("Confidencial"));
});
test("rota e tela da agenda são consultivas e mantêm a pesquisa de origem",()=>{
 const route=readFileSync(new URL("../app/api/atendimento/prospeccao/funil/route.ts",import.meta.url),"utf8");
 const component=readFileSync(new URL("../app/atendimento/ProspectPipeline.tsx",import.meta.url),"utf8");
 const library=readFileSync(new URL("../app/atendimento/ProspectLibrary.tsx",import.meta.url),"utf8");
 assert.match(route,/if\(!access\?\.actor.admin\)return reply/);
 assert.match(route,/readProspectState\(access.companyId\)/);
 assert.match(route,/get\("view"\)==="agenda"\?pipelineAgendaView\(state,today\(\)\)/);
 assert.match(component,/fetch\("\/api\/atendimento\/prospeccao\/funil\?view=agenda"/);
 assert.match(component,/!focus\|\|r.id===focus/);
 assert.match(library,/setPipelineFocus\(row.leadId\);setPipelineId\(row.planId\)/);
});
