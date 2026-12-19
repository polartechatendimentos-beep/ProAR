import {evaluateAdvanced} from "./automation-advanced.ts";
import {matches,parseDefinition} from "./automation-definition.ts";

type Example={status:string;category:string;previousStatus:string};
type Branch="main"|"alternative"|"ignored";
type Preview={
 trigger:ReturnType<typeof parseDefinition>["trigger"];
 enabled:boolean;
 branch:Branch;
 reason:"unchanged"|"previous_mismatch"|"condition_mismatch"|"no_steps"|null;
 steps:{kind:"task"|"approval";title:string;delayMinutes:number;slaMinutes:number}[];
};
const normalize=(value:string)=>value.trim().toLowerCase();

export function previewAutomationDraft(draft:unknown,example:Example):Preview {
 const definition=parseDefinition(draft);
 for(const value of [example.status,example.category,example.previousStatus]){
  if(typeof value!=="string"||value.length>120)throw Error("Use até 120 caracteres em cada campo de exemplo.");
 }
 const {status,category,previousStatus}=example;
 const base={trigger:definition.trigger,enabled:definition.enabled};
 if(definition.trigger.endsWith(".status_alterado")){
  if(normalize(previousStatus)===normalize(status))return {...base,branch:"ignored",reason:"unchanged",steps:[]};
  if(definition.fromStatus&&normalize(definition.fromStatus)!==normalize(previousStatus))return {...base,branch:"ignored",reason:"previous_mismatch",steps:[]};
 }
 if(definition.advanced){
  const result=evaluateAdvanced(definition.advanced,{status,category});
  return {...base,branch:result.matched?"main":"alternative",reason:result.steps.length?null:"no_steps",
   steps:result.steps.map(({kind,title,delayMinutes,slaMinutes})=>({kind,title,delayMinutes,slaMinutes}))};
 }
 if(!matches(definition.condition,{status,category}))return {...base,branch:"ignored",reason:"condition_mismatch",steps:[]};
 const {kind,title}=definition.action;
 return {...base,branch:"main",reason:null,steps:[{kind,title,delayMinutes:0,slaMinutes:0}]};
}
