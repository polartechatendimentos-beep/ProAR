import {actionPhone} from "./chatdesk-actions.ts";
import {mailInboxKey,uniqueInboxMail,type MailPreview} from "./chatdesk-inbox.ts";
import type {ChatMessage} from "./chatdesk-local.ts";

const safePhone=(value:unknown)=>{try{return actionPhone(value)}catch{return ""}};
export const exactMailboxAddress=(value:unknown)=>{
 const text=typeof value==="string"?value.trim().toLowerCase():"";
 return text.length<=254&&/^[^@\s,<>]+@[^@\s,<>]+\.[^@\s,<>]+$/.test(text)?text:"";
};
/** Do not join shared phone numbers, shared addresses, or matches based on display names. */
export function verifiedTimelineAddress(phone:string,customers:readonly Record<string,unknown>[]) {
 const target=safePhone(phone);
 const owners=target?customers.filter(row=>[row.phone,row.whatsapp].some(value=>safePhone(value)===target)):[];
 if(owners.length!==1)return "";
 const address=exactMailboxAddress(owners[0].email);
 return address&&customers.filter(row=>exactMailboxAddress(row.email)===address).length===1?address:"";
}
export const verifiedEnvelope=(addresses:readonly {address?:string}[]|undefined,expected:string)=>Boolean(expected&&addresses?.length===1&&exactMailboxAddress(addresses[0].address)===expected);
export const timelineMailKey=mailInboxKey;
export function mixedTimeline<M extends {at:string}&Partial<Pick<ChatMessage,"id"|"direction"|"providerMessageId"|"mediaKind"|"mediaFileName">>>(messages:readonly M[],mail:readonly MailPreview[]) {
 const current:Array<{kind:"message";item:M;at:string}>=[];
 const slots=new Map<string,number>();
 for(const item of messages){
  const direction=item.direction;
  const keys=[
   ...(direction&&item.id?[JSON.stringify(["id",direction,item.id])]:[]),
   ...((direction==="in"||direction==="out")&&item.providerMessageId?[JSON.stringify(["provider",direction,item.providerMessageId])]:[]),
  ];
  const matches=[...new Set(keys.map(key=>slots.get(key)).filter((slot):slot is number=>slot!==undefined))];
  const slot=matches[0];
  if(slot===undefined){
   for(const key of keys)slots.set(key,current.length);
   current.push({kind:"message",item,at:item.at});
  }else if(matches.length===1){
   for(const key of keys)slots.set(key,slot);
   // Keep the existing message when a duplicate lacks its attachment metadata.
   const old=current[slot].item;
   if(!old.mediaKind&&item.mediaKind)current[slot]={kind:"message",item,at:item.at};
  }
 }
 const recent=uniqueInboxMail(mail.filter(row=>row.date&&Number.isFinite(Date.parse(row.date)))).map(item=>({kind:"mail" as const,item,at:item.date!}));
 return [...current,...recent].sort((a,b)=>(Date.parse(a.at)||0)-(Date.parse(b.at)||0));
}
