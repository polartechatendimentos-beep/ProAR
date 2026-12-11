import {timingSafeEqual} from "node:crypto";
import {pixCents} from "./automation-btg-pix.ts";
const bank="30306294000145";
const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const id=(x:unknown):x is string=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const obj=(x:unknown):Record<string,unknown>=>{if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Objeto inválido.");return x as Record<string,unknown>;};
export function btgWebhookConfig(){
 const secret=process.env.PROAR_BTG_SANDBOX_WEBHOOK_SECRET||"",webhookId=process.env.PROAR_BTG_SANDBOX_WEBHOOK_ID||"",key=process.env.PROAR_BTG_SANDBOX_PIX_KEY||"";
 return process.env.PROAR_BTG_SANDBOX_ENABLED==="true"&&process.env.PROAR_BTG_SANDBOX_WEBHOOK_ENABLED==="true"&&process.env.PROAR_BTG_SANDBOX_COMPANY_ID===bank&&secret.length>=32&&secret.length<=256&&uuid(webhookId)&&key.length>=3&&key.length<=100?{secret,webhookId,key}:null;
}
export function authorizedBtgWebhook(header:string,secret:string){
 const a=Buffer.from(header),b=Buffer.from("Bearer "+secret);
 return secret.length>=32&&a.length===b.length&&timingSafeEqual(a,b);
}
export function parseBtgWebhook(raw:unknown,correlation:string,config:{webhookId:string;key:string}){
 const r=obj(raw),d=obj(r.data),a=obj(d.amount),l=obj(d.location);
 const event=r.event,cents=pixCents(a.value);
 if(!uuid(r.webhookId)||r.webhookId.toLowerCase()!==config.webhookId.toLowerCase()||! /^[A-Za-z0-9_.:-]{1,128}$/.test(correlation)||!id(d.id)||!id(d.txId)||!id(l.id)||d.pixKey!==config.key||cents===null||a.allowCustomerChangeValue!==false)throw Error("Vínculo inválido.");
 if(event==="instant-collection.paid"){
  const payee=obj(d.payee);
  if(d.status!=="PAID"||payee.taxId!==bank||payee.currency!=="BRL"||pixCents(d.paidAmount)!==cents)throw Error("Notificação divergente.");
 }else if(event==="instant-collection.unlinked"){
  if(d.status!=="UNLINKED"||d.taxId!==bank)throw Error("Notificação divergente.");
 }else throw Error("Evento não suportado.");
 return {webhookId:r.webhookId,correlation,event,bank,bankId:d.id,txId:d.txId,locationId:l.id,cents};
}
