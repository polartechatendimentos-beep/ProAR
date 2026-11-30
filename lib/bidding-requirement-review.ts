import { documentStatus, validDocumentDate, type BiddingDocument } from "./bidding-documents.ts";

export type TechnicalEvidence = {
  issuer: string; service: string; quantity: string; unit: string;
  startDate: string; endDate: string; professionalRecord: string;
};
export const EXTRA_ATESTADOS_LIMIT = 5;
export type EvidenceLink = {
  documentId: string; evidencePage?: number; evidenceQuote?: string; evidenceRevision?: number;
  technicalEvidence?: TechnicalEvidence; workKey?: string;
};
export type TenderRequirement = EvidenceLink & {
  id: string; category: string; description: string; threshold: string; unit: string;
  sourcePage?: number; sourceQuote?: string; phase?: string; dueDate?: string;
  sumRule?: {page?: number; quote: string}; additionalEvidence?: EvidenceLink[];
};
type Evidence = Pick<BiddingDocument, "id"|"tenderId"|"uploaded"|"review"|"validUntil"|"category"|"_revision"|"noExpiry"|"sha256">;
export function isEvidencePage(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= 10000;
}
function positiveQuantity(text: string) {
  // Do not read a lone dot before three digits as either thousands or decimals.
  const s = text.trim();
  if (s.length > 80) return null;
  if (!/^\d+(?:,\d+|\.\d+)?$/.test(s) || /^\d+\.\d{3}$/.test(s)) return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) && n > 0 && n <= 1e10 ? n : null;
}
const norm = (s: string) => s.trim().toLocaleLowerCase("pt-BR").replace(/\s+/g, " ");
const capacityScale = (s: string) => {
  if (["tr", "tonelada de refrigeração", "toneladas de refrigeração"].includes(s)) return 12000;
  if (["btu/h", "btus/h"].includes(s)) return 1;
  return 0; // Bare BTU is not a rate: no silent conversion.
};
const vrf = /\b(?:VRF|VRV)\b|(?:fluxo|volume)\s+(?:variável\s+de\s+refrigerante|de\s+refrigerante\s+variável)/iu;
const vrfNegation = /\b(?:sem|exceto|excluindo|não (?:inclui|possui|abrange|contempla))\s+(?:sistemas?\s+)?(?:VRF|VRV)\b/iu;
export function reviewBiddingRequirement(req: TenderRequirement, doc: Evidence | null | undefined, tenderId: string, today?: string): {pending: string[]; quantitySummary?: string} {
  const pending: string[] = [];
  if (!isEvidencePage(req.sourcePage) || !req.sourceQuote?.trim()) pending.push("Informe a página e o trecho literal do edital.");
  const linked = !!doc && req.documentId === doc.id && (!doc.tenderId || doc.tenderId === tenderId);
  if (!linked) pending.push("Vincule um documento deste edital ou do cofre da empresa.");
  else {
    const status = documentStatus(doc, today);
    if (status !== "Aprovado") pending.push("Documento: " + status + ".");
    else if (!doc.noExpiry && !doc.validUntil) pending.push("Confirme a validade do documento no cofre.");
    if (req.category !== "Outros" && req.category !== doc.category) pending.push("A categoria do documento difere da exigência.");
    if (!isEvidencePage(req.evidencePage) || !req.evidenceQuote?.trim()) pending.push("Informe a página e o trecho que comprova esta exigência no documento vinculado.");
    if (!Number.isSafeInteger(doc._revision) || doc._revision <= 0 || req.evidenceRevision !== doc._revision) pending.push("Confira manualmente o trecho do documento nesta versão.");
  }
  let quantitySummary: string | undefined;
  if (req.category === "Atestado técnico") {
    const tech = req.technicalEvidence;
    const actual = positiveQuantity(tech?.quantity || "");
    const minimum = positiveQuantity(req.threshold);
    if (!tech?.issuer.trim() || !tech.service.trim() || !tech.unit.trim() || !tech.professionalRecord.trim() || actual === null) {
      pending.push("Preencha emitente, serviço, quantidade positiva, unidade e registro profissional do atestado.");
    }
    try {
      if (!tech?.startDate || !tech.endDate || validDocumentDate(tech.startDate) > validDocumentDate(tech.endDate)) throw new Error();
    } catch { pending.push("Confira as datas válidas de início e fim do atestado."); }
    if (req.threshold.trim()) {
      if (minimum === null || !norm(req.unit)) pending.push("Confira o mínimo e a unidade do edital. Digite sem separador de milhar.");
      else if (actual !== null && tech) {
        const from = norm(tech.unit), to = norm(req.unit), scaleFrom = capacityScale(from), scaleTo = capacityScale(to);
        if (from !== to && (!scaleFrom || !scaleTo)) pending.push("A unidade comprovada não é comparável à unidade exigida.");
        else {
          const converted = from === to ? actual : actual * scaleFrom / scaleTo;
          quantitySummary = converted.toLocaleString("pt-BR", {maximumSignificantDigits: 12}) + " " + req.unit + " apresentados / mínimo " + minimum.toLocaleString("pt-BR", {maximumSignificantDigits: 12}) + " " + req.unit;
          if ((from === to ? actual < minimum : actual * scaleFrom < minimum * scaleTo)) pending.push("A quantidade comprovada é menor que o mínimo.");
        }
      }
    } else if (norm(req.unit) && tech?.unit && norm(req.unit) !== norm(tech.unit)) pending.push("Confira a unidade exigida no edital.");
    if (vrf.test(req.description + " " + (req.sourceQuote || "")) && (!vrf.test(req.evidenceQuote || "") || vrfNegation.test(req.evidenceQuote || ""))) {
      pending.push("O edital cita VRF/VRV. Confira a regra original e indique trecho que comprove a tecnologia. Split sozinho não comprova VRF.");
    }
  }
  return { pending, quantitySummary };
}

