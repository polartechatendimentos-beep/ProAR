import {parseAdvanced,evaluateAdvanced,type Step} from "./automation-advanced.ts";
import type {Definition,Trigger} from "./automation-production";
import {normalizeWorkStatus,UNKNOWN_WORK_STATUS,WORK_STATUSES} from "./work-status.ts";

const object=(v:unknown):Record<string,unknown>=>{
 if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Rascunho inválido.");
 return v as Record<string,unknown>;
};
const text=(v:unknown,max:number,required=false)=>{
 if(typeof v!=="string"||v.length>max||(required&&!v.trim()))throw Error("Texto inválido.");
 return v.trim();
};
export function prepareCopilotDraft(raw:unknown,allowed:readonly string[]):Definition{
 const x=object(raw);
 const trigger=text(x.trigger,100,true);
 if(!allowed.includes(trigger))throw Error("Gatilho indisponível.");
 let fromStatus=x.fromStatus===undefined?"":text(x.fromStatus,120);
 if(fromStatus&&!trigger.endsWith(".status_alterado"))throw Error("Status anterior incompatível.");
 const advanced=parseAdvanced(x.advanced);
 if(trigger==="unidade_obra.status_alterado"){
  const checked=(status:string)=>{
   const canonical=normalizeWorkStatus(status);
   if(canonical===UNKNOWN_WORK_STATUS)throw Error("Use uma etapa de obra reconhecida.");
   return canonical;
  };
  if(fromStatus)fromStatus=checked(fromStatus);
  advanced.rules=advanced.rules.map(rule=>rule.field==="status"?{...rule,equals:checked(rule.equals)}:rule);
 }
 const clear=(s:Step):Step=>({kind:s.kind,title:s.title,detail:s.detail,responsible:"",delayMinutes:s.delayMinutes,slaMinutes:s.slaMinutes,assignee:"",escalateTo:""});
 const clean={...advanced,onTrue:advanced.onTrue.map(clear),onFalse:advanced.onFalse.map(clear)};
 const first=clean.onTrue[0];
 return {name:text(x.name,120,true),trigger:trigger as Trigger,condition:{field:"always",equals:""},action:{kind:first.kind,title:first.title,detail:first.detail},advanced:clean,enabled:false,...(fromStatus?{fromStatus}:{})};
}
export function previewCopilotDraft(d:Definition,facts:{status:string;category:string;previousStatus:string}){
 if(!d.advanced)throw Error("Rascunho avançado obrigatório.");
 if(d.fromStatus&&facts.previousStatus.trim().toLowerCase()!==d.fromStatus.trim().toLowerCase())return {branch:"ignored" as const,steps:[] as Step[]};
 const result=evaluateAdvanced(d.advanced,facts);
 return {branch:result.matched?"main" as const:"alternative" as const,steps:result.steps};
}

const templateStep=(kind:Step["kind"],title:string,detail:string,slaMinutes=0):Step=>({kind,title,detail,responsible:"",delayMinutes:0,slaMinutes});
export const copilotTemplates=[
 {id:"work_start",label:"Obra — preparar infraestrutura",trigger:"unidade_obra.status_alterado",status:WORK_STATUSES[1],steps:[templateStep("task","Conferir infraestrutura frigorígena","Revisar materiais, acesso, medidas e checklist técnico."),templateStep("approval","Revisar liberação da etapa","Conferir evidências antes de liberar o próximo serviço.")]},
 {id:"work_exhaust",label:"Obra — preparar exaustão",trigger:"unidade_obra.status_alterado",status:WORK_STATUSES[3],steps:[templateStep("task","Conferir tubulação forçada","Verificar trajeto, materiais e compatibilidade com o projeto.")]},
 {id:"work_close",label:"Obra — conferência da entrega",trigger:"unidade_obra.status_alterado",status:WORK_STATUSES[7],steps:[templateStep("task","Conferir fotos e checklist","Validar acabamento, registros técnicos e pendências."),templateStep("approval","Revisar entrega da unidade","Conferir documentação e evidências antes da entrega.")]},
 {id:"os_new",label:"Serviço — triagem de nova OS",trigger:"os.criada",status:"",steps:[templateStep("task","Conferir dados da OS","Revisar serviço, endereço, técnico e disponibilidade na agenda.")]},
 {id:"quote_new",label:"Comercial — acompanhar orçamento",trigger:"orcamento.criado",status:"",steps:[templateStep("task","Revisar orçamento","Conferir escopo, preços e condições comerciais; definir retorno.")]},
 {id:"pmoc_new",label:"PMOC — revisar cronograma",trigger:"pmoc.criado",status:"",steps:[templateStep("task","Conferir planejamento PMOC","Revisar equipamentos, periodicidade e agenda; não presumir execução.")]}
] as const;
export function buildCopilotTemplate(id:string,allowed:readonly string[]):Definition{
 const t=copilotTemplates.find(row=>row.id===id);
 if(!t)throw Error("Modelo indisponível.");
 return prepareCopilotDraft({name:t.label,trigger:t.trigger,advanced:{join:"all",rules:t.status?[{field:"status",operator:"eq",equals:t.status}]:[],onTrue:t.steps,onFalse:[]}},allowed);
}
