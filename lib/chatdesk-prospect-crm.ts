import type {ProspectState} from "./chatdesk-prospect-plans.ts";
import {prospectBlockKeys} from "./chatdesk-prospect-campaign.ts";
import {defaultPipeline,type PipelineStage} from "./chatdesk-prospect-pipeline.ts";
export type CrmProspectRow={planId:string;leadId:string;name:string;city:string;planName:string;service:string;stage:PipelineStage;blocked:boolean;qualified:boolean;hasReviewedPhone:boolean;duplicate:boolean;estimateCents:number;dueDate:string;visitPlanned:boolean;quotePlanned:boolean};
export function crmProspectRows(state:ProspectState):CrmProspectRow[]{
 const blocks=new Set((state.blocks||[]).map(b=>b.key));
 for(const plan of state.plans)for(const lead of plan.leads)if(lead.contact?.review==="nao_contatar")for(const k of prospectBlockKeys(lead))blocks.add(k);
 const records=new Map((state.pipeline||[]).map(r=>[r.planId+":"+r.leadId,r]));
 const counts=new Map<string,number>();
 for(const plan of state.plans)for(const lead of plan.leads)for(const k of prospectBlockKeys(lead))counts.set(k,(counts.get(k)||0)+1);
 return state.plans.flatMap(plan=>plan.leads.map(lead=>{
  const record=records.get(plan.id+":"+lead.id),keys=prospectBlockKeys(lead);
  const blocked=lead.status==="descartado"||lead.distance>plan.radius||lead.contact?.review==="nao_contatar"||keys.some(k=>blocks.has(k));
  const qualified=lead.status==="qualificado",raw=record||defaultPipeline(lead);
  const suspended=!qualified&&!["novo","perdido","ganho"].includes(raw.stage);
  return {planId:plan.id,leadId:lead.id,name:lead.name,city:lead.city,planName:plan.name,service:plan.service,stage:suspended?"novo":raw.stage,blocked,qualified,hasReviewedPhone:lead.contact?.review==="revisado"&&Boolean(lead.contact.phone),duplicate:keys.some(k=>(counts.get(k)||0)>1),estimateCents:raw.estimateCents,dueDate:blocked||suspended?"":raw.dueDate,visitPlanned:!blocked&&qualified&&raw.nextAction==="visita"&&Boolean(raw.dueDate)&&!["ganho","perdido"].includes(raw.stage),quotePlanned:!blocked&&qualified&&raw.nextAction==="proposta"&&!["ganho","perdido"].includes(raw.stage)};
 }));
}
export function crmProspectPage(state:ProspectState,query:string,offset:number,filter:string){
 const all=crmProspectRows(state);
 const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
 const needle=normalize(query);
 const filtered=all.filter(r=>(filter==="todos"||filter==="bloqueados"&&r.blocked||filter==="duplicados"&&r.duplicate||filter==="qualificados"&&r.qualified&&!r.blocked)&&(!needle||normalize([r.name,r.city,r.planName,r.service].join(" ")).includes(needle)));
 return {rows:filtered.slice(offset,offset+50),total:filtered.length,hasMore:offset+50<filtered.length,metrics:{records:all.length,qualified:all.filter(r=>r.qualified&&!r.blocked).length,blocked:all.filter(r=>r.blocked).length,duplicates:all.filter(r=>r.duplicate).length},revision:state.revision};
}
export function reviewedCrmPhone(state:ProspectState,planId:string,leadId:string){
 const lead=state.plans.find(p=>p.id===planId)?.leads.find(l=>l.id===leadId);
 const row=crmProspectRows(state).find(r=>r.planId===planId&&r.leadId===leadId);
 if(!lead||!row||row.blocked||!row.qualified||!row.hasReviewedPhone)return null;
 return lead.contact?.phone||null;
}
