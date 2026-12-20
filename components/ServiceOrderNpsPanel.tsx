"use client";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Star } from "lucide-react";
import styles from "@/app/automacoes/automation.module.css";
import type { NpsAnswer, NpsSummary } from "@/lib/service-order-nps";

type Data = { summary: NpsSummary; answers: NpsAnswer[]; sample?:{limit:number;partial:boolean} };
const categoryLabel: Record<string, string> = { promotor: "Promotor", neutro: "Neutro", detrator: "Detrator" };

/** Painel das avaliações que os clientes deram no link de acompanhamento da OS. Não envia mensagens. */
export default function ServiceOrderNpsPanel() {
  const [data, setData] = useState<Data | null>(null); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setBusy(true); setError("");
    try { const response = await fetch("/api/atendimento/satisfacao", { cache: "no-store" }); const body = await response.json(); if (!response.ok) throw new Error(body.error); setData(body); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Avaliações indisponíveis."); setData(null); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const summary = data?.summary;
  return <section className={styles.panel} aria-label="Pesquisa de satisfação das OS">
    <div className={styles.history}><h2><Star size={17} aria-hidden="true"/> Satisfação dos clientes (NPS)</h2><button type="button" disabled={busy} onClick={() => void load()}><RefreshCw size={15}/> Atualizar</button></div>
    <p>Notas de 0 a 10 dadas pelo próprio cliente no link de acompanhamento, depois da OS concluída. Para pedir a avaliação, abra a OS concluída e use “Pedir avaliação”: o WhatsApp abre com a mensagem pronta e você confere antes de enviar.</p>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {summary && <div className={styles.metrics}>{[["NPS", summary.score === null ? "—" : String(summary.score)], ["Respostas", String(summary.count)], ["Nota média", summary.average === null ? "—" : summary.average.toFixed(1)], ["Promotores (9–10)", String(summary.promoters)], ["Neutros (7–8)", String(summary.passives)], ["Detratores (0–6)", String(summary.detractors)]].map(([label, value]) => <article key={label}><strong>{value}</strong><span>{label}</span></article>)}</div>}
    {data?.sample?.partial&&<p>Resultado parcial: considera até {data.sample.limit} registros recentes.</p>}
    {data && !data.answers.length && <p>Nenhuma avaliação recebida ainda.</p>}
    {data?.answers.map(answer => <article className={styles.run} key={answer.orderId + answer.answeredAt}><div><b>{answer.orderId} · nota {answer.score} · {categoryLabel[answer.category] ?? ""}</b><p>{answer.client}{answer.service ? " · " + answer.service : ""}</p>{answer.comment && <p>“{answer.comment}”</p>}<small>{answer.answeredAt ? new Date(answer.answeredAt).toLocaleString("pt-BR") : ""}</small></div></article>)}
  </section>;
}
