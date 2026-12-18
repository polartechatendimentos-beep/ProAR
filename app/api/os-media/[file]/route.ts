import { NextRequest, NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { readSession } from "@/lib/proar-auth";
import { sessionCompany } from "@/lib/session-company";
import { ORDER_MEDIA_URL, orderMediaMime, orderMediaPath } from "@/lib/order-media-store";

export const runtime = "nodejs";

// Foto de OS guardada como arquivo privado. Só abre com sessão válida e só da própria empresa:
// o caminho no armazenamento é derivado da empresa da sessão, nunca do pedido.
export async function GET(request: NextRequest, context: { params: Promise<{ file: string }> }) {
  const session = readSession(request.cookies.get("proar_session")?.value);
  if (!session) return NextResponse.json({ error: "Sessão inválida." }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  const { file } = await context.params;
  const match = ORDER_MEDIA_URL.exec(`/api/os-media/${file}`);
  if (!match) return NextResponse.json({ error: "Arquivo inválido." }, { status: 400 });
  const company = sessionCompany(session);
  const result = await get(orderMediaPath(company, match[1], match[2]), { access: "private" }).catch(() => null);
  if (!result || result.statusCode !== 200 || !result.stream) return NextResponse.json({ error: "Foto não encontrada." }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  return new NextResponse(result.stream, { headers: { "Content-Type": orderMediaMime(match[2]), "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" } });
}
