"use client";
import { useState } from "react";
import { MessageCircle, Phone, Plus, Trash2, UsersRound } from "lucide-react";

export type CustomerContact = { id: string; name: string; role: string; phone?: string; email?: string; receivesBilling?: boolean };
const ROLES = ["Financeiro", "Técnico / manutenção", "Síndico / gestor", "Compras", "Recepção", "Outro"];
const digits = (value: string) => value.replace(/\D/g, "");

/** Item 90: vários contatos por cliente (financeiro, técnico, síndico), cada um com telefone e e-mail. */
export function CustomerContacts({ contacts, canEdit, onSave }: { contacts: CustomerContact[]; canEdit: boolean; onSave: (contacts: CustomerContact[]) => Promise<boolean> }) {
  const [draft, setDraft] = useState<CustomerContact>({ id: "", name: "", role: ROLES[0], phone: "", email: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (next: CustomerContact[]) => { setBusy(true); setError(""); const ok = await onSave(next); setBusy(false); if (!ok) setError("Não foi possível salvar os contatos."); return ok; };
  const add = async () => {
    const name = draft.name.trim();
    if (name.length < 2) { setError("Informe o nome do contato."); return; }
    if (draft.phone && digits(draft.phone).length < 10) { setError("Telefone com DDD, ao menos 10 números."); return; }
    if (draft.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(draft.email.trim())) { setError("E-mail inválido."); return; }
    const contact = { ...draft, id: `CTT-${Date.now().toString(36)}`, name, phone: draft.phone?.trim(), email: draft.email?.trim().toLowerCase() };
    if (await save([...contacts, contact])) setDraft({ id: "", name: "", role: ROLES[0], phone: "", email: "" });
  };
  return <section className="profile-pane customer-contacts" aria-label="Contatos do cliente">
    <div className="profile-pane-head compact-pane-head"><div><span className="section-kicker"><UsersRound size={12}/> CONTATOS</span><h3>Pessoas deste cliente</h3></div><small>{contacts.length} contato{contacts.length === 1 ? "" : "s"}</small></div>
    {contacts.length ? <ul className="customer-contact-list">{contacts.map(contact => <li key={contact.id}>
      <div><b>{contact.name}</b><small>{contact.role}{contact.receivesBilling ? " • recebe cobranças" : ""}</small></div>
      <div className="customer-contact-actions">
        {contact.phone && <a className="outline-btn compact" href={`tel:${digits(contact.phone)}`}><Phone size={14}/> {contact.phone}</a>}
        {contact.phone && <a className="outline-btn compact" href={`https://wa.me/55${digits(contact.phone).replace(/^55/, "")}`} target="_blank" rel="noreferrer"><MessageCircle size={14}/> WhatsApp</a>}
        {contact.email && <a className="outline-btn compact" href={`mailto:${contact.email}`}>{contact.email}</a>}
        {canEdit && <label className="customer-contact-billing"><input type="checkbox" checked={Boolean(contact.receivesBilling)} disabled={busy} onChange={event => void save(contacts.map(item => item.id === contact.id ? { ...item, receivesBilling: event.target.checked } : item))}/> Cobranças</label>}
        {canEdit && <button type="button" className="outline-btn compact danger" disabled={busy} aria-label={`Remover ${contact.name}`} onClick={() => { if (window.confirm(`Remover o contato ${contact.name}?`)) void save(contacts.filter(item => item.id !== contact.id)); }}><Trash2 size={14}/></button>}
      </div>
    </li>)}</ul> : <p className="table-description">Nenhum contato além do principal. Cadastre quem cuida do financeiro, da manutenção ou da administração.</p>}
    {canEdit && <form className="customer-contact-form" onSubmit={event => { event.preventDefault(); void add(); }}>
      <label>Nome<input value={draft.name} maxLength={80} onChange={event => setDraft({ ...draft, name: event.target.value })}/></label>
      <label>Função<select value={draft.role} onChange={event => setDraft({ ...draft, role: event.target.value })}>{ROLES.map(role => <option key={role}>{role}</option>)}</select></label>
      <label>Telefone<input value={draft.phone} inputMode="tel" maxLength={20} placeholder="(17) 99999-0000" onChange={event => setDraft({ ...draft, phone: event.target.value })}/></label>
      <label>E-mail<input value={draft.email} type="email" maxLength={120} onChange={event => setDraft({ ...draft, email: event.target.value })}/></label>
      <button type="submit" className="primary-btn" disabled={busy}><Plus size={15}/> Adicionar contato</button>
    </form>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
