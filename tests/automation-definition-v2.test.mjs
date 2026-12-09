import assert from "node:assert/strict";
import test from "node:test";
import {parseDefinition,matchesDefinition} from "../lib/automation-definition.ts";
const old={name:"OS",trigger:"os.criada",condition:{field:"status",equals:"Aberta"},action:{kind:"task",title:"Conferir",detail:""},enabled:false};
test("preserva fluxos antigos",()=>{assert.deepEqual(parseDefinition(old),old);assert.equal(matchesDefinition(parseDefinition(old),{status:" aberta "}),true);});
test("condições E/OU e status anterior",()=>{const conditions=[{field:"previousStatus",equals:"Aberta"},{field:"status",equals:"Concluída"}];const make=match=>parseDefinition({...old,trigger:"os.status_alterado",conditions,match});assert.equal(matchesDefinition(make("all"),{previousStatus:"Aberta",status:"Concluída"}),true);assert.equal(matchesDefinition(make("all"),{status:"Concluída"}),false);assert.equal(matchesDefinition(make("any"),{status:"Concluída"}),true);});
test("rejeita condições inválidas",()=>{for(const conditions of [[],[{field:"unknown",equals:"x"}],[{field:"previousStatus",equals:"x"}],[{field:"always",equals:""},{field:"status",equals:"x"}],Array(6).fill({field:"status",equals:"x"})])assert.throws(()=>parseDefinition({...old,conditions,match:"all"}));});
test("nova obra usa gatilho existente no catálogo v2",()=>{assert.equal(parseDefinition({...old,trigger:"obra.criada",condition:{field:"always",equals:""}}).trigger,"obra.criada");});
