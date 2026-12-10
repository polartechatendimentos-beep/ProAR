import {parseBroadcastSegment,MAX_BROADCAST_DRAFT_LENGTH,type BroadcastSegment} from "./chatdesk-broadcast-draft.ts";
export const CAMPAIGN_LIMIT=50;
export type CampaignStatus="draft"|"review"|"approved"|"archived";
export type CampaignFields={name:string;message:string;segment:BroadcastSegment;plannedDate:string};
export type CampaignEvent={action:"create"|"edit"|"review"|"approve"|"reopen"|"archive"|"schedule_check"|"cancel_check"|"check_audience";actor:string;at:string;check?:CampaignCheck};
export type CampaignCheck={scheduledAt:string;status:"scheduled"|"checked"|"blocked"|"cancelled";checkedAt?:string;eligible?:number;reason?:string};
export type Campaign=CampaignFields&{check?:CampaignCheck;id:string;status:CampaignStatus;history:CampaignEvent[];updatedAt:string};
export type CampaignState={companyId:string;revision:number;campaigns:Campaign[]};
export type CampaignCommand={operation:"create"|"edit";id:string;fields:CampaignFields}|{operation:"review"|"approve"|"reopen"|"archive"|"cancel_check"|"check_audience";id:string}|{operation:"schedule_check";id:string;scheduledAt:string};
export class CampaignError extends Error{readonly status:number;constructor(message:string,status=400){super(message);this.status=status;}}
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=="object"||Array.isArray(v))throw new CampaignError("Dados inválidos.");return v as Record<string,unknown>;};
const exact=(v:Record<string,unknown>,keys:string[])=>{if(Object.keys(v).some(k=>!keys.includes(k)))throw new CampaignError("Campo não permitido.");};
const idValid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const text=(v:unknown,max:number,min=0)=>{if(typeof v!=="string"||v.length>max||v.trim().length<min)throw new CampaignError("Confira os campos de texto.");return v.trim();};
function date(v:unknown){
 const d=text(v,10);if(!d)return "";
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)throw new CampaignError("Data planejada inválida.");return d;
}
export function parseCampaignFields(raw:unknown):CampaignFields{
 const x=object(raw);exact(x,["name","message","segment","plannedDate"]);
 const s=object(x.segment);exact(s,["sector","stage"]);
 let segment:BroadcastSegment;try{segment=parseBroadcastSegment(s.sector,s.stage);}catch{throw new CampaignError("Segmento inválido.");}
 return {name:text(x.name,100,2),message:text(x.message,MAX_BROADCAST_DRAFT_LENGTH,2),segment,plannedDate:date(x.plannedDate)};
}
export function parseCampaignCommand(raw:unknown):{revision:number;command:CampaignCommand}{
 const x=object(raw);exact(x,["revision","operation","id","fields","scheduledAt"]);
 if(typeof x.revision!=="number"||!Number.isSafeInteger(x.revision)||x.revision<0||!idValid(x.id))throw new CampaignError("Revisão ou identificação inválida.");
 const operation=x.operation;
 if(operation==="schedule_check"){if(x.fields!==undefined||typeof x.scheduledAt!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x.scheduledAt)||!Number.isFinite(Date.parse(x.scheduledAt))||new Date(x.scheduledAt).toISOString()!==x.scheduledAt)throw new CampaignError("Horário inválido.");return {revision:x.revision,command:{operation,id:x.id,scheduledAt:x.scheduledAt}};}
 if(x.scheduledAt!==undefined)throw new CampaignError("Horário não permitido.");
 if(operation==="create"||operation==="edit")return {revision:x.revision,command:{operation,id:x.id,fields:parseCampaignFields(x.fields)}};
 if(operation!=="review"&&operation!=="approve"&&operation!=="reopen"&&operation!=="archive"&&operation!=="cancel_check"&&operation!=="check_audience")throw new CampaignError("Operação não permitida.");
 if(x.fields!==undefined)throw new CampaignError("A decisão não pode alterar o conteúdo.");
 return {revision:x.revision,command:{operation,id:x.id}};
}
export function applyCampaignCommand(state:CampaignState,command:CampaignCommand,actor:string,at:string,preview?:{complete:boolean;eligible:number|null}):CampaignState{
 const index=state.campaigns.findIndex(c=>c.id===command.id),existing=state.campaigns[index];
 const event:CampaignEvent={action:command.operation,actor:text(actor,120,1),at};
 let campaign:Campaign;
 if(command.operation==="create"){
  if(existing)throw new CampaignError("Identificação já utilizada.",409);
  if(state.campaigns.length>=CAMPAIGN_LIMIT)throw new CampaignError("Limite de 50 campanhas atingido.",409);
  campaign={...parseCampaignFields(command.fields),id:command.id,status:"draft",history:[event],updatedAt:at};
 }else{
  if(!existing)throw new CampaignError("Campanha não encontrada.",404);
  let status=existing.status;
  let check=existing.check;
  if(command.operation==="schedule_check"){
   if(status!=="approved"||check?.status==="scheduled")throw new CampaignError("A campanha precisa estar aprovada e sem conferência pendente.",409);
   const time=Date.parse(command.scheduledAt),now=Date.parse(at);if(!Number.isFinite(time)||time<=now||time>now+30*86400000)throw new CampaignError("Programe a conferência nos próximos 30 dias.");
   check={scheduledAt:command.scheduledAt,status:"scheduled"};
  }else if(command.operation==="cancel_check"){
   if(check?.status!=="scheduled")throw new CampaignError("Não há conferência pendente.",409);check={...check,status:"cancelled"};
  }else if(command.operation==="check_audience"){
   if(status!=="approved"||check?.status!=="scheduled"||Date.parse(check.scheduledAt)>Date.parse(at))throw new CampaignError("Conferência ainda não disponível.",409);
   if(preview?.complete===true&&typeof preview.eligible==="number"&&Number.isSafeInteger(preview.eligible)&&preview.eligible>=0){check={...check,status:"checked",checkedAt:at,eligible:preview.eligible};}
   else{check={...check,status:"blocked",checkedAt:at,reason:"Consulta incompleta ou indisponível"};}
  }else if(command.operation==="edit"){if(status!=="draft")throw new CampaignError("Reabra a campanha antes de editar.",409);}
  else if(command.operation==="review"){if(status!=="draft")throw new CampaignError("Somente rascunhos podem ir para revisão.",409);status="review";}
  else if(command.operation==="approve"){
   if(status!=="review")throw new CampaignError("Envie para revisão primeiro.",409);
   if(!/\b(?:parar|cancelar|descadastrar)\b/i.test(existing.message))throw new CampaignError("Inclua uma instrução clara para deixar de receber mensagens.");
   status="approved";
  }else if(command.operation==="reopen"){if(status!=="review"&&status!=="approved")throw new CampaignError("Campanha não pode ser reaberta.",409);status="draft";}
  else if(command.operation==="archive"){if(status==="archived")throw new CampaignError("Campanha já arquivada.",409);status="archived";}
  if(existing.history.length>=100)throw new CampaignError("Limite de histórico atingido; crie outra campanha.",409);
  campaign={...existing,...(command.operation==="edit"?parseCampaignFields(command.fields):{}),status,...(check?{check:(command.operation==="reopen"||command.operation==="archive")?{...check,status:"cancelled" as const,eligible:undefined,checkedAt:undefined,reason:undefined}:check}:{}),updatedAt:at,history:[...existing.history,{...event,...((command.operation==="schedule_check"||command.operation==="cancel_check"||command.operation==="check_audience")&&check?{check:{...check}}:{})}]};
 }
 const campaigns=[...state.campaigns];if(index<0)campaigns.unshift(campaign);else campaigns[index]=campaign;
 return {...state,revision:state.revision+1,campaigns};
}
