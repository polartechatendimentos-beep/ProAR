import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const agenda=file("components/OperationalAgenda.tsx"),quick=file("components/QuickScheduleAssistant.tsx"),css=file("components/OperationalAgenda.module.css");
test("atalhos de hoje, atrasadas e todas as OS em aberto removem os filtros anteriores",()=>{
 assert.match(agenda,/function clearFilters\(\)\{setQuery\(""\);setTech\(""\);setStatus\("Em aberto"\);setOverdue\(false\);setServiceFilter\("all"\);\}/);
 assert.match(agenda,/clearFilters\(\);setDay\(today\);changeMode\("Dia"\)/);
 assert.match(agenda,/clearFilters\(\);setMode\("Lista"\);setOverdue\(true\)/);
 assert.match(agenda,/clearFilters\(\);setMode\("Lista"\);\}\}>Ver todas as OS em aberto/);
 assert.match(agenda,/if\(mode==="Lista"\)changeMode\("Dia"\)/);
});
test("agenda oferece atalho na semana vazia e no resumo vazio sem inferir disponibilidade",()=>{
 assert.match(agenda,/mode==="Semana"&&!daily.length&&!filterCount&&<button/);
 assert.match(agenda,/onClick=\{\(\)=>onCreate\(\{date,tech:tech\|\|undefined\}\)\}/);
 assert.match(agenda,/A disponibilidade será conferida na revisão/);
 assert.match(agenda,/styles.mobileFilterBar[\s\S]*?Limpar filtros[\s\S]*?Agendar/);
 assert.match(css,/\.emptyAgenda\{padding:14px 10px/);
});
test("data navegada só preenche formulário manual em branco e mantém o identificador na revisão",()=>{
 assert.match(agenda,/referenceDate=\{mode==="Lista"\?undefined:day\}/);
 assert.match(quick,/if\(!fields&&!text.trim\(\)&&referenceDate&&validAgendaDate\(referenceDate\)\)/);
 assert.match(quick,/setRequestKey\(fields&&requestKey\?requestKey:crypto.randomUUID\(\)\)/);
 assert.match(quick,/date:referenceDate/);
});
