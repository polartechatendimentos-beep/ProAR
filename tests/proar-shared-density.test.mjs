import assert from 'node:assert/strict';import test from 'node:test';import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('density tokens are global and separate desktop and touch',()=>{
 const css=read('app/proar-density.css');assert.match(read('app/layout.tsx'),/import "\.\/proar-density\.css"/);
 assert.match(css,/--proar-density-action:34px/);assert.match(css,/--proar-density-touch:44px/);
 assert.doesNotMatch(css,/\b(?:background|color|font-size)\s*:/);
});
test('ERP, Atendimento and Automation density rules preserve themes and touch',()=>{
 for(const [file,marker,scope] of [
 ['app/proar-editor-pattern.css','/* Compact operational pattern','.app-shell.proar-full-system'],
 ['app/atendimento/workspace.module.css','/* Shared ProAR compact controls','.workspace:not([data-proar-accessible="true"])'],
 ['app/automacoes/automation.module.css','/* Same administrative cadence','.themeRoot:not([data-proar-accessible="true"])']]){
  const block=read(file).split(marker).at(-1);assert.match(block,/min-width:701px.*pointer:fine.*forced-colors:none/);
  assert.ok(block.includes(scope));assert.ok(block.includes('not([data-proar-high-contrast="true"])'));
  assert.doesNotMatch(block,/\b(?:background|color|font-size|display)\s*:/);
 }
});
test('Mobile uses touch minimum and avoids desktop control dimensions',()=>{
 const block=read('components/ProARFieldMobile.module.css').split('/* Mobile shares panel rhythm').at(-1);
 assert.match(block,/--proar-density-touch,44px/);
 assert.doesNotMatch(block,/--proar-density-action/);
 assert.match(block,/data-proar-accessible="true"/);
});
