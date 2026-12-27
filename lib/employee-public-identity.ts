type EmployeePublicFields={employeeJobTitle?:unknown;employeeRole?:unknown;name?:unknown};
const clean=(v:unknown,max:number)=>typeof v==="string"?v.replace(/[\u0000-\u001f\u007f*_~`]/g," ").replace(/\s+/g," ").trim().slice(0,max).trim():"";
const fold=(v:unknown)=>typeof v==="string"?v.trim().normalize("NFD").replace(/\p{Diacritic}/gu,"").toLocaleLowerCase("pt-BR"):"";
/** The professional title is independent of the authorization profile.
 * Preserve explicit modern titles; the old Cargo/Função field is used only
 * when it is not a permission-only label. Never use contract type or role
 * from the authenticated session as the public job title. */
export function employeePublicJobTitle(record:EmployeePublicFields):string{
 if(record.employeeJobTitle!==undefined)return clean(record.employeeJobTitle,70);
 const legacy=clean(record.employeeRole,70);
 return ["administrador","consulta","personalizado","utilizador","usuario"].includes(fold(legacy))?"":legacy;
}
export type EmployeeSignatureIdentity={name:string;jobTitle:string};
export function employeeSignatureIdentity(state:unknown,companyId:string,username:string):EmployeeSignatureIdentity|null{
 if(!companyId||!username.trim()||!state||typeof state!=="object"||Array.isArray(state))return null;
 const payload=state as Record<string,unknown>;
 if(payload._companyId!==companyId||!payload.moduleRecords||typeof payload.moduleRecords!=="object")return null;
 const rows=(payload.moduleRecords as Record<string,unknown>)["Funcionários"];
 if(!Array.isArray(rows))return null;
 const login=username.trim().toLocaleLowerCase("pt-BR");
 const matches=rows.filter(row=>row&&typeof row==="object"&&!Array.isArray(row)&&typeof row.employeeUsername==="string"&&row.employeeUsername.trim().toLocaleLowerCase("pt-BR")===login);
 if(matches.length!==1)return null;
 const employee=matches[0];
 if(typeof employee.id!=="string"||!employee.id.trim()||employee.id!==employee.id.trim()||rows.filter(r=>r?.id===employee.id).length!==1||!/^ativ[oa]$/.test(fold(employee.status))||employee.companyId!==undefined&&employee.companyId!==companyId)return null;
 const name=clean(employee.name,100);
 return name?{name,jobTitle:employeePublicJobTitle(employee)}:null;
}
export function formatEmployeeChatSignature(sessionName:unknown,identity?:EmployeeSignatureIdentity){
 const name=clean(identity?.name,100)||clean(sessionName,100)||"Equipe de atendimento";
 const title=clean(identity?.jobTitle,70);
 return "*"+name+(title?" — "+title:"")+":*";
}
export function validEmployeeJobTitle(value:unknown){
 return typeof value==="string"&&value.length<=70&&!/[\u0000-\u001f\u007f*_~`]/.test(value);
}
