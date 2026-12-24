import type {InboxWhatsAppChannel} from "./whatsapp-multi-inbox";
type Account={channel:InboxWhatsAppChannel;accountNumber?:string;conflict?:boolean};
export function resolveWhatsAppDefault(number:string|undefined,accounts:Account[]):{kind:"principal"}|{kind:"additional";channel:"2"|"3"|"4"}|{kind:"unavailable"}{
 if(!number)return {kind:"principal"};
 const matches=accounts.filter(account=>account.accountNumber===number&&!account.conflict);
 if(matches.length!==1)return {kind:"unavailable"};
 const channel=matches[0].channel;
 return channel==="principal"?{kind:"principal"}:{kind:"additional",channel};
}
