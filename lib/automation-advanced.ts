// Motor puro, compartilhado pela validação e pela simulação.
export type Rule={field:"status"|"category";equals:string;operator:"eq"|"ne"};
export type Step={kind:"task"|"approval";title:string;detail:string;responsible:string;delayMinutes:number;slaMinutes:number;assignee?:string;escalateTo?:string};
export type Advanced={join:"all"|"any";rules:Rule[];onTrue:Step[];onFalse:Step[]};
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Objeto inválido.");return v as Record<string,unknown>;};
function str(v:unknown,max:number,required=false){if(typeof v!=="string"||v.length>max||(required&&!v.trim()))throw Error("Texto inválido.");return v.trim();}
function minutes(v:unknown,max:number){if(typeof v!=="number"||!Number.isSafeInteger(v)||v<0||v>max)throw Error("Prazo inválido.");return v;}
function steps(v:unknown):Step[]{
 if(!Array.isArray(v)||v.length>8)throw Error("Até oito etapas por caminho.");
 return v.map(raw=>{const x=obj(raw);if(x.kind!=="task"&&x.kind!=="approval")throw Error("Ação inválida.");
 return {kind:x.kind,title:str(x.title,160,true),detail:str(x.detail,1000),responsible:str(x.responsible,120),delayMinutes:minutes(x.delayMinutes,43200),slaMinutes:minutes(x.slaMinutes,43200),...(x.assignee===undefined?{}:{assignee:str(x.assignee,120).toLowerCase()}),...(x.escalateTo===undefined?{}:{escalateTo:str(x.escalateTo,120).toLowerCase()})};});
}
export function parseAdvanced(v:unknown):Advanced{
 const x=obj(v);if(x.join!=="all"&&x.join!=="any")throw Error("Conector inválido.");
 if(!Array.isArray(x.rules)||x.rules.length>8)throw Error("Até oito condições.");
 const rules=x.rules.map(raw=>{const r=obj(raw);if(r.field!=="status"&&r.field!=="category")throw Error("Campo inválido.");if(r.operator!=="eq"&&r.operator!=="ne")throw Error("Comparação inválida.");return {field:r.field,operator:r.operator,equals:str(r.equals,120,true)} as Rule;});
 const onTrue=steps(x.onTrue),onFalse=steps(x.onFalse);if(!onTrue.length)throw Error("Informe uma ação no caminho principal.");
 return {join:x.join,rules,onTrue,onFalse};
}
export function evaluateAdvanced(a:Advanced,payload:Record<string,unknown>){
 const results=a.rules.map(r=>{const raw=payload[r.field];if(typeof raw!=="string"||!raw.trim())return false;const equal=raw.trim().toLowerCase()===r.equals.trim().toLowerCase();return r.operator==="eq"?equal:!equal;});
 const matched=!results.length||(a.join==="all"?results.every(Boolean):results.some(Boolean));
 return {matched,steps:matched?a.onTrue:a.onFalse};
}
export const defaultStep=():Step=>({kind:"task",title:"",detail:"",responsible:"",delayMinutes:0,slaMinutes:1440});
