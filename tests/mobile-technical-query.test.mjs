import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lookupTechnicalQuestion,technicalCodeGuidance} from '../lib/mobile-technical-query.ts';
import {technicalSources} from '../lib/mobile-technical-library.ts';

test('frase do atendimento encontra E4 e os manuais oficiais, sem presumir o modelo',()=>{
 const answer=lookupTechnicalQuestion('Teste erro e4 ar condicionado Gree oque é?');
 assert.equal(answer.brand,'Gree');
 assert.equal(answer.code,'E4');
 assert.equal(answer.specificity,'reference');
 assert.equal(answer.ambiguous,false);
 assert.deepEqual(answer.rows.slice(0,2).map(row=>row.family),['G-Top — Ed. 03','G-Diamond Top']);
 for(const row of answer.rows.slice(0,2)){
  assert.equal(new URL(technicalSources[row.source].url).hostname,'gree.com.br');
  assert.match(row.meaning,/temperatura alta/);
  assert.match(technicalCodeGuidance(row).limit,/não confirma falta de gás/);
 }
});
test('reconhece código separado, linha explícita e modelo documentado',()=>{
 const family=lookupTechnicalQuestion('Código E-4 na Gree G-Diamond Top');
 assert.equal(family.specificity,'family');
 assert.deepEqual(family.rows.map(row=>row.family),['G-Diamond Top']);
 const exact=lookupTechnicalQuestion('E4 na GTH24D3FI');
 assert.equal(exact.specificity,'model');
 assert.equal(exact.rows.length,1);
 assert.equal(exact.rows[0].source,'greePisoTeto');
});
test('não mistura fabricantes, não presume código ambíguo nem procura outro modelo como se fosse o mesmo',()=>{
 assert.equal(lookupTechnicalQuestion('Qual o E4?').rows.length,0);
 assert.equal(lookupTechnicalQuestion('E4 da Gree e da Midea').ambiguous,true);
 assert.equal(lookupTechnicalQuestion('Gree E4 ou E5').ambiguous,true);
 assert.equal(lookupTechnicalQuestion('Gree erro Z99').rows.length,0);
 assert.equal(lookupTechnicalQuestion('Gree G-Top E5').rows.length,0);
 assert.equal(lookupTechnicalQuestion('Samsung DF com ar em 24 graus').rows[0].kind,'status');
 assert.equal(lookupTechnicalQuestion('Daikin E4').rows[0].source,'daikin');
});

test('busca móvel exige modelo declarado integral e sequência de LEDs completa',()=>{
 const answer=lookupTechnicalQuestion('Gree modelo GKC36EDXF-S6DNF6B/I erro E4');
 assert.equal(answer.specificity,'model');assert.equal(answer.rows.length,1);
 assert.equal(answer.rows[0].source,'greeCompact004');
 assert.equal(lookupTechnicalQuestion('Gree modelo GKC36EDXF-S6DNF6B/X erro E4').rows.length,0);
 const led=lookupTechnicalQuestion('Fujitsu modelo ASYG18KLCA OPERATION 1x TIMER 1x ECONOMY rápido');
 assert.equal(led.specificity,'model');assert.equal(led.rows.length,1);
 assert.equal(led.rows[0].source,'fujitsuKLCA');
 assert.equal(lookupTechnicalQuestion('Fujitsu modelo ASYG18KLCA OPERATION 1x TIMER 1x').rows.length,0);
});
