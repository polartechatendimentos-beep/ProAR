import test from "node:test";
import assert from "node:assert/strict";
import {proportionalUnitPrice,buildProposalItems} from "../lib/procurement/item-pricing.ts";
test("desconto proporcional preserva quatro casas percentuais e arredonda para baixo",()=>{
 assert.equal(proportionalUnitPrice("345,00","17,8541"),283.4);
 assert.equal(proportionalUnitPrice("100,00","0"),100);
 assert.equal(proportionalUnitPrice("100,00","100"),null);
 assert.equal(proportionalUnitPrice("100,005","5"),null);
});
test("proposta filtra lote e rejeita preço não conferido, perda ou teto violado",()=>{
 const items=[{lot:"1",code:"01",description:"Higienização",unit:"UN"},{lot:"2",code:"02",description:"Instalação",unit:"UN"}];
 const rows=[{quantity:"10",cost:"100",price:"180",ceiling:"200",confirmed:true},{quantity:"2",cost:"400",price:"500",ceiling:"550",confirmed:false}];
 const a=buildProposalItems(items,rows,"1","10");
 assert.equal(a.length,1);assert.equal(a[0].total,1620);
 assert.throws(()=>buildProposalItems(items,rows,"__all__","10"));
 assert.throws(()=>buildProposalItems(items,rows,"1","50"));
 assert.throws(()=>buildProposalItems(items,[{...rows[0],ceiling:"120"},rows[1]],"1","0"));
});
