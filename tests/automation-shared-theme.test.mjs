import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("automation theme uses shared palette and preserves current operational panels",()=>{
 const layout=read("app/automacoes/layout.tsx"),css=read("app/automacoes/automation.module.css"),page=read("app/automacoes/page.tsx");
 assert.match(layout,/proar-system-theme/);assert.match(layout,/proar-automation-surface/);assert.match(css,/--kbd-light-card/);assert.match(css,/data-proar-accessible/);assert.match(css,/\.visualNode[^}]*var\(--auto-card\)/);
 for(const name of ["OperationalReport","AutomationCopilot","WorkOperationsInsight","customerLifecycleTemplates","employees"])assert.ok(page.includes(name),name);
 assert.match(page,/<ProarModuleTitle icon=\{Workflow\}/);assert.match(page,/styles.moduleNav/);
 assert.match(read("app/automacoes/rpa/page.tsx"),/<ProarModuleTitle icon=\{Bot\}/);
});
