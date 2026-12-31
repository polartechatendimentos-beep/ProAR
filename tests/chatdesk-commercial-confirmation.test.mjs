import test from "node:test";
import assert from "node:assert/strict";
import {confirmedPriceCents,confirmedLineCents,installmentAmounts} from "../lib/chatdesk-commercial-confirmation.ts";
import {readFileSync} from "node:fs";
test("valor comercial confirmado em centavos, sem depender do cadastro",()=>{
 for(const [raw,expected] of [["700",70000],["750,00",75000],["1.480,50",148050],["0,01",1],["845,5",84550]])assert.equal(confirmedPriceCents(raw),expected,raw);
 for(const raw of ["","0","-50","1.2","1,2,3","300.00","NaN","Infinity","1e6","1.000.000,01"])assert.equal(confirmedPriceCents(raw),null,raw);
 assert.equal(confirmedLineCents(6000,80),480000);assert.equal(confirmedLineCents(null,2),null);
 assert.equal(confirmedLineCents(1000,0),null);assert.equal(confirmedLineCents(799,1.5),1199);
});
test("parcelas preservam total e centavos sem inferir percentual",()=>{
 assert.deepEqual(installmentAmounts(75000,8),Array(8).fill(9375));
 assert.deepEqual(installmentAmounts(94350,10),Array(10).fill(9435));
 assert.equal(installmentAmounts(10001,3).reduce((a,b)=>a+b,0),10001);
 assert.equal(installmentAmounts(1,10),null);assert.equal(installmentAmounts(100,13),null);
});
test("prévia comercial não fica disponível antes da revisão dos valores",()=>{
 const source=readFileSync(new URL("../components/ChatdeskCommercialLookup.tsx",import.meta.url),"utf8");
 assert.match(source,/confirmedPriceCents\(confirmed\[lineKey\(row\)\]/);
 assert.match(source,/disabled=\{!draft\}/);
 assert.match(source,/Nenhum preço é reaproveitado do cadastro/);
 assert.match(source,/Não incluso:/);
});
