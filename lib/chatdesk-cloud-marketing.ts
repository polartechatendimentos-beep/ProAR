import {createHmac,timingSafeEqual} from "node:crypto";
import {normalizeWhatsAppPhone} from "./chatdesk-phone.ts";
export type CloudMarketingConfig={companyId:string;phoneNumberId:string;wabaId:string;apiVersion:string;accessToken:string;appSecret:string};
export type CloudTemplate={name:string;language:"pt_BR";approvedBody:string};
export type CloudReceipt={id:string;status:"accepted"|"delivered"|"read"|"failed";phone:string;at:string};
const providerId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9._:=+/-]{1,300}$/.test(v);
function validateConfig(config:CloudMarketingConfig){
 if(!config.companyId||!/^\d{5,30}$/.test(config.phoneNumberId)||!/^\d{5,30}$/.test(config.wabaId)||!/^v\d{1,2}\.\d$/.test(config.apiVersion)||!config.accessToken||!config.appSecret)throw Error("Configuração oficial incompleta.");
}
export function validateCloudTemplate(template:CloudTemplate,approvedMessage:string){
 if(!/^[a-z0-9_]{1,512}$/.test(template.name)||template.language!=="pt_BR"||!template.approvedBody.trim()||template.approvedBody!==approvedMessage||/\{\{/.test(template.approvedBody))throw Error("Modelo estático precisa corresponder ao conteúdo aprovado.");
}
export function cloudTemplateRequest(config:CloudMarketingConfig,phone:string,template:CloudTemplate,approvedMessage:string){
 validateConfig(config);validateCloudTemplate(template,approvedMessage);
 return {url:"https://graph.facebook.com/"+config.apiVersion+"/"+config.phoneNumberId+"/messages",body:{messaging_product:"whatsapp",recipient_type:"individual",to:normalizeWhatsAppPhone(phone),type:"template",template:{name:template.name,language:{code:template.language}}}};
}
/** Provider acceptance is not delivery. Ambiguous results never imply retry. Not wired to a live route. */
export async function submitCloudMarketingTemplate(config:CloudMarketingConfig,phone:string,template:CloudTemplate,approvedMessage:string,authorize:()=>Promise<boolean>,fetcher:typeof fetch=fetch):Promise<{status:"blocked"|"accepted"|"unknown";providerMessageId?:string}>{
 const request=cloudTemplateRequest(config,phone,template,approvedMessage);
 if(!await authorize())return {status:"blocked"};
 try{
  const response=await fetcher(request.url,{method:"POST",headers:{Authorization:"Bearer "+config.accessToken,"Content-Type":"application/json"},body:JSON.stringify(request.body),signal:AbortSignal.timeout(15000),redirect:"error"});
  if(!response.ok)return {status:"unknown"};
  const data=await response.json();
  const id=data?.messages?.length===1?data.messages[0]?.id:null;
  return providerId(id)?{status:"accepted",providerMessageId:id}:{status:"unknown"};
 }catch{return {status:"unknown"};}
}
export function verifyCloudSignature(raw:Uint8Array,header:string,secret:string){
 if(!secret||!/^sha256=[a-f0-9]{64}$/i.test(header))return false;
 const expected=createHmac("sha256",secret).update(raw).digest(),received=Buffer.from(header.slice(7),"hex");
 return expected.length===received.length&&timingSafeEqual(expected,received);
}
export function parseCloudReceipts(raw:Uint8Array,signature:string,config:CloudMarketingConfig):CloudReceipt[]{
 validateConfig(config);
 if(raw.byteLength>256000||!verifyCloudSignature(raw,signature,config.appSecret))throw Error("Webhook inválido.");
 const parsed=JSON.parse(Buffer.from(raw).toString("utf8"));
 if(parsed?.object!=="whatsapp_business_account"||!Array.isArray(parsed.entry))return [];
 const out:CloudReceipt[]=[];
 for(const entry of parsed.entry){
  if(entry?.id!==config.wabaId||!Array.isArray(entry.changes))continue;
  for(const change of entry.changes){
   if(change?.field!=="messages"||change.value?.metadata?.phone_number_id!==config.phoneNumberId||!Array.isArray(change.value.statuses))continue;
   for(const item of change.value.statuses){
    const status=item?.status==="sent"?"accepted":item?.status;
    if(!["accepted","delivered","read","failed"].includes(status)||!providerId(item?.id)||typeof item.recipient_id!=="string"||!/^\d{10}$/.test(String(item.timestamp)))continue;
    let phone:string;try{phone=normalizeWhatsAppPhone(item.recipient_id);}catch{continue;}
    out.push({id:item.id,status,phone,at:new Date(Number(item.timestamp)*1000).toISOString()});
   }
  }
 }
 return out;
}
