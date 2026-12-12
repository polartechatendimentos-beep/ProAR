"use client";
import {useState} from "react";
import {ReceivedAttachment} from "./ReceivedAttachment";
type Group={id:string;name:string};
type Message={id:string;at:number;author:string;text:string;mediaKind?:string;mediaFileName?:string};
export function GroupInbox({companyId}:{companyId:string}) {
  const [groups,setGroups]=useState<Group[]>([]), [selected,select]=useState("");
  const [messages,setMessages]=useState<Message[]>([]), [busy,setBusy]=useState(false),[status,setStatus]=useState("");
  async function load(id:string) {
    select(id);setMessages([]);setBusy(true);setStatus("");
    try {
      const response=await fetch("/api/atendimento/grupos"+(id?"?id="+encodeURIComponent(id):""),{cache:"no-store",headers:{"X-Proar-Company-ID":companyId}});
      const data=await response.json();
      if (!response.ok) throw Error(data.error);
      if (id) {setMessages(data.messages);if (!data.messages.length)setStatus("Nenhuma mensagem disponível.");}
      else {setGroups(data.groups);if (!data.groups.length)setStatus("Nenhum grupo disponível.");}
    } catch {setStatus("Não foi possível carregar. Confira a conexão do WhatsApp.");}
    finally {setBusy(false);}
  }
  return <section><h2>Grupos de atendimento</h2><button disabled={busy} onClick={()=>void load("")}>Consultar grupos</button>
    {!!groups.length&&<label>Grupo do WhatsApp<select disabled={busy} value={selected} onChange={e=>void load(e.target.value)}><option value="">Selecione o grupo</option>{groups.map(g=><option value={g.id} key={g.id}>{g.name}</option>)}</select></label>}
    {selected&&<button disabled={busy} onClick={()=>void load(selected)}>Atualizar mensagens</button>}
    <p role="status">{busy?"Carregando…":status}</p>{messages.map(m=><article key={m.id}><strong>{m.author}</strong> · <small>{new Date(m.at*1000).toLocaleString("pt-BR")}</small>{m.mediaKind && <p><b>Anexo · {m.mediaKind}</b>{m.mediaFileName && <> · {m.mediaFileName}</>}</p>}{m.text && <p>{m.text}</p>}{m.mediaKind && <ReceivedAttachment companyId={companyId} group={selected} id={m.id} kind={m.mediaKind}/>}</article>)}</section>;
}