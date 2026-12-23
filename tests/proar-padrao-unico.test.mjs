import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('padrão único reutiliza tokens e protege telas de toque, contraste e impressão',()=>{
 const page=read('app/page.tsx'),css=read('app/proar-padrao-unico.css');
 assert.ok(page.indexOf('import "./proar-padrao-unico.css"')>page.indexOf('import "./proar-editor-pattern.css"'));
 assert.match(css,/@media screen and \(min-width:901px\) and \(pointer:fine\) and \(forced-colors:none\)/);
 assert.match(css,/:not\(\[data-proar-high-contrast="true"\]\)/);
 for(const token of ['--proar-density-action','--proar-density-control','--proar-density-gap','--proar-density-radius'])assert.ok(css.includes(token));
 assert.match(css,/\.header-action-group \{ display:contents; \}/);
 assert.doesNotMatch(css,/\bbackground\s*:/);
 assert.match(css,/height:auto!important/);
 assert.match(css,/white-space:normal/);
});
test('cabeçalho mantém um título, subtítulo visível e ferramentas agrupadas',()=>{
 const page=read('app/page.tsx'),css=read('app/proar-padrao-unico.css');
 assert.match(page,/currentModule==="Painel inicial"&&<><ChevronRight size=\{10\}\/><b>\{currentModule\}<\/b>/);
 assert.match(page,/<ProarModuleTitle moduleName=\{currentModule\} icon=\{ModuleIcon\}>\{title\}<\/ProarModuleTitle><p>\{subtitle\}<\/p>/);
 assert.doesNotMatch(css,/headline-copy>p[^}]*display:none/);
 const group=page.match(/<div className="header-action-group"[\s\S]*?sync-state[\s\S]*?<\/button>\s*<\/div>/)?.[0]||'';
 for(const part of ['header-field-link','header-global-search','{messageAlerts}','header-pending','sync-state'])assert.ok(group.includes(part),part);
 assert.ok(!group.includes('switch-user-btn'));
});

test('cards resumo do painel e módulos reduzem altura sem cortar dados ou usar cores novas',()=>{
 const css=read('app/proar-padrao-unico.css').split('/* Cards-resumo:')[1];
 assert.match(css,/@media screen and \(min-width:901px\) and \(pointer:fine\) and \(forced-colors:none\)/);
 assert.match(css,/\.dashboard-order-card \{\s*min-height:98px!important;height:auto!important/);
 assert.match(css,/\.role-shortcuts>button \{\s*min-height:50px!important;height:auto!important/);
 assert.match(css,/\.overdue-totals>div/);
 for(const group of ['module-summary','finance-kpis','report-kpis','bidding-summary','tender-kpis'])assert.ok(css.includes(group));
 assert.doesNotMatch(css,/\b(?:max-height|overflow\s*:\s*hidden|background|color)\s*:/);
});

test('Central de pendências distribui cinco indicadores pela largura útil e compacta os filtros',()=>{
 const css=read('app/proar-padrao-unico.css').split('/* Central de pendências:')[1];
 const center=read('components/OperationsActionCenter.tsx');
 const summary=center.split('<div className="operations-summary">')[1].split('<div className="management-toolbar operations-filters">')[0];
 assert.equal((summary.match(/<article\b/g)||[]).length,5);
 assert.match(css,/container-name:proar-pendencias/);
 assert.match(css,/@container proar-pendencias \(min-width:820px\)/);
 assert.match(css,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
 assert.match(css,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(css,/operations-center>\.management-hero/);
 assert.match(css,/operations-center>\.operations-filters/);
 assert.doesNotMatch(css,/display\s*:\s*none|overflow\s*:\s*hidden/);
});

test('tipografia usa Inter carregado pelo Next e mantém fallback sem serifa em todos os ambientes',()=>{
 const density=read('app/proar-density.css'),root=read('app/layout.tsx'),css=read('app/proar-padrao-unico.css');
 assert.match(root,/Inter\(\{[\s\S]*?variable: "--font-geist-sans"/);
 assert.match(density,/--proar-ui-font:var\(--font-geist-sans, Inter\)/);
 assert.match(density,/body\.antialiased \{font-family:var\(--proar-ui-font\)!important\}/);
 for(const path of ['app/atendimento/workspace.module.css','app/automacoes/automation.module.css','components/ProARFieldMobile.module.css'])assert.match(read(path),/var\(--proar-ui-font,Inter,/);
 assert.match(css,/font-variant-numeric:tabular-nums/);
 assert.match(css,/font-weight:650!important;letter-spacing:\.025em/);
});

test('marca do menu lateral não encolhe com lista longa e cabeçalho mantém ações alinhadas',()=>{
 const css=read('app/proar-padrao-unico.css').split('/* Impede a marca')[1];
 assert.match(css,/\.sidebar>\.brand\{\s*flex:0 0 auto!important;height:auto!important;min-height:64px!important/);
 assert.match(css,/\.sidebar>nav\{flex:0 0 auto\}/);
 assert.match(css,/min-width:1100px/);
 assert.match(css,/max-width:min\(100%,560px\);flex-wrap:nowrap/);
 assert.doesNotMatch(css,/display\s*:\s*none/);
});
