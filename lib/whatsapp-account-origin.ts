import type {EvolutionConfig} from "./proar-evolution";
import type {ChatConversation} from "./chatdesk-local";
import type {InboxWhatsAppChannel} from "./whatsapp-multi-inbox";
type ObjectValue=Record<string,unknown>;
const object=(x:unknown):ObjectValue=>x&&typeof x==="object"&&!Array.isArray(x)?x as ObjectValue:{};
export type WhatsAppOrigin={channel:InboxWhatsAppChannel;instance:string;accountNumber?:string};
/** Owner, not recipient or profile label. Only the exact instance may supply it. */
export function confirmedWhatsAppOwner(value:unknown,expected:string):string|undefined{
 if(!Array.isArray(value))return;
 const rows=value.map(x=>{const row=object(x);return Object.keys(object(row.instance)).length?object(row.instance):row;}).filter(r=>(r.name??r.instanceName)===expected);
 if(rows.length!==1)return;
 const row=rows[0];
 const owner=typeof row.ownerJid==="string"?row.ownerJid:typeof row.owner==="string"?row.owner:"";
 const m=/^([1-9]\d{9,14})(?::\d+)?@s\.whatsapp\.net$/.exec(owner);
 if(!m)return;
 const state=row.connectionStatus??row.status??row.state;
 return state===undefined||state==="open"?m[1]:undefined;
}
export async function verifiedWhatsAppOrigin(config:EvolutionConfig,channel:InboxWhatsAppChannel,fetcher:typeof fetch=fetch):Promise<WhatsAppOrigin>{
 const origin={channel,instance:config.instance};
 try{
  // Evolution's documented instanceName filter uses the instance-scoped key.
  // Never fall back to the admin key or send the provider result to the UI.
  const url=new URL("instance/fetchInstances",config.base);url.searchParams.set("instanceName",config.instance);
  const res=await fetcher(url,{headers:{apikey:config.key},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(3500)});
  if(!res.ok)return origin;
  const accountNumber=confirmedWhatsAppOwner(await res.json(),config.instance);
  return accountNumber?{...origin,accountNumber}:origin;
 }catch{return origin;}
}
/** Existing records without provenance remain reviewable, never guessed.
 * If an instance is re-paired to a different verified number, hold the new
 * messages separately instead of mixing two account histories. */
export function originMatchesChat(chat:ChatConversation|null,origin:WhatsAppOrigin){
 if(!chat)return true;
 if((chat.channelId??"principal")!==origin.channel)return false;
 const recorded=chat.messages.flatMap(m=>m.origin?[m.origin]:[]);
 if(recorded.some(m=>m.channel!==origin.channel||m.instance!==origin.instance))return false;
 const numbers=new Set(recorded.flatMap(m=>m.accountNumber?[m.accountNumber]:[]));
 return numbers.size===0||Boolean(origin.accountNumber&&numbers.size===1&&numbers.has(origin.accountNumber));
}

/** A stored legacy row has no proof of its original account. The operator
 * may explicitly choose the verified live sender, but this never retroactively
 * assigns the old message to that number. */
export function hasLegacyWhatsAppHistory(chat:ChatConversation):boolean{
 return chat.messages.some(m=>(m.direction==="in"||m.direction==="out")&&!m.origin?.accountNumber);
}
export function manualWhatsAppOriginAllowed(chat:ChatConversation,origin:WhatsAppOrigin,expected:unknown,legacyConfirmed:unknown):boolean{
 return Boolean(origin.accountNumber&&expected===origin.accountNumber&&originMatchesChat(chat,origin)&&(!hasLegacyWhatsAppHistory(chat)||legacyConfirmed===true));
}

/** The UI may review historical messages but must not prepare a reply for a different verified sender. */
export function additionalReplyOriginState(chat:ChatConversation,channel:InboxWhatsAppChannel,connection:{state?:string;accountNumber?:string;verifiedInstance?:string}|null):"unconfirmed"|"mismatch"|"legacy"|"verified"{
 if(!connection||connection.state!=="open"||!connection.accountNumber||!connection.verifiedInstance)return "unconfirmed";
 if(!originMatchesChat(chat,{channel,instance:connection.verifiedInstance,accountNumber:connection.accountNumber}))return "mismatch";
 return hasLegacyWhatsAppHistory(chat)?"legacy":"verified";
}
