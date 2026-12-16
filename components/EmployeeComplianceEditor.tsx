"use client";
import { useState } from "react";
import { CalendarOff, FileBadge, Plus, Trash2 } from "lucide-react";
import type { EmployeeComplianceDoc } from "@/lib/employee-management";
import { validAbsence, type EmployeeAbsence } from "@/lib/employee-absence";

type Draft = { employeeDocuments?: EmployeeComplianceDoc[]; employeeAbsences?: EmployeeAbsence[]; commissionPercent?: number };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const br = (iso?: string) => iso ? iso.split("-").reverse().join("/") : "—";

/** Itens 349 (NRs, ASO, CNH com validade) e 348 (férias e afastamentos). Edita o rascunho; o botão Salvar da ficha grava. */
export function EmployeeComplianceEditor<T extends Draft>({ draft, setDraft, canEdit }: { draft: T; setDraft: (next: T) => void; canEdit: boolean }) {
  const [doc, setDoc] = useState<Partial<EmployeeComplianceDoc>>({ kind: "NR", name: "NR-35 Trabalho em altura" });
  const [absence, setAbsence] = useState<Partial<EmployeeAbsence>>({ kind: "Férias" });
  const [error, setError] = useState("");
  const docs = draft.employeeDocuments || [], absences = draft.employeeAbsences || [];
  const now = today();
  const addDoc = () => {
    if (!doc.name?.trim()) { setError("Informe o documento."); return; }
    if (doc.expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(doc.expiresAt)) { setError("Validade inválida."); return; }
    setError(""); setDraft({ ...draft, employeeDocuments: [...docs, { id: `DOC-${Date.now().toString(36)}`, name: doc.name.trim(), kind: doc.kind || "Documento", issuedAt: doc.issuedAt, expiresAt: doc.expiresAt }] });
    setDoc({ kind: "NR", name: "" });
  };
  const addAbsence = () => {
    const problem = validAbsence(absence); if (problem) { setError(problem); return; }
    setError(""); setDraft({ ...draft, employeeAbsences: [...absences, { id: `AUS-${Date.now().toString(36)}`, kind: absence.kind || "Férias", from: absence.from!, to: absence.to || absence.from!, note: absence.note?.trim() || undefined }].sort((a, b) => a.from.localeCompare(b.from)) });
    setAbsence({ kind: "Férias" });
  };
  return <>
    <article className="employee-card employee-compliance-editor"><h3><FileBadge size={16}/> Certificações e documentos com validade</h3>
      <ul className="entity-history-list">{docs.map(item => { const days = item.expiresAt ? Math.ceil((Date.parse(`${item.expiresAt}T12:00:00Z`) - Date.parse(`${now}T12:00:00Z`)) / 86400000) : null; return <li key={item.id} className="employee-doc-row" data-status-tone={days === null ? "neutral" : days < 0 ? "danger" : days <= 30 ? "warning" : "success"}><span><b>{item.kind} • {item.name}</b><small>Validade: {br(item.expiresAt)}{days !== null ? days < 0 ? ` (vencido há ${-days} dias)` : ` (${days} dias)` : ""}</small></span>{canEdit && <button type="button" className="outline-btn compact danger" aria-label={`Remover ${item.name}`} onClick={() => setDraft({ ...draft, employeeDocuments: docs.filter(entry => entry.id !== item.id) })}><Trash2 size={14}/></button>}</li>; })}{!docs.length && <li className="entity-empty">Nenhum documento cadastrado.</li>}</ul>
      {canEdit && <div className="employee-inline-form"><label>Tipo<select value={doc.kind} onChange={event => setDoc({ ...doc, kind: event.target.value as EmployeeComplianceDoc["kind"] })}>{["NR", "ASO", "CNH", "Certificado", "Documento"].map(kind => <option key={kind}>{kind}</option>)}</select></label><label>Documento<input list="employee-doc-names" value={doc.name || ""} onChange={event => setDoc({ ...doc, name: event.target.value })} placeholder="Ex.: NR-10"/></label><datalist id="employee-doc-names">{["NR-10 Segurança em eletricidade", "NR-35 Trabalho em altura", "NR-06 EPI", "NR-12 Máquinas", "ASO periódico", "CNH categoria B", "Certificado de manuseio de refrigerantes"].map(name => <option key={name} value={name}/>)}</datalist><label>Validade<input type="date" value={doc.expiresAt || ""} onChange={event => setDoc({ ...doc, expiresAt: event.target.value })}/></label><button type="button" className="outline-btn" onClick={addDoc}><Plus size={14}/> Adicionar</button></div>}
    </article>
    <article className="employee-card employee-compliance-editor"><h3><CalendarOff size={16}/> Férias e afastamentos</h3>
      <ul className="entity-history-list">{absences.map(item => <li key={item.id} className="employee-doc-row" data-status-tone={item.to < now ? "neutral" : item.from <= now ? "warning" : "info"}><span><b>{item.kind}</b><small>{br(item.from)} a {br(item.to)}{item.note ? ` • ${item.note}` : ""}{item.from <= now && now <= item.to ? " • em andamento" : ""}</small></span>{canEdit && <button type="button" className="outline-btn compact danger" aria-label={`Remover ${item.kind}`} onClick={() => setDraft({ ...draft, employeeAbsences: absences.filter(entry => entry.id !== item.id) })}><Trash2 size={14}/></button>}</li>)}{!absences.length && <li className="entity-empty">Nenhum período cadastrado.</li>}</ul>
      {canEdit && <div className="employee-inline-form"><label>Tipo<select value={absence.kind} onChange={event => setAbsence({ ...absence, kind: event.target.value as EmployeeAbsence["kind"] })}>{["Férias", "Atestado", "Folga", "Curso", "Outro"].map(kind => <option key={kind}>{kind}</option>)}</select></label><label>De<input type="date" value={absence.from || ""} onChange={event => setAbsence({ ...absence, from: event.target.value })}/></label><label>Até<input type="date" value={absence.to || ""} onChange={event => setAbsence({ ...absence, to: event.target.value })}/></label><label>Observação<input value={absence.note || ""} maxLength={120} onChange={event => setAbsence({ ...absence, note: event.target.value })}/></label><button type="button" className="outline-btn" onClick={addAbsence}><Plus size={14}/> Adicionar</button></div>}
      <p className="permission-profile-note">A agenda avisa ao escolher este técnico numa data dentro de um desses períodos.</p>
    </article>
    {error && <p className="form-error" role="alert">{error}</p>}
    <p className="permission-profile-note">Clique em Salvar na ficha para gravar as mudanças.</p>
  </>;
}
