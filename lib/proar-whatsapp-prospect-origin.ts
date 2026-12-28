import {assertActiveWhatsAppCompany,evolutionConnection} from "./evolution-tenant";
import {extraEvolutionConfig} from "./evolution-extra-channel";
import {additionalWhatsAppChannels} from "./whatsapp-channel-identity";
import {verifiedWhatsAppOrigin} from "./whatsapp-account-origin";
import {prospectAccountFor,type PurposeChannel} from "./proar-whatsapp-purpose";
/** Resolves by the confirmed real account, never by label or a fallback number. */
export async function prospectWhatsAppOrigin(companyId:string){
 await assertActiveWhatsAppCompany(companyId);
 const principal=(await evolutionConnection(companyId))?.config;
 const paths=["principal",...additionalWhatsAppChannels] as const;
 const accounts=await Promise.all(paths.map(async channel=>{
  const config=channel==="principal"?principal:extraEvolutionConfig(companyId,channel);
  if(!config)return {channel,instance:"",accountNumber:undefined};
  try{return await verifiedWhatsAppOrigin(config,channel);}catch{return {channel,instance:"",accountNumber:undefined};}
 }));
 const found=prospectAccountFor(companyId,accounts);
 if(!found?.accountNumber||!("instance" in found)||!found.instance)return null;
 return {channel:found.channel as PurposeChannel,accountNumber:found.accountNumber,instance:found.instance,storageChannel:found.channel==="principal"?undefined:found.channel};
}
