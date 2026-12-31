// Cargo profissional é independente do perfil que concede acesso.
type EmployeeIdentity = {employeeJobTitle?: unknown; employeeRole?: unknown; category?: unknown; accessProfile?: unknown; employeeUsername?: unknown; name?: unknown; status?: unknown};
const label=(value:unknown)=>typeof value==="string"?value.replace(/[\r\n\t*\u0000-\u001f]/g," ").replace(/\s+/g," ").trim().slice(0,70):"";
const fold=(value:unknown)=>label(value).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLocaleLowerCase("pt-BR");
const accessOnly=new Set(["administrador","atendimento","vendedor","financeiro","gestao","gerencia","estoquista","consulta","personalizado","utilizador","usuario"]);
const contract=new Set(["clt","pj","prestador","temporario","estagiario","autonomo"]);
export function employeeJobTitle(employee:EmployeeIdentity|null|undefined):string {
 if(!employee)return "";
 if(employee.employeeJobTitle!==undefined)return label(employee.employeeJobTitle);
 // Cadastros anteriores à separação podiam usar employeeRole como cargo.
 // Não transformar o perfil ou tipo de contrato em cargo inventado.
 const old=label(employee.employeeRole);
 if(old&&!accessOnly.has(fold(old))&&fold(old)!==fold(employee.accessProfile))return old;
 const category=label(employee.category);
 if(category&& !accessOnly.has(fold(category))&&!contract.has(fold(category))&&fold(category)!==fold(employee.accessProfile)&&/^(tecnic|instalad|mecanic|refriger|supervisor|orcamentista|operador)/.test(fold(category)))return category;
 return "";
}
export function findEmployeeIdentity(state:unknown,companyId:string,username:string):{displayName:string;jobTitle:string}|null {
 if(!state||typeof state!=="object")return null;
 const row=state as {_companyId?:unknown;moduleRecords?:Record<string,unknown>};
 if(row._companyId!==companyId||!Array.isArray(row.moduleRecords?.["Funcionários"]))return null;
 const normalizeLogin=(value:unknown)=>typeof value==="string"?value.trim().toLocaleLowerCase("pt-BR"):"";
 const key=normalizeLogin(username);if(!key)return null;
 const matches=(row.moduleRecords!["Funcionários"] as EmployeeIdentity[]).filter(e=>e&&typeof e==="object"&&normalizeLogin(e.employeeUsername)===key);
 if(matches.length!==1||!/^ativ[oa]$/.test(fold(matches[0].status)))return null;
 return {displayName:label(matches[0].name),jobTitle:employeeJobTitle(matches[0])};
}
