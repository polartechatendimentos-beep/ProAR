import type {ProspectLead,ProspectPlan,ProspectState} from "./chatdesk-prospect-plans.ts";
import {canPrepareSdr} from "./chatdesk-prospect-sdr.ts";
import type {BroadcastAudienceRecord} from "./chatdesk-broadcast-draft.ts";
import {broadcastAudiencePreview} from "./chatdesk-broadcast-draft.ts";
export type ProspectBlock={key:string;at:string;actor:string};
export const BLOCK_LIMIT=10000;
export function prospectBlockKeys(lead:ProspectLead):string[]{
 const keys:string[]=[];
 if(lead.id.startsWith("osm:"))keys.push(lead.id);
 if(lead.contact?.email)keys.push("email:"+lead.contact.email.toLowerCase());
 if(lead.contact?.phone)keys.push("phone:"+lead.contact.phone);
 return keys;
}
export function accumulateProspectBlocks(previous:ProspectBlock[],leads:ProspectLead[],actor:string,at:string){
 const map=new Map(previous.map(b=>[b.key,b]));
 for(const lead of leads)if(lead.contact?.review==="nao_contatar"){
  for(const key of prospectBlockKeys(lead))if(!map.has(key))map.set(key,{key,at,actor});
 }
 if(map.size>BLOCK_LIMIT)throw Error("Limite de bloqueios atingido; nenhum registro foi salvo.");
 return [...map.values()];
}
export function validateProspectBlocks(raw:unknown):raw is ProspectBlock[]{
 if(!Array.isArray(raw)||raw.length>BLOCK_LIMIT)return false;
 const keys=new Set<string>();
 return raw.every(b=>{if(!b||typeof b.key!=="string"||b.key.length>200||! /^(?:osm:(?:node|way|relation):[1-9][0-9]{0,15}|phone:55[1-9]\d{9,10}|email:[^\s@]+@[^\s@]+)$/.test(b.key)||keys.has(b.key)||typeof b.actor!=="string"||!b.actor.trim()||b.actor.length>120||typeof b.at!=="string"||!Number.isFinite(Date.parse(b.at)))return false;keys.add(b.key);return true;});
}
export type ReviewStatus="bloqueado"|"fora_raio"|"nao_qualificado"|"sem_rascunho"|"canal_desativado"|"canal_nao_revisado"|"duplicado"|"email_pendente"|"whatsapp_pendente"|"whatsapp_consentido";
export type ReviewRow={id:string;name:string;channel:"email"|"whatsapp"|null;status:ReviewStatus};
export function previewProspectCampaign(plan:ProspectPlan,blocks:ProspectBlock[],companyId:string,records:Map<string,BroadcastAudienceRecord|null>,now:number):ReviewRow[]{
 const blocked=new Set(blocks.map(b=>b.key));
 for(const l of plan.leads)if(l.contact?.review==="nao_contatar")for(const key of prospectBlockKeys(l))blocked.add(key);
 const seen=new Set<string>();
 return plan.leads.map(l=>{
  const channel=l.sdrDraft?.channel??null;
  let status:ReviewStatus;
  if(l.contact?.review==="nao_contatar"||prospectBlockKeys(l).some(k=>blocked.has(k)))status="bloqueado";
  else if(l.distance>plan.radius)status="fora_raio";
  else if(l.status!=="qualificado")status="nao_qualificado";
  else if(!channel)status="sem_rascunho";
  else if(!(channel==="email"?plan.email:plan.whatsapp))status="canal_desativado";
  else if(!canPrepareSdr(l,channel))status="canal_nao_revisado";
  else{
   const key=channel+":"+(channel==="email"?l.contact!.email:l.contact!.phone);
   if(seen.has(key))status="duplicado";
   else{
    seen.add(key);
    if(channel==="email")status="email_pendente";
    else{
     const record=records.get(l.contact!.phone);
     const consent=record?.marketingConsent as {status?:unknown}|undefined;
     if(record?.optOut===true||consent?.status==="revoked")status="bloqueado";
     else status=record&&broadcastAudiencePreview(companyId,[record],now,true).eligible===1?"whatsapp_consentido":"whatsapp_pendente";
    }
   }
  }
  return {id:l.id,name:l.name,channel,status};
 });
}

/** Revalidação pontual para folder: cadastro revisado, destinatário exato, bloqueios e consentimento. */
export function prospectFolderAllowed(state:ProspectState,companyId:string,planId:string,leadId:string,phone:string,revision:number,record:BroadcastAudienceRecord|null,now:number){
 if(state.companyId!==companyId||state.revision!==revision||!record||record.companyId!==companyId||record.phone!==phone)return false;
 const plan=state.plans.find(p=>p.id===planId),lead=plan?.leads.find(l=>l.id===leadId);
 if(!plan||!lead||lead.contact?.phone!==phone||lead.sdrDraft?.channel!=="whatsapp")return false;
 const blocks=accumulateProspectBlocks(state.blocks||[],state.plans.flatMap(p=>p.leads),"verificação",new Date(now).toISOString());
 return previewProspectCampaign(plan,blocks,companyId,new Map([[phone,record]]),now).some(row=>row.id===leadId&&row.status==="whatsapp_consentido");
}
