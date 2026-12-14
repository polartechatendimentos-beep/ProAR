export const webmailFolders = [
  ["inbox","Entrada"], ["sent","Enviados"], ["outbox","Caixa de saída"], ["drafts","Rascunhos"],
  ["junk","Spam"], ["trash","Lixeira"], ["archive","Arquivo"],
] as const;
export type MailFolder = typeof webmailFolders[number][0];
type ImapFolder = {path:string;name:string;specialUse?:string;flags?:Set<string>};
const names:Record<Exclude<MailFolder,"inbox">,string[]> = {
 sent:["sent","sent items","sent messages","enviados","itens enviados"],
 outbox:["outbox","caixa de saida","saida"], drafts:["drafts","draft","rascunhos"],
 junk:["junk","junk email","spam","lixo eletronico"],trash:["trash","deleted items","deleted messages","lixeira","itens excluidos"],
 archive:["archive","archives","arquivo","arquivados"],
};
const special:Partial<Record<MailFolder,string>>={sent:"\\Sent",drafts:"\\Drafts",junk:"\\Junk",trash:"\\Trash",archive:"\\Archive"};
const normalize=(value:string)=>value.normalize("NFD").replace(/\p{M}/gu,"").trim().toLowerCase();
export function parseWebmailFolder(value:unknown):MailFolder|null {
  return webmailFolders.find(([id])=>id===value)?.[0]??null;
}
export function discoverWebmailFolders(folders:ImapFolder[]):Partial<Record<MailFolder,string>> {
  const found:Partial<Record<MailFolder,string>>={inbox:"INBOX"};
  const visible=folders.filter(folder=>!folder.flags?.has("\\Noselect")&&!folder.flags?.has("\\NonExistent"));
  for (const [id] of webmailFolders) {
    if(id==="inbox")continue;
    const tagged=visible.filter(folder=>special[id]&&(folder.specialUse===special[id]||folder.flags?.has(special[id]!)));
    const named=visible.filter(folder=>names[id].includes(normalize(folder.name)));
    const matches=tagged.length?tagged:named;
    if(matches.length===1)found[id]=matches[0].path;
  }
  return found;
}
export function webmailRecipients(value:unknown):string[]|null {
  if(typeof value!=="string"||value.length>2600||/[\r\n]/.test(value))return null;
  if(!value.trim())return [];
  const addresses=value.split(/[;,]/).map(a=>a.trim());
  if(addresses.length>10||addresses.some(a=>a.length>254||!/^[a-z0-9.!#$%&'*+\-/=?^_`{|}~]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(a)))return null;
  return [...new Set(addresses.map(x=>{const at=x.lastIndexOf("@");return x.slice(0,at)+x.slice(at).toLowerCase();}))];
}
export function webmailSignature(value:unknown):string|null {
  if(typeof value!=="string"||new TextEncoder().encode(value).length>900||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value))return null;
  return value.trim().replace(/\r\n?/g,"\n");
}
export function signedMailText(text:string, signature:string) {
  return signature?`${text.trim()}\n\n-- \n${signature}`:text.trim();
}
