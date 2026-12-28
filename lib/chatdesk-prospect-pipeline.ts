import type {ProspectState,ProspectLead} from "./chatdesk-prospect-plans.ts";
import {prospectBlockKeys} from "./chatdesk-prospect-campaign.ts";
export const pipelineStages=["novo","qualificado","contato_registrado","negociacao","visita_planejada","proposta","ganho","perdido"] as const;
export type PipelineStage=typeof pipelineStages[number];
export const stageLabels:Record<PipelineStage,string>={novo:"Novo",qualificado:"Qualificado",contato_registrado:"Contato registrado",negociacao:"Negociação",visita_planejada:"Visita planejada",proposta:"Proposta",ganho:"Ganho",perdido:"Perdido"};
export const actionKinds=["nenhuma","revisao","retorno","visita","proposta"] as const;
export type ActionKind=typeof actionKinds[number];
export type PipelineFields={stage:PipelineStage;nextAction:ActionKind;dueDate:string;estimateCents:number;note:string};
export type PipelineEvent={stage:PipelineStage;nextAction:ActionKind;dueDate:string;estimateCents:number;note:string;actor:string;at:string};
export type PipelineRecord=PipelineFields&{planId:string;leadId:string;updatedAt:string;updatedBy:string;history:PipelineEvent[]};
export type PipelineCommand={revision:number;planId:string;leadId:string;fields:PipelineFields};
const validId=(v:unknown):v is string=>typeof v==="string"&&/^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|osm:(?:node|way|relation):[1-9][0-9]{0,15})$/i.test(v);
export class PipelineError extends Error{status:number;constructor(message:string,status=400){super(message);this.status=status;}}
function object(v:unknown){if(!v||typeof v!=="object"||Array.isArray(v))throw new PipelineError("Dados inválidos.");return v as Record<string,unknown>;}
function date(v:unknown){if(typeof v!=="string"||v.length>10||v&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))throw new PipelineError("Data inválida.");return v;}
export function parsePipelineFields(v:unknown):PipelineFields{
 const x=object(v);
 if(Object.keys(x).some(k=>!["stage","nextAction","dueDate","estimateCents","note"].includes(k)))throw new PipelineError("Campo não permitido.");
 if(!pipelineStages.includes(x.stage as PipelineStage)||!actionKinds.includes(x.nextAction as ActionKind))throw new PipelineError("Etapa ou tarefa inválida.");
 const stage=x.stage as PipelineStage,nextAction=x.nextAction as ActionKind,dueDate=date(x.dueDate);
 if((nextAction==="nenhuma")!==(!dueDate))throw new PipelineError("Informe a data da próxima tarefa ou selecione nenhuma.");
 if((stage==="ganho"||stage==="perdido")&&nextAction!=="nenhuma")throw new PipelineError("Encerre a próxima tarefa antes de concluir a oportunidade.");
 if(typeof x.estimateCents!=="number"||!Number.isSafeInteger(x.estimateCents)||x.estimateCents<0||x.estimateCents>1000000000)throw new PipelineError("Valor estimado inválido.");
 if(typeof x.note!=="string"||x.note.length>500)throw new PipelineError("Observação inválida.");
 return {stage,nextAction,dueDate,estimateCents:x.estimateCents,note:x.note.trim()};
}
export function parsePipelineCommand(v:unknown):PipelineCommand{
 const x=object(v);
 if(Object.keys(x).some(k=>!["revision","planId","leadId","fields"].includes(k))||typeof x.revision!=="number"||!Number.isSafeInteger(x.revision)||x.revision<0||!validId(x.planId)||x.planId.startsWith("osm:")||!validId(x.leadId))throw new PipelineError("Identificação ou revisão inválida.");
 return {revision:x.revision,planId:x.planId,leadId:x.leadId,fields:parsePipelineFields(x.fields)};
}
function blockedKeys(state:ProspectState){
 const keys=new Set((state.blocks||[]).map(b=>b.key));
 for(const p of state.plans)for(const l of p.leads)if(l.contact?.review==="nao_contatar")for(const k of prospectBlockKeys(l))keys.add(k);
 return keys;
}
export function pipelineBlocked(state:ProspectState,lead:ProspectLead){
 const keys=blockedKeys(state);
 return lead.contact?.review==="nao_contatar"||prospectBlockKeys(lead).some(k=>keys.has(k));
}
export function defaultPipeline(lead:ProspectLead):PipelineFields{return {stage:lead.status==="qualificado"?"qualificado":lead.status==="descartado"?"perdido":"novo",nextAction:"nenhuma",dueDate:"",estimateCents:0,note:""};}
export function validatePipelineRecords(raw:unknown,state:ProspectState):raw is PipelineRecord[]{
 if(!Array.isArray(raw)||raw.length>10000)return false;
 const seen=new Set<string>();
 const validLeads=new Map(state.plans.map(p=>[p.id,new Set(p.leads.map(l=>l.id))]));
 try{for(const r of raw){
  const key=r.planId+":"+r.leadId;
  if(!validId(r.planId)||!validId(r.leadId)||seen.has(key)||!validLeads.get(r.planId)?.has(r.leadId)||typeof r.updatedAt!=="string"||!Number.isFinite(Date.parse(r.updatedAt))||typeof r.updatedBy!=="string"||!r.updatedBy.trim()||r.updatedBy.length>120||!Array.isArray(r.history)||r.history.length>30||!r.history.length)return false;
  seen.add(key);
  parsePipelineFields({stage:r.stage,nextAction:r.nextAction,dueDate:r.dueDate,estimateCents:r.estimateCents,note:r.note});
  for(const e of r.history){if(typeof e.actor!=="string"||!e.actor.trim()||e.actor.length>120||typeof e.at!=="string"||!Number.isFinite(Date.parse(e.at)))return false;parsePipelineFields({stage:e.stage,nextAction:e.nextAction,dueDate:e.dueDate,estimateCents:e.estimateCents,note:e.note});}
 }}catch{return false;}
 return true;
}
export function applyPipelineCommand(state:ProspectState,cmd:PipelineCommand,actor:string,at:string):ProspectState{
 if(cmd.revision!==state.revision)throw new PipelineError("Pesquisa alterada. Atualize o funil.",409);
 const plan=state.plans.find(p=>p.id===cmd.planId),lead=plan?.leads.find(l=>l.id===cmd.leadId);
 if(!lead||!plan)throw new PipelineError("Oportunidade não encontrada.",404);
 const fields=parsePipelineFields(cmd.fields);
 const blocked=pipelineBlocked(state,lead);
 if((blocked||lead.status==="descartado"||lead.distance>plan.radius)&&(fields.stage!=="perdido"||fields.nextAction!=="nenhuma"))throw new PipelineError("Oportunidade bloqueada, descartada ou fora do raio. Apenas encerramento sem tarefa é permitido.",409);
 if(lead.status!=="qualificado"&&!["novo","perdido"].includes(fields.stage))throw new PipelineError("Qualifique a empresa na pesquisa antes de avançar.",409);
 const old=state.pipeline?.find(r=>r.planId===cmd.planId&&r.leadId===cmd.leadId);
 if(old?.history.length===30)throw new PipelineError("Limite de histórico desta oportunidade atingido.",409);
 const record:PipelineRecord={...fields,planId:cmd.planId,leadId:cmd.leadId,updatedAt:at,updatedBy:actor,history:[...(old?.history||[]),{...fields,actor,at}]};
 return {...state,revision:state.revision+1,pipeline:[...(state.pipeline||[]).filter(r=>r.planId!==cmd.planId||r.leadId!==cmd.leadId),record]};
}
export function pipelineView(state:ProspectState,planId:string,today:string){
 const plan=state.plans.find(p=>p.id===planId);
 if(!plan)throw new PipelineError("Pesquisa não encontrada.",404);
 const records=new Map((state.pipeline||[]).filter(r=>r.planId===planId).map(r=>[r.leadId,r]));
 const keys=blockedKeys(state);
 const rows=plan.leads.map(lead=>{
  const record=records.get(lead.id),fields:PipelineFields=record&&lead.status!=="qualificado"&&!["novo","perdido","ganho"].includes(record.stage)?{...record,stage:"novo",nextAction:"nenhuma",dueDate:""}:record||defaultPipeline(lead);
  const blocked=lead.contact?.review==="nao_contatar"||prospectBlockKeys(lead).some(k=>keys.has(k))||lead.status==="descartado"||lead.distance>plan.radius;
  return {id:lead.id,name:lead.name,city:lead.city,blocked,qualified:lead.status==="qualificado",fields:{stage:fields.stage,nextAction:fields.nextAction,dueDate:fields.dueDate,estimateCents:fields.estimateCents,note:fields.note},history:record?.history||[],overdue:!blocked&&fields.nextAction!=="nenhuma"&&fields.dueDate<today,dueToday:!blocked&&fields.nextAction!=="nenhuma"&&fields.dueDate===today};
 });
 const counts=Object.fromEntries(pipelineStages.map(s=>[s,rows.filter(r=>!r.blocked&&r.fields.stage===s).length]));
 const open=rows.filter(r=>!r.blocked&&!["ganho","perdido"].includes(r.fields.stage));
 const won=rows.filter(r=>!r.blocked&&r.fields.stage==="ganho").length,lost=rows.filter(r=>!r.blocked&&r.fields.stage==="perdido").length;
 return {planName:plan.name,revision:state.revision,rows,counts,metrics:{total:rows.length,blocked:rows.filter(r=>r.blocked).length,open:open.length,overdue:rows.filter(r=>r.overdue).length,dueToday:rows.filter(r=>r.dueToday).length,estimateCents:open.reduce((n,r)=>n+r.fields.estimateCents,0),won,lost}};
}

