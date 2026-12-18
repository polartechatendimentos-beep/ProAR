'use client';
import {useEffect,useState} from "react";
import {offlineDeadlineText,offlineReadiness,type OfflineShellStatus} from "@/lib/offline-readiness";
type Group={label:string;count:number|null};
export function OfflineReadinessPanel({shell,deadline,hasCopy,preparedAt,online,groups,mobile=false,busy=false,quietWhenReady=false,onPrepare,onQueue}:{shell:OfflineShellStatus;deadline:number|null;hasCopy:boolean;preparedAt?:number;online:boolean;groups:Group[];mobile?:boolean;busy?:boolean;quietWhenReady?:boolean;onPrepare:()=>void;onQueue?:()=>void}){
 const [now,setNow]=useState(0);
 useEffect(()=>{const tick=()=>setNow(Date.now());tick();const timer=setInterval(tick,15000);return()=>clearInterval(timer);},[]);
 const status=now?offlineReadiness(busy?"checking":shell,deadline,hasCopy,now):"preparando";
 // No painel inicial, a barra só aparece quando há algo a fazer: sem internet, cópia incompleta ou trabalho pendente.
 // Enquanto a conferência inicial não termina, também fica oculta, para não piscar na tela.
 if(quietWhenReady&&online&&!groups.some(g=>(g.count??0)>0)&&(shell==="unknown"||!now||status==="preparado"))return null;
 return <details aria-label="Continuidade sem internet" className="panel" open={!online||undefined} style={{padding:"10px 12px",marginBlock:8}}>
  <summary><strong>Continuidade sem internet</strong> • {status}</summary>
  <div aria-live="polite" role="status">
   <p>{status==="preparado"?"Pronto para reabrir neste aparelho.":status==="expirado"?"A autorização offline expirou. Conecte-se para renovar.":status==="preparando"?"Conferindo a preparação deste aparelho…":"Prepare a tela e uma cópia autorizada antes de ficar sem conexão."}</p>
   {deadline!==null&&status!=="expirado"&&<p>Autorização até <strong>{offlineDeadlineText(deadline)}</strong> (Brasília).</p>}
   {!!preparedAt&&<p>Última cópia autorizada: {offlineDeadlineText(preparedAt)}.</p>}
  </div>
  <ul aria-label="Trabalho neste aparelho">{groups.map(g=><li key={g.label}>{g.label}: <strong>{g.count===null?"não conferido":g.count}</strong></li>)}</ul>
  <button type="button" className="outline-btn" disabled={!online||busy} onClick={onPrepare}>{busy?"Preparando…":mobile?"Atualizar e preparar offline":"Preparar este aparelho"}</button>
  {onQueue&&<button type="button" className="outline-btn" onClick={onQueue}>Conferir pendências</button>}
  <p>Uma cópia local não confirma pagamentos, envio pelo WhatsApp, emissão fiscal nem reserva na agenda.</p>
 </details>;
}
