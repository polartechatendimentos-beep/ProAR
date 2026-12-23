import {parseAdvanced,type Advanced} from "./automation-advanced.ts";
import {triggers,type Trigger} from "./automation-trigger-catalog.ts";
export type {Trigger} from "./automation-trigger-catalog.ts";

export type Condition = {field:"always"|"status"|"category";equals:string};
export type Action = {kind:"task"|"approval";title:string;detail:string};
export type Definition = {name:string;trigger:Trigger;condition:Condition;action:Action;enabled:boolean;advanced?:Advanced;fromStatus?:string};
export function parseDefinition(input:unknown):Definition {
  if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Fluxo inválido.");
  const v=input as Record<string,unknown>,c=v.condition as Partial<Condition>,a=v.action as Partial<Action>;
  const name=typeof v.name==="string"?v.name.trim():"";
  if(!name||name.length>120||!triggers.includes(v.trigger as Trigger)||!c||
    !["always","status","category"].includes(c.field||"")||typeof c.equals!=="string"||c.equals.length>120||
    (c.field!=="always"&&!c.equals.trim())||!a||!["task","approval"].includes(a.kind||"")||
    typeof a.title!=="string"||!a.title.trim()||a.title.length>160||typeof a.detail!=="string"||a.detail.length>1000||
    typeof v.enabled!=="boolean")throw Error("Preencha os campos válidos do fluxo.");
  if(v.fromStatus!==undefined&&(typeof v.fromStatus!=="string"||v.fromStatus.length>120))throw Error("Status anterior inválido.");
  return {name,trigger:v.trigger as Trigger,condition:{field:c.field!,equals:c.equals.trim()},action:{kind:a.kind!,title:a.title.trim(),detail:a.detail.trim()},enabled:v.enabled,...(String(v.trigger).endsWith(".status_alterado")&&typeof v.fromStatus==="string"&&v.fromStatus.trim()?{fromStatus:v.fromStatus.trim()}:{}),...(v.advanced===undefined?{}:{advanced:parseAdvanced(v.advanced)})};
}
export function matches(c:Condition,payload:Record<string,unknown>) {
  return c.field==="always"||(typeof payload[c.field]==="string"&&String(payload[c.field]).trim().toLowerCase()===c.equals.trim().toLowerCase());
}
