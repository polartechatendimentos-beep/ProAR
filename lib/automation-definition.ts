export const triggers = ["manual","os.criada","orcamento.criado","venda.criada","compra.criada","financeiro.criado","pmoc.criado","licitacao.importada","obra.criada","os.status_alterado","orcamento.status_alterado"] as const;
export type Trigger = typeof triggers[number];
export type Condition = {field:"always"|"status"|"category"|"previousStatus";equals:string};
export type Action = {kind:"task"|"approval";title:string;detail:string};
export type Definition = {name:string;trigger:Trigger;condition:Condition;conditions?:Condition[];match?:"all"|"any";action:Action;enabled:boolean};
export const transitionTrigger=(trigger:Trigger)=>trigger==="os.status_alterado"||trigger==="orcamento.status_alterado";
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
function parseCondition(input:unknown,trigger:Trigger):Condition{
 const c=record(input);
 if(!["always","status","category","previousStatus"].includes(String(c.field))||typeof c.equals!=="string"||c.equals.length>120||(c.field!=="always"&&!str(c.equals))||(c.field==="previousStatus"&&!transitionTrigger(trigger)))throw Error("Condição inválida.");
 return {field:c.field as Condition["field"],equals:c.field==="always"?"":str(c.equals)};
}
export function parseDefinition(input:unknown):Definition{
 const v=record(input),a=record(v.action),name=str(v.name),trigger=v.trigger as Trigger;
 if(!name||name.length>120||!triggers.includes(trigger)||!["task","approval"].includes(String(a.kind))||!str(a.title)||str(a.title).length>160||typeof a.detail!=="string"||a.detail.length>1000||typeof v.enabled!=="boolean")throw Error("Preencha os campos válidos do fluxo.");
 const action:Action={kind:a.kind as Action["kind"],title:str(a.title),detail:a.detail.trim()};
 if(v.conditions!==undefined){
  if(!Array.isArray(v.conditions)||v.conditions.length<1||v.conditions.length>5||!["all","any"].includes(String(v.match)))throw Error("Use de uma a cinco condições e escolha E ou OU.");
  const conditions=v.conditions.map(c=>parseCondition(c,trigger));
  if(conditions.length>1&&conditions.some(c=>c.field==="always"))throw Error("Sempre não pode ser combinado com outras condições.");
  return {name,trigger,condition:conditions[0],conditions,match:v.match as "all"|"any",action,enabled:v.enabled};
 }
 return {name,trigger,condition:parseCondition(v.condition,trigger),action,enabled:v.enabled};
}
export function matches(c:Condition,payload:Record<string,unknown>){
 return c.field==="always"||(typeof payload[c.field]==="string"&&String(payload[c.field]).trim().toLowerCase()===c.equals.trim().toLowerCase());
}
export function matchesDefinition(d:Definition,payload:Record<string,unknown>){
 const rules=d.conditions??[d.condition];
 return d.match==="any"?rules.some(c=>matches(c,payload)):rules.every(c=>matches(c,payload));
}
