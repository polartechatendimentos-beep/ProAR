"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {Bell} from "lucide-react";
import {ProarModuleTitle} from "@/components/ProarModuleTitle";
import type { ConversationBottlenecks, DailyActionableDigest } from "../../../lib/daily-actionable-digest";
import styles from "../workspace.module.css";
import type { ChatdeskQueueSnapshot } from "@/lib/chatdesk-summary";
import {formatWhatsAppNumber} from "../useWhatsAppAccounts";
import { useAttendancePalette } from "../useAttendancePalette";

const dayLabel = (day: string) => day.split("-").reverse().join("/");
const timeLabel = (instant: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date(instant));

const metrics = [
  ["unanswered", "Sem resposta registrada"],
  ["repeatedQuestions", "Pergunta repetida pelo assistente"],
  ["agendaFailures", "Falha na confirmação da agenda"],
  ["transfers", "Transferida para equipe ou setor"],
] as const satisfies readonly (readonly [keyof ConversationBottlenecks, string])[];

function BottleneckCounts({ heading, counts }: { heading: string; counts: ConversationBottlenecks }) {
  return <div>
    <h3>{heading} <small>({counts.inspected} {counts.inspected === 1 ? "conversa" : "conversas"})</small></h3>
    <ul>{metrics.map(([key, label]) => <li key={key}><strong>{counts[key]}</strong> • {label}</li>)}</ul>
  </div>;
}

export default function DailyPendingDigestPage() {
  const { darkMode } = useAttendancePalette();
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<(DailyActionableDigest & {queue?:ChatdeskQueueSnapshot|null;queueScope?:{label:string;accountNumber:string;channel:string}|null;recentConfirmed?:boolean}) | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/atendimento/pendencias", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Resumo indisponível.");
        if (!controller.signal.aborted) setData(body as DailyActionableDigest);
      })
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Resumo indisponível."); });
    return () => controller.abort();
  }, [refresh]);

  const sections = data ? [
    ...(data.recentConfirmed?[{ heading: "Mensagens novas sem resposta registrada", ...data.conversations, href: "/atendimento", link: "Abrir atendimentos" }]:[]),
    { heading: "Orçamentos enviados com validade vencida", ...data.quotes, href: "/?tab=orcamento", link: "Abrir orçamentos" },
    { heading: `Visitas de ${dayLabel(data.tomorrow)} sem presença confirmada`, ...data.visits, href: "/?tab=agenda", link: "Abrir agenda" },
  ] : [];
  const hasItems = sections.some(item => item.total > 0);
  return <main data-proar-appearance={darkMode?"dark":"light"} className={`proar-ui-surface proar-ui-attendance ${styles.workspace} ${darkMode ? styles.workspaceDark : ""}`}>
    <div className={styles.content}>
      <header className={styles.header+" "+styles.pendingHeader}>
        <div><Link href="/atendimento">Voltar ao Atendimento</Link><ProarModuleTitle moduleName="Central de pendências" icon={Bell}>Pendências do dia</ProarModuleTitle><p>Conferência da empresa para fechar o expediente. Nenhuma mensagem é enviada por esta tela.</p></div>
        <div className={styles.pendingActions} role="group" aria-label="Ferramentas das pendências"><span id="proar-header-assistant-dock" className={styles.headerContextDock}/><span id="proar-header-guide-dock" className={styles.headerContextDock}/><button className={styles.refresh} disabled={!data && !error} onClick={() => { setData(null); setError(""); setRefresh(current => current + 1); }}>Atualizar pendências</button></div>
      </header>
      {error && <section className={styles.panel} role="alert"><p>{error}</p></section>}
      {!data && !error && <section className={styles.panel} role="status"><p>Conferindo mensagens, orçamentos e agenda…</p></section>}
      {data && <div className={styles.panel}>
        <p>Dados de {dayLabel(data.today)}, consultados às {timeLabel(data.generatedAt)} (Brasília).</p>
        <section className={styles.digestQueueStatus} aria-label="Fila do WhatsApp — todas as datas">
          <h2>Fila do WhatsApp (todas as datas)</h2>
          {data.queueScope&&<p><strong>{data.queueScope.label}</strong> · {formatWhatsAppNumber(data.queueScope.accountNumber)} · número principal selecionado</p>}
          {data.queue ? <><div className={styles.contextStats}><span><b>{data.queue.waiting}</b> aguardando resposta humana</span><span><b>{data.queue.unassigned}</b> sem responsável</span><span><b>{data.queue.total}</b> conversas consultadas</span></div><p>{data.queue.complete?"Contagem dos registros autorizados no número principal selecionado.":"Contagem parcial da fila carregada. Há mais conversas a consultar."}</p></>:<p role="status">Não foi possível confirmar os números ou a fila. Abra o Atendimento para conferir.</p>}
          <Link href="/atendimento?canal=whatsapp&fila=aguardando">Abrir fila de espera</Link>
          <p>As pendências abaixo consideram a janela do dia de hoje, não as conversas antigas.</p>
        </section>
        {!data.recentConfirmed&&<p role="alert">Não foi possível confirmar a consulta das conversas do dia. Orçamentos e visitas continuam disponíveis.</p>}
        {data.recentConfirmed&&!data.complete && <p role="alert">Consulta parcial: o limite de conversas da busca foi atingido. Confira a fila antes de concluir que não há pendências.</p>}
        {data.recentConfirmed&&data.bottlenecks && <section aria-label="Gargalos do WhatsApp">
          <h2>Gargalos do WhatsApp</h2>
          <p>Contagem por conversa na janela de hoje. Uma conversa pode aparecer em mais de uma categoria.</p>
          <BottleneckCounts heading="Clientes" counts={data.bottlenecks.customers} />
          {data.bottlenecks.pilot && <BottleneckCounts heading="Número de teste" counts={data.bottlenecks.pilot} />}
          <small>Considera apenas sinais registrados no ProAR. Pergunta repetida é a mesma pergunta feita novamente pelo assistente; falhas de agenda e transferências não registradas não entram na contagem.</small>
        </section>}
        {!hasItems && data.complete && <p role="status">Nenhuma pendência acionável encontrada na janela do dia.</p>}
        {sections.map(({ heading, total, items, href, link }) => <section key={heading}>
          <h2>{heading}</h2>
          {total > 0 ? <ul>{items.map(item => <li key={item.reference}>{item.kind === "quote" || item.kind === "visit" ? <Link href={`/?tab=${item.kind === "quote" ? "orcamento" : "os"}&registro=${encodeURIComponent(item.reference)}`}><strong>{item.title}</strong></Link> : <strong>{item.title}</strong>} • {item.detail}{item.urgent ? " • prioridade" : ""}</li>)}</ul> : <p>{data.complete ? "Nenhuma encontrada." : "Nenhuma encontrada nos dados conferidos."}</p>}
          {total > items.length && <p>Mostrando {items.length} de {total} pendências nesta seção.</p>}
          <Link href={href}>{link}</Link>
        </section>)}
      </div>}
    </div>
  </main>;
}