export function requirementDocumentIds(req: TenderRequirement) {
  return [...new Set([req.documentId, ...(req.additionalEvidence || []).map(item => item.documentId)].filter(Boolean))];
}

// Compare exact decimals in a common unit; do not round a shortfall up.
const exact = (value: string, scale: number) => {
  const [whole, fraction = ""] = value.trim().split(/[.,]/);
  return BigInt(whole + fraction.padEnd(80, "0")) * BigInt(scale);
};
const workIdentity = (value?: string) => (value || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
export function reviewRequirementEvidence(req: TenderRequirement, lookup: (id: string) => Evidence | null | undefined, tenderId: string, today?: string): {pending: string[]; quantitySummary?: string} {
  const extra = req.additionalEvidence || [];
  if (!extra.length) return reviewBiddingRequirement(req, lookup(req.documentId), tenderId, today);
  const pending: string[] = [];
  if (req.category !== "Atestado técnico" || extra.length > EXTRA_ATESTADOS_LIMIT) return { pending: ["Somatório inválido para esta exigência."] };
  const allowed = isEvidencePage(req.sumRule?.page) && !!req.sumRule?.quote.trim();
  if (!allowed) pending.push("Informe a página e o trecho do edital que permite somar atestados.");
  const minimum = positiveQuantity(req.threshold);
  const target = norm(req.unit);
  if (minimum === null || !target) pending.push("Informe a quantidade mínima e a unidade do edital para somar.");
  const documents = new Set<string>(), digests = new Set<string>(), works = new Set<string>();
  const targetScale = capacityScale(target) || 1;
  let total = BigInt(0), counted = 0;
  for (const [index, row] of [req, ...extra].entries()) {
    const doc = lookup(row.documentId);
    const errors = reviewBiddingRequirement({...req, documentId:row.documentId, evidencePage:row.evidencePage, evidenceQuote:row.evidenceQuote, evidenceRevision:row.evidenceRevision, technicalEvidence:row.technicalEvidence, threshold:"", unit:""}, doc, tenderId, today).pending;
    const work = workIdentity(row.workKey), hash = doc?.sha256;
    if (work.length < 4) errors.push("Identifique a execução com o número do contrato ou da obra.");
    if (documents.has(row.documentId) || hash && digests.has(hash) || works.has(work)) errors.push("Documento ou execução já usada nesta exigência.");
    if (row.documentId) documents.add(row.documentId);
    if (hash) digests.add(hash);
    if (work) works.add(work);
    const from = norm(row.technicalEvidence?.unit || "");
    const scale = from === target ? targetScale : capacityScale(from);
    if (!target || from !== target && (!scale || !capacityScale(target))) errors.push("A unidade comprovada não é comparável à unidade exigida.");
    if (errors.length) pending.push(...errors.map(message => "Atestado " + (index + 1) + ": " + message));
    else if (allowed && minimum !== null && row.technicalEvidence) {
      total += exact(row.technicalEvidence.quantity, scale);
      counted++;
    }
  }
  if (!allowed || minimum === null || !target) return {pending};
  if (total < exact(req.threshold, targetScale)) pending.push("A quantidade comprovada é menor que o mínimo.");
  const formatted=(n:number)=>n.toLocaleString("pt-BR",{maximumSignificantDigits:12});
  const quantitySummary=formatted(Number(total) / 1e80 / targetScale)+" "+req.unit+" validados de "+counted+" atestado(s) / mínimo "+formatted(minimum)+" "+req.unit;
  return {pending,quantitySummary};
}
