import type {CloudMarketingConfig,CloudTemplate} from "./chatdesk-cloud-marketing";
import {validateCloudTemplate} from "./chatdesk-cloud-marketing.ts";
export type TemplateVerification="verified"|"not_approved"|"unavailable";
/** Only body-only static marketing templates are supported. Fail closed for extra components, pagination or ambiguity. */
export async function verifyOfficialMarketingTemplate(config:CloudMarketingConfig,template:CloudTemplate,approvedMessage:string,fetcher:typeof fetch=fetch):Promise<TemplateVerification>{
 try{
  validateCloudTemplate(template,approvedMessage);
  if(!/^\d{5,30}$/.test(config.wabaId)||!/^v\d{1,2}\.\d$/.test(config.apiVersion)||!config.accessToken)return "unavailable";
  const url=new URL("https://graph.facebook.com/"+config.apiVersion+"/"+config.wabaId+"/message_templates");
  url.search=new URLSearchParams({name:template.name,fields:"name,language,status,category,components",limit:"100"}).toString();
  const r=await fetcher(url.toString(),{method:"GET",headers:{Authorization:"Bearer "+config.accessToken},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!r.ok)return "unavailable";
  const data=await r.json();if(!Array.isArray(data?.data)||data.data.length>100||data.paging?.next)return "unavailable";
  const matches=data.data.filter((x:Record<string,unknown>)=>x?.name===template.name&&x.language==="pt_BR");
  if(matches.length!==1)return "not_approved";
  const m=matches[0];
  return m.status==="APPROVED"&&m.category==="MARKETING"&&Array.isArray(m.components)&&m.components.length===1&&m.components[0]?.type==="BODY"&&m.components[0]?.text===approvedMessage?"verified":"not_approved";
 }catch{return "unavailable";}
}

export type PhoneVerification="verified"|"not_linked"|"unavailable";
/** Read-only membership check; no phone registration, migration or permission changes. */
export async function verifyOfficialMarketingPhone(config:CloudMarketingConfig,fetcher:typeof fetch=fetch):Promise<PhoneVerification>{
 try{
  if(!/^\d{5,30}$/.test(config.wabaId)||!/^\d{5,30}$/.test(config.phoneNumberId)||!/^v\d{1,2}\.\d$/.test(config.apiVersion)||!config.accessToken)return "unavailable";
  const url=new URL("https://graph.facebook.com/"+config.apiVersion+"/"+config.wabaId+"/phone_numbers");
  url.search=new URLSearchParams({fields:"id",limit:"100"}).toString();
  const r=await fetcher(url.toString(),{method:"GET",headers:{Authorization:"Bearer "+config.accessToken},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!r.ok)return "unavailable";
  const data=await r.json();
  if(!Array.isArray(data?.data)||data.data.length>100||data.paging?.next||data.data.some((x:unknown)=>!x||typeof x!=="object"||!("id" in x)||typeof x.id!=="string"||!/^\d{5,30}$/.test(x.id)))return "unavailable";
  const matches=data.data.filter((x:{id:string})=>x.id===config.phoneNumberId);
  return matches.length===1?"verified":matches.length===0?"not_linked":"unavailable";
 }catch{return "unavailable";}
}
