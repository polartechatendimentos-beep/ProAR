export type InboxChannel="all"|"whatsapp"|"email";
export type MailPreview={accountId:string;address:string;validity:string;uid:number;subject:string;sender:string;date?:string;unread:boolean};
export type MailInbox={items:MailPreview[];connected:number;unavailable:number;markers?:{id:string;marker:string|null}[]};
export type InboxRow<C>={channel:"whatsapp";chat:C}|{channel:"email";mail:MailPreview};
const epoch=(s:string|undefined)=>{const parsed=Date.parse(s||"");return Number.isFinite(parsed)?parsed:-Infinity;};
export const mailInboxKey=(item:MailPreview)=>JSON.stringify([item.accountId,item.validity,item.uid]);
export function uniqueInboxMail(mail:readonly MailPreview[]){
 return [...new Map(mail.map(item=>[mailInboxKey(item),item])).values()];
}
const normalized=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR");
export function inboxItems<C extends {updatedAt:string}>(chats:C[],mail:MailPreview[],options:{channel:InboxChannel;search:string;whatsappFilters:boolean;prioritized:(chat:C)=>boolean}):InboxRow<C>[] {
 const query=normalized(options.search).trim();
 const matchingMail=options.channel==="whatsapp"||(options.channel==="all"&&options.whatsappFilters)?[]:uniqueInboxMail(mail).filter(row=>
  !query||normalized([row.sender,row.subject,row.address].join(" ")).includes(query)
 ).sort((a,b)=>epoch(b.date)-epoch(a.date)||a.accountId.localeCompare(b.accountId)||b.uid-a.uid||a.validity.localeCompare(b.validity));
 if(options.channel==="email")return matchingMail.map(row=>({channel:"email",mail:row}));
 const output:InboxRow<C>[]=[];
 let index=0;
 const combined=options.channel==="all"&&!options.whatsappFilters;
 const ordered=combined?[...chats.filter(options.prioritized),...chats.filter(chat=>!options.prioritized(chat)).sort((a,b)=>epoch(b.updatedAt)-epoch(a.updatedAt))]:chats;
 for(const chat of ordered){
  if(combined&&!options.prioritized(chat)){
   while(index<matchingMail.length&&epoch(matchingMail[index].date)>epoch(chat.updatedAt))output.push({channel:"email",mail:matchingMail[index++]});
  }
  output.push({channel:"whatsapp",chat});
 }
 for(const mail of matchingMail.slice(index))output.push({channel:"email",mail});
 return output;
}
