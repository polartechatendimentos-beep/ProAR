import { signEmployeeVersion, readSession } from "./proar-auth.ts";
import { employeeAccessFields, employeeIsActive, employeeStateKeys, type EmployeeAuthRecord } from "./tenant-employee-auth.ts";
import type { TenantDb } from "./tenant-rest.ts";

const TTL_MS=15_000;
const PRIMARY_COMPANY_ID=process.env.PROAR_PRIMARY_COMPANY_ID || "polartech-principal";
type AuthVersion = ReadonlyMap<string,string>;
type CacheEntry={until:number;versions:AuthVersion};
const cached=new Map<string,CacheEntry>(),pending=new Map<string,Promise<CacheEntry>>();
export type EmployeeSessionDecision="valid"|"reauthenticate"|"unavailable";

export function employeeSessionVersion(companyId:string,employee:EmployeeAuthRecord){
 return signEmployeeVersion(JSON.stringify([companyId,employeeAccessFields(employee),String(employee.employeeAccessRevision||"")]));
}

type SnapshotRow={id:string;companyId?:string;employees:unknown};
export function employeeVersionIndex(companyId:string,keys:string[],rows:SnapshotRow[]):AuthVersion {
 const versions=new Map<string,string>(),seen=new Set<string>(),duplicates=new Set<string>();
 // The first valid current snapshot is authoritative, even when the list is empty.
 let employees:unknown[]=[];
 for(const key of keys){
  const row=rows.find(item=>item.id===key);
  if(!row||row.companyId&&row.companyId!==companyId||!Array.isArray(row.employees))continue;
  employees=row.employees;break;
 }
 for(const item of employees){
  if(!item||typeof item!=="object"||Array.isArray(item))continue;
  const employee=item as EmployeeAuthRecord;
  const username=String(employee.employeeUsername||"").trim().toLowerCase();
  if(!username)continue;
  if(seen.has(username))duplicates.add(username);
  seen.add(username);
  if(employeeIsActive(employee)&&employee.employeePasswordHash&&employee.id)
   versions.set(username,employeeSessionVersion(companyId,employee));
 }
 for(const username of duplicates)versions.delete(username);
 return versions;
}
export function employeeVersionDecision(version:string|undefined, live:string|undefined):EmployeeSessionDecision{
 return version&&live&&version===live?"valid":"reauthenticate";
}

async function readSnapshot(companyId:string,db:TenantDb):Promise<CacheEntry>{
 const started=Date.now(),signal=AbortSignal.timeout(6_000);
 const keys=employeeStateKeys(companyId,db.dedicated,PRIMARY_COMPANY_ID);
 if(!db.url||!db.key||!keys.length)throw new Error("Cadastro de acesso indisponível.");
 const {databaseFetch,readNeonEmployeeAuthorizationRows,PRIMARY_DATABASE_URL}=await import("./supabase-rest");
 let rows:SnapshotRow[];
 if(db.url===PRIMARY_DATABASE_URL)rows=await readNeonEmployeeAuthorizationRows(keys,signal);
 else{
  const {tenantHeaders}=await import("./tenant-rest");
  const select=encodeURIComponent('id,companyId:payload->>_companyId,employees:payload->moduleRecords->"Funcionários"');
  rows=[];
  for(const key of keys){
   const res=await databaseFetch(`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(key)}&select=${select}&limit=1`,{headers:tenantHeaders(db.key),cache:"no-store",signal});
   if(!res.ok)throw new Error("Não foi possível validar o acesso.");
   const result:SnapshotRow[]=await res.json();
   if(!Array.isArray(result))throw new Error("Cadastro de acesso inválido.");
   const row=result[0];
   if(row&&(!row.companyId||row.companyId===companyId)&&Array.isArray(row.employees)){rows.push(row);break;}
  }
 }
 return {until:started+TTL_MS,versions:employeeVersionIndex(companyId,keys,rows)};
}

async function currentEmployees(companyId:string,refresh=false):Promise<CacheEntry>{
 const hit=cached.get(companyId);
 if(!refresh&&hit&&hit.until>Date.now())return hit;
 cached.delete(companyId);
 let flight=pending.get(companyId);
 if(!flight){
  flight=import("./tenant-rest").then(({resolveTenantDb})=>resolveTenantDb(companyId)).then(db=>readSnapshot(companyId,db)).then(result=>{
   cached.set(companyId,result);
   if(cached.size>100){const oldest=cached.keys().next().value;if(oldest)cached.delete(oldest);}
   return result;
  }).finally(()=>pending.delete(companyId));
  pending.set(companyId,flight);
 }
 return flight;
}

export async function validateEmployeeAccess(session:NonNullable<ReturnType<typeof readSession>>):Promise<EmployeeSessionDecision>{
 if(!session.legacy)return "valid";
 if(!session.companyId||!session.employeeVersion)return "reauthenticate";
 try{
  const username=session.username.trim().toLowerCase();
  // A freshly issued session may reach a worker holding the previous version.
  const prior=cached.get(session.companyId);
  const force=Boolean(prior&&prior.until>Date.now()&&employeeVersionDecision(session.employeeVersion,prior.versions.get(username))!=="valid");
  const {versions,until}=await currentEmployees(session.companyId,force);
  if(until<=Date.now())return "unavailable";
  return employeeVersionDecision(session.employeeVersion,versions.get(username));
 }catch{return "unavailable";}
}
