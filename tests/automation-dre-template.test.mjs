import test from "node:test";
import assert from "node:assert/strict";
import {buildDreTemplate,readDreTemplate,applyDreTemplate} from "../lib/automation-dre-template.ts";
const groups=[{category:"Serviços",receiveCents:20000,payCents:100},{category:"Materiais",receiveCents:0,payCents:5000},{category:null,receiveCents:100,payCents:0}];
const mappings=[{receive:"operating",pay:"financial"},{receive:"",pay:"variable"},{receive:"other",pay:""}];
test("modelo exporta categorias e classes, sem valores, sem categoria anônima",()=>{
 const before=structuredClone({groups,mappings}),template=buildDreTemplate(groups,mappings);
 assert.deepEqual(template,{version:1,entries:[{category:"Serviços",receive:"operating",pay:"financial"},{category:"Materiais",receive:"",pay:"variable"}]});
 assert.deepEqual(readDreTemplate(JSON.stringify(template)),template);
 assert.deepEqual({groups,mappings},before);
});
test("reaplica classes por nome exato e direção atual, nunca por posição",()=>{
 const template=buildDreTemplate(groups,mappings);
 const next=[{category:"Materiais",receiveCents:500,payCents:1000},{category:"Serviços",receiveCents:200,payCents:0},{category:"serviços",receiveCents:100,payCents:0},{category:null,receiveCents:100,payCents:0}];
 const r=applyDreTemplate(next,template);
 assert.deepEqual(r.mapping,[{receive:"",pay:"variable"},{receive:"operating",pay:""},{receive:"",pay:""},{receive:"",pay:""}]);
 assert.equal(r.applied,2);assert.equal(r.remaining,3);assert.equal(r.unused,0);assert.equal(r.requiresConfirmation,true);assert.equal(r.persisted,false);
 assert.equal(applyDreTemplate([next[1]],template).unused,1);
});
test("rejeita arquivo corrompido, classe inválida, duplicidade e limites",()=>{
 const entry={category:"A",receive:"operating",pay:""};
 for(const input of ["{",JSON.stringify({version:2,entries:[entry]}),JSON.stringify({version:1,entries:[entry,entry]}),JSON.stringify({version:1,entries:[{...entry,pay:"operating"}]}),JSON.stringify({version:1,entries:[{...entry,category:null}]}),JSON.stringify({version:1,entries:[]})," ".repeat(100001)])assert.throws(()=>readDreTemplate(input));
 assert.throws(()=>buildDreTemplate(groups,[]));
});
test("modelo sanitizado ignora campos adicionais e não os propaga",()=>{
 const r=readDreTemplate(JSON.stringify({version:1,secret:"ignore",entries:[{category:"A",receive:"other",pay:"",value:1000}]}));
 assert.deepEqual(r,{version:1,entries:[{category:"A",receive:"other",pay:""}]});
});
