import test from "node:test";
import assert from "node:assert/strict";
import {catalogCandidates,catalogUnitMatches} from "../lib/procurement/catalog-pricing.ts";
const records=[
{id:"1",name:"Higienização de ar-condicionado",kind:"Serviço",status:"Ativo",unitOfMeasure:"UN",value:180,cost:100},
{id:"2",name:"Tubo de cobre",kind:"Produto",unitOfMeasure:"m",value:35},
{id:"3",name:"Higienização",kind:"Serviço",status:"Inativo",value:1,cost:0}
];
test("catalog ranks relevant records and excludes inactive items",()=>{
 const candidates=catalogCandidates(records,"Higienização de aparelhos de ar condicionado");
 assert.equal(candidates[0].key,"Serviço:1");
 assert.equal(candidates[0].cost,100);
 assert.ok(!candidates.some(item=>item.key==="Serviço:3"));
 assert.equal(catalogCandidates(records,"Instalação","cobre")[0].cost,null);
 assert.deepEqual(catalogCandidates(records,"X","inexistente"),[]);
});
test("unit matching avoids silent conversions and unknown units",()=>{
 assert.equal(catalogUnitMatches("UN","Unidade"),true);
 assert.equal(catalogUnitMatches("m","UN"),false);
 assert.equal(catalogUnitMatches("kg","m"),false);
 assert.equal(catalogUnitMatches("",""),false);
});
