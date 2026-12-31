import test from "node:test";
import assert from "node:assert/strict";
import {employeeJobTitle,findEmployeeIdentity} from "../lib/employee-job-title.ts";
import {chatSignature} from "../lib/chatdesk-local.ts";
const employee={employeeUsername:"fixture",name:"Funcionário Fictício",status:"Ativo",employeeRole:"Administrador",accessProfile:"Administrador",employeeJobTitle:"Supervisor técnico"};
test("cargo profissional e nível de acesso são independentes",()=>{
 assert.equal(employeeJobTitle(employee),"Supervisor técnico");
 assert.equal(employeeJobTitle({...employee,employeeRole:"Atendimento",accessProfile:"Atendimento"}),"Supervisor técnico");
 assert.equal(employeeJobTitle({...employee,employeeJobTitle:""}),"");
 assert.equal(employeeJobTitle({employeeRole:"Administrador",accessProfile:"Administrador",category:"CLT"}),"");
 assert.equal(employeeJobTitle({employeeRole:"Técnico de Campo",category:"CLT"}),"Técnico de Campo");
 assert.equal(employeeJobTitle({employeeRole:"Administrador",category:"Técnico"}),"Técnico");
});
test("assinatura mostra cargo cadastrado, não o perfil de autorização",()=>{
 const actor={displayName:employee.name,role:"Administrador",jobTitle:employee.employeeJobTitle};
 assert.equal(chatSignature(actor),"*Funcionário Fictício — Supervisor técnico:*");
 assert.equal(chatSignature({...actor,jobTitle:""}),"*Funcionário Fictício:*");
 assert.equal(chatSignature({...actor,signatureCompany:"Polartech ❄️"}),"*Funcionário Fictício - Polartech ❄️:*");
 assert.equal(chatSignature({...actor,signatureCompany:"Polartech ❄️",role:"Atendimento"}),"*Funcionário Fictício - Polartech ❄️:*");
});
test("identidade usa login exato, único, ativo e da mesma empresa",()=>{
 const state={_companyId:"A",moduleRecords:{"Funcionários":[employee]}};
 assert.deepEqual(findEmployeeIdentity(state,"A","FIXTURE"),{displayName:employee.name,jobTitle:employee.employeeJobTitle});
 assert.equal(findEmployeeIdentity(state,"B","fixture"),null);
 assert.equal(findEmployeeIdentity(state,"A","não-existe"),null);
 assert.equal(findEmployeeIdentity(state,"A","fixtúre"),null);
 assert.equal(findEmployeeIdentity({...state,moduleRecords:{"Funcionários":[employee,employee]}},"A","fixture"),null);
 assert.equal(findEmployeeIdentity({...state,moduleRecords:{"Funcionários":[{...employee,status:"Inativo"}]}},"A","fixture"),null);
});
