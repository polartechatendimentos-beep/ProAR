import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import { NextRequest, NextResponse } from "next/server";
import { chatAccess } from "../../../../lib/chatdesk-store";
import { assertActiveWhatsAppCompany, evolutionConnection } from "../../../../lib/evolution-tenant";
import { evolutionRequestWithConfig } from "../../../../lib/proar-evolution";

const reply = (body: unknown, status = 200) => NextResponse.json(body, {status, headers: {"Cache-Control":"private, no-store"}});
const groupId = /^\d{5,25}(?:-\d{5,15})?@g\.us$/;
export async function GET(request: NextRequest) {
  const access = chatAccess(request);
  if (!access?.actor.admin) return reply({error:"Acesso restrito à administração."},403);
  try {
    await assertActiveWhatsAppCompany(access.companyId);
    const rawChannel=request.nextUrl.searchParams.get("channel")||"principal";
    const channel=rawChannel==="principal"?"principal":additionalChannel(rawChannel);
    const config=channel==="principal"?(await evolutionConnection(access.companyId))?.config:extraEvolutionConfig(access.companyId,channel);
    if (!config) return reply({error:"Conecte o WhatsApp deste canal."},409);
    const origin=await verifiedWhatsAppOrigin(config,channel);
    if(!origin.accountNumber)return reply({error:"Número de origem ainda não confirmado."},409);
    const id = request.nextUrl.searchParams.get("id");
    if(id!==null&&!groupId.test(id))return reply({error:"Grupo inválido."},400);
    const url = new URL("group/fetchAllGroups/"+encodeURIComponent(config.instance),config.base.href.replace(/\/?$/,"/"));
      url.searchParams.set("getParticipants","false");
      const response = await fetch(url,{headers:{apikey:config.key},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
      if (!response.ok) throw Error();
      const groupRows = await response.json();
      if (!Array.isArray(groupRows)) throw Error();
      const groups=groupRows.filter(row=>typeof row?.id==="string"&&groupId.test(row.id)).map(row=>({id:row.id,name:String(row.subject||row.id)}));
      if(id===null)return reply({groups});
      if(!groups.some(group=>group.id===id))return reply({error:"Grupo não pertence ao número selecionado."},404);
      const current=await verifiedWhatsAppOrigin(config,channel);
      if(current.accountNumber!==origin.accountNumber)return reply({error:"O número conectado mudou. Atualize a consulta."},409);
    const result = await evolutionRequestWithConfig(config,"chat/findMessages",{where:{key:{remoteJid:id}},page:1,offset:50});
    const rows = result?.messages?.records;
    if (!Array.isArray(rows)) throw Error();
    return reply({messages:rows.filter(row=>row?.key?.remoteJid===id).slice(0,50).map(row=>{
      const m=row.message?.ephemeralMessage?.message||row.message||{};
      return {id:String(row.key.id),at:Number(row.messageTimestamp),author:row.key.fromMe?"Equipe":String(row.pushName||row.key.participant||"Participante"),participant:typeof row.key.participant==="string"&&/^\d+(?::\d+)?@s\.whatsapp\.net$/.test(row.key.participant)?row.key.participant.split("@")[0].split(":")[0]:undefined,text:String(m.conversation||m.extendedTextMessage?.text||m.imageMessage?.caption||m.videoMessage?.caption||(m.audioMessage?"Áudio":m.imageMessage?"Foto":m.videoMessage?"Vídeo":"Anexo ou evento"))};
    }).sort((a,b)=>a.at-b.at)});
  } catch {return reply({error:"Não foi possível consultar os grupos no WhatsApp da empresa."},502);}
}
