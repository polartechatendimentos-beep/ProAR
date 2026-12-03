import test from 'node:test';
import assert from 'node:assert/strict';
import {formatLocalFieldReport,localFieldReportMessages} from '../lib/local-field-report.ts';
test('local formatter preserves supplied facts without inventing conclusions',()=>{assert.equal(formatLocalFieldReport(' pressão  80 psi ',' troca de filtro '),'DIAGNÓSTICO E MEDIÇÕES\npressão 80 psi\n\nSERVIÇO EXECUTADO\ntroca de filtro');assert.equal(formatLocalFieldReport('',''),'');assert.ok(!formatLocalFieldReport('','Inspeção').includes('garantia'));});
test('model prompt bounds input and separates untrusted narrative from instructions',()=>{const messages=localFieldReportMessages('d'.repeat(5000),'s'.repeat(9000));const input=JSON.parse(messages[1].content);assert.equal(input.diagnostico.length,4000);assert.equal(input.servicoExecutado.length,8000);assert.match(messages[0].content,/não invente/);});

test('OS mobile organiza cada campo sem copiar o outro nem preencher fatos ausentes',async()=>{
 const {organizeFieldNote,fieldNoteMessages}=await import('../lib/local-field-report.ts');
 assert.equal(organizeFieldNote('condition','  Água   perto do dreno.  '),'Água perto do dreno.');
 assert.match(organizeFieldNote('service',''),/^Etapas executadas:/);
 const messages=fieldNoteMessages('condition','v'.repeat(4100));
 assert.deepEqual(Object.keys(JSON.parse(messages[1].content)),['campo','relato']);
 assert.equal(JSON.parse(messages[1].content).relato.length,4000);
 assert.match(messages[0].content,/Omita seções sem informação/);
});
