export type EmployeeAuthRecord=Record<string,unknown>;
export function employeeStateKeys(companyId:string,dedicated:boolean,primaryId:string){
 if(!companyId)return [];
 return dedicated?["main"]:companyId===primaryId?[companyId,"main","polartech"]:[companyId];
}
export function tenantEmployeeCandidate(payload:unknown,companyId:string,username:string):EmployeeAuthRecord|null{
 if(!payload||typeof payload!=="object"||Array.isArray(payload))return null;
 const state=payload as Record<string,unknown>;
 if(state._companyId&&String(state._companyId)!==companyId)return null;
 const modules=state.moduleRecords;
 if(!modules||typeof modules!=="object"||Array.isArray(modules))return null;
 const employees=(modules as Record<string,unknown>)["Funcionários"];
 if(!Array.isArray(employees))return null;
 const normalized=username.trim().toLocaleLowerCase("pt-BR");
 const matches=employees.filter((item):item is EmployeeAuthRecord=>Boolean(item&&typeof item==="object"&&!Array.isArray(item)&&String(item.employeeUsername||"").trim().toLocaleLowerCase("pt-BR")===normalized));
 if(matches.length>1)throw new Error("Cadastro de login duplicado. Solicite revisão do acesso.");
 return matches[0]||null;
}

/** The same normalized grants drive login and revalidation. Order-only changes do not revoke access. */
export function employeeAuthorization(employee:EmployeeAuthRecord) {
 const role=String(employee.employeeRole||"Utilizador");
 const map=employee.employeePermissions;
 const permissions=role==="Administrador"?["*"]:Object.entries(
  map&&typeof map==="object"&&!Array.isArray(map)?map:{},
 ).flatMap(([module,items])=>Array.isArray(items)&&items.includes("Visualizar")?
  [module,...items.filter((value):value is string=>typeof value==="string").map(action=>`${module}:${action}`)] : []);
 return {role,permissions:[...new Set(permissions)].sort()};
}

export function employeeIsActive(employee:EmployeeAuthRecord) {
 const status=String(employee.status||"").trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 return !["inativo","inativa","desligado","desligada","afastado","afastada","cancelado","cancelada","bloqueado","bloqueada"].includes(status);
}

export function employeeAccessFields(employee:EmployeeAuthRecord){
 return JSON.stringify([
  String(employee.id||""),String(employee.employeeUsername||"").trim().toLowerCase(),
  String(employee.employeePasswordHash||""),String(employee.status||""),employeeAuthorization(employee),
  employee.restrictLoginToWorkHours===true,String(employee.workdayStart||""),String(employee.workdayEnd||""),
 ]);
}

/** Revision is server-owned; presentation-only edits preserve it. */
export function nextEmployeeAccessRevision(before:EmployeeAuthRecord|undefined,after:EmployeeAuthRecord,makeId:()=>string){
 if(!before||employeeAccessFields(before)!==employeeAccessFields(after))return makeId();
 return typeof before.employeeAccessRevision==="string"?before.employeeAccessRevision:undefined;
}
