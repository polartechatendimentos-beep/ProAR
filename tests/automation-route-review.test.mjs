import test from "node:test";
import assert from "node:assert/strict";
import {routeSequence} from "../lib/automation-route-review.ts";
const day="2026-12-18";
const tech={id:"T-1",status:"Ativo",workdayStart:"08:00",workdayEnd:"17:00"};
const job={id:"OS-2",employeeId:"T-1",status:"Agendada",date:day,time:"09:00",estimatedDurationMinutes:60,address:"Rua das Flores, 100, Mirassol/SP"};
test("consulta preserva horários e não altera nenhuma OS",()=>{
 const jobs=[{...job,id:"OS-3",time:"11:00"},job],original=structuredClone(jobs);
 const result=routeSequence([tech],jobs,tech.id,day);
 assert.deepEqual(result.rows.map(v=>v.id),["OS-2","OS-3"]);
 assert.equal(result.persisted,false);
 assert.deepEqual(jobs,original);
});
test("conflito, endereço inválido e colaborador inativo nunca autorizam trajeto",()=>{
 const conflict=routeSequence([tech],[job,{...job,id:"OS-3",time:"09:15"}],tech.id,day);
 assert.equal(conflict.routeState,"conflict");assert.equal(conflict.navigationUrl,null);
 const absent=routeSequence([tech],[{...job,address:"0"}],tech.id,day);
 assert.equal(absent.missingAddress,1);assert.equal(absent.navigationUrl,null);
 const outside=routeSequence([tech],[{...job,time:"16:30"}],tech.id,day);
 assert.equal(outside.outsideShift,1);assert.equal(outside.navigationUrl,null);
 assert.throws(()=>routeSequence([{...tech,status:"Férias"}],[job],tech.id,day),/ativo/);
});

test("API de rota: impede acesso do técnico, usa estado da sessão e não expõe o cadastro",async()=>{
 const {readFile}=await import("node:fs/promises"),{stripTypeScriptTypes}=await import("node:module"),{runInNewContext}=await import("node:vm");
 const {canSeeAllMobileOrders}=await import("../lib/mobile-field.ts");
 const {financeDay}=await import("../lib/automation-finance-overview.ts");
 const {uniqueRows}=await import("../lib/automation-route-review.ts");
 const source=stripTypeScriptTypes(await readFile(new URL("../app/api/automation/route-review/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 let session=null,reads=0;
 const handler=runInNewContext(source+"\nGET",{NextResponse:{json:(body,{status,headers})=>({body,status,headers})},
  sessionFromRequest:()=>session,hasPermission:()=>true,canSeeAllMobileOrders,uniqueRows,financeDay,routeSequence,RouteError:class extends Error{},
  routeContext:async s=>{assert.equal(s.companyId,"empresa-1");reads++;return {state:{moduleRecords:{Funcionários:[{...tech,name:"Teste",cpf:"não expor"}]},serviceOrders:[job]}};}});
 const req=q=>({nextUrl:new URL("https://proar.test/api/automation/route-review"+q)});
 assert.equal((await handler(req(""))).status,401);
 session={role:"Técnico",companyId:"empresa-1"}; assert.equal((await handler(req(""))).status,403);assert.equal(reads,0);
 session={role:"Administrador",companyId:"empresa-1"};
 assert.equal((await handler(req("?employeeId=T-1&day=2026-02-31"))).status,400);
 const data=await handler(req("?companyId=empresa-2"));
 assert.equal(data.body.employees.length,1);assert.equal(data.body.employees[0].cpf,undefined);
 const result=await handler(req("?employeeId=T-1&day="+day));
 assert.equal(result.status,200);assert.equal(result.body.route.rows[0].id,"OS-2");assert.match(result.headers["Cache-Control"],/no-store/);
});
