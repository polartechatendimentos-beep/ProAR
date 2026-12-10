import {parseAdvanced,evaluateAdvanced,type Step} from "./automation-advanced.ts";
import type {Definition,Trigger} from "./automation-production";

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
 const fromStatus=x.fromStatus===undefined?"":text(x.fromStatus,120);
 if(fromStatus&&!trigger.endsWith(".status_alterado"))throw Error("Status anterior incompatível.");
 const advanced=parseAdvanced(x.advanced);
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
