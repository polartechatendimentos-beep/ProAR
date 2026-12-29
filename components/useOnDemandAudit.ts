"use client";
import { useEffect, useState } from "react";

type Row = Record<string, unknown>;

/**
 * A auditoria operacional é gravada só pelo servidor e não vem na carga de abertura.
 * Esta busca acontece apenas quando uma tela que a exibe é aberta.
 */
export function useOnDemandAudit(enabled: boolean, fallback: Row[] = []) {
  const [records, setRecords] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setLoading(true); setError("");
    fetch("/api/state?include=audit", { cache: "no-store", signal: controller.signal })
      .then(response => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
      .then(data => { const rows = data?.state?.moduleRecords?.["Auditoria operacional"]; setRecords(Array.isArray(rows) ? rows : []); })
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Falha ao carregar o histórico."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [enabled]);
  return { records: records ?? fallback, loading: loading && !records, error };
}
