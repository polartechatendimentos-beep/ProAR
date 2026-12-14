export const mailboxTones = ["roxo","verde","amarelo","laranja"] as const;
export type MailTone = typeof mailboxTones[number];
export type MailPalette = Readonly<Partial<Record<string,MailTone>>>;

export function readWebmailPalette(value:unknown):MailPalette {
 if(!value||typeof value!=="object"||Array.isArray(value))return {};
 return Object.fromEntries(Object.entries(value).filter(([id,tone])=>/^[a-f0-9]{24}$/.test(id)&&mailboxTones.includes(tone as MailTone)).slice(0,4));
}

/** Active accounts keep their stored tone. A new account receives the next free
 * tone; search, mailbox order and message timestamps do not influence identity. */
export function webmailPalette(accounts:readonly {id:string;address:string}[],previous:MailPalette={}):MailPalette {
 const sorted=[...new Map(accounts.map(account=>[account.id,account.address.toLowerCase()]))]
   .sort(([left,addrA],[right,addrB])=>addrA.localeCompare(addrB,"pt-BR")||left.localeCompare(right)).slice(0,mailboxTones.length);
 const assigned=new Map<string,MailTone>(), used=new Set<MailTone>();
 for(const [id] of sorted){
   const tone=Object.hasOwn(previous,id)?previous[id]:undefined;
   if(tone&&mailboxTones.includes(tone)&&!used.has(tone)){assigned.set(id,tone);used.add(tone);}
 }
 for(const [id] of sorted){
   if(assigned.has(id))continue;
   const tone=mailboxTones.find(value=>!used.has(value));
   if(tone){assigned.set(id,tone);used.add(tone);}
 }
 return Object.fromEntries(assigned);
}
