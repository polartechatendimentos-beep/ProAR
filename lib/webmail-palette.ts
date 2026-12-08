const tones = ["turquesa","petroleo","oceano","indigo"] as const;
export type MailTone = typeof tones[number];
export type MailPalette = Readonly<Record<string,MailTone>>;

/** The palette uses all connected boxes, not the filtered inbox or the selected message. */
export function webmailPalette(accounts: readonly {id:string;address:string}[]):MailPalette {
 const unique = new Map(accounts.map(account=>[account.id,account.address.toLowerCase()]));
 const sorted = [...unique].sort(([left,addrA],[right,addrB])=>addrA.localeCompare(addrB,"pt-BR")||left.localeCompare(right));
 return Object.fromEntries(sorted.slice(0,tones.length).map(([id],index)=>[id,tones[index]]));
}
