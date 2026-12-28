export const polartechWhatsAppNumbers={general:"551721222806",prospecting:"5517996736274"} as const;
export type PurposeChannel="principal"|"2"|"3"|"4";
export type PurposeAccount={channel:PurposeChannel;accountNumber?:string;conflict?:boolean};
export function isPolartech(companyId:string){return companyId==="polartech-pri";}
export function isDedicatedProspectNumber(companyId:string,accountNumber?:string){return isPolartech(companyId)&&accountNumber===polartechWhatsAppNumbers.prospecting;}
/** Tenant specific explicit user assignment; other companies retain their primary workflow. */
export function prospectAccountFor<T extends PurposeAccount>(companyId:string,accounts:readonly T[]):T|undefined{
 const designated=isPolartech(companyId)?accounts.filter(a=>a.accountNumber===polartechWhatsAppNumbers.prospecting):accounts.filter(a=>a.channel==="principal"&&a.accountNumber);
 if(designated.length!==1)return undefined;
 const account=designated[0];
 return !account.conflict&&account.accountNumber&&accounts.filter(a=>a.accountNumber===account.accountNumber).length===1&&accounts.filter(a=>a.channel===account.channel).length===1?account:undefined;
}
export function generalInboxNumber(companyId:string,saved?:string){return isPolartech(companyId)?polartechWhatsAppNumbers.general:saved;}
export function purposeLabel(companyId:string,accountNumber?:string){
 if(!isPolartech(companyId))return undefined;
 if(accountNumber===polartechWhatsAppNumbers.general)return "Geral";
 if(accountNumber===polartechWhatsAppNumbers.prospecting)return "Prospecção";
}
