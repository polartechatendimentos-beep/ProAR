import {additionalChannelScope,type AdditionalWhatsAppChannel} from "./whatsapp-channel-identity";
import {defaultChannelProfile,validateChannelProfile,type ChannelProfile} from "./whatsapp-channel-profile";
import {chatDb} from "./chatdesk-store";
import {databaseFetch} from "./supabase-rest";
import {tenantHeaders} from "./tenant-rest";
import {commitJsonState} from "./state-commit";
const profileId=(companyId:string,channel:AdditionalWhatsAppChannel)=>"whatsapp-channel-profile:"+additionalChannelScope(companyId,channel).split(":").at(-1);
export async function readChannelProfile(companyId:string,channel:AdditionalWhatsAppChannel):Promise<ChannelProfile>{
  const db=await chatDb(companyId);
  const response=await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=eq.${encodeURIComponent(profileId(companyId,channel))}&limit=1`,{headers:tenantHeaders(db.key),cache:"no-store"});
  if(!response.ok)throw new Error("Configuração do canal indisponível.");
  const rows=await response.json(),payload=rows[0]?.payload;
  if(!payload)return defaultChannelProfile(channel);
  if(payload.companyId!==companyId||payload.channelId!==channel)throw new Error("Configuração do canal inválida.");
  return validateChannelProfile(payload,channel);
}
export async function saveChannelProfile(companyId:string,channel:AdditionalWhatsAppChannel,input:unknown,pilotChange?:ChannelProfile["assistantPilot"]|null){
  const profile=validateChannelProfile(input,channel),previous=await readChannelProfile(companyId,channel);
  if(profile.revision!==previous.revision)throw new Error("Configuração alterada por outro usuário. Atualize e tente novamente.");
  const db=await chatDb(companyId),{assistantPilot:_posted,...ordinary}=profile;
  const pilot=pilotChange===undefined?previous.assistantPilot:pilotChange;
  const next={...ordinary,revision:previous.revision+1,...(pilot?{assistantPilot:pilot}:{})};
  const result=await commitJsonState(databaseFetch,db.url,tenantHeaders(db.key),profileId(companyId,channel),previous.revision?{...previous,companyId}:null,{...next,companyId});
  if(!result.ok)throw new Error("Não foi possível salvar a configuração. Atualize e tente novamente.");
  return next;
}
