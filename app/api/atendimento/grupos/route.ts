import { NextRequest, NextResponse } from "next/server";
import { chatAccess } from "../../../../lib/chatdesk-store";
import { assertActiveWhatsAppCompany, evolutionConnection } from "../../../../lib/evolution-tenant";
import { evolutionRequestWithConfig } from "../../../../lib/proar-evolution";

import { evolutionGroupHistory } from "../../../../lib/chatdesk-events";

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
    const page = Number(request.nextUrl.searchParams.get("page") ?? 1);
    if (!Number.isSafeInteger(page) || page < 1) return reply({error:"Página inválida."},400);
    const result = await evolutionRequestWithConfig(config,"chat/findMessages",{where:{key:{remoteJid:id}},page,offset:50});
    const rows = result?.messages?.records;
    if (!Array.isArray(rows)) throw Error();
    const pages = Number(result.messages.pages);
    const more = rows.length > 0 && (Number.isSafeInteger(pages) && pages > 0 ? page < pages : rows.length >= 50);
    return reply({messages:evolutionGroupHistory(rows,id), nextPage: more ? page + 1 : null});
  } catch {return reply({error:"Não foi possível consultar os grupos no WhatsApp da empresa."},502);}
}
