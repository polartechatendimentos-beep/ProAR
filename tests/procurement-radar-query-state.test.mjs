import test from "node:test";
import assert from "node:assert/strict";
import {radarEvidence,radarQueryState,radarQueryCopy} from "../lib/procurement/radar-query-state.ts";
const state=(changes={})=>radarQueryState({loading:false,filtersChanged:false,evidence:"none",partial:false,warning:"",...changes});
test("estado de consulta inicial não exibe zero como conclusão",()=>{
 assert.equal(state({loading:true}),"pending");
 assert.match(radarQueryCopy("pending",0).count,/não confirmada/);
 assert.doesNotMatch(radarQueryCopy("pending",0).emptyTitle,/Nenhum/);
});
test("HTTP 200 sem diagnóstico ou snapshot não prova inexistência de edital",()=>{
 assert.equal(radarEvidence({data:[]}),"none");
 assert.equal(radarEvidence({data:[],sourceDiagnostics:[{status:"error"}]}),"none");
 assert.equal(state(),"unconfirmed");
 assert.match(radarQueryCopy("unconfirmed",0).count,/indisponível/);
});
test("snapshot e portais com falhas permanecem cobertura parcial",()=>{
 assert.equal(radarEvidence({data:[],lastScan:"2026-12-01T00:00:00Z"}),"snapshot");
 assert.equal(radarEvidence({data:[],lastScan:"inválido"}),"none");
 assert.equal(state({evidence:"snapshot"}),"partial");
 assert.equal(state({evidence:"confirmed",warning:"não disponível"}),"partial");
 assert.equal(state({evidence:"confirmed",partial:true}),"partial");
 assert.equal(radarQueryCopy("partial",0).emptyTitle,"Nenhum resultado na cobertura disponível");
});
test("só após uma fonte responder o zero significa lista consultada",()=>{
 assert.equal(radarEvidence({data:[],sourceDiagnostics:[{status:"ok"}]}),"confirmed");
 assert.equal(state({evidence:"confirmed"}),"available");
 assert.match(radarQueryCopy("available",0).count,/^0 /);
 assert.equal(state({evidence:"confirmed",filtersChanged:true}),"filters-changed");
});
