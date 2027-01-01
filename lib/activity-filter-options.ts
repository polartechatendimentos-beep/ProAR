import {MODULE_TABS} from "./module-navigation.ts";
type Row={module?:string;user?:string;displayName?:string;createdAt?:string};
const normalize=(value:unknown)=>String(value||"").trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR");
const modules=new Map([...Object.values(MODULE_TABS),"Sistema","Atendimento","Unidades e setores","Auditoria","PMOC","Contas financeiras","Integrações","Usuários"].map(m=>[normalize(m),m]));
export const activityModule=(row:Row)=>modules.get(normalize(row.module||"Sistema"))||"Outros registros";
export const activityActorKey=(row:Row)=>String(row.user||"").trim().toLocaleLowerCase("pt-BR")||"";
export function activityActorOptions(rows:readonly Row[]){
 const users=new Map<string,{key:string;label:string;named:boolean}>();
 for(const row of rows){
  const key=activityActorKey(row);if(!key)continue;
  const display=String(row.displayName||"").trim(),named=Boolean(display&&display.toLocaleLowerCase("pt-BR")!==key),prior=users.get(key);
  if(!prior||(!prior.named&&named))users.set(key,{key,label:named?display+" ("+key+")":key,named});
 }
 return [...users.values()].sort((a,b)=>a.label.localeCompare(b.label,"pt-BR"));
}