export const pipelineAgendaBuckets=["atrasadas","hoje","proximas","futuras","semTarefa"] as const;
export type PipelineAgendaBucket=typeof pipelineAgendaBuckets[number];
export type PipelineAgendaRow={planId:string;planName:string;leadId:string;name:string;city:string;stage:PipelineStage;nextAction:ActionKind;dueDate:string;bucket:PipelineAgendaBucket};
/** Acompanhamento interno consolidado, sem criar tarefas, agendamentos, mensagens ou alterar funil. */
export function pipelineAgendaView(state:ProspectState,today:string){
 const end=new Date(today+"T00:00:00Z");end.setUTCDate(end.getUTCDate()+7);
 const nextSeven=end.toISOString().slice(0,10);
 const rows:PipelineAgendaRow[]=[];
 let suspended=0;
 const storedTasks=new Set((state.pipeline||[]).filter(record=>record.nextAction!=="nenhuma").map(record=>JSON.stringify([record.planId,record.leadId])));
 for(const plan of state.plans){
  const view=pipelineView(state,plan.id,today);
  for(const row of view.rows){
   const f=row.fields;
   if(row.blocked){if(storedTasks.has(JSON.stringify([plan.id,row.id])))suspended++;continue;}
   if(f.stage==="ganho"||f.stage==="perdido")continue;
   if(f.nextAction==="nenhuma"&&!row.qualified)continue;
   const bucket:PipelineAgendaBucket=f.nextAction==="nenhuma"?"semTarefa":f.dueDate<today?"atrasadas":f.dueDate===today?"hoje":f.dueDate<=nextSeven?"proximas":"futuras";
   rows.push({planId:plan.id,planName:plan.name,leadId:row.id,name:row.name,city:row.city,stage:f.stage,nextAction:f.nextAction,dueDate:f.dueDate,bucket});
  }
 }
 rows.sort((a,b)=>pipelineAgendaBuckets.indexOf(a.bucket)-pipelineAgendaBuckets.indexOf(b.bucket)||a.dueDate.localeCompare(b.dueDate)||a.name.localeCompare(b.name,"pt-BR")||a.planId.localeCompare(b.planId)||a.leadId.localeCompare(b.leadId));
 const counts=Object.fromEntries(pipelineAgendaBuckets.map(bucket=>[bucket,rows.filter(r=>r.bucket===bucket).length])) as Record<PipelineAgendaBucket,number>;
 return {today,nextSeven,revision:state.revision,rows,counts,suspended};
}

