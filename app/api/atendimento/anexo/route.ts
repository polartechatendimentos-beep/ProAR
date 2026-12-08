import { NextRequest, NextResponse } from "next/server";
import { chatAccess, readChat } from "../../../../lib/chatdesk-store";
import { canReadChat } from "../../../../lib/chatdesk-local";
import { assertActiveWhatsAppCompany, evolutionConnection } from "../../../../lib/evolution-tenant";
import { boundedJson } from "../../../../lib/whatsapp-media-analysis";
import { receivedMedia, receivedMediaLimit } from "../../../../lib/chatdesk-received-media";

export const runtime = "nodejs";
const headers = {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"};
const error = (message: string, status: number) => NextResponse.json({error: message}, {status, headers});

export async function GET(request: NextRequest) {
  const access = chatAccess(request);
  if (!access) return error("Acesso negado.", 403);
  const phone = request.nextUrl.searchParams.get("phone") || "";
  const id = request.nextUrl.searchParams.get("id") || "";
  if (!/^[1-9]\d{9,14}$/.test(phone) || !/^[a-zA-Z0-9_-]{1,512}$/.test(id))
    return error("Anexo inválido.", 400);
  try {
    await assertActiveWhatsAppCompany(access.companyId);
    const chat = await readChat(access.companyId, phone);
    if (!chat || !canReadChat(access.actor, chat)) return error("Anexo indisponível.", 404);
    const message = chat.messages.find(item => item.id === id && item.direction === "in" && item.mediaKind);
    if (!message?.mediaKind) return error("Anexo indisponível.", 404);
    const connection = await evolutionConnection(access.companyId);
    if (!connection) return error("Conexão de WhatsApp indisponível.", 409);
    const {config} = connection;
    const url = new URL("chat/getBase64FromMediaMessage/" + encodeURIComponent(config.instance), config.base.href.replace(/\/?$/, "/"));
    const jid = phone + "@s.whatsapp.net";
    const provider = await fetch(url, {
      method: "POST", headers: {apikey: config.key, "Content-Type": "application/json"},
      body: JSON.stringify({message: {key: {id, remoteJid: jid, fromMe: false}}, convertToMp4: false}),
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    const media = receivedMedia(await boundedJson(provider, 4 * Math.ceil(receivedMediaLimit / 3) + 16384), {id, jid, kind: message.mediaKind});
    if (!media) return error("Formato indisponível no ProAR. Consulte o anexo no WhatsApp.", 422);
    return new Response(media.bytes, {headers: {...headers, "Content-Type": media.mime, "Content-Disposition": 'attachment; filename="anexo.' + media.extension + '"'}});
  } catch {
    return error("Não foi possível obter o anexo. Confira no WhatsApp.", 502);
  }
}
