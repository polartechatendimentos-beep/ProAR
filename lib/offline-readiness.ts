type User={username?:string;role?:string;companyId?:string;permissions?:string[];entitledModules?:string[];trialExpiresAt?:string};
type Store=Pick<Storage,"getItem">;
export type OfflineShellStatus="unknown"|"checking"|"ready"|"unavailable";
export type OfflineReadinessState="preparando"|"preparado"|"parcial"|"expirado"|"não preparado";
const profile=(user:User)=>JSON.stringify([user.role??null,[...new Set(user.permissions??[])].sort(),[...new Set(user.entitledModules??[])].sort()]);
export function desktopOfflineDeadline(store:Store,company:string,user:User|null|undefined){
 if(!company||!user?.username||user.companyId&&user.companyId!==company)return null;
 try{
  const access=JSON.parse(store.getItem("proar-offline-session")??"null");
  const cached:User|undefined=access?.user;
  if(typeof cached?.username!=="string"||cached.username.trim().toLowerCase()!==user.username.trim().toLowerCase()||
     (cached.companyId||"")!==(user.companyId||"")||profile(cached)!==profile(user)||!Number.isFinite(access.expiresAt)||access.expiresAt<0||access.expiresAt>8640000000000000)return null;
  const trialLimits=[cached.trialExpiresAt,user.trialExpiresAt].filter(Boolean).map(value=>Date.parse(value!));
  if(trialLimits.some(value=>!Number.isFinite(value)))return null;
  return Math.min(Number(access.expiresAt),...trialLimits);
 }catch{return null;}
}
export function offlineReadiness(shell:OfflineShellStatus,deadline:number|null,hasCopy:boolean,now:number):OfflineReadinessState {
 if(deadline!==null&&deadline<=now)return "expirado";
 if(shell==="checking")return "preparando";
 if(shell==="ready"&&hasCopy&&deadline!==null)return "preparado";
 if(shell==="ready"||hasCopy)return "parcial";
 return "não preparado";
}
export function offlineDeadlineText(time:number){
 return new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"}).format(time);
}
