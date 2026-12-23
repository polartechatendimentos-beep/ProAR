import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('padrão único é carregado depois do padrão visual e só vale no computador',()=>{
 const page=read('app/page.tsx');
 assert.ok(page.indexOf('import "./proar-padrao-unico.css"')>page.indexOf('import "./proar-editor-pattern.css"'));
 const css=read('app/proar-padrao-unico.css');
 assert.match(css,/@media screen and \(min-width:901px\) and \(forced-colors:none\)/);
 assert.match(css,/--proar-control-h:32px/);
 for(const kind of ['primary-btn','outline-btn','icon-btn'])assert.match(css,new RegExp(kind));
 assert.doesNotMatch(css,/background:(#|linear-gradient)[^;]*;[^}]*\.primary-btn/,'não troca a cor dos botões');
});

test('cabeçalho agrupa as ferramentas e guarda o subtítulo no título',()=>{
 const page=read('app/page.tsx');
 assert.match(page,/<div className="headline-copy" title=\{subtitle\|\|undefined\}>/);
 const group=page.match(/<div className="header-action-group"[\s\S]*?sync-state[\s\S]*?<\/button>\s*<\/div>/)?.[0]||'';
 for(const part of ['header-field-link','header-global-search','{messageAlerts}','header-pending','sync-state'])assert.ok(group.includes(part),part);
 assert.ok(!group.includes('switch-user-btn'));
});
