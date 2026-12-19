import test from "node:test";
import assert from "node:assert/strict";
import {crmRetentionReport,retentionWindows} from "../lib/chatdesk-retention.ts";
const windows=retentionWindows("2026-12-18",30);
const customers=[{id:"A"},{id:"B"},{id:"C"},{id:"D"},{id:"D"}];
const order=(id,customerId,checkOutAt,extra={})=>({id,customerId,checkOutAt,status:"Concluída",date:"2026-10-20",...extra});
const sale=(id,customerId,date,extra={})=>({id,customerId,date,category:"Venda PDV",status:"Pedido confirmado",...extra});
const contract=(id,customerId,startDate,endDate,extra={})=>({id,customerId,startDate,endDate,status:"active",...extra});
const base={customers,serviceOrders:[],moduleRecords:{}};

test("janela tem limites inclusivos e períodos contíguos sem sobreposição",()=>{
 assert.deepEqual(windows,{previous:{from:"2026-10-20",to:"2026-11-18"},current:{from:"2026-11-19",to:"2026-12-18"}});
 assert.throws(()=>retentionWindows("2026-02-30",30),/inválida/);
 assert.throws(()=>retentionWindows("2026-12-18",29),/inválida/);
});

test("fontes não são misturadas e contrato que cobre as duas janelas não é contado como renovação",()=>{
 const report=crmRetentionReport({...base,serviceOrders:[
  order("1","A","2026-10-20T12:00:00Z"),order("2","A","2026-11-19T12:00:00Z"),
  order("3","B","2026-11-19T01:00:00Z"),order("4","C","2026-12-18T12:00:00Z"),
  order("5","A","2026-12-19T12:00:00Z"),
 ],moduleRecords:{Vendas:[sale("S1","B","2026-11-18"),sale("S2","B","2026-11-19"),sale("S3","B","2026-12-18")]}},[
   contract("C1","C","2026-01-01","2027-01-01"),
   contract("C2","A","2026-01-01","2026-11-18",{status:"closed"}),
   contract("C3","B","2026-12-19","2027-01-01"),
 ],windows);
 assert.deepEqual(report.orders,{priorCustomers:2,currentCustomers:2,retained:1,retention:.5,priorRecords:2,currentRecords:2,excluded:0});
 assert.deepEqual(report.sales,{priorCustomers:1,currentCustomers:1,retained:1,retention:1,priorRecords:1,currentRecords:2,excluded:0});
 assert.deepEqual(report.contracts,{priorCustomers:2,currentCustomers:1,retained:1,retention:.5,priorRecords:2,currentRecords:1,excluded:0});
});

test("sem vínculo único nem data de conclusão válida a OS não entra; fonte indisponível não vira zero",()=>{
 const report=crmRetentionReport({...base,serviceOrders:[
  order("duplicada","A","2026-12-10T12:00:00Z"),order("duplicada","B","2026-12-10T12:00:00Z"),
  order("sem-vinculo","F","2026-12-10T12:00:00Z"),order("ambigua","D","2026-12-10T12:00:00Z"),
  order("sem-check-out","A",null),order("dia-invalido","A","2026-11-31T12:00:00Z"),
  order("cancelada","A","2026-12-10T12:00:00Z",{status:"Cancelada"}),
 ],moduleRecords:{Vendas:[sale("S1","A","2026-12-10",{status:"Cancelada"}),sale("S2","A","2026-12-10",{category:"Venda a prazo"})]}},null,windows);
 assert.equal(report.orders.currentRecords,0);
 assert.equal(report.orders.excluded,6);
 assert.equal(report.sales.retention,null);
 assert.equal(report.contracts,null);
 assert.deepEqual(crmRetentionReport(base,[],windows).contracts,{priorCustomers:0,currentCustomers:0,retained:0,retention:null,priorRecords:0,currentRecords:0,excluded:0});
});

test("rota rejeita perfil e empresa inadequados antes de ler fonte privada ou chamar integração",async()=>{
 const [{readFile},{stripTypeScriptTypes},{runInNewContext},{CrmError}]=await Promise.all([
  import("node:fs/promises"),import("node:module"),import("node:vm"),import("../lib/chatdesk-crm.ts")
 ]);
 const source=stripTypeScriptTypes(await readFile(new URL("../app/api/atendimento/crm/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let admin=false, canSee=true, company="empresa-qa", reads=0;
 const deps={NextResponse:{json:Response.json},CrmError,crmRetentionReport,retentionWindows,agendaToday:()=>"2026-12-18",process:{env:{}},
  chatAccess:()=>({companyId:"empresa-qa",actor:{admin},session:{companySlug:"empresa-qa"}}),
  hasPermission:()=>canSee,
  getState:async()=>Response.json({canonicalCompanyId:company,state:{...base,_revision:1}}),
  readRetentionContracts:async(id,periods)=>{reads++;assert.equal(id,"empresa-qa");assert.deepEqual(periods,windows);return null;},
 };
 const get=runInNewContext(source+"\nGET",deps);
 const request={nextUrl:new URL("https://example.test/api/atendimento/crm?report=retention")};
 assert.equal((await get(request)).status,403);
 admin=true;canSee=false;
 assert.equal((await get(request)).status,403);
 canSee=true;company="outra";
 assert.equal((await get(request)).status,403);
 assert.equal(reads,0);
 company="empresa-qa";
 const response=await get(request);
 assert.equal(response.status,200);
 assert.equal(response.headers.get("cache-control"),"private, no-store");
 const body=await response.json();
 assert.equal(body.report.contracts,null);
 assert.ok(!("customerId" in body.report));
});
