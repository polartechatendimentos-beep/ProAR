import type {EvolutionConfig} from "./proar-evolution";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
export type VerifiedSender=WhatsAppOrigin & {accountNumber:string};
export const sameVerifiedSender=(expected:WhatsAppOrigin,actual:WhatsAppOrigin|undefined):boolean=>Boolean(actual&&expected.accountNumber&&actual.accountNumber===expected.accountNumber&&actual.channel===expected.channel&&actual.instance===expected.instance);
type Lookup=(companyId:string,channel:WhatsAppOrigin["channel"])=>Promise<EvolutionConfig|null>;
type Verify=(config:EvolutionConfig,channel:WhatsAppOrigin["channel"])=>Promise<WhatsAppOrigin>;
/** Resolve the physical account, never its UI label. An unverified number,
 * missing instance, conflicting connection or re-pairing blocks dispatch. */
export async function resolveVerifiedSender(companyId:string,expected:WhatsAppOrigin,lookup:Lookup,verify:Verify):Promise<EvolutionConfig|null>{
 if(!companyId||!["principal","2","3","4"].includes(expected.channel)||!expected.instance||!expected.accountNumber||! /^[1-9]\d{9,14}$/.test(expected.accountNumber))return null;
 const selected=await lookup(companyId,expected.channel);
 if(!selected||selected.instance!==expected.instance)return null;
 if(!sameVerifiedSender(expected,await verify(selected,expected.channel)))return null;
 // A confirmed duplicate owner on another physical channel makes the sender ambiguous.
 for(const channel of ["principal","2","3","4"] as const){
  if(channel===expected.channel)continue;
  const other=await lookup(companyId,channel);
  if(!other)continue;
  if(other.instance===selected.instance)return null;
  const origin=await verify(other,channel);
  if(origin.accountNumber===expected.accountNumber)return null;
 }
 return selected;
}
export function verifiedSenderSource(sourceId:string,sender:WhatsAppOrigin){
 if(!sourceId||!sender.accountNumber)throw Error("Origem de envio não confirmada.");
 return JSON.stringify(["verified-channel:v1",sender.channel,sender.instance,sender.accountNumber,sourceId]);
}
