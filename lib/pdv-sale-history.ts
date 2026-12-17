type HistoryRow = { id: string; client?: string; name?: string; unit?: string; status?: string };

function searchable(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();
}

export function filterSaleHistory<T extends HistoryRow>(records: T[], query: string, status: string) {
  const terms = searchable(query).split(/\s+/).filter(Boolean);
  return records.filter(record => {
    if (status !== "Todos" && (record.status || "Sem situação") !== status) return false;
    const fields = searchable([record.id, record.client, record.name, record.unit].join(" "));
    return terms.every(term => fields.includes(term));
  });
}

export function confirmedSale(status?: string) {
  const value = searchable(status || "");
  if (/\b(?:nao|cancelad[oa]|reprovad[oa]|pendente|aguardando)\b/.test(value)) return false;
  return /\b(?:aprovad[oa]|confirmad[oa]|convertid[oa]|faturad[oa]|concluid[oa])\b/.test(value);
}
