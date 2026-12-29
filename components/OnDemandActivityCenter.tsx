"use client";
import { ActivityCenter } from "@/components/ActivityCenter";
import { useOnDemandAudit } from "@/components/useOnDemandAudit";

type Row = Record<string, unknown>;

export function OnDemandActivityCenter({ fallback }: { fallback?: Row[] }) {
  const { records, loading, error } = useOnDemandAudit(true, fallback ?? []);
  return <>
    {loading && <p className="sync-note" role="status">Carregando o histórico de atividades…</p>}
    {error && <p className="sync-note" role="alert">Não foi possível carregar o histórico completo ({error}). Mostrando o que está neste aparelho.</p>}
    {!loading&&(!error||records.length>0)&&<ActivityCenter records={records as never}/>}
    {!loading&&error&&records.length===0&&<p role="status">Não há histórico local disponível para consulta.</p>}
  </>;
}
