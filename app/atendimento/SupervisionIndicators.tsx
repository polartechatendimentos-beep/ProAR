import { useMemo } from "react";
import { complaintReturnCounts, type ChatConversation } from "../../lib/chatdesk-local";
import { supervisionIndicators } from "../../lib/chatdesk-supervision";

export function SupervisionIndicators({items, now, open}: {
  items:ChatConversation[]; now:number; open:(phone:string)=>void;
}) {
  const result = useMemo(() => supervisionIndicators(items, now), [items, now]);
  const returns = useMemo(() => items.map(chat => ({chat, counts:chat.queueActivity?.complaintReturns ?? complaintReturnCounts(chat.messages)}))
    .filter(({counts}) => counts.pending + counts.late + counts.onTime > 0), [items]);
  return <>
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
