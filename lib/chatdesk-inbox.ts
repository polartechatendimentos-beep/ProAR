export type InboxChannel="all"|"whatsapp"|"email";
export type MailPreview={accountId:string;address:string;validity:string;uid:number;subject:string;sender:string;date?:string;unread:boolean};
export type MailInbox={items:MailPreview[];connected:number;unavailable:number;markers?:{id:string;marker:string|null}[]};
export type InboxRow<C>={channel:"whatsapp";chat:C}|{channel:"email";mail:MailPreview};
const epoch=(s:string|undefined)=>Date.parse(s||"")||0;
const normalized=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR");
export function inboxView<C extends {updatedAt:string}>(chats:C[],mail:MailPreview[],options:{channel:InboxChannel;search:string;whatsappFilters:boolean;prioritized:(chat:C)=>boolean}) {
 const query=normalized(options.search).trim();
 const matchingMail=mail.filter(row=>
  !query||normalized([row.sender,row.subject,row.address].join(" ")).includes(query)
 ).sort((a,b)=>epoch(b.date)-epoch(a.date)||b.uid-a.uid);
 const counts = {whatsapp: chats.length, email: matchingMail.length, all: chats.length + (options.whatsappFilters ? 0 : matchingMail.length)};
 if (options.channel === "email") return {counts, rows: matchingMail.map(mail => ({channel:"email" as const, mail}))};
 if (options.channel === "whatsapp" || options.whatsappFilters) return {counts, rows: chats.map(chat => ({channel:"whatsapp" as const, chat}))};
 const output:InboxRow<C>[]=[];
 let index=0;
 for(const chat of chats){
  if(!options.prioritized(chat)){
   while(index<matchingMail.length&&epoch(matchingMail[index].date)>epoch(chat.updatedAt))output.push({channel:"email",mail:matchingMail[index++]});
  }
  output.push({channel:"whatsapp",chat});
 }
 for(const mail of matchingMail.slice(index))output.push({channel:"email",mail});
 return {counts, rows: output};
}
