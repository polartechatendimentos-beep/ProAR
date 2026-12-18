import {trafficRows, trafficIndicators, trafficContributors} from "../../lib/chatdesk-traffic";
import { useMemo, useState } from "react";
import { complaintReturnCounts, type ChatConversation } from "../../lib/chatdesk-local";
import { supervisionIndicators } from "../../lib/chatdesk-supervision";

export function SupervisionIndicators({items, now, open}: {
  items:ChatConversation[]; now:number; open:(phone:string)=>void;
}) {
  const result = useMemo(() => supervisionIndicators(items, now), [items, now]);
  const returns = useMemo(() => items.map(chat => ({chat, counts:chat.queueActivity?.complaintReturns ?? complaintReturnCounts(chat.messages)}))
    .filter(({counts}) => counts.pending + counts.late + counts.onTime > 0), [items]);
  const rows = useMemo(() => trafficRows(items), [items]);
  const traffic = useMemo(() => trafficIndicators(rows.map(row => row.summary)), [rows]);
  const [slot,setSlot] = useState<number | "wait" | null>(null);
  const [limit,setLimit] = useState(20);
  const select = (value:number | "wait") => { setSlot(value); setLimit(20); };
  const contributors = useMemo(() => slot === null ? [] : trafficContributors(rows,slot), [rows,slot]);
  const weekdays = ["Segunda","Terça","Quarta","Quinta","Sexta","Sábado","Domingo"];
  return <>
    <details><summary>Espera por resposta e horários de pico</summary>
      <p>{traffic.meanMinutes === null ? "Nenhuma espera com resposta registrada." : `Espera média de ${traffic.meanMinutes} min em ${traffic.answered} sequências respondidas pela equipe.`}</p>
      {traffic.answered > 0 && <button type="button" onClick={() => select("wait")}>Ver conversas da espera média</button>}
      <p>Horários de maior volume de mensagens recebidas no histórico carregado, no fuso de São Paulo.</p>
      {traffic.peaks.some(row => row.count) ? <ul>{traffic.peaks.map((row, day) => row.count > 0 && <li key={day}>
        {weekdays[day]} · {row.hours.map(hour => <button key={hour} type="button" aria-label={`Ver conversas de ${weekdays[day]} às ${hour}h`} onClick={() => select(day*24+hour)}>{hour}h</button>)} · {row.count} por faixa
      </li>)}</ul> : <p>Nenhuma mensagem recebida para apurar os picos.</p>}
      {slot !== null && <section aria-label="Conversas que compõem o indicador">
        <h4>{slot === "wait" ? "Espera média" : weekdays[Math.floor(slot/24)] + " às " + slot%24 + "h"} · {contributors.length} conversas</h4>
        <ul>{contributors.slice(0,limit).map(({chat,count}) => <li key={chat.phone}><button type="button" onClick={() => open(chat.phone)}>{chat.name || chat.phone}</button> · {count} {slot === "wait" ? "sequências respondidas" : "mensagens recebidas"}</li>)}</ul>
        {contributors.length > limit && <button type="button" onClick={() => setLimit(value => value+20)}>Mostrar mais conversas</button>}
        <button type="button" onClick={() => setSlot(null)}>Fechar detalhamento</button>
      </section>}
    </details>
    <details><summary>Reaberturas por assunto</summary>
      {result.reopenings.length ? <>
        <p>Percentual de encerramentos seguidos de reabertura, agrupados pelo serviço informado ao encerrar.</p>
        {result.reopenings.map(group => <details key={group.subject}><summary>{group.subject} · {Math.round(100*group.reopened/group.closed)}% ({group.reopened} de {group.closed})</summary>
          <ul>{group.chats.map(chat => <li key={chat.phone}><button type="button" onClick={() => open(chat.phone)}>{chat.name || chat.phone}</button></li>)}</ul>
        </details>)}
      </> : <p>A fila carregada ainda não tem encerramentos com assunto registrado pelo indicador.</p>}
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
