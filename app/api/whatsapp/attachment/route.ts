import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {originMatchesChat,verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {findWhatsAppAttachment,isRecoverableMedia} from "@/lib/whatsapp-history-media";
export const runtime="nodejs";
export const maxDuration=60;
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access)return fail("Não autorizado.",403);
 try{
  const p=request.nextUrl.searchParams,phone=p.get("phone")||"",id=p.get("id")||"",direction=p.get("direction"),rawChannel=p.get("channel");
  if(!/^[1-9]\d{9,14}$/.test(phone)||!id||id.length>512||!["in","out"].includes(direction||"")||!rawChannel)return fail("Arquivo inválido.",400);
  const channel=rawChannel==="principal"?undefined:additionalChannel(rawChannel);
  await assertActiveWhatsAppCompany(access.companyId);
  const chat=await readChat(access.companyId,phone,channel);
  if(!chat||!canReadChat(access.actor,chat))return fail("Arquivo indisponível.",404);
  const matches=chat.messages.filter(m=>m.id===id&&m.direction===direction&&isRecoverableMedia(m));
  if(matches.length!==1)return fail("Arquivo indisponível.",404);
  if(matches[0].hiddenLocally||matches[0].remoteAction?.action==="deleteEveryone")return fail("Mensagem ocultada ou excluída.",404);
  const message=matches[0],config=channel?extraEvolutionConfig(access.companyId,channel):(await evolutionConnection(access.companyId))?.config;
  if(!config)return fail("WhatsApp desconectado.",503);
  const origin=await verifiedWhatsAppOrigin(config,channel??"principal");
  if(!origin.accountNumber||!originMatchesChat(chat,origin)||message.origin&&(message.origin.instance!==origin.instance||message.origin.channel!==origin.channel||message.origin.accountNumber&&message.origin.accountNumber!==origin.accountNumber))return fail("Origem do arquivo não confirmada. Confira o número conectado.",409);
  const file=await findWhatsAppAttachment(config,phone,message);
  // Verify the same account still owns this instance after the download.
  const after=await verifiedWhatsAppOrigin(config,channel??"principal");
  if(after.accountNumber!==origin.accountNumber)return fail("A conexão mudou durante a consulta.",409);
  return new NextResponse(Uint8Array.from(file.bytes),{headers:{"Content-Type":file.mime,"Content-Disposition":(file.mime==="application/octet-stream"?"attachment":"inline")+"; filename*=UTF-8''"+encodeURIComponent(file.filename),"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox"}});
 }catch{return fail("Não foi possível abrir o arquivo. Pode ter expirado, estar indisponível ou ultrapassar 4 MB.",422);}
}
