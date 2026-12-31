import test from "node:test";
import assert from "node:assert/strict";
import {equipmentLinkedOrders,pmocExecutionEquipmentOptions,equipmentMaintenanceCoverage} from "../lib/equipment-maintenance-coverage.ts";
const a={id:"E1",name:"Split",customerId:"C1",client:"Ana",unitId:"U1",permanentLabelCode:"PT-ABC123"};
const b={...a,id:"E2",permanentLabelCode:"PT-ABC124"};
const c={...a,id:"E3",customerId:"C2"};
const order={id:"OS1",customerId:"C1",unitId:"U1",client:"Ana",status:"Concluída",equipmentIds:["E1","E2"],date:"2026-12-12"};
const plan={id:"P1",customerId:"C1",client:"Ana",unitId:"U1",status:"Ativo",startsAt:"2026-10-01",periodicity:"Mensal",equipmentIds:["E1","E2"]};
const execution={id:"X1",equipmentId:"E1",equipment:"Split",services:["Limpeza"],createdAt:"2026-12-12T12:00:00Z",nextMaintenanceDate:"2027-01-12"};
const today="2026-12-24";
const coverage=(assets,orders,plans=[plan])=>equipmentMaintenanceCoverage(assets,orders,plans,today);
test("equipment history never guesses from customer name or location",()=>{
 assert.deepEqual(equipmentLinkedOrders(a,[order,{...order,id:"OS2",equipmentIds:[]},{...order,id:"OS3",customerId:"C2"},{...order,id:"OS4",unitId:"U2"}],[a,b,c]).map(o=>o.id),["OS1"]);
 assert.equal(equipmentLinkedOrders(a,[order,order],[a,b]).length,0);
 assert.equal(equipmentLinkedOrders(a,[order],[a,a]).length,0);
});
test("legacy explicit historical link can be shown if unique and no contradictory direct link",()=>{
 const legacy={...a,historicalServiceOrderIds:["OS1"]},old={...order,equipmentIds:[]};
 assert.equal(equipmentLinkedOrders(legacy,[old],[legacy,b]).length,1);
 assert.equal(equipmentLinkedOrders(legacy,[old],[legacy,{...b,historicalServiceOrderIds:["OS1"]}]).length,0);
 assert.equal(equipmentLinkedOrders(legacy,[{...old,equipmentIds:["E2"]}],[legacy,b]).length,0);
});
test("PMOC entry selection requires exact association, customer, location, unique active asset",()=>{
 assert.deepEqual(pmocExecutionEquipmentOptions(order,[a,b,c]).map(x=>x.id),["E1","E2"]);
 assert.equal(pmocExecutionEquipmentOptions(order,[a,a,{...b,status:"Inativo"}]).length,0);
 assert.equal(pmocExecutionEquipmentOptions({...order,customerId:undefined},[a]).length,0);
});
test("multi-asset completed order only proves individual execution with explicit ID",()=>{
 const result=coverage([a,b],[{...order,pmocExecutions:[execution,{...execution,id:"X2",equipmentId:undefined,equipment:"E2"}]}]);
 const first=result.rows.find(row=>row.id==="E1"),second=result.rows.find(row=>row.id==="E2");
 assert.equal(first.lastExecution,"2026-12-12");assert.equal(first.state,"due-soon");assert.equal(first.lastOrderId,"OS1");assert.equal(second.lastExecution,"");assert.equal(second.state,"no-evidence");assert.equal(second.orderCount,1);
});
test("uncompleted, duplicate, future or not-applicable entries cannot prove maintenance",()=>{
 for(const patch of [{status:"Serviço concluído"},{status:"Agendada"},{pmocExecutions:[execution,execution]},{pmocExecutions:[{...execution,createdAt:"2027-01-01"}]},{pmocExecutions:[{...execution,services:["Não aplicável"]}]}]){
  assert.equal(coverage([a],[{...order,pmocExecutions:[execution],...patch}]).rows[0].lastExecution,"");
 }
});
test("duplicate labels, conflicting dates, expired plan, invalid customer link are surfaced",()=>{
 assert.equal(coverage([a,c],[order]).rows.filter(row=>row.state==="review").length,2);
 assert.equal(coverage([{...a,nextMaintenanceDate:"2027-02-12"}],[{...order,pmocExecutions:[execution]}]).rows[0].state,"review");
 assert.equal(coverage([a],[order],[{...plan,expiresAt:"2026-12-01"}]).rows[0].state,"review");
 assert.equal(coverage([a],[{...order,customerId:"C2"}]).rows[0].state,"review");
 assert.equal(coverage([a,a],[order]).excluded,2);
});
test("record date is not proof of execution, and absent plan is not noncompliance",()=>{
 const row=coverage([{...a,nextMaintenanceDate:"2026-12-20"}],[],[]).rows[0];assert.equal(row.state,"overdue");assert.equal(row.lastExecution,"");assert.equal(row.source,"Cadastro");
 assert.equal(coverage([a],[],[]).rows[0].state,"no-plan");
 assert.equal(coverage([a],[{...order,pmocExecutions:[{...execution,nextMaintenanceDate:undefined}]}]).rows[0].state,"no-date");
});

test("manufacturer-scoped serial collision is review, never automatically relinks assets",()=>{
 const first={...a,brand:"Midea",serialNumber:" 001-AB "},second={...b,brand:"MIDEA",serialNumber:"001-ab",customerId:"C2"};
 const rows=coverage([first,second],[{...order,pmocExecutions:[execution]}]).rows;
 for(const row of rows){assert.equal(row.state,"review");assert.ok(row.issues.some(issue=>issue.includes("Possível série repetida")));}
 assert.equal(rows.find(row=>row.id==="E1").lastOrderId,"OS1");
 assert.equal(rows.find(row=>row.id==="E2").lastOrderId,"");
 assert.equal(rows.find(row=>row.id==="E1").serial,"001-AB");
});
test("serial check preserves punctuation and zeros, ignores missing/placeholder and never matches unknown brands",()=>{
 const base={...a,brand:"Gree",serialNumber:"001-AB"};
 for(const patch of [{brand:"Carrier",serialNumber:"001-AB"},{brand:"Gree",serialNumber:"01-AB"},{brand:"Gree",serialNumber:"001AB"},{brand:"",serialNumber:"001-AB"},{brand:"Gree",serialNumber:"S/N"}]){
  const row=coverage([base,{...b,...patch}],[]).rows.find(row=>row.id==="E1");
  assert.ok(!row.issues.some(issue=>issue.includes("Possível série repetida")));
 }
 const unknown=coverage([{...base,serialNumber:"S/N"},{...b,brand:"Gree",serialNumber:"S/N"}],[]).rows;
 assert.ok(unknown.every(row=>row.serial===""&&!row.issues.some(issue=>issue.includes("Possível série repetida"))));
});
