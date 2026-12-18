import {actionPhone} from "./chatdesk-actions.ts";
import type {MailPreview} from "./chatdesk-inbox.ts";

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
export const timelineMailKey=(item:MailPreview)=>JSON.stringify([item.accountId,item.validity,item.uid]);
export function mixedTimeline<M extends {at:string}>(messages:readonly M[],mail:readonly MailPreview[]) {
 const current=messages.map(item=>({kind:"message" as const,item,at:item.at}));
 const unique=new Map(mail.filter(row=>row.date&&Number.isFinite(Date.parse(row.date))).map(row=>[timelineMailKey(row),row]));
 const recent=[...unique.values()].map(item=>({kind:"mail" as const,item,at:item.date!}));
 return [...current,...recent].sort((a,b)=>(Date.parse(a.at)||0)-(Date.parse(b.at)||0));
}
