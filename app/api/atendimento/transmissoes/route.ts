import { NextRequest, NextResponse } from "next/server";
import { chatAccess } from "@/lib/chatdesk-store";
import { sessionFromRequest } from "@/lib/permissions";
import { parseBroadcastSegment, type BroadcastSegment } from "@/lib/chatdesk-broadcast-draft";

import {scanMarketingAudience} from "@/lib/chatdesk-campaign-audience";

export const runtime = "nodejs";
export const maxDuration=30;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});


export async function GET(request:NextRequest) {
  const access=chatAccess(request);
  if(!access?.actor.admin)return sessionFromRequest(request)
    ? reply({error:"Somente administradores da empresa podem simular o público."},403)
    : reply({error:"Entre no ProAR para consultar o público."},401);
  let segment:BroadcastSegment;
  try {segment=parseBroadcastSegment(request.nextUrl.searchParams.get("sector"),request.nextUrl.searchParams.get("stage"));}catch{return reply({error:"Segmento inválido."},400);}
  try {
    return reply(await scanMarketingAudience(access.companyId,segment));
  } catch {
    return reply({error:"Não foi possível conferir os consentimentos agora. Nenhum público foi calculado."},503);
  }
}
