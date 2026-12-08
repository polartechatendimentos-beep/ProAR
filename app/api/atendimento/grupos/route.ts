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
    const connection = await evolutionConnection(access.companyId);
    if (!connection) return reply({error:"Conecte o WhatsApp da empresa."},409);
    const {config} = connection;
    const id = request.nextUrl.searchParams.get("id");
    if (id === null) {
      const url = new URL("group/fetchAllGroups/"+encodeURIComponent(config.instance),config.base.href.replace(/\/?$/,"/"));
      url.searchParams.set("getParticipants","false");
      const response = await fetch(url,{headers:{apikey:config.key},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
      if (!response.ok) throw Error();
      const rows = await response.json();
      if (!Array.isArray(rows)) throw Error();
      return reply({groups:rows.filter(row=>groupId.test(row?.id)).map(row=>({id:row.id,name:String(row.subject||row.id)}))});
    }
    if (!groupId.test(id)) return reply({error:"Grupo inválido."},400);
    const result = await evolutionRequestWithConfig(config,"chat/findMessages",{where:{key:{remoteJid:id}},page:1,offset:50});
    const rows = result?.messages?.records;
    if (!Array.isArray(rows)) throw Error();
    return reply({messages:rows.filter(row=>row?.key?.remoteJid===id).slice(0,50).map(row=>{
      const m=row.message?.ephemeralMessage?.message||row.message||{};
      return {id:String(row.key.id),at:Number(row.messageTimestamp),author:row.key.fromMe?"Equipe":String(row.pushName||row.key.participant||"Participante"),text:String(m.conversation||m.extendedTextMessage?.text||m.imageMessage?.caption||m.videoMessage?.caption||(m.audioMessage?"Áudio":m.imageMessage?"Foto":m.videoMessage?"Vídeo":"Anexo ou evento"))};
    }).sort((a,b)=>a.at-b.at)});
  } catch {return reply({error:"Não foi possível consultar os grupos no WhatsApp da empresa."},502);}
}
