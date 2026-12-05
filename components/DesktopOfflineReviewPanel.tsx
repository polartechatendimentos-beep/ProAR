'use client';

import type { DesktopOfflineOperation } from "@/lib/desktop-offline-operations";

type RecordValue = { id: string; [key: string]: unknown };
type Props = {
  pending: DesktopOfflineOperation[];
  snapshot: { customers: RecordValue[]; serviceOrders: RecordValue[]; moduleRecords: Record<string, RecordValue[]> };
  online: boolean;
  syncing: boolean;
  onSync: () => void;
  onExport: (item: DesktopOfflineOperation) => void;
  onRemove: (item: DesktopOfflineOperation) => void;
};

const sensitive = /^(?:value|cost|unitvalue|stock.*|fiscal.*|nfe.*|nfse.*|nfce.*|tax.*|discount.*|customerid|employeeid|technicianid|credit.*|balance.*|financial.*|password.*|senha.*)$/i;
const labels: Record<string, string> = {
  name: "Nome", legalName: "Razão social", tradeName: "Nome fantasia", doc: "CPF / CNPJ",
  contact: "Contato", phone: "Telefone", whatsapp: "WhatsApp", address: "Endereço",
  zipCode: "CEP", street: "Rua", addressNumber: "Número", complement: "Complemento",
  neighborhood: "Bairro", city: "Cidade", state: "Estado", email: "E-mail",
  status: "Status", description: "Descrição", brand: "Marca", model: "Modelo",
  serialNumber: "Número de série", location: "Localização", notes: "Observações",
};
function fieldLabel(key: string) {
  return labels[key] || key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, value => value.toUpperCase());
}
function display(value: unknown) {
  if (value === undefined || value === null || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return text.length > 180 ? text.slice(0, 177) + "…" : text;
}
function currentRecord(snapshot: Props["snapshot"], change: DesktopOfflineOperation["changes"][number]) {
  const rows = change.section === "customers"
    ? snapshot.customers
    : change.section === "serviceOrders"
      ? snapshot.serviceOrders
      : snapshot.moduleRecords[change.module || ""] || [];
  return rows.find(row => row.id === change.id) || null;
}
function changedFields(change: DesktopOfflineOperation["changes"][number]) {
  return [...new Set([...Object.keys(change.before || {}), ...Object.keys(change.after)])]
    .filter(key => key !== "id" && !sensitive.test(key) && JSON.stringify(change.before?.[key]) !== JSON.stringify(change.after[key]));
}

export function DesktopOfflineReviewPanel({ pending, snapshot, online, syncing, onSync, onExport, onRemove }: Props) {
  return <section aria-label="Alterações guardadas neste aparelho">
    <p>O ProAR preserva as alterações offline e não sobrescreve dados mais recentes.</p>
    <button type="button" className="outline-btn" disabled={!online || syncing} onClick={onSync}>
      {syncing ? "Conferindo…" : "Conferir e sincronizar"}
    </button>
    <ul>{pending.map(item => <li key={item.id} style={{ marginBlock: 10 }}>
      <strong>{item.status === "review" ? "Conflito para revisar" : "Aguardando confirmação"}</strong>
      {item.changes.filter(change => change.module !== "Auditoria").map(change => {
        const current = currentRecord(snapshot, change);
        const fields = changedFields(change);
        return <div key={change.section + ":" + (change.module || "") + ":" + change.id} style={{ marginBlock: 8 }}>
          <strong>{change.module || (change.section === "customers" ? "Cliente" : "Ordem de serviço")} • {change.id}</strong>
          {item.status === "review" && <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
            {fields.length ? fields.map(field => <div key={field} style={{ border: "1px solid var(--border-color, #496276)", borderRadius: 8, padding: 8 }}>
              <strong>{fieldLabel(field)}</strong>
              <div>Antes: {display(change.before?.[field])}</div>
              <div>Alteração neste aparelho: {display(change.after[field])}</div>
              <div>Versão atual no ProAR: {current ? display(current[field]) : "Registro não localizado na cópia atual"}</div>
            </div>) : <p>Não há campos seguros para comparar. Baixe a alteração e peça revisão antes de removê-la.</p>}
          </div>}
        </div>;
      })}
      <button type="button" className="outline-btn compact" onClick={() => onExport(item)}>Baixar dados da alteração</button>
      {item.status === "review" && <button type="button" className="outline-btn compact" disabled={syncing} onClick={() => onRemove(item)}>Remover após revisar</button>}
    </li>)}</ul>
  </section>;
}
