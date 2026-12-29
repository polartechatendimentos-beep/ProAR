import {parseProspectContact,type ProspectContact} from "./chatdesk-prospect-contact.ts";
import {canPrepareSdr,parseSdrDraft,type SdrDraft} from "./chatdesk-prospect-sdr.ts";
import {accumulateProspectBlocks,type ProspectBlock} from "./chatdesk-prospect-campaign.ts";
import type {PipelineRecord} from "./chatdesk-prospect-pipeline.ts";
export type ProspectLead={id:string;name:string;city:string;distance:number;source:string;status:"revisar"|"qualificado"|"descartado";contact?:ProspectContact;sdrDraft?:SdrDraft};
export type ProspectFields={name:string;segment:string;city:string;radius:number;service:string;limit:number;email:boolean;whatsapp:boolean;draft:string;leads:ProspectLead[]};
export type ProspectPlan=ProspectFields&{id:string;updatedAt:string;updatedBy:string;createdAt:string};
export type ProspectState={companyId:string;revision:number;plans:ProspectPlan[];blocks?:ProspectBlock[];pipeline?:PipelineRecord[]};
export const PLAN_LIMIT=20;
export class ProspectError extends Error{readonly status:number;constructor(message:string,status=400){super(message);this.status=status;}}
function obj(v:unknown){if(!v||typeof v!=="object"||Array.isArray(v))throw new ProspectError("Dados inválidos.");return v as Record<string,unknown>;}
function str(v:unknown,max:number,min=1){if(typeof v!=="string"||v.length>max||v.trim().length<min)throw new ProspectError("Confira os campos de texto.");return v.trim();}
function int(v:unknown,min:number,max:number){if(typeof v!=="number"||!Number.isSafeInteger(v)||v<min||v>max)throw new ProspectError("Número inválido.");return v;}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function planId(v:unknown){const id=str(v,36);if(!uuid.test(id))throw new ProspectError("Identificação inválida.");return id;}
function exact(x:Record<string,unknown>,keys:string[]){if(Object.keys(x).some(k=>!keys.includes(k)))throw new ProspectError("Campo não permitido.");}
export function parseProspectFields(raw:unknown):ProspectFields{
 const x=obj(raw);exact(x,["name","segment","city","radius","service","limit","email","whatsapp","draft","leads"]);
 const radius=int(x.radius,10,250),limit=int(x.limit,25,500);
 if(![25,50,100,250,500].includes(limit)||typeof x.email!=="boolean"||typeof x.whatsapp!=="boolean"||(!x.email&&!x.whatsapp)||!Array.isArray(x.leads)||x.leads.length>limit)throw new ProspectError("Confira canais, limite e empresas.");
 const ids=new Set<string>();
 const leads=x.leads.map(rawLead=>{
  const l=obj(rawLead);exact(l,["id","name","city","distance","source","status","contact","sdrDraft"]);
  const id=str(l.id,80);
  if((!uuid.test(id)&&!/^osm:(node|way|relation):[1-9][0-9]{0,15}$/.test(id))||ids.has(id))throw new ProspectError("Empresa duplicada ou identificação inválida.");
  ids.add(id);
  if(typeof l.distance!=="number"||!Number.isFinite(l.distance)||l.distance<0||l.distance>250)throw new ProspectError("Distância inválida.");
  if(l.status!=="revisar"&&l.status!=="qualificado"&&l.status!=="descartado")throw new ProspectError("Qualificação inválida.");
  const status=l.status as ProspectLead["status"];
  let contact:ProspectContact|undefined;
  if(l.contact!==undefined){try{contact=parseProspectContact(l.contact);}catch(e){throw new ProspectError(e instanceof Error?e.message:"Ficha comercial inválida.");}}
  const lead:ProspectLead={id,name:str(l.name,160),city:str(l.city,120),distance:l.distance,source:str(l.source,300),status,...(contact?{contact}:{})};
  if(l.sdrDraft!==undefined){try{const draft=parseSdrDraft(l.sdrDraft);if(!canPrepareSdr(lead,draft.channel))throw Error("Revise a empresa e o canal antes de salvar a abordagem.");lead.sdrDraft=draft;}catch(e){throw new ProspectError(e instanceof Error?e.message:"Rascunho inválido.");}}
  return lead;
 });
 return {name:str(x.name,100),segment:str(x.segment,120),city:str(x.city,120),radius,service:str(x.service,120),limit,email:x.email,whatsapp:x.whatsapp,draft:str(x.draft,3000,0),leads};
}
export type ProspectCommand={operation:"save";id:string;fields:ProspectFields}|{operation:"delete";id:string};
export function parseProspectCommand(raw:unknown):{revision:number;command:ProspectCommand}{
 const x=obj(raw);exact(x,["revision","operation","id","fields"]);
 const revision=int(x.revision,0,Number.MAX_SAFE_INTEGER),id=planId(x.id);
 if(x.operation==="save")return {revision,command:{operation:"save",id,fields:parseProspectFields(x.fields)}};
 if(x.operation==="delete"&&x.fields===undefined)return {revision,command:{operation:"delete",id}};
 throw new ProspectError("Operação não permitida.");
}
export function applyProspectCommand(state:ProspectState,command:ProspectCommand,actor:string,at:string):ProspectState{
 const existing=state.plans.find(p=>p.id===command.id);
 let blocks:ProspectBlock[];
 try{blocks=accumulateProspectBlocks(state.blocks||[],state.plans.flatMap(p=>p.leads),actor,at);}catch(e){throw new ProspectError(e instanceof Error?e.message:"Não foi possível registrar bloqueios.",409);}
 if(command.operation==="delete"){
  if(!existing)throw new ProspectError("Pesquisa não encontrada.",404);
  return {...state,revision:state.revision+1,plans:state.plans.filter(p=>p.id!==command.id),blocks,pipeline:(state.pipeline||[]).filter(r=>r.planId!==command.id)};
 }
 if(!existing&&state.plans.length>=PLAN_LIMIT)throw new ProspectError("Limite de 20 pesquisas salvas. Exporte e exclua uma pesquisa antes de continuar.",409);
 const plan={...parseProspectFields(command.fields),id:command.id,updatedAt:at,createdAt:existing?.createdAt||at,updatedBy:str(actor,120)};
 try{blocks=accumulateProspectBlocks(blocks,plan.leads,actor,at);}catch(e){throw new ProspectError(e instanceof Error?e.message:"Não foi possível registrar bloqueios.",409);}
 return {...state,revision:state.revision+1,plans:[plan,...state.plans.filter(p=>p.id!==command.id)],blocks,pipeline:(state.pipeline||[]).filter(r=>r.planId!==command.id||plan.leads.some(l=>l.id===r.leadId))};
}
export function prospectPriority(lead:ProspectLead):{score:number;label:string}{
 if(lead.status==="descartado")return {score:0,label:"Descartado"};
 if(lead.contact?.review==="nao_contatar")return {score:0,label:"Não contatar"};
 const score=(lead.status==="qualificado"?60:20)+(lead.distance<=25?30:lead.distance<=60?20:lead.distance<=120?10:0)+(lead.city!=="Município a conferir"?10:0);
 return {score,label:score>=80?"Alta":score>=50?"Média":"Revisão"};
}

/** UI equality only. Ignore property insertion order, never omit meaningful lead fields. */
export function prospectEditorFingerprint(name:string,fields:Omit<ProspectFields,"name">):string {
 const canonical=(value:unknown):unknown=>Array.isArray(value)?value.map(canonical):value&&typeof value==="object"?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([key,item])=>[key,canonical(item)])):value;
 return JSON.stringify(canonical({name,fields}));
}
