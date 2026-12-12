"use client";
import {useEffect, useRef, useState} from "react";
import {ReceivedAttachment} from "./ReceivedAttachment";
import {mergeGroupMessages, matchesGroupMessage} from "../../lib/chatdesk-text-search";
type Group={id:string;name:string};
type Message={id:string;at:number;author:string;text:string;mediaKind?:string;mediaFileName?:string};
export function GroupInbox({companyId}:{companyId:string}) {
  const [groups,setGroups]=useState<Group[]>([]), [selected,select]=useState("");
  const [messages,setMessages]=useState<Message[]>([]), [busy,setBusy]=useState(false),[status,setStatus]=useState("");
  const request = useRef<AbortController | null>(null);
  const [query,setQuery] = useState("");
  const [media,setMedia] = useState("");
  const [nextPage,setNextPage] = useState<number | null>(null);
  const filtered = messages.filter(message => matchesGroupMessage(message, query, media));
  useEffect(() => () => request.current?.abort(), []);
  async function load(id:string, page=1) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    if (id !== selected) {
      setQuery("");setMedia("");setMessages([]);setNextPage(null);
    }
    select(id);
    setBusy(true);setStatus("");
    try {
      const response=await fetch("/api/atendimento/grupos"+(id?"?id="+encodeURIComponent(id)+"&page="+page:""),{signal:controller.signal,cache:"no-store",headers:{"X-Proar-Company-ID":companyId}});
      const data=await response.json();
      if (controller.signal.aborted) return;
      if ([401,403,409].includes(response.status)) {
        setGroups([]);select("");setMessages([]);setNextPage(null);setQuery("");setMedia("");
        setStatus(data.error || "A consulta de grupos está indisponível.");
        return;
      }
      if (!response.ok) throw Error(data.error);
      if (id) {
        setMessages(current => mergeGroupMessages(page === 1 ? [] : current, data.messages as Message[]));
        setNextPage(data.nextPage ?? null);
        if (page === 1 && !data.messages.length && !data.nextPage) setStatus("Nenhuma mensagem disponível.");
      }
      else {setGroups(data.groups);if (!data.groups.length)setStatus("Nenhum grupo disponível.");}
    } catch {if (!controller.signal.aborted) setStatus("Não foi possível carregar. Confira a conexão do WhatsApp.");}
    finally {if (!controller.signal.aborted) setBusy(false);}
  }
  return <section><h2>Grupos de atendimento</h2><button disabled={busy} onClick={()=>void load("")}>Consultar grupos</button>
    {!!groups.length&&<label>Grupo do WhatsApp<select value={selected} onChange={e=>void load(e.target.value)}><option value="">Selecione o grupo</option>{groups.map(g=><option value={g.id} key={g.id}>{g.name}</option>)}</select></label>}
    {selected&&<button disabled={busy} onClick={()=>void load(selected)}>Atualizar mensagens</button>}
    {selected && messages.length > 0 && <div>
      <label>Buscar no histórico carregado<input type="search" value={query} placeholder="Mensagem, participante ou arquivo" onChange={event=>setQuery(event.target.value)}/></label>
      <label>Tipo de anexo<select value={media} onChange={event=>setMedia(event.target.value)}>
        <option value="">Todos</option><option value="foto">Foto</option><option value="áudio">Áudio</option><option value="vídeo">Vídeo</option><option value="documento">Documento</option>
      </select></label>
      {(query || media) && <button onClick={()=>{setQuery("");setMedia("");}}>Limpar filtros</button>}
    </div>}
    {selected && nextPage && <button disabled={busy} onClick={()=>void load(selected,nextPage)}>Carregar mensagens anteriores</button>}
    <p role="status">{busy?"Carregando…":status || (messages.length ? filtered.length+" de "+messages.length+" mensagens carregadas" : "")}</p>{filtered.map(m=><article key={selected+"-"+m.id}><strong>{m.author}</strong> · <small>{new Date(m.at*1000).toLocaleString("pt-BR")}</small>{m.mediaKind && <p><b>Anexo · {m.mediaKind}</b>{m.mediaFileName && <> · {m.mediaFileName}</>}</p>}{m.text && <p>{m.text}</p>}{m.mediaKind && <ReceivedAttachment key={JSON.stringify([companyId,selected,m.id])} companyId={companyId} group={selected} id={m.id} kind={m.mediaKind}/>}</article>)}</section>;
}