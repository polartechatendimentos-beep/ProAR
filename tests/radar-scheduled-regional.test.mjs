import test from "node:test";
import assert from "node:assert/strict";
import {scheduledScanMode,regionalBatchPlan,scanRegionalPncp,REGIONAL_MODALITIES} from "../lib/procurement/scheduled-regional-scan.ts";
test("general cadence retained with municipal batches between runs",()=>{
 assert.equal(scheduledScanMode(new Date("2026-12-12T08:00:00Z")),"general");
 assert.equal(scheduledScanMode(new Date("2026-12-12T08:20:00Z")),"regional");
 assert.equal(scheduledScanMode(new Date("2026-12-12T09:00:00Z")),"regional");
 assert.deepEqual(regionalBatchPlan(-1),regionalBatchPlan(0));
});
test("municipal scan excludes foreign-city and closed records and reports partial sources",async()=>{
 const plan=regionalBatchPlan(0),now=new Date("2026-12-12T10:00:00Z");
 const result=await scanRegionalPncp(0,now,async url=>{
  const q=new URL(url).searchParams,code=q.get("codigoMunicipioIbge");
  assert.ok(plan.cities.some(city=>city.ibge===code));
  assert.ok(REGIONAL_MODALITIES.includes(Number(q.get("codigoModalidadeContratacao"))));
  if(code===plan.cities[0].ibge)return new Response("unavailable",{status:503});
  const item={numeroControlePNCP:"test-"+code,objetoCompra:"Manutenção de ar condicionado",dataEncerramentoProposta:"2026-12-18T09:00:00",unidadeOrgao:{codigoIbge:code}};
  return Response.json({data:[item,{...item,numeroControlePNCP:"closed",dataEncerramentoProposta:"2026-12-10T09:00:00"}],totalPaginas:1});
 });
 assert.equal(result.failedSources.length,REGIONAL_MODALITIES.length);
 assert.equal(result.completeCities.length,plan.cities.length-1);
 assert.equal(result.data.length,plan.cities.length-1);
 assert.ok(result.data.every(item=>item.distanciaMirassol<=200&&item.numeroControlePNCP!=="closed"));
});
