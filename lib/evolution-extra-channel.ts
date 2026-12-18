import { evolutionTenantIdentity } from "./evolution-identity";
import { managedEvolutionAvailable } from "./evolution-tenant";
import { requiredSecret } from "./security-env";
import { EvolutionError,evolutionRequestWithConfig,type EvolutionConfig } from "./proar-evolution";
import { additionalChannelScope,type AdditionalWhatsAppChannel } from "./whatsapp-channel-identity";

export function extraEvolutionConfig(companyId:string,channel:AdditionalWhatsAppChannel):EvolutionConfig|null{
  if(!managedEvolutionAvailable())return null;
  const base=new URL(process.env.PROAR_EVOLUTION_URL||"");
  if(base.protocol!=="https:"||base.username||base.password||base.search||base.hash||base.pathname!=="/")throw new Error("URL do WhatsApp inválida.");
  const identity=evolutionTenantIdentity(additionalChannelScope(companyId,channel),requiredSecret("PROAR_TENANT_MASTER_KEY"));
  return {base,instance:identity.instance,key:identity.key};
}
export async function extraConnectionState(config:EvolutionConfig){
  try{
    const result=await evolutionRequestWithConfig(config,"instance/connectionState");
    const state=result?.instance?.state;
    if(!["open","connecting","close"].includes(state))throw new Error("Estado da conexão não reconhecido.");
    return {state:state as "open"|"connecting"|"close",exists:true};
  }catch(error){if(error instanceof EvolutionError&&error.status===404)return {state:"close" as const,exists:false};throw error;}
}
export async function provisionExtraConnection(config:EvolutionConfig){
  const status=await extraConnectionState(config);
  if(status.exists)return status;
  const response=await fetch(new URL("instance/create",config.base),{
    method:"POST",headers:{apikey:requiredSecret("PROAR_EVOLUTION_ADMIN_KEY"),"Content-Type":"application/json"},
    body:JSON.stringify({instanceName:config.instance,token:config.key,integration:"WHATSAPP-BAILEYS",qrcode:false}),
    redirect:"error",signal:AbortSignal.timeout(15000),cache:"no-store"
  });
  if(!response.ok&&![403,409].includes(response.status))throw new EvolutionError(response.status);
  const confirmed=await extraConnectionState(config);
  if(!confirmed.exists)throw new Error("Servidor não confirmou a instância adicional.");
  return confirmed;
}