export type PipelineIndicatorCounts={records:number;eligible:number;qualified:number;open:number;proposals:number;overdue:number;won:number;lost:number;excluded:number};
export type PipelineIndicatorRow=PipelineIndicatorCounts&{closed:number;winRate:number|null;name:string;planId?:string;segment:string;plans:number};
const emptyIndicators=():PipelineIndicatorCounts=>({records:0,eligible:0,qualified:0,open:0,proposals:0,overdue:0,won:0,lost:0,excluded:0});
const addIndicators=(a:PipelineIndicatorCounts,b:PipelineIndicatorCounts):PipelineIndicatorCounts=>({records:a.records+b.records,eligible:a.eligible+b.eligible,qualified:a.qualified+b.qualified,open:a.open+b.open,proposals:a.proposals+b.proposals,overdue:a.overdue+b.overdue,won:a.won+b.won,lost:a.lost+b.lost,excluded:a.excluded+b.excluded});
function indicatorRow(counts:PipelineIndicatorCounts,name:string,segment:string,plans:number,planId?:string):PipelineIndicatorRow{
 const closed=counts.won+counts.lost;
 return {...counts,closed,winRate:closed?Math.round(1000*counts.won/closed)/10:null,name,segment,plans,...(planId?{planId}:{})};
}
/** Fotografia da carteira atual. Contagem por registro de pesquisa, não cliente único ou receita. */
export function pipelineIndicatorView(state:ProspectState,today:string){
 const plans:PipelineIndicatorRow[]=[];
 const groups=new Map<string,{name:string;counts:PipelineIndicatorCounts;plans:number}>();
 let total=emptyIndicators();
 for(const plan of state.plans){
  const view=pipelineView(state,plan.id,today);
  const rows=view.rows.filter(row=>!row.blocked),closed=rows.filter(row=>row.history.length>0);
  const counts:PipelineIndicatorCounts={records:view.rows.length,eligible:rows.length,qualified:rows.filter(r=>r.qualified).length,open:view.metrics.open,proposals:rows.filter(r=>r.fields.stage==="proposta").length,overdue:view.metrics.overdue,won:closed.filter(r=>r.fields.stage==="ganho").length,lost:closed.filter(r=>r.fields.stage==="perdido").length,excluded:view.metrics.blocked};
  plans.push(indicatorRow(counts,plan.name,plan.segment,1,plan.id));total=addIndicators(total,counts);
  const key=plan.segment.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim().replace(/\s+/g," ");
  const group=groups.get(key)||{name:plan.segment,counts:emptyIndicators(),plans:0};
  groups.set(key,{...group,counts:addIndicators(group.counts,counts),plans:group.plans+1});
 }
 const segments=[...groups.values()].map(group=>indicatorRow(group.counts,group.name,group.name,group.plans));
 return {today,revision:state.revision,total:indicatorRow(total,"Total da carteira","Todos",plans.length),plans,segments};
}

