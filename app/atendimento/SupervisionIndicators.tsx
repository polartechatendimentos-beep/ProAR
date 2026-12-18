import {chatTraffic, trafficIndicators} from "../../lib/chatdesk-traffic";
import { useMemo } from "react";
import { complaintReturnCounts, type ChatConversation } from "../../lib/chatdesk-local";
import { supervisionIndicators } from "../../lib/chatdesk-supervision";

export function SupervisionIndicators({items, now, open}: {
  items:ChatConversation[]; now:number; open:(phone:string)=>void;
}) {
  const result = useMemo(() => supervisionIndicators(items, now), [items, now]);
  const returns = useMemo(() => items.map(chat => ({chat, counts:chat.queueActivity?.complaintReturns ?? complaintReturnCounts(chat.messages)}))
    .filter(({counts}) => counts.pending + counts.late + counts.onTime > 0), [items]);
  const traffic = useMemo(() => trafficIndicators(items.flatMap(chat => chat.queueActivity
    ? (chat.queueActivity.traffic ? [chat.queueActivity.traffic] : []) : [chatTraffic(chat.messages)])), [items]);
  return <>
    <details><summary>Espera por resposta e horários de pico</summary>
      <p>{traffic.meanMinutes === null ? "Nenhuma espera com resposta registrada." : `Espera média de ${traffic.meanMinutes} min em ${traffic.answered} sequências respondidas pela equipe.`}</p>
      <p>Horários de maior volume de mensagens recebidas no histórico carregado, no fuso de São Paulo.</p>
      {traffic.peaks.some(row => row.count) ? <ul>{traffic.peaks.map((row, day) => row.count > 0 && <li key={day}>
        {["Segunda","Terça","Quarta","Quinta","Sexta","Sábado","Domingo"][day]} · {row.hours.map(h => h + "h").join(", ")} · {row.count} por faixa
      </li>)}</ul> : <p>Nenhuma mensagem recebida para apurar os picos.</p>}
    </details>
    <details><summary>Amostra diária para revisão de qualidade · {result.reviewSample.length}</summary>
      <p>Até cinco conversas da fila carregada com resposta da equipe após a última mensagem recebida.</p>
      {result.reviewSample.length ? <ul>{result.reviewSample.map(chat => <li key={chat.phone}>
        <button type="button" onClick={() => open(chat.phone)}>{chat.name || chat.phone}</button> · {chat.sector}
      </li>)}</ul> : <p>Nenhuma conversa elegível para revisão.</p>}
    </details>
    <details><summary>Fechamento do dia · {result.decisions.length} conversas com decisão pendente</summary>
      <p>Pendências atuais da fila carregada. Inclui compromissos até o fim do dia em São Paulo.</p>
      {result.decisions.length ? <ul>{result.decisions.map(({chat, reasons}) => <li key={chat.phone}>
        <button type="button" onClick={() => open(chat.phone)}>{chat.name || chat.phone}</button>
        <span> · {reasons.join(" · ")}</span>
      </li>)}</ul> : <p>Nenhuma decisão pendente pelos critérios do fechamento.</p>}
    </details>
    <details><summary>Maior espera atual · 10% da fila sem resposta</summary>
      {result.meanMinutes === null ? <p>Nenhuma conversa aguarda resposta.</p> : <>
        <p>Média de {result.meanMinutes} min nas {result.longest.length} conversas com maior espera, entre {result.waitingCount} aguardando resposta.</p>
        <ul>{result.longest.map(({chat,elapsedMinutes})=><li key={chat.phone}><button type="button" onClick={()=>open(chat.phone)}>{chat.name || chat.phone} · {elapsedMinutes} min</button></li>)}</ul>
      </>}
    </details>
    <details><summary>Conversas com transferência registrada · {result.transferred.length}</summary>
      {result.transferred.length ? <ul>{result.transferred.map(chat=><li key={chat.phone}><button type="button" onClick={()=>open(chat.phone)}>{chat.name || chat.phone} · {chat.sector}</button></li>)}</ul>
        : <p>Nenhuma transferência nas conversas carregadas.</p>}
    </details>
    <details><summary>Retornos de reclamações registrados no prazo · {returns.reduce((sum, row) => sum + row.counts.onTime, 0)}</summary>
      {returns.length ? <ul>{returns.map(({chat,counts}) => <li key={chat.phone}><button type="button" onClick={() => open(chat.phone)}>{chat.name || chat.phone}</button> · {counts.onTime} no prazo · {counts.late} após o prazo · {counts.pending} em aberto</li>)}</ul> : <p>Nenhum retorno prometido nas conversas carregadas.</p>}
    </details>
  </>;
}
