import { NextRequest, NextResponse } from "next/server";
import { chatAccess, readChat } from "../../../../lib/chatdesk-store";
import { canReadChat } from "../../../../lib/chatdesk-local";
import { assertActiveWhatsAppCompany, evolutionConnection } from "../../../../lib/evolution-tenant";
import { boundedJson } from "../../../../lib/whatsapp-media-analysis";
import { receivedMedia, receivedMediaLimit } from "../../../../lib/chatdesk-received-media";

import { evolutionRequestWithConfig } from "../../../../lib/proar-evolution";
import { attachmentProviderId } from "../../../../lib/chatdesk-message-evidence";
import { groupAttachmentKey } from "../../../../lib/chatdesk-events";

import { attachmentDisposition } from "../../../../lib/chatdesk-attachment-name";

export const runtime = "nodejs";
const headers = {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"};
const error = (message: string, status: number) => NextResponse.json({error: message}, {status, headers});

export async function GET(request: NextRequest) {
  const access = chatAccess(request);
  if (!access) return error("Acesso negado.", 403);
  const phone = request.nextUrl.searchParams.get("phone") || "";
  const id = request.nextUrl.searchParams.get("id") || "";
  const group = request.nextUrl.searchParams.get("group");
  if (group !== null && !access.actor.admin) return error("Acesso restrito à administração.",403);
  if ((group !== null ? !/^\d{5,25}(?:-\d{5,15})?@g\.us$/.test(group) || Boolean(phone) : !/^[1-9]\d{9,14}$/.test(phone)) || !/^[a-zA-Z0-9_-]{1,512}$/.test(id))
    return error("Anexo inválido.", 400);
  try {
    await assertActiveWhatsAppCompany(access.companyId);
    const connection = await evolutionConnection(access.companyId);
    if (!connection) return error("Conexão de WhatsApp indisponível.", 409);
    const {config} = connection;
    const url = new URL("chat/getBase64FromMediaMessage/" + encodeURIComponent(config.instance), config.base.href.replace(/\/?$/, "/"));
    const jid = group ?? phone + "@s.whatsapp.net";
    let kind: string;
    let filename: string | undefined;
    let key: { id:string; remoteJid:string; fromMe:boolean; participant?:string };
    if (group !== null) {
      const result = await evolutionRequestWithConfig(config,"chat/findMessages",{where:{key:{remoteJid:group,id}},page:1,offset:1});
      const attachment = groupAttachmentKey(result?.messages?.records,group,id);
      if (!attachment) return error("Anexo indisponível.",404);
      key = attachment.key;
      kind = attachment.kind;
      filename = attachment.mediaFileName;
    } else {
      const chat = await readChat(access.companyId, phone);
      if (!chat || !canReadChat(access.actor, chat)) return error("Anexo indisponível.", 404);
      const message = chat.messages.find(item => item.id === id);
      if (!message?.mediaKind) return error("Anexo indisponível.", 404);
      const providerId = attachmentProviderId(message);
      if (!providerId) return error("Anexo indisponível.",404);
      key = {id:providerId,remoteJid:jid,fromMe:message.direction === "out"};
      kind = message.mediaKind;
      filename = message.mediaFileName;
    }
    const provider = await fetch(url, {
      method: "POST", headers: {apikey: config.key, "Content-Type": "application/json"},
      body: JSON.stringify({message: {key}, convertToMp4: false}),
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    const media = receivedMedia(await boundedJson(provider, 4 * Math.ceil(receivedMediaLimit / 3) + 16384), {id:key.id, jid, kind, fromMe:key.fromMe});
    if (!media) return error("Formato indisponível no ProAR. Consulte o anexo no WhatsApp.", 422);
    return new Response(media.bytes, {headers: {...headers, "Content-Type": media.mime, "Content-Disposition": attachmentDisposition(filename, media.extension)}});
  } catch {
    return error("Não foi possível obter o anexo. Confira no WhatsApp.", 502);
  }
}
