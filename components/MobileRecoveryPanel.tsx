"use client";
import {MobileCloudDrafts} from "./MobileCloudDrafts";
import {useCallback,useEffect,useRef,useState} from "react";
import {clearOrderDraft,listOrderDrafts,saveOrderDraft,type OrderDraft} from "@/lib/mobile-order-drafts";
import {fieldQueueSummary} from "@/lib/field-offline-queue";
import {OfflineReadinessPanel} from "./OfflineReadinessPanel";
import {checkMobileShell,prepareMobileShell} from "@/lib/mobile-shell";
import {loadDayPackage,loadOfflineSnapshot,saveDayHistories,saveDayPackage} from "@/lib/mobile-day-cache";
import {createDayPackage,rememberOfflineLease,clearOfflineLease,readOfflineSnapshotLease,draftRecoveryState,type MobileDayData,type CachedHistory,type MobileDayPackage,type MobileOfflineSnapshot} from "@/lib/mobile-day-policy";
import {orderSubmissionConfirmed,orderSubmissionFailure} from "@/lib/mobile-order-submission";
import {mobileOsQueueDisplay} from "@/lib/os-sync-display";
import {fieldDateTime} from "@/lib/mobile-field-presentation";
import {isOpenMobileOrder} from "@/lib/mobile-field";
import styles from "./ProARFieldMobile.module.css";

