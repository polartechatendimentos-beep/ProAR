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
  const block=read(file).split(marker).at(-1).split('/* Alinhamento comum:')[0].split('/* Fluxos:')[0];assert.match(block,/min-width:701px.*pointer:fine.*forced-colors:none/);
  assert.ok(block.includes(scope));assert.ok(block.includes('not([data-proar-high-contrast="true"])'));
  assert.doesNotMatch(block,/\b(?:background|color|font-size|display)\s*:/);
 }
});
test('Mobile uses touch minimum and avoids desktop control dimensions',()=>{
 const block=read('components/ProARFieldMobile.module.css').split('/* Mobile shares panel rhythm').at(-1).split('/* Mesma proporção visual')[0];
 assert.match(block,/--proar-density-touch,44px/);
 assert.doesNotMatch(block,/--proar-density-action/);
 assert.match(block,/data-proar-accessible="true"/);
});

test('alinhamento compartilhado cobre filtros ERP, atendimento, webmail, automações e campo sem trocar cores',()=>{
 const css=read('app/proar-padrao-unico.css').split('/* ERP: mesma cadência da Agenda')[1];
 assert.match(read('app/page.tsx'),/import "\.\/proar-padrao-unico\.css"/);
 for(const cls of ['dashboard-filters','customer-directory-filters','os-premium-filters','procurement-filter-row','report-filter-bar','module-toolbar','management-toolbar','commercial-manager-toolbar','houses-toolbar','employee-list-toolbar','finance-filter-tools','bidding-filters']) assert.ok(css.includes('.'+cls),cls);
 assert.match(css,/flex:1 1 142px; min-width:0!important/);
 assert.match(css,/align-items:flex-end!important/);
 assert.match(css,/height:var\(--proar-density-control\)!important/);
 for(const [file,marker] of [['app/atendimento/workspace.module.css','/* Alinhamento comum:'],['app/atendimento/webmail.module.css','/* Webmail: ações'],['app/automacoes/automation.module.css','/* Fluxos:'],['components/ProARFieldMobile.module.css','/* Mesma proporção visual']]){
  const rules=read(file).split(marker)[1]?.split('/* Audit:')[0].split('/* Distinguish persisted')[0].split('/* Ordem em campo:')[0];assert.ok(rules,file);assert.match(rules,/forced-colors:none/);assert.match(rules,/data-proar-high-contrast/);assert.doesNotMatch(rules,/\b(?:background|color|display\s*:\s*none)\s*:/);assert.match(rules,/min-width:0/);
 }
 assert.doesNotMatch(css,/\b(?:background|color)\s*:/);
 const mobile=read('components/ProARFieldMobile.module.css').split('/* Mesma proporção visual')[1];assert.match(mobile,/--proar-density-touch,44px/);assert.doesNotMatch(mobile,/--proar-density-action/);
});
