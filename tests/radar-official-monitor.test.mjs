import test from "node:test";
import assert from "node:assert/strict";
import {checkOfficialTender,compareOfficial,selectOfficialChecks,officialStatus} from "../lib/procurement/official-tender-monitor.ts";
const previous={numeroControlePNCP:"53221701000117-1-000095/2026",situacaoCompraNome:"Divulgada no PNCP",dataEncerramentoProposta:"2026-12-18T09:00:00",objetoCompra:"Manutenção de ar condicionado",valorTotalEstimado:1000};
const now=new Date("2026-12-12T10:00:00Z");
test("direct lookup validates identity and explicit suspension",async()=>{
 const result=await checkOfficialTender(previous,now,async url=>{assert.ok(url.endsWith("/53221701000117/compras/2026/95"));return Response.json({...previous,situacaoCompraNome:"Suspensa",valorTotalEstimado:1200});});
 assert.equal(result.ok,true);assert.equal(officialStatus(result.item.situacaoCompraNome),"suspensa");assert.match(result.summary,/Valor estimado alterado/);assert.match(result.summary,/Suspensa/);
 const reopened=await checkOfficialTender(result.item,now,async()=>Response.json(previous));assert.match(reopened.summary,/Divulgada/);
});
test("missing or failed official record never implies cancellation",async()=>{
 for(const fetcher of [async()=>new Response("",{status:404}),async()=>Response.json({...previous,numeroControlePNCP:"wrong"})]){
  const r=await checkOfficialTender(previous,now,fetcher);assert.equal(r.ok,false);assert.equal(r.item.situacaoCompraNome,previous.situacaoCompraNome);assert.equal(r.summary,"");
 }
 assert.equal(compareOfficial(previous,{...previous,dataEncerramentoProposta:"2026-12-18T12:00:00Z"}),"");
});
test("oldest attempted valid records are selected first",()=>{
 const older={...previous,numeroControlePNCP:"53221701000117-1-000096/2026"};
 assert.equal(selectOfficialChecks([{...previous,officialCheckAttemptAt:now.toISOString()},older],now.getTime(),1)[0].numeroControlePNCP,older.numeroControlePNCP);
});
