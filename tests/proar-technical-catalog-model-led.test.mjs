import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogCodeLookup,naturalTechnicalLookup,technicalLedPattern} from '../lib/proar-technical-code-lookup.ts';

test('Gree Rev.004 identifies only documented model names and revisions',()=>{
 const model='GKC36EDXF-S6DNF6B/I';
 const found=catalogCodeLookup({brand:'Gree',model,code:'E4'});
 assert.equal(found.status,'matched');assert.equal(found.kind,'protection');
 assert.match(found.answer,/descarga/);assert.match(found.references[0].url,/Rev\.004/);
 assert.equal(catalogCodeLookup({brand:'Gree',model:model+'X',code:'E4'}).status,'unverified');
 assert.equal(catalogCodeLookup({brand:'Gree',model,code:'H1'}).kind,'status');
 assert.match(catalogCodeLookup({brand:'Gree',model,code:'E3'}).answer,/não confirma vazamento/);
});
test('K7 model-specific document is independent of Gree newer lines',()=>{
 const hit=naturalTechnicalLookup('Gree modelo GKH36D3FI erro F2');
 assert.equal(hit?.status,'matched');assert.match(hit.references[0].url,/Manual-K7/);
 assert.equal(catalogCodeLookup({brand:'Gree',model:'GKH36D3FIX',code:'F2'}).status,'unverified');
});
test('Fujitsu only interprets explicitly complete named indicator patterns for exact covered model',()=>{
 const text='Fujitsu modelo ASYG18KLCA OPERATION 1x TIMER 1x ECONOMY rápido';
 const hit=naturalTechnicalLookup(text);
 assert.equal(hit?.status,'matched');assert.match(hit.answer,/comunicação serial/);
 assert.match(hit.references[0].title,/mercado britânico/);
 assert.equal(naturalTechnicalLookup(text.replace('ASYG18KLCA','ASYG24KLCA'))?.status,'unverified');
 assert.equal(naturalTechnicalLookup(text.replace('ECONOMY rápido',''))?.status,'incomplete');
 assert.equal(naturalTechnicalLookup(text.replace('rápido','lento'))?.status,'incomplete');
 assert.equal(naturalTechnicalLookup(text+' TIMER 2x')?.status,'incomplete');
 assert.equal(technicalLedPattern('Fujitsu ASYG18KLCA OPERATION 1x TIMER 2x ECONOMY rápido')?.code,'OPERATION 1X TIMER 2X ECONOMY RAPIDO');
});
