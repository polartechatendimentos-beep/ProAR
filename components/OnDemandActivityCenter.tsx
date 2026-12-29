"use client";
import { ActivityCenter } from "@/components/ActivityCenter";
import { useOnDemandAudit } from "@/components/useOnDemandAudit";

type Row = Record<string, unknown>;

type Named = {id?:string;name?:string;client?:string};
export function OnDemandActivityCenter({ fallback, customers, orders }: { fallback?: Row[]; customers?:readonly Named[]; orders?:readonly Named[] }) {
  const { records, loading, error } = useOnDemandAudit(true, fallback ?? []);
  return <>
    {loading && <section aria-busy="true" aria-label="Carregando atividades"><p className="sync-note" role="status">Carregando o histórico de atividades…</p><div className="activity-loading-skeleton" aria-hidden="true">{Array.from({length:5},(_,index)=><article key={index}><span className="skeleton-avatar"/><div className="skeleton-lines"><span/><span/><span/></div></article>)}</div></section>}
    {error && <p className="sync-note" role="alert">Não foi possível carregar o histórico completo. Verifique a conexão e atualize a tela. Mostrando o que está neste aparelho.</p>}
    {!loading&&(!error||records.length>0)&&<ActivityCenter records={records as never} customers={customers} orders={orders}/>}
    {!loading&&error&&records.length===0&&<p role="status">Não há histórico local disponível para consulta.</p>}
  </>;
}
