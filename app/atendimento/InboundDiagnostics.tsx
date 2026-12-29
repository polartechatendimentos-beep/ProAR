"use client";
import {useEffect,useRef,useState} from "react";
type Check={connection:string;webhook:string;lastInboundAt:string|null;sampleSize:number;partial:boolean;checkedAt:string};
const labels:Record<string,string>={connected:"Conectado",disconnected:"Desconectado",configured:"Configurado",not_configured:"Não configurado",unknown:"Não confirmado"};
export function InboundDiagnostics({companyId}:{companyId:string}){
 const [data,setData]=useState<Check|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 async function check(){
  if(busy)return;
  const abort=new AbortController();active.current=abort;setBusy(true);setError("");setData(null);
  try{const r=await fetch("/api/atendimento/recebimento",{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:abort.signal});const body=await r.json();if(!r.ok)throw Error(body.error||"Diagnóstico indisponível.");if(!abort.signal.aborted)setData(body);}
  catch(e){if(!abort.signal.aborted)setError(e instanceof Error?e.message:"Falha na consulta.");}
  finally{if(!abort.signal.aborted)setBusy(false);}
 }
 return <section aria-label="Diagnóstico de recebimento"><h3>Diagnóstico do WhatsApp</h3><button type="button" disabled={busy} onClick={()=>void check()}>{busy?"Verificando…":"Verificar conexão e recebimento"}</button>
 {data&&<div role="status"><p>Conexão: <strong>{labels[data.connection]||"Não confirmado"}</strong></p><p>Recebimento de mensagens: <strong>{labels[data.webhook]||"Não confirmado"}</strong></p><p>Última entrada encontrada: <strong>{data.lastInboundAt?new Date(data.lastInboundAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Não encontrada na amostra"}</strong></p><small>{data.sampleSize} conversas verificadas{data.partial?" (amostra parcial)":""}. Configuração correta não comprova entrega de novas mensagens. Envie um teste de outro número e consulte novamente.</small>{data.connection==="disconnected"&&<p>Reconecte o WhatsApp pelo QR Code.</p>}{data.webhook==="not_configured"&&<p>Use Ativar recebimento de mensagens e confira novamente.</p>}</div>}{error&&<p role="alert">{error}</p>}</section>;
}
