"use client";
import { useState } from "react";
import { CONTACT_CHANNELS, normalizeTags, sanitizeServiceNotes, type CustomerServiceNotes } from "@/lib/customer-service-notes";

export default function CustomerServiceNotesCard({ notes, canEdit, onSave }: { notes: CustomerServiceNotes; canEdit: boolean; onSave: (notes: CustomerServiceNotes) => Promise<unknown> | unknown }) {
  const [draft, setDraft] = useState(() => ({ ...sanitizeServiceNotes(notes), tagsText: normalizeTags(notes.tags || []).join(", ") }));
  const [busy, setBusy] = useState(false);
  const saved = sanitizeServiceNotes(notes);
  const next = sanitizeServiceNotes({ ...draft, tags: draft.tagsText.split(",") });
  const changed = JSON.stringify(saved) !== JSON.stringify(next);
  const save = async () => { setBusy(true); try { await onSave(next); } finally { setBusy(false); } };
  return <details className="profile-card wide customer-service-notes" open={Boolean(saved.accessNotes || saved.tags?.length || saved.contactChannel)}>
    <summary><b>Atendimento no local e preferências</b>{saved.tags?.length ? <span className="customer-tag-list">{saved.tags.map(tag => <em key={tag}>{tag}</em>)}</span> : <small>Portaria, chave, horário para contato e tags</small>}</summary>
    <div className="customer-service-notes-grid">
      <label className="wide">Acesso ao local (aparece para o técnico na OS)<textarea disabled={!canEdit} maxLength={600} value={draft.accessNotes} onChange={event => setDraft(current => ({ ...current, accessNotes: event.target.value }))} placeholder="Ex.: interfone 12, falar com o zelador; cachorro solto no quintal; chave na portaria"/></label>
      <label>Canal preferido<select disabled={!canEdit} value={draft.contactChannel} onChange={event => setDraft(current => ({ ...current, contactChannel: event.target.value }))}><option value="">Não informado</option>{CONTACT_CHANNELS.map(item => <option key={item}>{item}</option>)}</select></label>
      <label>Melhor horário<input disabled={!canEdit} maxLength={80} value={draft.contactWindow} onChange={event => setDraft(current => ({ ...current, contactWindow: event.target.value }))} placeholder="Ex.: depois das 17h"/></label>
      <label className="wide">Tags (separe por vírgula)<input disabled={!canEdit} value={draft.tagsText} onChange={event => setDraft(current => ({ ...current, tagsText: event.target.value }))} placeholder="Ex.: VIP, condomínio, paga em dia"/></label>
    </div>
    {canEdit && <button type="button" className="primary-btn compact" disabled={busy || !changed} onClick={() => void save()}>{busy ? "Salvando…" : "Salvar"}</button>}
  </details>;
}
