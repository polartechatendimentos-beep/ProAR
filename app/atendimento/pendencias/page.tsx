"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {Bell,MessageCircle,CalendarDays,FileText} from "lucide-react";
import {ProarModuleTitle} from "@/components/ProarModuleTitle";
import type { ConversationBottlenecks, DailyActionableDigest } from "../../../lib/daily-actionable-digest";
import styles from "../workspace.module.css";
import compact from "../ia-admin-compact.module.css";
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
  const [data, setData] = useState<(DailyActionableDigest & {queue?:ChatdeskQueueSnapshot|null;queueScope?:{label:string;accountNumber:string;channel:string}|null;recentConfirmed?:boolean;returnSummary?:{pending:number;overdue:number;technicalPending:number;technicalClaimed:number}|null}) | null>(null);
  const [error, setError] = useState("");
  const [filter,setFilter]=useState<"all"|"urgent">("all");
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
  const urgentCount=sections.reduce((count,section)=>count+section.items.filter(item=>item.urgent===true).length,0);
  const totalCount=sections.reduce((count,section)=>count+section.total,0);
  return <main data-proar-appearance={darkMode?"dark":"light"} className={`proar-ui-surface proar-ui-attendance ${styles.workspace} ${darkMode ? styles.workspaceDark : ""}`}>
    <div className={styles.content}>
      <header className={`${styles.header} ${compact.pendingHeader}`}>
        <div><Link href="/atendimento">Voltar ao Atendimento</Link><ProarModuleTitle moduleName="Central de pendências" icon={Bell}>Pendências do dia</ProarModuleTitle><p>Conferência da empresa para fechar o expediente. Nenhuma mensagem é enviada por esta tela.</p></div>
        <button className={styles.refresh} disabled={!data && !error} onClick={() => { setData(null); setError(""); setRefresh(current => current + 1); }}>Atualizar pendências</button>
      </header>
      {error && <section className={styles.panel} role="alert"><p>{error}</p></section>}
      {!data && !error && <section className={styles.panel} role="status"><p>Conferindo mensagens, orçamentos e agenda…</p></section>}
      {data && <div className={`${styles.panel} ${compact.pendingPanel}`}>
        <p>Dados de {dayLabel(data.today)}, consultados às {timeLabel(data.generatedAt)} (Brasília).</p>
        <section className={`${styles.digestQueueStatus} ${compact.compactPanel}`} aria-label="Fila do WhatsApp — todas as datas">
          <h2>Fila do WhatsApp (todas as datas)</h2>
          {data.queueScope&&<p><strong>{data.queueScope.label}</strong> · {formatWhatsAppNumber(data.queueScope.accountNumber)} · número principal selecionado</p>}
          {data.queue ? <><div className={compact.inlineStats}><span><b>{data.queue.waiting}</b> aguardando resposta humana</span><span><b>{data.queue.unassigned}</b> sem responsável</span><span><b>{data.queue.total}</b> conversas consultadas</span></div><p>{data.queue.complete?"Contagem dos registros autorizados no número principal selecionado.":"Contagem parcial da fila carregada. Há mais conversas a consultar."}</p></>:<p role="status">Não foi possível confirmar os números ou a fila. Abra o Atendimento para conferir.</p>}
          <Link href="/atendimento?canal=whatsapp&fila=aguardando">Abrir fila de espera</Link>{data.returnSummary&&<details className={compact.panelDetails} aria-label="Retornos e encaminhamentos internos"><summary>Retornos e encaminhamentos internos</summary><div className={compact.inlineStats}><span><b>{data.returnSummary.pending}</b> tarefas pendentes</span><span><b>{data.returnSummary.overdue}</b> prazos vencidos</span><span><b>{data.returnSummary.technicalPending}</b> encaminhamentos a conferir</span><span><b>{data.returnSummary.technicalClaimed}</b> técnicos assumiram</span></div><small>Indicadores do número identificado acima, somente registros carregados. Tarefas vencidas não são mensagens enviadas; confira na Central antes de agir.</small></details>}
          <p>As pendências abaixo consideram a janela do dia de hoje, não as conversas antigas.</p>
        </section>
        {!data.recentConfirmed&&<p role="alert">Não foi possível confirmar a consulta das conversas do dia. Orçamentos e visitas continuam disponíveis.</p>}
        {data.recentConfirmed&&!data.complete && <p role="alert">Consulta parcial: o limite de conversas da busca foi atingido. Confira a fila antes de concluir que não há pendências.</p>}
        {data.recentConfirmed&&data.bottlenecks && <details aria-label="Gargalos do WhatsApp" className={compact.panelDetails}>
          <summary>Gargalos do WhatsApp</summary>
          <p>Contagem por conversa na janela de hoje. Uma conversa pode aparecer em mais de uma categoria.</p>
          <BottleneckCounts heading="Clientes" counts={data.bottlenecks.customers} />
          {data.bottlenecks.pilot && <BottleneckCounts heading="Número de teste" counts={data.bottlenecks.pilot} />}
          <small>Considera apenas sinais registrados no ProAR. Pergunta repetida é a mesma pergunta feita novamente pelo assistente; falhas de agenda e transferências não registradas não entram na contagem.</small>
        </details>}
        {!hasItems && data.complete && <p role="status">Nenhuma pendência acionável encontrada na janela do dia.</p>}
        <div className={`${compact.pendingFilter} ${compact.inlineStats}`} aria-label="Filtrar pendências do dia">
          <button type="button" aria-pressed={filter==="all"} onClick={()=>setFilter("all")}>Todas <b>{totalCount}</b></button>
          <button type="button" aria-pressed={filter==="urgent"} onClick={()=>setFilter("urgent")}>Urgentes na lista <b>{urgentCount}</b></button>
        </div>
        {filter==="urgent"&&urgentCount===0&&<p role="status">Nenhuma urgência nos registros exibidos. Confira a fila se a consulta estiver parcial.</p>}
        {sections.map(({ heading, total, items, href, link }) => {const visible=filter==="urgent"?items.filter(item=>item.urgent===true):items;return <section key={heading} className={compact.pendingSection}>
          <h2>{heading} <span className={compact.statePill} data-tone={visible.some(item=>item.urgent)?"error":"warning"}>{filter==="urgent"?visible.length:total}</span></h2>
          {visible.length>0?<ul className={compact.recordList} data-compact-pending-list="">{visible.map(item=>{const Icon=item.kind==="quote"?FileText:item.kind==="visit"?CalendarDays:MessageCircle;const directHref=item.kind==="quote"||item.kind==="visit"?`/?tab=${item.kind==="quote"?"orcamento":"os"}&registro=${encodeURIComponent(item.reference)}`:href;return <li key={item.reference}><span className={compact.recordAvatar} aria-hidden="true" data-tone={item.urgent?"error":item.kind==="visit"?"warning":"purple"}><Icon size={16}/></span><div><strong>{item.title.toLocaleUpperCase("pt-BR")}</strong><small className={compact.recordMeta}>{item.detail}</small>{item.urgent&&<span><span className={compact.statePill} data-tone="error">Prioridade</span></span>}</div><Link className={compact.recordLink} href={directHref} aria-label={`Abrir ${item.kind==="conversation"?"atendimentos":item.kind==="quote"?"orçamento":"ordem de serviço"} de ${item.title}`}>Abrir</Link></li>;})}</ul>:<p>{filter==="urgent"?"Nenhuma urgência na lista desta seção.":total===0?(data.complete?"Nenhuma encontrada.":"Nenhuma encontrada nos dados conferidos."):"Nenhum registro detalhado disponível."}</p>}
          {total>items.length&&<small className={compact.pendingCounts}>Mostrando {items.length} de {total} pendências nesta seção; filtre após abrir o módulo para conferir o restante.</small>}
          <Link className={compact.recordLink} href={href}>{link}</Link>
        </section>;})}
      </div>}
    </div>
  </main>;
}
