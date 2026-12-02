export type ReportCompanyProfile = {
  legalName?: string; tradeName?: string; name?: string;
  cnpj?: string; document?: string; stateRegistration?: string; municipalRegistration?: string;
  address?: string; zipCode?: string; city?: string; state?: string;
  phone?: string; whatsapp?: string; email?: string; logo?: string;
};

const clean = (value?: string) => String(value ?? "").replace(/[\u0000-\u001f]+/g, " ").trim();
export function reportCompanyProfile(company: ReportCompanyProfile = {}) {
  const legalName = clean(company.legalName);
  const tradeName = clean(company.tradeName || company.name);
  const doc = clean(company.cnpj || company.document);
  const locality = [clean(company.city), clean(company.state)].filter(Boolean).join("/");
  const address = [clean(company.address), locality, clean(company.zipCode) && `CEP ${clean(company.zipCode)}`].filter(Boolean).join(" • ");
  const registrations = [
    doc && `${doc.replace(/\D/g, "").length === 11 ? "CPF" : "CNPJ"}: ${doc}`,
    clean(company.stateRegistration) && `IE: ${clean(company.stateRegistration)}`,
    clean(company.municipalRegistration) && `IM: ${clean(company.municipalRegistration)}`,
  ].filter(Boolean).join(" • ");
  const contacts = [clean(company.phone) && `Tel.: ${clean(company.phone)}`, clean(company.whatsapp) && `WhatsApp: ${clean(company.whatsapp)}`, clean(company.email)].filter(Boolean).join(" • ");
  const name = legalName || tradeName || "Empresa não informada";
  const initials = (tradeName || legalName).split(/\s+/).slice(0, 2).map(word => word[0] ?? "").join("").toLocaleUpperCase("pt-BR") || "—";
  return { name, initials, address, registrations, contacts, logo: company.logo?.trim() || "" };
}
