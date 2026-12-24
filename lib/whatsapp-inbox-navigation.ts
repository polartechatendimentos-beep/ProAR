import type {InboxWhatsAppChannel} from "./whatsapp-multi-inbox";
type Account={channel:InboxWhatsAppChannel;accountNumber?:string;conflict?:boolean;label?:string};
// Only an unambiguous confirmed account is eligible for direct navigation.
export function confirmedInboxAccounts<T extends Account>(accounts:T[]):T[]{
 return accounts.filter(account=>account.accountNumber&&!account.conflict&&accounts.filter(a=>a.accountNumber===account.accountNumber).length===1&&accounts.filter(a=>a.channel===account.channel).length===1);
}
export function secondaryInboxAccounts<T extends Account>(confirmed:T[],defaultNumber:string|undefined,defaultKind:"principal"|"additional"|"unavailable"):T[]{
 return confirmed.filter(a=>a.accountNumber!==defaultNumber&&!(defaultKind==="principal"&&a.channel==="principal"));
}
