import {createHash} from "node:crypto";
import {webmailAccountId,webmailLimit,type WebmailLogin} from "./webmail-accounts.ts";
export type MailScope={company:string;actor:string};
export type StoredMailAccount={id:string;name:string;login:WebmailLogin};
export const mailVaultId=(scope:MailScope)=>"webmail-vault:v1:"+createHash("sha256").update(JSON.stringify([scope.company,scope.actor])).digest("hex");
export const mailVaultPurpose="proar-webmail-vault-v1";
export function decodeMailVault(scope:MailScope,sealed:string,decrypt:(value:string)=>string){
 const data=JSON.parse(decrypt(sealed));
 if(data?.purpose!==mailVaultPurpose||data.company!==scope.company||data.actor!==scope.actor||!Array.isArray(data.logins)||data.logins.length>webmailLimit)throw new Error("Cofre de e-mail inválido.");
 const accounts=new Map<string,StoredMailAccount>();
 for(const login of data.logins){
  if(typeof login?.user!=="string"||! /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(login.user)||login.user.length>254||typeof login.pass!=="string"||!login.pass.length||login.pass.length>512)throw new Error("Conta inválida no cofre.");
  const id=webmailAccountId(scope,login.user);
  if(accounts.has(id))throw new Error("Conta duplicada no cofre.");
  accounts.set(id,{id,name:"",login:{user:login.user,pass:login.pass}});
 }
 return accounts;
}
export function sealMailVault(scope:MailScope,accounts:Map<string,StoredMailAccount>,encrypt:(value:string)=>string){
 if(accounts.size>webmailLimit)throw new Error("Limite de quatro contas.");
 return encrypt(JSON.stringify({purpose:mailVaultPurpose,...scope,logins:[...accounts.values()].map(a=>a.login)}));
}
export function mailVaultAccounts(existing:Map<string,StoredMailAccount>|null,legacy:Map<string,StoredMailAccount>){
 // An existing empty vault means explicit removal: never resurrect old cookies.
 return new Map(existing??legacy);
}