export const TASK_BATCH_LIMIT=20;
export type PipelineTaskSelection={planId:string;leadId:string};
export type PipelineTaskBatch={revision:number;referenceDate:string;items:PipelineTaskSelection[]};
export type PipelineTaskSuggestion=PipelineTaskSelection&{planName:string;name:string;city:string;stage:PipelineStage;nextAction:Exclude<ActionKind,"nenhuma">;dueDate:string;reason:string};
const taskKey=(planId:string,leadId:string)=>JSON.stringify([planId,leadId]);
const identityText=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g," ").trim();
function taskIdentityKeys(lead:ProspectLead){
 const keys=prospectBlockKeys(lead),name=identityText(lead.name),city=identityText(lead.city);
 if(name&&city&&city!==identityText("Município a conferir"))keys.push("name-city:"+JSON.stringify([name,city]));
 return keys;
}
function nextWeekday(today:string){
 const next=new Date(today+"T00:00:00Z");do{next.setUTCDate(next.getUTCDate()+1);}while(next.getUTCDay()===0||next.getUTCDay()===6);
 return next.toISOString().slice(0,10);
}
/** Planejamento interno: somente leitura, sem criar cadência, OS, horário ou envio. */
export function pipelineTaskSuggestions(state:ProspectState,today:string){
 const dueDate=nextWeekday(today),identity=new Map<string,Set<string>>();
 for(const plan of state.plans)for(const lead of plan.leads)for(const key of taskIdentityKeys(lead)){
  const ids=identity.get(key)||new Set<string>();ids.add(taskKey(plan.id,lead.id));identity.set(key,ids);
 }
 const rows:PipelineTaskSuggestion[]=[];
 let duplicateSkipped=0,historySkipped=0;
 for(const plan of state.plans){
  const view=pipelineView(state,plan.id,today),leadById=new Map(plan.leads.map(l=>[l.id,l]));
  for(const row of view.rows){
   if(row.blocked||!row.qualified||row.fields.nextAction!=="nenhuma"||row.fields.stage==="ganho"||row.fields.stage==="perdido")continue;
   const lead=leadById.get(row.id)!;
   if(taskIdentityKeys(lead).some(key=>(identity.get(key)?.size||0)>1)){duplicateSkipped++;continue;}
   if(row.history.length>=30){historySkipped++;continue;}
   const reviewed=lead.contact?.review==="revisado"&&Boolean(lead.contact.phone||lead.contact.email);
   let nextAction:PipelineTaskSuggestion["nextAction"]="revisao",reason="Revisar cadastro e definir o próximo passo com a equipe.";
   if(reviewed){
    if(row.fields.stage==="contato_registrado"||row.fields.stage==="negociacao"||row.fields.stage==="proposta"){nextAction="retorno";reason="Revisar a oportunidade e decidir internamente sobre o retorno comercial.";}
    else if(row.fields.stage==="visita_planejada"){nextAction="visita";reason="Conferir o planejamento da visita, sem reservar horário.";}
   }
   rows.push({planId:plan.id,planName:plan.name,leadId:row.id,name:row.name,city:row.city,stage:row.fields.stage,nextAction,dueDate,reason});
  }
 }
 rows.sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")||a.planId.localeCompare(b.planId)||a.leadId.localeCompare(b.leadId));
 return {revision:state.revision,referenceDate:today,dueDate,rows,duplicateSkipped,historySkipped,mode:"internal-tasks-only" as const};
}
export function parsePipelineTaskBatch(raw:unknown):PipelineTaskBatch{
 const x=object(raw);
 if(Object.keys(x).some(k=>!["revision","referenceDate","items"].includes(k))||typeof x.revision!=="number"||!Number.isSafeInteger(x.revision)||x.revision<0||!Array.isArray(x.items)||!x.items.length||x.items.length>TASK_BATCH_LIMIT)throw new PipelineError("Selecione de 1 a 20 sugestões para revisar.");
 const referenceDate=date(x.referenceDate);if(!referenceDate)throw new PipelineError("Atualize a data da simulação.");
 const seen=new Set<string>();
 const items=x.items.map(rawItem=>{
  const item=object(rawItem);
  if(Object.keys(item).some(k=>!["planId","leadId"].includes(k))||!validId(item.planId)||item.planId.startsWith("osm:")||!validId(item.leadId))throw new PipelineError("Oportunidade inválida.");
  const key=taskKey(item.planId,item.leadId);
  if(seen.has(key))throw new PipelineError("Sugestão duplicada.");
  seen.add(key);return {planId:item.planId,leadId:item.leadId};
 });
 return {revision:x.revision,referenceDate,items};
}
/** A seleção é revalidada integralmente no servidor antes da única gravação otimista. */
export function applyPipelineTaskBatch(state:ProspectState,raw:PipelineTaskBatch,actor:string,at:string,today:string){
 const cmd=parsePipelineTaskBatch(raw);
 if(cmd.revision!==state.revision||state.revision>Number.MAX_SAFE_INTEGER-cmd.items.length||cmd.referenceDate!==today)throw new PipelineError("A carteira ou a data mudou. Atualize a simulação antes de criar tarefas.",409);
 const preview=pipelineTaskSuggestions(state,today);
 const byKey=new Map(preview.rows.map(r=>[taskKey(r.planId,r.leadId),r]));
 const selected=cmd.items.map(item=>{
  const row=byKey.get(taskKey(item.planId,item.leadId));
  if(!row)throw new PipelineError("Uma sugestão não está mais disponível. Nenhuma tarefa foi criada.",409);
  return row;
 });
 let next=state;
 const existing=new Map((state.pipeline||[]).map(r=>[taskKey(r.planId,r.leadId),r]));
 for(const row of selected){
  const lead=state.plans.find(p=>p.id===row.planId)!.leads.find(l=>l.id===row.leadId)!;
  const old=existing.get(taskKey(row.planId,row.leadId))||defaultPipeline(lead);
  next=applyPipelineCommand(next,{revision:next.revision,planId:row.planId,leadId:row.leadId,fields:{stage:row.stage,nextAction:row.nextAction,dueDate:row.dueDate,estimateCents:old.estimateCents,note:old.note}},actor,at);
 }
 if((next.pipeline?.length||0)>10000)throw new PipelineError("Limite de acompanhamento atingido; nenhuma tarefa foi criada.",409);
 return {...next,revision:state.revision+1};
}
