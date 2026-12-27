export type InboxChannel="all"|"whatsapp"|"email";
export type MailPreview={accountId:string;address:string;validity:string;uid:number;folder?:"inbox"|"sent";subject:string;sender:string;date?:string;unread:boolean};
export type MailInbox={state?:"loading"|"ready"|"unavailable";items:MailPreview[];connected:number;unavailable:number;markers?:{id:string;marker:string|null}[]};
export type InboxRow<C>={channel:"whatsapp";chat:C}|{channel:"email";mail:MailPreview};
const epoch=(s:string|undefined)=>Date.parse(s||"")||0;
const normalized=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR");
export function inboxItems<C extends {updatedAt:string}>(chats:C[],mail:MailPreview[],options:{channel:InboxChannel;search:string;whatsappFilters:boolean;prioritized:(chat:C)=>boolean}):InboxRow<C>[] {
 const query=normalized(options.search).trim();
 const matchingMail=options.channel==="whatsapp"||(options.channel==="all"&&options.whatsappFilters)?[]:mail.filter(row=>
  !query||normalized([row.sender,row.subject,row.address].join(" ")).includes(query)
 ).sort((a,b)=>epoch(b.date)-epoch(a.date)||b.uid-a.uid);
 if(options.channel==="email")return matchingMail.map(row=>({channel:"email",mail:row}));
 const output:InboxRow<C>[]=[];
 let index=0;
 for(const chat of chats){
  if(!options.prioritized(chat)){
   while(index<matchingMail.length&&epoch(matchingMail[index].date)>epoch(chat.updatedAt))output.push({channel:"email",mail:matchingMail[index++]});
  }
  output.push({channel:"whatsapp",chat});
 }
 for(const mail of matchingMail.slice(index))output.push({channel:"email",mail});
 return output;
}
