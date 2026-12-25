import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const css=read("app/work-mode-layout.css"), page=read("app/page.tsx");
test("mobile drawer appears above sticky header, keeps a close button in the brand",()=>{
 const drawer=css.match(/#proar-modules-sidebar\.sidebar\.open\{[^}]*z-index:1001!important[^}]*\}/);
 assert.ok(drawer);
 assert.match(css,/\.backdrop\{[^}]*z-index:1000!important/);
 assert.match(page,/<div className="brand"><div className="brand-mark brand-logo">[^]*?<div className="brand-copy">[^]*?<\/div><button type="button" className="proar-mobile-menu-close"/);
 assert.match(css,/#proar-modules-sidebar\.sidebar\.open>\.brand\{[^}]*position:sticky!important/);
});
test("phone drawer spans viewport, names wrap and touch targets remain usable",()=>{
 assert.match(css,/@media screen and \(max-width:480px\)\{[^]*?width:100vw!important;max-width:100vw!important/);
 assert.match(css,/#proar-modules-sidebar\.sidebar\.open \.nav-group button\{[^}]*min-height:44px!important;height:auto!important/);
 assert.match(css,/#proar-modules-sidebar\.sidebar\.open \.nav-group button>span:nth-child\(2\)\{[^}]*white-space:normal!important;overflow:visible!important/);
});
test("narrow header omits duplicate breadcrumb, preserves title and wraps actions",()=>{
 assert.match(css,/\.headline-copy>\.eyebrow\{\s*display:none!important/);
 assert.match(css,/\.headline-copy>h1\{[^}]*white-space:normal!important;overflow:visible!important/);
 assert.match(css,/\.header-action-group\{[^}]*flex-wrap:wrap!important/);
 assert.match(css,/:is\(\.menu-toggle,\.header-tool-button\)\{[^}]*width:44px!important;height:44px!important/);
 assert.match(page,/<ProarModuleTitle moduleName=\{currentModule\} icon=\{ModuleIcon\}>\{title\}<\/ProarModuleTitle>/);
});
