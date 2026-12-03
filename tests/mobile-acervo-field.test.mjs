import {test} from 'node:test';
import assert from 'node:assert/strict';
import {acervoEquipmentType,acervoModels,componentReferences,decodeAcervoLeds,findTechnicalSymptoms,ledManual,parseFavoriteModels} from '../lib/mobile-acervo-field.ts';

test('entende sintomas em frases, sem transformar turbina parada em falha de peça',()=>{
 assert.equal(findTechnicalSymptoms('A turbina interna está parada')[0]?.title,'Ventilação fraca ou parada');
 assert.equal(findTechnicalSymptoms('Ar condicionado pingando água')[0]?.id,'vazamento');
 assert.equal(findTechnicalSymptoms('O ar não gela e está fazendo barulho').length,2);
 assert.equal(findTechnicalSymptoms('Tem cheiro de queimado e não gela')[0]?.id,'risk');
 assert.equal(findTechnicalSymptoms('E4 Gree').length,0);
});
test('LEDs exigem equipamento exato e os três sinais documentados',()=>{
 assert.equal(decodeAcervoLeds('ASEH09KNCA','4','1','continuous')?.code,'E:41');
 assert.equal(decodeAcervoLeds('ASEH09KNCA','4','2','continuous')?.code,'E:42');
 assert.equal(decodeAcervoLeds('ASEH09KNCA','4','2','off'),null);
 assert.equal(decodeAcervoLeds('Fujitsu','4','2','continuous'),null);
 assert.equal(decodeAcervoLeds('ASEH09KNCA','4','','continuous'),null);
 assert.equal(decodeAcervoLeds('ASEH09KNCA','4','9','continuous'),null);
 assert.ok(ledManual.url.startsWith('https://webstore.uk.fujitsu-general.com/'));
});
test('favoritos aceitam apenas modelos documentados, não duplicam e toleram dados inválidos',()=>{
 const fixture=acervoModels.find(item=>item.model==='GTH24D3FI');
 assert.ok(fixture);
 assert.deepEqual(parseFavoriteModels(JSON.stringify([fixture.id,fixture.id,'inventado','fujitsu-knca',42])),[fixture.id,'fujitsu-knca']);
 assert.deepEqual(parseFavoriteModels('{'),[]);
 assert.equal(new Set(acervoModels.map(item=>item.id)).size,acervoModels.length);
});
test('filtros mantêm a distinção de tipo e componentes apontam para a revisão do fabricante',()=>{
 assert.equal(acervoEquipmentType({source:'greePisoTeto',family:'Piso-Teto Inverter GTH24/36/60D3FI'}),'Piso-teto');
 assert.equal(acervoEquipmentType({source:'greeGuide',family:'Guia Técnico Gree'}),'');
 assert.equal(acervoEquipmentType({source:'greeGTop',family:'G-Top'}),'Split hi-wall');
 assert.ok(componentReferences.every(entry=>new URL(entry.source).hostname==='gree.com.br'&&entry.family.includes('Rev. 003')));
});
