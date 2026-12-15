import { NextRequest, NextResponse } from "next/server";
import { supabaseConfigured, supabaseRest } from "../../../lib/supabase-rest";
import { parseImageDataUrl } from "../../../lib/company-logo";

// Logomarca servida como imagem com cache no navegador. Antes ela vinha em base64 (≈1,2 MB)
// dentro de /api/trial/company em toda abertura do sistema.
export async function GET(request: NextRequest) {
  if (!supabaseConfigured()) return NextResponse.json({ error: "Banco mestre não configurado." }, { status: 503 });
  const slug = String(request.nextUrl.searchParams.get("slug") || "").trim().toLowerCase();
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) return NextResponse.json({ error: "Empresa inválida." }, { status: 400 });
  const response = await supabaseRest(`proar_companies?select=logo_path&slug=eq.${encodeURIComponent(slug)}&limit=1`, { cache: "no-store" });
  if (!response.ok) return NextResponse.json({ error: "Não foi possível carregar a logomarca." }, { status: 503 });
  const rows = await response.json() as Array<{ logo_path?: string | null }>;
  const parsed = parseImageDataUrl(rows[0]?.logo_path);
  if (!parsed) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(parsed.bytes), { headers: { "Content-Type": parsed.mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
