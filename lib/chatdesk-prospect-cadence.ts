/** Persisted planning only: these records are not inputs to any message dispatcher. */
export const cadenceChannels=["email","whatsapp","interno"] as const;
export type CadenceChannel=(typeof cadenceChannels)[number];
export type CadenceStep={id:string;channel:CadenceChannel;delayDays:number;title:string;draft:string};
export const cadenceStatuses=["rascunho","revisao","pausada"] as const;
type CadenceStatus=(typeof cadenceStatuses)[number];
export type Cadence={id:string;name:string;status:CadenceStatus;steps:CadenceStep[];updatedAt:string};
export type CadenceState={companyId:string;revision:number;cadences:Cadence[]};
export const MAX_CADENCES=20,MAX_STEPS=12;
type Command={revision:number;id:string;name:string;status:CadenceStatus;steps:CadenceStep[]};
export class CadenceError extends Error {}
const uuid=/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
function exact(raw:unknown,keys:string[]):Record<string,unknown>{
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(k=>!keys.includes(k)))throw new CadenceError("Dados da cadência inválidos.");
 return raw as Record<string,unknown>;
}
function str(raw:unknown,min:number,max:number){
 if(typeof raw!=="string"||raw.length>max||raw.trim().length<min)throw new CadenceError("Confira os campos de texto da cadência.");
 return raw.trim();
}
function id(raw:unknown){
 const value=str(raw,36,36).toLowerCase();
 if(!uuid.test(value))throw new CadenceError("Identificador inválido.");
 return value;
}
export function parseCadenceCommand(raw:unknown):Command{
 const data=exact(raw,["revision","id","name","status","steps"]);
 if(typeof data.revision!=="number"||!Number.isSafeInteger(data.revision)||data.revision<0)throw new CadenceError("Revisão inválida.");
 if(!cadenceStatuses.includes(data.status as CadenceStatus)||!Array.isArray(data.steps)||data.steps.length>MAX_STEPS)throw new CadenceError("Confira o status e os passos.");
 const seen=new Set<string>();
 const steps=data.steps.map(raw=>{
  const s=exact(raw,["id","channel","delayDays","title","draft"]);
  const stepId=id(s.id);
  if(seen.has(stepId)||!cadenceChannels.includes(s.channel as CadenceChannel)||typeof s.delayDays!=="number"||!Number.isSafeInteger(s.delayDays)||s.delayDays<0||s.delayDays>90)throw new CadenceError("Confira canal, intervalo ou etapas duplicadas.");
  seen.add(stepId);
  return {id:stepId,channel:s.channel as CadenceChannel,delayDays:s.delayDays,title:str(s.title,1,80),draft:str(s.draft,0,1500)};
 });
 if(data.status==="revisao"&&!steps.length)throw new CadenceError("Adicione pelo menos um passo para revisar.");
 return {revision:data.revision,id:id(data.id),name:str(data.name,1,100),status:data.status as CadenceStatus,steps};
}
export function validCadenceState(value:unknown,companyId:string):value is CadenceState{
 try{
  const r=exact(value,["companyId","revision","cadences"]);
  if(r.companyId!==companyId||typeof r.revision!=="number"||!Number.isSafeInteger(r.revision)||r.revision<1||!Array.isArray(r.cadences)||r.cadences.length>MAX_CADENCES)return false;
  const ids=new Set<string>();
  for(const raw of r.cadences){
   const {updatedAt,...fields}=exact(raw,["id","name","status","steps","updatedAt"]);
   const c=parseCadenceCommand({...fields,revision:r.revision});
   if(typeof updatedAt!=="string"||!Number.isFinite(Date.parse(updatedAt))||ids.has(c.id))return false;
   ids.add(c.id);
  }
  return true;
 }catch{return false;}
}
export function applyCadenceCommand(state:CadenceState,cmd:Command,now:string):CadenceState|null{
 if(state.revision!==cmd.revision)return null;
 const existing=state.cadences.some(c=>c.id===cmd.id);
 if(!existing&&state.cadences.length>=MAX_CADENCES)throw new CadenceError("Limite de 20 cadências por empresa.");
 return {companyId:state.companyId,revision:state.revision+1,cadences:[{id:cmd.id,name:cmd.name,status:cmd.status,steps:cmd.steps,updatedAt:now},...state.cadences.filter(c=>c.id!==cmd.id)]};
}
