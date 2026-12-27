import {matchInboundCustomer} from "./proar-inbound-customer.ts";
import type {MailPreview} from "./chatdesk-inbox.ts";

export const exactMailboxAddress=(value:unknown)=>{
 const text=typeof value==="string"?value.trim().toLowerCase():"";
 return text.length<=254&&/^[^@\s,<>]+@[^@\s,<>]+\.[^@\s,<>]+$/.test(text)?text:"";
};
/** Do not join shared phone numbers, shared addresses, or matches based on display names. */
export function verifiedTimelineAddress(phone:string,customers:readonly Record<string,unknown>[]) {
 const match=matchInboundCustomer(customers,phone);
 if(match.status!=="found")return "";
 const address=exactMailboxAddress(customers.find(row=>row.id===match.customerId)?.email);
 return address&&customers.filter(row=>exactMailboxAddress(row.email)===address).length===1?address:"";
}
export const verifiedEnvelope=(addresses:readonly {address?:string}[]|undefined,expected:string)=>Boolean(expected&&addresses?.length===1&&exactMailboxAddress(addresses[0].address)===expected);
export const timelineMailKey=(item:MailPreview)=>JSON.stringify([item.accountId,item.folder??"inbox",item.validity,item.uid]);
export function mixedTimeline<M extends {at:string}>(messages:readonly M[],mail:readonly MailPreview[]) {
 const current=messages.map(item=>({kind:"message" as const,item,at:item.at}));
 const unique=new Map(mail.filter(row=>row.date&&Number.isFinite(Date.parse(row.date))).map(row=>[timelineMailKey(row),row]));
 const recent=[...unique.values()].map(item=>({kind:"mail" as const,item,at:item.date!}));
 return [...current,...recent].sort((a,b)=>(Date.parse(a.at)||0)-(Date.parse(b.at)||0));
}

export type TimelineScope={timelinePhone:string;timelineChannel:string;timelineAccountNumber:string;timelineEventId:string};
export function timelineScopeFields(value:Record<string,unknown>):TimelineScope|null {
 const {timelinePhone,timelineChannel,timelineAccountNumber,timelineEventId}=value;
 if(typeof timelinePhone!=="string"||!/^55\d{10,11}$/.test(timelinePhone)||typeof timelineChannel!=="string"||!["principal","2","3","4"].includes(timelineChannel)||typeof timelineAccountNumber!=="string"||! /^[1-9]\d{9,14}$/.test(timelineAccountNumber)||typeof timelineEventId!=="string"||!timelineEventId||timelineEventId.length>200)return null;
 return {timelinePhone,timelineChannel,timelineAccountNumber,timelineEventId};
}
export function verifiedTimelineEnvelope(folder:"inbox"|"sent",envelope:{from?:{address?:string}[];to?:{address?:string}[];cc?:{address?:string}[];bcc?:{address?:string}[]}|undefined,customer:string,mailbox:string) {
 return Boolean(envelope&&(!envelope.cc?.length&&!envelope.bcc?.length)&&verifiedEnvelope(envelope.from,folder==="inbox"?customer:mailbox)&&verifiedEnvelope(envelope.to,folder==="inbox"?mailbox:customer));
}
