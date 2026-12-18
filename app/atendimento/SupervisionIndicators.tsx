import { useMemo } from "react";
import type { ChatConversation } from "../../lib/chatdesk-local";
import { supervisionIndicators } from "../../lib/chatdesk-supervision";

export function SupervisionIndicators({items, now, open}: {
  items:ChatConversation[]; now:number; open:(phone:string)=>void;
}) {
  const result = useMemo(() => supervisionIndicators(items, now), [items, now]);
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
  </>;
}