type QueueRow=Awaited<ReturnType<typeof fieldQueueSummary>>[number];
export function MobileRecoveryPanel({scope,orderIds,readAt,onResume,onCentral,onSessionExpired,onRefreshOnline,data}:{data?:MobileDayData;scope:string;orderIds:string[];readAt:string;onResume:(draft:OrderDraft)=>void;onCentral:()=>void;onSessionExpired:()=>void;onRefreshOnline:()=>Promise<void>}){
  const [drafts,setDrafts]=useState<OrderDraft[]>([]),[queue,setQueue]=useState<QueueRow[]>([]),[pack,setPack]=useState<MobileDayPackage|null>(null),[snapshot,setSnapshot]=useState<MobileOfflineSnapshot|null>(null),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  const [selectedIds,setSelectedIds]=useState<string[]>([]);
  const [readyShell,setReadyShell]=useState<boolean|null>(null),[localChecked,setLocalChecked]=useState({drafts:false,queue:false});
  const [snapshotAccess,setSnapshotAccess]=useState<number|null>(null);
  const abort=useRef<AbortController|null>(null);
  const refresh=useCallback(async()=>{try{const [d,q,p,o,s]=await Promise.allSettled([listOrderDrafts(scope),fieldQueueSummary(scope),loadDayPackage(scope),loadOfflineSnapshot(scope),checkMobileShell()]);const lease=readOfflineSnapshotLease(localStorage);const copy=o.status==="fulfilled"?o.value:null;setSnapshotAccess(lease&&copy&&lease.scope===scope&&copy.preparedAt===lease.preparedAt&&copy.validUntil===lease.validUntil?lease.validUntil:null);setReadyShell(s.status==="fulfilled"&&s.value);setLocalChecked({drafts:d.status==="fulfilled",queue:q.status==="fulfilled"});if(d.status==="fulfilled")setDrafts(d.value.sort((a,b)=>b.savedAt-a.savedAt));if(q.status==="fulfilled")setQueue(q.value);if(p.status==="fulfilled")setPack(p.value);if(o.status==="fulfilled")setSnapshot(o.value);if([d,q,p,o].some(r=>r.status==="rejected"))setNotice("Parte do armazenamento local não respondeu. Os registros que puderam ser lidos continuam disponíveis. Não apague os dados do navegador.");}catch{setNotice("Não foi possível consultar o armazenamento local. Não apague os dados do navegador.");}},[scope]);
  useEffect(()=>{void refresh();const timer=setInterval(()=>void refresh(),15000);return()=>{clearInterval(timer);abort.current?.abort();};},[refresh,readAt]);
  async function refreshOfflineCopy(){
    if(busy)return;if(!navigator.onLine||data?.connected!==true){setNotice("Conecte ao ProAR antes de atualizar a cópia offline.");return;}
    setBusy(true);setNotice("Atualizando as O.S. autorizadas para uso offline…");
    const previous=snapshot?.preparedAt||0;
    try{
      const shell=await prepareMobileShell();
      await onRefreshOnline();
      const updated=await loadOfflineSnapshot(scope);
      if(!updated||updated.preparedAt<=previous)throw new Error("A cópia offline não foi atualizada. Confirme a conexão e tente novamente.");
      setSnapshot(updated);setReadyShell(shell);await refresh();
      setNotice(`${updated.data.orders.length} O.S. autorizadas atualizadas em ${fieldDateTime(updated.preparedAt)}. Disponíveis até ${fieldDateTime(updated.validUntil)}.`);
    }catch(error){setNotice(error instanceof Error?error.message:"Não foi possível atualizar a cópia offline.");}
    finally{setBusy(false);}
  }
  async function retryPending(draft:OrderDraft,confirmationOnly=false){
    const pending=draft.pendingSubmission,id=pending?.command.orderId;
    if(!pending||!id||busy||pending.blocked||(!pending.sentAt&&["start","finish"].includes(pending.command.action)))return;
    if(!navigator.onLine||data?.connected!==true){setNotice("Conecte e atualize os dados antes de reenviar esta O.S.");return;}
    if(confirmationOnly&&!pending.sentAt)return;
    if(!orderIds.includes(id)&&!confirmationOnly){setNotice("Esta O.S. não está mais autorizada para o usuário atual. O rascunho foi preservado.");return;}
    setBusy(true);setNotice(confirmationOnly?`Consultando confirmação de ${id}, sem executar uma operação…`:`Reenviando a operação original de ${id}…`);
    let status:number|undefined;
    let sent=pending;
    try{
      if(!pending.sentAt){
        const sentAt=Date.now(),candidate={...pending,sentAt};
        await saveOrderDraft(scope,id,{...draft,pendingSubmission:candidate,savedAt:sentAt});
        sent=candidate;
      }
      const response=await fetch("/api/mobile/orders",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json",...(confirmationOnly?{"x-proar-confirmation-only":"1"}:{})},body:JSON.stringify(pending.command),signal:AbortSignal.timeout(45000)});
      status=response.status;const body=await response.json().catch(()=>({}));
      if(status===401||status===403){onSessionExpired();throw new Error(body.error||"A sessão ou a permissão precisa ser atualizada.");}
      if(!response.ok){
        if(confirmationOnly){setNotice(String(body?.error||"Confirmação não localizada. O registro local permanece preservado."));return;}
        const conflict=body?.conflict;
        const message=conflict? `${body.error||"A O.S. mudou no servidor."} Versão local: ${conflict.expectedVersion}; versão atual: ${conflict.currentVersion}. Revise antes de reenviar.` : String(body?.error||"Envio não confirmado.");
        await saveOrderDraft(scope,id,{...draft,pendingSubmission:orderSubmissionFailure(sent,message,status),savedAt:Date.now()});
        setNotice(message);await refresh();return;
      }
      if(!orderSubmissionConfirmed(pending,body))throw new Error("O servidor não confirmou completamente esta operação. O identificador original foi mantido.");
      const cleared=await clearOrderDraft(scope,id).then(()=>true,()=>false);
      await Promise.allSettled([Promise.resolve().then(onRefreshOnline),refresh()]);
      setNotice(`O.S. ${id}: envio confirmado pelo servidor.${cleared?"":" Não foi possível limpar a cópia neste aparelho."}`);
    }catch(error){
      const message=error instanceof Error?error.message:"Não foi possível confirmar o envio.";
      if(confirmationOnly||status===401||status===403){setNotice(message);return;}
      await saveOrderDraft(scope,id,{...draft,pendingSubmission:orderSubmissionFailure(sent,message,status),savedAt:Date.now()}).catch(()=>{});
      setNotice(message);await refresh();
    }finally{setBusy(false);}
  }
  async function prepareHistories(){
    if(busy)return;if(!navigator.onLine||data?.connected!==true){setNotice("Conecte ao ProAR antes de preparar os históricos do dia.");return;}
    setBusy(true);const controller=new AbortController();abort.current=controller;
    try{
      const current=await loadDayPackage(scope);if(!current)throw new Error("Atualize os atendimentos para preparar um pacote com sessão válida.");
      setNotice("Preparando os arquivos da interface para recarregar sem internet…");
      const shellReady=await prepareMobileShell();
      if(controller.signal.aborted)throw new Error("Preparo interrompido.");
      const selected=current.data.orders.slice(0,20),histories:Record<string,CachedHistory[]>={};let failed=0,completed=0;
      for(let i=0;i<selected.length;i+=2){await Promise.all(selected.slice(i,i+2).map(async order=>{
        try{const response=await fetch(`/api/mobile/orders?orderId=${encodeURIComponent(order.id)}&view=customer-history`,{cache:"no-store",credentials:"same-origin",signal:controller.signal});
          if(response.status===401||response.status===403){try{clearOfflineLease(sessionStorage);}catch{}controller.abort();onSessionExpired();throw new Error("Sessão ou permissão precisa ser atualizada.");}
          if(!response.ok)throw new Error();const body=await response.json();if(!Array.isArray(body.history))throw new Error();
          histories[order.id]=body.history.slice(0,30).map((r:Record<string,unknown>)=>({id:String(r.id??"").slice(0,150),date:String(r.date??"").slice(0,80),service:String(r.service??"").slice(0,1000),diagnosis:String(r.diagnosis??"").slice(0,4000),report:String(r.report??"").slice(0,8000),unit:String(r.unit??"").slice(0,250)}));
        }catch{failed++;}finally{completed++;if(!controller.signal.aborted)setNotice(`Preparando históricos: ${completed}/${selected.length}…`);}
      }));if(controller.signal.aborted)throw new Error("Preparo interrompido. Atualize a sessão antes de continuar.");}
      if(!await saveDayHistories(scope,current.preparedAt,histories))throw new Error("A lista foi atualizada durante o preparo. Tente novamente para usar a versão atual.");
      setNotice(`${shellReady?"Interface offline confirmada.":"Interface offline não confirmada; reabrir o aplicativo pode exigir internet."} ${Object.keys(histories).length} histórico(s) preparado(s) no aparelho. ${failed} falha(s). ${current.data.orders.length>20?"Limite de 20 OS por preparo; pacote parcial.":""} Fotos e PDFs externos precisam de conexão.`);await refresh();
    }catch(error){setNotice(error instanceof Error?error.message:"Preparo não confirmado.");}finally{setBusy(false);}
  }
  async function prepareSelected(){
    if(!data||busy)return;setBusy(true);
    try{if(!navigator.onLine||data.connected!==true)throw new Error("Conecte ao ProAR para preparar a seleção autorizada.");
      const value=createDayPackage(data,Date.now(),selectedIds);if(!value.data.orders.length)throw new Error("Selecione ao menos uma OS em aberto.");
      await saveDayPackage(value);rememberOfflineLease(sessionStorage,value);await refresh();setNotice(`${value.data.orders.length} OS selecionada(s) preparadas. Prepare também a interface e os históricos abaixo. Fotos e PDFs externos não foram baixados.`);
    }catch(error){setNotice(error instanceof Error?error.message:"Não foi possível preparar a seleção.");}finally{setBusy(false);}
  }
  function diagnostic(){const value={version:1,generatedAt:new Date().toISOString(),online:navigator.onLine,orders:pack?.data.orders.length||0,histories:Object.keys(pack?.histories||{}).length,drafts:drafts.length,blocked:drafts.filter(d=>draftRecoveryState(d)==="BLOCKED").length,pending:drafts.filter(d=>Boolean(d.pendingSubmission)).length,fleetQueue:queue.length,expiresAt:pack?.validUntil||null};const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="proar-mobile-diagnostico.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  return <section className={styles.detailCard} aria-label="Central de sincronização"><h2>Central de sincronização e recuperação</h2>
    <p>Os dados abaixo são deste aparelho, empresa e usuário. Salvar aqui não conclui uma O.S. A conclusão depende do servidor.</p>
    <p role="status">{data?.connected===true?"Conectado ao ProAR. Você pode conferir e enviar operações pendentes.":"Sem confirmação de conexão com o ProAR. Você ainda pode consultar e retomar registros locais."}</p>
    <button type="button" className={styles.secondaryAction} onClick={()=>void refresh()}>Atualizar estado local</button>
    <button type="button" className={styles.secondaryAction} onClick={diagnostic}>Baixar diagnóstico de sincronização • sem dados de clientes</button>
    {data&&<details className={styles.requirementsList}><summary>Escolher OS de qualquer data para uso offline</summary><p>Selecionadas: {selectedIds.length}/200. A seleção substitui o pacote anterior; os rascunhos são preservados.</p>{data.orders.filter(o=>isOpenMobileOrder(o.status)).slice(0,200).map(o=><label key={o.id} className={styles.checkLabel}><input type="checkbox" checked={selectedIds.includes(o.id)} onChange={e=>setSelectedIds(ids=>e.target.checked?[...ids,o.id]:ids.filter(id=>id!==o.id))}/>{o.id} • {o.client} • {o.date||"Sem data"}</label>)}{data.orders.filter(o=>isOpenMobileOrder(o.status)).length>200&&<p>Mostrando as primeiras 200 OS abertas autorizadas.</p>}<button type="button" className={styles.primaryAction} disabled={busy||!selectedIds.length} onClick={()=>void prepareSelected()}>Preparar seleção no aparelho</button></details>}
    <OfflineReadinessPanel mobile shell={readyShell===null?"unknown":readyShell?"ready":"unavailable"} deadline={snapshotAccess} hasCopy={snapshotAccess!==null} preparedAt={snapshotAccess!==null?snapshot?.preparedAt:undefined} online={data?.connected===true} busy={busy} onPrepare={()=>void refreshOfflineCopy()}
      groups={[{label:"OS aguardando envio ou revisão",count:localChecked.drafts?drafts.filter(d=>Boolean(d.pendingSubmission)).length:null},{label:"Outras OS em rascunho",count:localChecked.drafts?drafts.filter(d=>!d.pendingSubmission).length:null},{label:"Frota e jornada na fila",count:localChecked.queue?queue.length:null}]}/>
    <h3>Pacote e históricos</h3>
    <article className={styles.supportItem} aria-live="polite"><strong>Cópia completa das O.S.</strong>{snapshot&&snapshotAccess!==null?<p>{snapshot.data.orders.length} O.S. salvas neste aparelho. Atualizada em {fieldDateTime(snapshot.preparedAt)}; disponível até {fieldDateTime(snapshot.validUntil)} (Brasília).</p>:<p>Nenhuma cópia offline válida foi encontrada para este usuário.</p>}</article>
    {pack?<><p>{pack.data.orders.length} OS autorizada(s) no pacote do dia • {Object.keys(pack.histories).length} histórico(s). Preparado em {fieldDateTime(pack.preparedAt)}. Leitura offline até {fieldDateTime(pack.validUntil)} (Brasília). O pacote de históricos expira separadamente às 00:00 ou antes, conforme a sessão.{pack.truncated?" Pacote parcial: limite de 200 OS.":""}</p><button type="button" disabled={busy} className={styles.primaryAction} onClick={()=>void prepareHistories()}>{busy?"Preparando históricos…":"Preparar históricos e interface offline"}</button></>:<p>Prepare históricos e interface com conexão. Fotos e PDFs externos precisam ser baixados separadamente.</p>}
    <details className={styles.requirementsList}><summary>Estado de sincronização por O.S. ({(data?.orders||snapshot?.data.orders||[]).length})</summary>{(data?.orders||snapshot?.data.orders||[]).slice(0,100).map(order=>{
      const local=drafts.find(item=>(item.orderSnapshot?.id||item.pendingSubmission?.command.orderId)===order.id);
      const pending=local?.pendingSubmission;
      const expected=pending?.command.expectedVersion??local?.version;
      const current=Number(order.fieldVersion||0);
      const changed=Number.isFinite(expected)&&Number(expected)!==current;
      const status=mobileOsQueueDisplay({blocked:Boolean(pending?.blocked),changed,pending:Boolean(pending),sent:Boolean(pending?.sentAt),requiresEditor:["start","finish"].includes(pending?.command.action||""),local:Boolean(local),connected:data?.connected===true,authorized:orderIds.includes(order.id),busy});
      return <article key={order.id} className={styles.supportItem}><strong>{order.id} • {order.client}</strong><p>{status.label}{expected!==undefined? ` • versão local ${expected}, ${data?.connected?"servidor":"cópia offline"} ${current}`:""}</p>{pending?.error&&<p>{pending.error}</p>}{status.hint&&<p>{status.hint}</p>}{status.showRetry&&local&&<button type="button" className={styles.secondaryAction} disabled={!status.canRetry} onClick={()=>void retryPending(local)}>Reenviar operação original</button>}</article>;
    })}{(data?.orders||snapshot?.data.orders||[]).length>100&&<p>Mostrando as primeiras 100 O.S. O pacote offline conserva a lista completa autorizada.</p>}</details>
    {notice&&<p role="status" className={styles.warning}>{notice}</p>}
    <MobileCloudDrafts key={scope} scope={scope} drafts={drafts} orderIds={orderIds} canEdit={data?.user.canEdit===true} online={data?.connected===true} onResume={onResume} onRefresh={()=>void refresh()}/>
    <h3>OS neste aparelho • {drafts.length}</h3>{!drafts.length&&<p>Nenhum rascunho recuperável neste usuário.</p>}
    {drafts.map((draft,index)=>{
      const pending=draft.pendingSubmission,id=draft.orderSnapshot?.id||pending?.command.orderId||"";
      const authorized=orderIds.includes(id),canResume=Boolean(id&&draft.orderSnapshot&&authorized);
      const order=(data?.orders||snapshot?.data.orders||[]).find(row=>row.id===id);
      const expected=pending?.command.expectedVersion??draft.version;
      const changed=Boolean(order&&Number.isFinite(expected)&&Number(expected)!==Number(order.fieldVersion||0));
      const status=mobileOsQueueDisplay({blocked:Boolean(pending?.blocked),changed,pending:Boolean(pending),sent:Boolean(pending?.sentAt),requiresEditor:["start","finish"].includes(pending?.command.action||""),local:true,connected:data?.connected===true,authorized,busy});
      return <article key={`${id}-${index}`} className={styles.supportItem}>
        <strong>{id||"Rascunho sem identificação"}</strong>
        <p>{status.label} • salvo em {fieldDateTime(draft.savedAt)}</p>
        {pending?.error&&<p>{pending.error}</p>}{status.hint&&<p>{status.hint}</p>}
        <p>{(draft.beforePhotos?.length||0)+(draft.afterPhotos?.length||0)+(draft.equipmentLabelPhotos?.length||0)+(draft.before?1:0)+(draft.after?1:0)} foto(s) no rascunho (incluindo etiquetas).</p>
        {status.showRetry&&authorized&&<button type="button" className={styles.secondaryAction} disabled={!status.canRetry} onClick={()=>void retryPending(draft)}>Reenviar operação original</button>}
        {!authorized&&pending?.sentAt&&!pending.blocked&&<button type="button" className={styles.secondaryAction} disabled={busy||data?.connected!==true||data?.user.canEdit!==true} onClick={()=>void retryPending(draft,true)}>Consultar confirmação • sem executar</button>}
        <button type="button" className={styles.secondaryAction} disabled={!canResume} onClick={()=>onResume(draft)}>Retomar e revisar OS</button>
        {!canResume&&<p>Não foi possível retomar esta OS com os dados autorizados atuais. O rascunho permanece no aparelho.</p>}
      </article>;
    })}
    <h3>Frota e jornada • {queue.length} registro(s)</h3>{queue.map(row=><p key={row.id}>{row.state==="FAILED"?"Bloqueado para revisão":row.state==="SYNCING"?"Envio em andamento":"Aguardando envio"} • {row.attempts} tentativa(s){row.error?` • ${row.error}`:""}</p>)}{queue.length>0&&<button type="button" className={styles.secondaryAction} onClick={onCentral}>Abrir Central de campo para sincronizar</button>}
  </section>;
}
