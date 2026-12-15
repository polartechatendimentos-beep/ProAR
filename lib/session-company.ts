// Mesmo critério de /api/state para descobrir a empresa da sessão (usado por rotas leves que não
// precisam ler o banco operacional, como a leitura de fotos das OS).
const PRIMARY_COMPANY_ID = String(process.env.PROAR_PRIMARY_COMPANY_ID || "polartech-principal").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) || "polartech-principal";
const PRIMARY_COMPANY_SLUG = String(process.env.PROAR_PRIMARY_COMPANY_SLUG || "polartech").trim().toLowerCase();

export function sessionCompany(session: { companySlug?: string | null; companyId?: string | null } | null | undefined) {
  if (String(session?.companySlug || "").trim().toLowerCase() === PRIMARY_COMPANY_SLUG) return PRIMARY_COMPANY_ID;
  if (session?.companyId === PRIMARY_COMPANY_ID) return PRIMARY_COMPANY_ID;
  if (session?.companyId) return session.companyId;
  return PRIMARY_COMPANY_ID;
}
