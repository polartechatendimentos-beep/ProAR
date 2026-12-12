import test from "node:test";
import assert from "node:assert/strict";
import {buildBudgetPlan} from "../lib/automation-budget-plan.ts";
import {budgetCategoryKeys,buildDepartmentModel,readDepartmentModel,departmentBudgetTargets} from "../lib/automation-department-budget-targets.ts";
const plan=buildBudgetPlan(2027,[{month:"2027-01",category:"Serviços",direction:"Receber",amount:1000},{month:"2027-02",category:"Serviços",direction:"Receber",amount:1200},{month:"2027-01",category:"Serviços",direction:"Pagar",amount:300},{month:"2027-02",category:"Materiais",direction:"Pagar",amount:100}]);
const departments=[{id:"A",name:"Operações",responsible:"Gestor A"},{id:"B",name:"Comercial",responsible:"Gestor B"}];
const assignments=[{category:"Serviços",direction:"Receber",departmentId:"B"},{category:"Serviços",direction:"Pagar",departmentId:"A"}];
test("atribuição única por categoria e direção preserva centavos e explicita linhas não atribuídas",()=>{
 const model=buildDepartmentModel(departments,assignments),before=structuredClone({plan,model}),r=departmentBudgetTargets(plan,model);
 assert.equal(r.overall.receiveCents,220000);assert.equal(r.overall.payCents,40000);assert.equal(r.assignedLines,3);assert.equal(r.lineCount,4);assert.equal(r.complete,false);
 assert.equal(r.unassigned.payCents,10000);assert.equal(r.departments[0].total.payCents,30000);assert.equal(r.departments[1].total.receiveCents,220000);assert.equal(r.departments[1].months[1].receiveCents,120000);
 assert.equal(r.departments.reduce((s,d)=>s+d.total.payCents,0)+r.unassigned.payCents,r.overall.payCents);assert.equal(r.persisted,false);assert.deepEqual({plan,model},before);
 assert.equal(budgetCategoryKeys(plan).length,3);
});
test("modelo reutilizável conserva categorias antigas, mas não atribui por aproximação",()=>{
 const model=buildDepartmentModel(departments,[...assignments,{category:"materiais",direction:"Pagar",departmentId:"A"}]);
 assert.deepEqual(readDepartmentModel(JSON.stringify(model)),model);
 const r=departmentBudgetTargets(plan,model);assert.equal(r.unusedAssignments,1);assert.equal(r.assignedLines,3);
 const complete=departmentBudgetTargets(plan,buildDepartmentModel(departments,[...assignments,{category:"Materiais",direction:"Pagar",departmentId:"A"}]));
 assert.equal(complete.complete,true);assert.equal(complete.unassigned.payCount,0);
});
test("rejeita duplicidade, departamento inexistente, responsável vazio, direção e versão inválidas",()=>{
 assert.throws(()=>buildDepartmentModel(departments,[...assignments,assignments[0]]));
 assert.throws(()=>buildDepartmentModel(departments,[{...assignments[0],departmentId:"X"}]));
 assert.throws(()=>buildDepartmentModel([{...departments[0],responsible:""}],[]));
 assert.throws(()=>buildDepartmentModel([departments[0],{...departments[1],name:"operações"}],[]));
 assert.throws(()=>buildDepartmentModel(departments,[{...assignments[0],direction:"Other"}]));
 assert.throws(()=>readDepartmentModel(JSON.stringify({version:2,departments,assignments})));
});
