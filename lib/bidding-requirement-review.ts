import { documentStatus, validDocumentDate, type BiddingDocument } from "./bidding-documents.ts";

export type TechnicalEvidence = {
  issuer: string; service: string; quantity: string; unit: string;
  startDate: string; endDate: string; professionalRecord: string;
};
export type TenderRequirement = {
  id: string; category: string; description: string; threshold: string; unit: string;
  documentId: string; sourcePage?: number; sourceQuote?: string; phase?: string; dueDate?: string;
  evidencePage?: number; evidenceQuote?: string; evidenceRevision?: number;
  technicalEvidence?: TechnicalEvidence;
};
type Evidence = Pick<BiddingDocument, "id"|"tenderId"|"uploaded"|"review"|"validUntil"|"category"|"_revision"|"noExpiry">;
export function isEvidencePage(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= 10000;
}
function positiveQuantity(text: string) {
  // Do not read a lone dot before three digits as either thousands or decimals.
  const s = text.trim();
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
export function reviewBiddingRequirement(req: TenderRequirement, doc: Evidence | null | undefined, tenderId: string, today?: string) {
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
