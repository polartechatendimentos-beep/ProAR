"use client";
import {inferFeedbackTone,notifyFeedback} from "@/lib/ui-feedback";
import type {FieldCatalogReceipt} from "@/lib/mobile-service-catalog";
import {FieldServicePicker} from "./FieldServicePicker";
import {automaticFieldEvidence, fieldOrderStepFor, fieldOrderSteps, type FieldOrderStep} from "@/lib/mobile-order-steps";
import {reportConsistency} from "@/lib/mobile-workflow-insights";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, MapPin, PhoneCall } from "lucide-react";
import type { MobileFieldOrder } from "@/lib/mobile-field";
import {equipmentInspection} from "@/lib/mobile-experience";
import {FieldPhotoComparison} from "./FieldPhotoComparison";
import { mobileChecklist } from "@/lib/mobile-service-checklists";
import { loadOrderDraft, saveOrderDraft, clearOrderDraft, type OrderDraft } from "@/lib/mobile-order-drafts";
import { LocalFieldAssistant } from "./LocalFieldAssistant";
import { FieldPhotoCollection } from "./FieldPhotoCollection";
import { fieldMeasurements, reportTemplates, type FieldMeasurements } from "@/lib/mobile-report-details";
import { FieldAttendanceControls } from "./FieldAttendanceControls";
import { FieldOrderTools, FieldEquipmentRegistration } from "./FieldOrderTools";
import {FieldEquipmentLookup} from "./FieldEquipmentLookup";
import {fieldDateTime,hasFieldDraftChanges} from "@/lib/mobile-field-presentation";
import { queueOrderSubmission, orderSubmissionFailure, orderSubmissionConfirmed, runAfterOrderConfirmation, type PendingOrderSubmission } from "@/lib/mobile-order-submission";
import type { FieldOrderCommand } from "@/lib/mobile-workday";
import {fieldBillingDraftInput,fieldPaymentMethods,type FieldBillingDraft} from "@/lib/field-billing";
import styles from "./ProARFieldMobile.module.css";

async function gps(){const cap=(window as unknown as {Capacitor?:{isNativePlatform?:()=>boolean;isPluginAvailable?:(name:string)=>boolean;nativePromise?:(plugin:string,method:string,options:unknown)=>Promise<unknown>}}).Capacitor;
  if(cap?.isNativePlatform?.()&&cap.isPluginAvailable?.("WorkRoute")&&cap.nativePromise)return cap.nativePromise("WorkRoute","position",{});
  return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>resolve({id:crypto.randomUUID(),capturedAt:new Date(p.timestamp).toISOString(),latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy}),reject,{enableHighAccuracy:true,timeout:15000,maximumAge:0}));
}
export function FieldOrderEditor({order,requiresJourney,onSaved,scope,canApprove,initialStep,online=true,catalogReceipt,onCatalogReceipt}:{order:MobileFieldOrder;requiresJourney:boolean;scope:string;canApprove:boolean;initialStep?:FieldOrderStep;online?:boolean;catalogReceipt?:FieldCatalogReceipt;onCatalogReceipt:(item:FieldCatalogReceipt)=>void;onSaved:(result?:{orderId:string;completedAt:string},nextStep?:FieldOrderStep)=>Promise<void>}){
  const [billingDraft,setBillingDraft]=useState<FieldBillingDraft>({mode:"review",amount:order.billing?.registeredAmount?.toFixed(2).replace(".",",")||"",method:"A definir"});
  const [report,setReport]=useState(order.executedService||""),[diagnosis,setDiagnosis]=useState(order.diagnosis||""),[checklist,setChecklist]=useState(order.mobileChecklist||{});
  const [before,setBefore]=useState(""),[after,setAfter]=useState(""),[signature,setSignature]=useState(""),[signerName,setSignerName]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
  const [observations,setObservations]=useState(order.observations||""),[measurements,setMeasurements]=useState<FieldMeasurements>(order.measurements||{}),[beforePhotos,setBeforePhotos]=useState<string[]>([]),[afterPhotos,setAfterPhotos]=useState<string[]>([]),[equipmentLabelPhotos,setEquipmentLabelPhotos]=useState<string[]>([]),[equipmentLabelAbsent,setEquipmentLabelAbsent]=useState(Boolean(order.equipmentLabelAbsent)),[equipmentLabelAbsentReason,setEquipmentLabelAbsentReason]=useState(order.equipmentLabelAbsentReason||""),[template,setTemplate]=useState("");
  const [photoProcessing,setPhotoProcessing]=useState({before:false,after:false,equipmentLabel:false});
  const mediaBusy=photoProcessing.before||photoProcessing.after||photoProcessing.equipmentLabel;
  const [equipmentIds,setEquipmentIds]=useState(order.equipmentIds);
  const [equipmentOpen,setEquipmentOpen]=useState(false),[equipmentNotice,setEquipmentNotice]=useState("");
  const [step,setStep]=useState<FieldOrderStep>(order.checkInAt?(initialStep==="conclusao"?"conclusao":"execucao"):"chegada");
  const [focusKey,setFocusKey]=useState<{key:string}|null>(null);
  const stageNav=useRef<HTMLElement|null>(null);
  const reviewPanel=useRef<HTMLElement|null>(null);
  const [confirmed,setConfirmed]=useState(false);
  const [review,setReview]=useState(false),[pendingSubmission,setPendingSubmission]=useState<PendingOrderSubmission|undefined>();
  const submissionRef=useRef<PendingOrderSubmission|undefined>(undefined),operationLock=useRef(false);
  const noticeRef=useRef<HTMLParagraphElement|null>(null);
  const signatureDialog=useRef<HTMLDialogElement|null>(null);
  const canvas=useRef<HTMLCanvasElement|null>(null),drawing=useRef(false),drew=useRef(false);
  const approved=(kind:string)=>order.fieldExceptions?.some(item=>item.kind===kind&&item.status==="Aprovado"&&item.decidedBy&&item.decidedAt);
  const done={...checklist,equipmentLabel:Boolean(equipmentLabelAbsent||equipmentLabelPhotos.length||order.evidence.equipmentLabel||order.photoCounts?.equipmentLabel),equipment:equipmentIds.length>0||Boolean(approved("equipment")),checkin:Boolean(order.checkInAt),beforePhoto:Boolean(before||beforePhotos.length||order.evidence.before),afterPhoto:Boolean(after||afterPhotos.length||order.evidence.after),signature:Boolean((signature&&signerName.trim())||order.evidence.signature)||Boolean(approved("signature")),executedService:Boolean(report.trim()),diagnosis:Boolean(diagnosis.trim())};

  const contextualChecklist=equipmentInspection((order.equipmentOptions||[]).filter(item=>equipmentIds.includes(item.id)).map(item=>item.label));
  const isCorrectiveOrDiagnostic=/corret|diagn[oó]st/i.test(order.service||"");
  const diagnosisFieldLabel=isCorrectiveOrDiagnostic?"Diagnóstico técnico":"Condição inicial do equipamento";
  const checklistItems=[...mobileChecklist(order.service),...contextualChecklist];
  const requirements=[...new Map([{key:"diagnosis",label:diagnosisFieldLabel,required:true},...checklistItems].map(item=>[item.key,item])).values()];
  const pendingRequirements=requirements.filter(item=>item.required&&!done[item.key as keyof typeof done]);
  const [draftReady,setDraftReady]=useState(false),[draftNotice,setDraftNotice]=useState(""),[olderDraft,setOlderDraft]=useState<OrderDraft|null>(null);
  const [draftReadFailed,setDraftReadFailed]=useState(false),[draftReadRetry,setDraftReadRetry]=useState(0);
  const latestDraft=useRef<OrderDraft|null>(null),suppressDraft=useRef(false),hasPreservedDraft=useRef(false);
  function restoreDraft(value:OrderDraft){if(value.billingDraft)setBillingDraft(value.billingDraft);submissionRef.current=value.pendingSubmission;setPendingSubmission(value.pendingSubmission);setEquipmentLabelPhotos(value.equipmentLabelPhotos||[]);setEquipmentLabelAbsent(Boolean(value.equipmentLabelAbsent));setEquipmentLabelAbsentReason(value.equipmentLabelAbsentReason||"");setReport(value.report);setDiagnosis(value.diagnosis);setChecklist(value.checklist);setEquipmentIds(value.equipmentIds);setBefore(value.before);setAfter(value.after);setSignature(value.signature);setSignerName(value.signerName);setObservations(value.observations||"");setMeasurements(value.measurements||{});setBeforePhotos(value.beforePhotos||[]);setAfterPhotos(value.afterPhotos||[]);}
  useEffect(()=>{
    let cancelled=false;
    void loadOrderDraft(scope,order.id).then(value=>{if(cancelled)return;if(value){hasPreservedDraft.current=true;if((value.version===order.fieldVersion&&(!value.editToken||value.editToken===order.editToken)) || value.pendingSubmission){restoreDraft(value);setDraftNotice("Rascunho recuperado neste aparelho.");}else{setOlderDraft(value);setDraftNotice("A OS mudou no servidor. Revise antes de recuperar o rascunho anterior.");}}else{hasPreservedDraft.current=false;setDraftNotice("Pronto para editar • nenhuma alteração local.");}setDraftReadFailed(false);setDraftReady(true);}).catch(()=>{if(!cancelled){setDraftNotice("Não foi possível acessar o rascunho local. Para evitar perda de dados, tente recuperar antes de editar.");setDraftReadFailed(true);setDraftReady(false);}});
    return()=>{cancelled=true;};
  },[scope,order.id,order.fieldVersion,order.editToken,draftReadRetry]);
  useEffect(()=>{
    if(!draftReady || olderDraft || draftReadFailed)return;
    const value={version:order.fieldVersion,editToken:order.editToken,billingDraft,observations,measurements,beforePhotos,afterPhotos,equipmentLabelPhotos,equipmentLabelAbsent,equipmentLabelAbsentReason,report,diagnosis,checklist,equipmentIds,before,after,signature,signerName,pendingSubmission,orderSnapshot:order,savedAt:Date.now()};
    if(!hasPreservedDraft.current&&!hasFieldDraftChanges(value,order)){latestDraft.current=null;return;}
    latestDraft.current=value;
    const persist=()=>{if(!suppressDraft.current&&latestDraft.current)void saveOrderDraft(scope,order.id,latestDraft.current).then(()=>{hasPreservedDraft.current=true;setDraftNotice("Rascunho salvo neste aparelho • ainda não enviado.");}).catch(()=>setDraftNotice("Falha ao salvar rascunho. Salve no servidor."));};
    const timer=setTimeout(persist,500);
    return()=>{clearTimeout(timer);};
  },[scope,order.id,order.fieldVersion,draftReady,olderDraft,draftReadFailed,billingDraft,observations,measurements,beforePhotos,afterPhotos,equipmentLabelPhotos,equipmentLabelAbsent,equipmentLabelAbsentReason,report,diagnosis,checklist,equipmentIds,before,after,signature,signerName,pendingSubmission,order]);
  useEffect(()=>{
    const flush=()=>{if(!suppressDraft.current&&latestDraft.current)void saveOrderDraft(scope,order.id,latestDraft.current).catch(()=>{});};
    const hidden=()=>{if(document.hidden)flush();};
    document.addEventListener("visibilitychange",hidden);
    window.addEventListener("pagehide",flush);
    return()=>{document.removeEventListener("visibilitychange",hidden);window.removeEventListener("pagehide",flush);flush();};
  },[scope,order.id]);
  function changeStep(next:FieldOrderStep){
    setStep(next);setReview(false);
    requestAnimationFrame(()=>stageNav.current?.scrollIntoView({block:"start"}));
  }
  function jumpTo(key:string){setReview(false);setStep(fieldOrderStepFor(key));setFocusKey({key});}
  useEffect(()=>{
    if(!focusKey)return;
    const frame=requestAnimationFrame(()=>{
      const target=document.getElementById(`field-${order.id}-${focusKey.key}`);
      for(let parent=target?.parentElement;parent;parent=parent.parentElement)if(parent instanceof HTMLDetailsElement)parent.open=true;
      target?.scrollIntoView({block:"center"});
      const input=target?.matches("button,input,textarea")?target:target?.querySelector<HTMLElement>("input:not(:disabled),textarea:not(:disabled),button:not(:disabled),summary");
      input?.focus({preventScroll:true});
    });
    return()=>cancelAnimationFrame(frame);
  },[focusKey,order.id]);
  useEffect(()=>{if(review){reviewPanel.current?.focus({preventScroll:true});reviewPanel.current?.scrollIntoView({block:"start"});}},[review]);
  async function sendExtra(action:string,data:Record<string,unknown>){
    if(operationLock.current || submissionRef.current||confirmed||mediaBusy)return;
    const catalogAction=action==="add-service"||action==="add-product";
    operationLock.current=true;setBusy(true);setNotice("");
    try{
      if(!online||!navigator.onLine)throw new Error("Esta ação precisa de conexão confirmada. Seu relatório permanece no rascunho.");
      const response=await fetch("/api/mobile/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestId:crypto.randomUUID(),action,orderId:order.id,expectedVersion:order.fieldVersion,expectedToken:order.editToken,...data})});
      const body=await response.json().catch(()=>null);
      if(!response.ok||!body?.saved||body.orderId!==order.id||!Number.isInteger(body.version)){
        if(catalogAction&&body?.code==="OS_VERSION_CONFLICT")throw new Error("A OS mudou desde que foi aberta. Use Atualizar dados, confira o rascunho e tente novamente.");
        throw new Error(body?.error||"Não foi possível confirmar a operação. Atualize a OS e confira a lista antes de tentar novamente.");
      }
      if(catalogAction){
        const item=body.item as FieldCatalogReceipt|undefined;
        if(!item||item.orderId!==order.id||item.kind!==(action==="add-product"?"Produto":"Serviço")||item.id!==data.serviceId||typeof item.name!=="string"||item.quantity!==data.quantity)throw new Error("O servidor não devolveu o item incluído. Atualize a OS e confira a lista antes de tentar novamente.");
        onCatalogReceipt(item);
      }
      suppressDraft.current=true;setConfirmed(true);
      const local=snapshot();
      try{if(hasPreservedDraft.current||hasFieldDraftChanges(local,order))await saveOrderDraft(scope,order.id,{...local,version:body.version,editToken:undefined,equipmentIds:action==="register-equipment"&&Array.isArray(body.equipmentIds)?[...new Set<string>([...local.equipmentIds,...body.equipmentIds.filter((id:unknown):id is string=>typeof id==="string"&&!order.equipmentIds.includes(id))])].slice(0,20):local.equipmentIds});}
      catch{setNotice("Operação confirmada. Não foi possível guardar o rascunho neste aparelho; confira o relatório antes de sair.");return;}
      await onSaved();
    }catch(e){
      if(catalogAction)throw e;
      setNotice(e instanceof Error?e.message:"Operação não confirmada.");
    }finally{operationLock.current=false;setBusy(false);}
  }

  function snapshot(pending?:PendingOrderSubmission):OrderDraft {
    return {version:order.fieldVersion,editToken:order.editToken,billingDraft,observations,measurements,beforePhotos,afterPhotos,equipmentLabelPhotos,equipmentLabelAbsent,equipmentLabelAbsentReason,report,diagnosis,checklist,equipmentIds,before,after,signature,signerName,pendingSubmission:pending,orderSnapshot:order,savedAt:Date.now()};
  }
  async function persistSubmission(pending:PendingOrderSubmission) {
    submissionRef.current=pending;setPendingSubmission(pending);
    latestDraft.current=snapshot(pending);
    await saveOrderDraft(scope,order.id,latestDraft.current);
  }
  async function transmit(pending:PendingOrderSubmission) {
    if(!online||!navigator.onLine){setNotice("Aguardando sincronização. O envio está salvo neste aparelho; a OS ainda não foi concluída no servidor.");return;}
    let sent=pending;
    let completedAt:string|undefined;
    try {
      if(!sent.sentAt){
        const point=requiresJourney&&["start","finish"].includes(sent.command.action)?await gps() as FieldOrderCommand["point"]:undefined;
        const candidate={...sent,command:{...sent.command,...(point?{point}:{})},sentAt:Date.now(),error:undefined};
        await persistSubmission(candidate);
        sent=candidate;
      }
      const response=await fetch("/api/mobile/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(sent.command),signal:AbortSignal.timeout(45000)});
      const body=await response.json();
      if(!response.ok){const failed=orderSubmissionFailure(sent,body.error||"Envio não confirmado.",response.status);await persistSubmission(failed);setNotice(failed.error!);return;}
      if(!orderSubmissionConfirmed(sent,body))throw new Error("Resposta incompleta. Consulte novamente o mesmo envio para confirmar.");
      completedAt=body.completedAt||undefined;
    } catch(error) {
      const failed=orderSubmissionFailure(sent,error instanceof Error?error.message:"Resposta não recebida. Consulte novamente este envio.");
      await persistSubmission(failed);setNotice(failed.error!);return;
    }
    // An authoritative receipt ends the submission. Local cleanup and refresh can fail
    // independently, but must never rewrite an already-confirmed command as pending.
    suppressDraft.current=true;latestDraft.current=null;submissionRef.current=undefined;setPendingSubmission(undefined);
    const message=sent.command.action==="start"?"Check-in registrado.":sent.command.action==="save"?"Execução salva com sucesso.":"Ordem de serviço concluída.";
    setConfirmed(true);setNotice(message);
    notifyFeedback({message,title:"Ordem de serviço",tone:"success"});
    const result=await runAfterOrderConfirmation(
      ()=>clearOrderDraft(scope,order.id),
      ()=>onSaved(sent.command.action==="finish"&&completedAt?{orderId:order.id,completedAt}:undefined,sent.command.action==="save"?"conclusao":undefined),
    );
    if(!result.cleared)setNotice(message+" Não foi possível limpar a cópia deste aparelho.");
    else if(!result.refreshed)setNotice(message+" Atualize a lista para ver o novo estado.");
  }
  async function retrySubmission(){
    if(operationLock.current||!submissionRef.current||submissionRef.current.blocked)return;
    operationLock.current=true;setBusy(true);
    try{await transmit(submissionRef.current);}catch{setNotice("Não foi possível preservar o envio. Tente novamente sem fechar esta tela.");}finally{operationLock.current=false;setBusy(false);}
  }
  async function execute(action:"start"|"save"|"finish"){
    if(operationLock.current||submissionRef.current||confirmed||mediaBusy||!draftReady||olderDraft)return;
    if(action!=="start"&&!order.checkInAt){setNotice("Registre o check-in antes de gravar a execução ou concluir.");jumpTo("checkin");return;}
    if(action==="finish" && (pendingRequirements.length || (signature&&!signerName.trim()))){setReview(false);setNotice("Preencha os requisitos indicados e identifique quem assina antes de concluir.");return;}
    operationLock.current=true;setBusy(true);setNotice("");
    try{
      const pending=queueOrderSubmission({requestId:crypto.randomUUID(),action,...(action==="finish"?{billing:fieldBillingDraftInput(billingDraft,order.billing?.scope||"direct")}:{ }),orderId:order.id,expectedVersion:order.fieldVersion,expectedToken:order.editToken,report,diagnosis,observations,measurements,beforePhotos:[...(before?[before]:[]),...beforePhotos],afterPhotos:[...(after?[after]:[]),...afterPhotos],equipmentLabelPhotos,equipmentLabelAbsent,equipmentLabelAbsentReason,equipmentIds,checklist:done,signature,signerName});
      await persistSubmission(pending);setReview(false);await transmit(pending);
    }catch(error){setNotice(error instanceof Error?error.message:"Não foi possível preservar o envio. O relatório permanece na tela.");}finally{operationLock.current=false;setBusy(false);}
  }
  function openCheckOut(){
    if(!order.checkInAt){setNotice("Registre o check-in ao chegar antes de fazer o check-out.");changeStep("chegada");return;}
    const firstMissing=pendingRequirements[0];
    if(firstMissing){setNotice(`Para fazer o check-out, conclua primeiro: ${firstMissing.label}.`);jumpTo(firstMissing.key);return;}
    setNotice("");setStep("conclusao");setReview(true);
  }
  async function cancelUnsent(){
    if(operationLock.current||!submissionRef.current||submissionRef.current.sentAt)return;
    operationLock.current=true;setBusy(true);
    try{latestDraft.current=snapshot();await saveOrderDraft(scope,order.id,latestDraft.current);submissionRef.current=undefined;setPendingSubmission(undefined);setNotice("Envio ainda não transmitido cancelado. Continue editando o rascunho.");}
    catch{setNotice("Não foi possível atualizar o rascunho. Tente novamente.");}
    finally{operationLock.current=false;setBusy(false);}
  }
  async function reviewConflict(){
    if(operationLock.current||!submissionRef.current?.blocked)return;
    operationLock.current=true;setBusy(true);
    try{await saveOrderDraft(scope,order.id,snapshot());submissionRef.current=undefined;setPendingSubmission(undefined);await onSaved();setNotice("Dados atualizados. Revise o rascunho antes de enviar novamente.");}
    catch{setNotice("Não foi possível atualizar. O rascunho permanece preservado.");}
    finally{operationLock.current=false;setBusy(false);}
  }
  function pointer(event:React.PointerEvent<HTMLCanvasElement>,start:boolean){const c=canvas.current;if(!c||busy||confirmed||mediaBusy||submissionRef.current||olderDraft||!draftReady)return;const rect=c.getBoundingClientRect(),ctx=c.getContext("2d")!,x=(event.clientX-rect.left)*c.width/rect.width,y=(event.clientY-rect.top)*c.height/rect.height;ctx.strokeStyle="#122b47";ctx.lineWidth=2;
    if(start){drawing.current=true;drew.current=false;c.setPointerCapture(event.pointerId);ctx.beginPath();ctx.moveTo(x,y);}else if(drawing.current){ctx.lineTo(x,y);ctx.stroke();drew.current=true;}}
  return <article className={`${styles.detailCard} ${styles.orderEditor}`}><h2>Atendimento</h2>
    <p role="status" className={styles.syncBanner}>{confirmed?"Sincronizado • gravação confirmada no servidor.":pendingSubmission?"Envio preservado neste aparelho • aguardando confirmação.":draftNotice||"Preparando rascunho…"}</p>
    {draftReadFailed&&<button type="button" className={styles.secondaryAction} onClick={()=>{setDraftReadFailed(false);setDraftNotice("Tentando recuperar o rascunho…");setDraftReadRetry(value=>value+1);}}>Tentar recuperar rascunho</button>}
    {olderDraft&&!pendingSubmission&&<section className={styles.reviewPanel}><h3>Comparar antes de recuperar</h3><p>A recuperação substitui os campos do rascunho em edição. Nada é enviado automaticamente.</p><div className={styles.photoComparison}><div><h4>Servidor atual</h4><p>Diagnóstico: {order.diagnosis||"Não informado"}</p><p>Serviço: {order.executedService||"Não informado"}</p></div><div><h4>Rascunho local</h4><p>Salvo em {fieldDateTime(olderDraft.savedAt)}</p><p>Diagnóstico: {olderDraft.diagnosis||"Não informado"}</p><p>Serviço: {olderDraft.report||"Não informado"}</p><p>{(olderDraft.beforePhotos?.length||0)+Number(Boolean(olderDraft.before))} foto(s) antes e {(olderDraft.afterPhotos?.length||0)+Number(Boolean(olderDraft.after))} depois preservadas.</p></div></div></section>}
    {olderDraft&&!pendingSubmission&&<button type="button" className={styles.secondaryAction} onClick={()=>{restoreDraft(olderDraft);setOlderDraft(null);}}>Recuperar rascunho para revisão</button>}
    {olderDraft&&!pendingSubmission&&<button type="button" className={styles.secondaryAction} onClick={()=>{suppressDraft.current=true;void clearOrderDraft(scope,order.id).then(()=>{latestDraft.current=null;hasPreservedDraft.current=false;suppressDraft.current=false;setOlderDraft(null);setDraftNotice("Rascunho anterior descartado.");}).catch(()=>{suppressDraft.current=false;setNotice("Não foi possível descartar o rascunho.");});}}>Descartar rascunho anterior</button>}
    <section className={styles.fieldJourneyActions} aria-label="Check-in e check-out do atendimento">
      <article className={styles.fieldJourneyAction} data-complete={order.checkInAt?"true":"false"}>
        <span className={styles.fieldJourneyIcon}><MapPin size={18} aria-hidden="true"/></span>
        <div><strong>Check-in</strong><p>{order.checkInAt?`Registrado • ${fieldDateTime(order.checkInAt)}`:"Registre sua chegada ao local para iniciar."}</p></div>
        <button id={`field-${order.id}-checkin`} type="button" className={styles.secondaryAction} disabled={busy||mediaBusy||!draftReady||Boolean(olderDraft)||Boolean(pendingSubmission)||confirmed} onClick={()=>order.checkInAt?changeStep("execucao"):void execute("start")}>{order.checkInAt?"Continuar atendimento":"Registrar check-in"}</button>
      </article>
      <article className={styles.fieldJourneyAction} data-complete="false">
        <span className={styles.fieldJourneyIcon}><CheckCircle2 size={18} aria-hidden="true"/></span>
        <div><strong>Check-out</strong><p>Revise a execução; a saída é registrada ao confirmar a conclusão.</p></div>
        <button type="button" className={styles.finishAction} disabled={busy||mediaBusy||!draftReady||Boolean(olderDraft)||Boolean(pendingSubmission)||confirmed||!order.checkInAt} onClick={openCheckOut}>Preparar check-out</button>
      </article>
    </section>
    <nav ref={stageNav} className={styles.osStepNav} aria-label="Etapas da ordem de serviço">
      {fieldOrderSteps.map((item,index)=><button key={item.id} type="button" aria-current={step===item.id?"step":undefined} disabled={item.id!=="chegada"&&!order.checkInAt} onClick={()=>changeStep(item.id)}>{index+1}. {item.label}</button>)}
    </nav>
    {notice&&<p ref={noticeRef} role={inferFeedbackTone(notice)==="error"?"alert":"status"} className={inferFeedbackTone(notice)==="success"?styles.successPanel:styles.warning}>{notice}</p>}
    <fieldset className={styles.editorFields} disabled={busy||confirmed||!draftReady||Boolean(olderDraft)||Boolean(pendingSubmission)}>
    <section hidden={step!=="chegada"||review} className={styles.osStepPanel} aria-label="Chegada">
      <h3>Check-in</h3>
      <p>{order.checkInAt?"Check-in registrado. Você já pode continuar a execução.":"Quando chegar ao local, registre o check-in para iniciar."}</p>
      {requiresJourney&&!order.checkInAt&&<small>Mantenha a jornada ativa. Ao tocar em Iniciar, o ProAR registra o check-in.</small>}
    <button type="button" className={styles.secondaryAction} onClick={()=>{const popup=window.open(`/api/mobile/orders/contact?orderId=${encodeURIComponent(order.id)}`,"_blank");if(popup)popup.opener=null;else setNotice("Permita a abertura de nova aba para acessar o WhatsApp.");}}><PhoneCall size={18} aria-hidden="true"/> WhatsApp</button>
    </section>
    <section hidden={step!=="execucao"||review} className={styles.osStepPanel} aria-label="Execução">
    <label id={`field-${order.id}-diagnosis`} className={styles.formLabel}>{diagnosisFieldLabel}<small>{isCorrectiveOrDiagnostic?"Descreva o sintoma, o que foi verificado e a causa provável (se identificada).":"Registre o estado do equipamento antes do serviço e qualquer irregularidade observada."}</small><textarea value={diagnosis} onChange={event=>setDiagnosis(event.target.value)} maxLength={4000} placeholder={isCorrectiveOrDiagnostic?"Sintoma relatado:\nVerificações realizadas:\nCausa provável ou situação:":"Estado inicial:\nIrregularidades observadas:"}/></label>
    <label id={`field-${order.id}-executedService`} className={styles.formLabel}>Serviço executado<textarea value={report} onChange={event=>setReport(event.target.value)} maxLength={8000} placeholder="Ex.: limpeza realizada, dreno desobstruído, teste funcional concluído."/></label>
    <details className={styles.osDisclosure}><summary>Observações, medições e modelo</summary>
    <label className={styles.formLabel}>Modelo de relatório<select value={template} onChange={e=>setTemplate(e.target.value)}><option value="">Selecionar modelo</option>{reportTemplates.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label><button type="button" className={styles.secondaryAction} disabled={!template||busy} onClick={()=>{const chosen=reportTemplates.find(item=>item.id===template);if(chosen)setReport(previous=>[previous,chosen.text].filter(Boolean).join("\n\n").slice(0,8000));}}>Inserir modelo para preencher</button>
    <label className={styles.formLabel}>Observações adicionais • opcional<textarea maxLength={4000} value={observations} onChange={e=>setObservations(e.target.value)}/></label>
    <h3>Medições técnicas do equipamento <small>preencha quando aplicável</small></h3><p>Informe os valores realmente medidos nos campos correspondentes: pressão, temperatura, tensão e corrente. Os campos ficam separados do texto de diagnóstico.</p><div className={styles.measurementGrid}>{fieldMeasurements.map(item=><label key={item.key} className={styles.formLabel}>{item.label} ({item.unit})<input type="number" inputMode="decimal" step="any" min={item.min} max={item.max} value={measurements[item.key]||""} onChange={e=>setMeasurements({...measurements,[item.key]:e.target.value})}/></label>)}</div>
    </details>
    <details className={styles.osDisclosure} id={`field-${order.id}-equipment`} onToggle={event=>setEquipmentOpen(event.currentTarget.open)}><summary>Equipamentos vinculados (opcional) • {equipmentIds.length}</summary>
    {equipmentOpen&&step==="execucao"&&!review&&Boolean(order.equipmentOptions?.length)&&<FieldEquipmentLookup options={order.equipmentOptions||[]} disabled={busy||mediaBusy||confirmed||Boolean(pendingSubmission)||!draftReady||Boolean(olderDraft)} onFound={id=>{if(!order.equipmentOptions?.some(item=>item.id===id))return;setEquipmentIds(current=>current.includes(id)?current:current.length<20?[...current,id]:current);setEquipmentNotice(equipmentIds.includes(id)?"Equipamento já vinculado.":equipmentIds.length>=20?"Limite de 20 equipamentos por OS.":"Equipamento selecionado no rascunho. Confirme ao registrar a execução.");}}/>}
    {equipmentNotice&&<p role="status">{equipmentNotice}</p>}
    {(order.equipmentOptions || []).map(item=><label key={item.id} className={styles.checkLabel}><input type="checkbox" checked={equipmentIds.includes(item.id)} disabled={busy} onChange={event=>setEquipmentIds(event.target.checked?[...equipmentIds,item.id]:equipmentIds.filter(id=>id!==item.id))}/>{item.label}</label>)}
    {!order.equipmentOptions?.length&&!equipmentIds.length&&<p className={styles.warning}>Sem equipamentos cadastrados neste local. O vínculo é opcional.</p>}
    <FieldEquipmentRegistration busy={busy||mediaBusy||confirmed||Boolean(pendingSubmission)||!draftReady||Boolean(olderDraft)} online={online} send={sendExtra}/>
    </details>
    {checklistItems.some(item=>!automaticFieldEvidence.has(item.key))&&<div className={styles.osChecklist}><h3>Verificações do serviço</h3>
      <div className={styles.checklistGrid}>{checklistItems.filter(item=>!automaticFieldEvidence.has(item.key)&&item.required).map(item=><label id={`field-${order.id}-${item.key}`} key={item.key} className={styles.checkLabel}><input type="checkbox" checked={Boolean(done[item.key as keyof typeof done])} onChange={event=>setChecklist({...checklist,[item.key]:event.target.checked})}/>{item.label}</label>)}</div>
      {checklistItems.some(item=>!automaticFieldEvidence.has(item.key)&&!item.required)&&<details className={styles.osDisclosure}><summary>Verificações opcionais</summary>{checklistItems.filter(item=>!automaticFieldEvidence.has(item.key)&&!item.required).map(item=><label id={`field-${order.id}-${item.key}`} key={item.key} className={styles.checkLabel}><input type="checkbox" checked={Boolean(done[item.key as keyof typeof done])} onChange={event=>setChecklist({...checklist,[item.key]:event.target.checked})}/>{item.label}</label>)}</details>}
    </div>}
    <section id={`field-${order.id}-equipmentLabel`} className={styles.progressPanel}><h3>Etiqueta do aparelho</h3><FieldPhotoCollection compact label="Foto da etiqueta" onProcessing={value=>setPhotoProcessing(current=>({...current,equipmentLabel:value}))} photos={equipmentLabelPhotos} onChange={values=>{setEquipmentLabelPhotos(values);if(values.length)setEquipmentLabelAbsent(false);}} disabled={busy||equipmentLabelAbsent} existingCount={order.photoCounts?.equipmentLabel||0}/><label className={styles.checkLabel}><input type="checkbox" checked={equipmentLabelAbsent} disabled={busy||Boolean(order.photoCounts?.equipmentLabel)||equipmentLabelPhotos.length>0} onChange={event=>setEquipmentLabelAbsent(event.target.checked)}/> Etiqueta ausente</label>{equipmentLabelAbsent&&<label className={styles.formLabel}>Motivo (opcional)<input maxLength={300} value={equipmentLabelAbsentReason} onChange={event=>setEquipmentLabelAbsentReason(event.target.value)} placeholder="Ex.: etiqueta removida ou ilegível"/></label>}</section>
    <div id={`field-${order.id}-beforePhoto`}><FieldPhotoCollection compact label="Fotos antes" onProcessing={value=>setPhotoProcessing(current=>({...current,before:value}))} photos={[...(before?[before]:[]),...beforePhotos]} onChange={values=>{setBefore("");setBeforePhotos(values);}} disabled={busy} existingCount={order.photoCounts?.before||0}/></div>
    </section>
    <section hidden={step!=="conclusao"||review} className={styles.osStepPanel} aria-label="Conclusão">
      <details className={styles.osDisclosure}><summary>{pendingRequirements.length?"O que falta ("+pendingRequirements.length+")":"Requisitos preenchidos"}</summary>
       {pendingRequirements.length?<ul className={styles.osPending}>{pendingRequirements.map(item=><li key={item.key}><button type="button" className={styles.secondaryAction} onClick={()=>jumpTo(item.key)}>{item.label}</button></li>)}</ul>:<p>Nenhuma pendência de preenchimento. Confira antes de concluir.</p>}
      </details>
    <div id={`field-${order.id}-afterPhoto`}><FieldPhotoCollection compact label="Fotos depois" onProcessing={value=>setPhotoProcessing(current=>({...current,after:value}))} photos={[...(after?[after]:[]),...afterPhotos]} onChange={values=>{setAfter("");setAfterPhotos(values);}} disabled={busy} existingCount={order.photoCounts?.after||0}/></div>
    <details className={styles.osDisclosure}><summary>Comparar fotos antes e depois</summary><FieldPhotoComparison before={[...(before?[before]:[]),...beforePhotos]} after={[...(after?[after]:[]),...afterPhotos]}/></details>
    <label id={`field-${order.id}-signature`} className={styles.formLabel}>Nome de quem dá o aceite • obrigatório ao assinar<input value={signerName} onChange={event=>setSignerName(event.target.value)} maxLength={120}/></label>
    <p>Assinatura de aceite do cliente {order.evidence.signature?"(já registrada)":""}</p>
    {signature&&<img src={signature} alt="Assinatura do rascunho" width={250} height={75}/>}
    <button type="button" className={styles.secondaryAction} onClick={()=>signatureDialog.current?.showModal()}>Abrir área para assinar</button><dialog ref={signatureDialog} className={styles.signatureDialog} aria-label="Assinatura de aceite do cliente"><h2>Assinatura do cliente</h2><p>Confira o atendimento antes de assinar. A assinatura será salva com o relatório.</p><div className={styles.signatureFrame}><span>Assine com o dedo no espaço abaixo</span><canvas ref={canvas} aria-label="Área para assinatura do cliente" width={500} height={150} className={styles.signatureCanvas} onPointerDown={event=>pointer(event,true)} onPointerMove={event=>pointer(event,false)} onPointerUp={()=>{drawing.current=false;if(!busy&&!submissionRef.current&&drew.current)setSignature(canvas.current!.toDataURL("image/png"));}} onPointerCancel={()=>{drawing.current=false;}}/></div><button type="button" className={styles.primaryAction} onClick={()=>signatureDialog.current?.close()}>Conferir assinatura e voltar</button><button type="button" className={styles.secondaryAction} onClick={()=>{canvas.current?.getContext("2d")?.clearRect(0,0,500,150);setSignature("");}}>Limpar área</button></dialog>
    {signature&&<button type="button" className={styles.osQuietAction} onClick={()=>{canvas.current?.getContext("2d")?.clearRect(0,0,500,150);setSignature("");}}>Limpar assinatura</button>}
    <details className={styles.osDisclosure}><summary>Assinatura do técnico</summary>{order.technicianSignaturePreview?<><img src={order.technicianSignaturePreview} alt="Assinatura padrão do técnico atribuído" width={250} style={{background:"white",borderRadius:8,maxWidth:"100%",maxHeight:100,objectFit:"contain"}}/><p>Assinatura padrão cadastrada. Será registrada no fechamento deste atendimento.</p></>:<p>O técnico ainda não possui assinatura padrão. Ela pode ser cadastrada na ficha do funcionário; assinaturas anteriores do atendimento são preservadas.</p>}</details>
    </section>

    {mediaBusy&&<p role="status">Preparando as fotos selecionadas. Aguarde antes de salvar ou concluir.</p>}
    {!review&&<details open={catalogReceipt?true:undefined} className={styles.osDisclosure}><summary>Outras ações da OS</summary>
    <FieldAttendanceControls order={order} busy={busy||mediaBusy||!draftReady||Boolean(olderDraft)} canApprove={canApprove} send={sendExtra}/>
    <LocalFieldAssistant diagnosis={diagnosis} report={report} disabled={busy||mediaBusy||!draftReady||Boolean(olderDraft)} onApply={setReport}/>
    <FieldServicePicker refresh={async()=>{const local=snapshot();if(hasPreservedDraft.current||hasFieldDraftChanges(local,order))await saveOrderDraft(scope,order.id,local);await onSaved();}} online={online} receipt={catalogReceipt} order={order} busy={busy||mediaBusy||!draftReady||Boolean(olderDraft)||Boolean(pendingSubmission)||confirmed} send={sendExtra}/>
    <FieldOrderTools scope={scope} order={order} online={online} busy={busy||mediaBusy||!draftReady||Boolean(olderDraft)} canApprove={canApprove} send={sendExtra}/>
    </details>}
    {!review&&!pendingSubmission&&!confirmed&&<div className={styles.osActions} role="group" aria-label="Próxima ação da OS">
      <strong className={styles.osActionContext} title={order.client||""}>{order.id} · {order.client||"Cliente não informado"}</strong>
      {step==="chegada"?<button className={styles.primaryAction} type="button" disabled={busy||mediaBusy||!draftReady||Boolean(olderDraft)} onClick={()=>order.checkInAt?changeStep("execucao"):jumpTo("checkin")}>{order.checkInAt?"Registrar execução":"Ir para check-in"}</button>
       :step==="execucao"?<><p className={styles.osNextHint}>{!online?"Sem conexão: continue com o rascunho neste aparelho.":report.trim()?"Salva o relatório no servidor sem concluir a OS.":"Informe o serviço executado antes de registrar."}</p><button className={styles.primaryAction} type="button" disabled={busy||mediaBusy} onClick={()=>{if(!report.trim()){setNotice("Informe o serviço executado antes de registrar.");jumpTo("executedService");return;}if(!online){setNotice("Sem internet. O relatório continua no rascunho deste aparelho.");changeStep("conclusao");return;}void execute("save");}}>Registrar execução</button></>
       :<><p className={styles.osNextHint}>{pendingRequirements.length?`${pendingRequirements.length} pendência(s). O botão leva à primeira.`:"Revise os dados antes de confirmar a conclusão."}</p><button className={styles.finishAction} type="button" disabled={busy||mediaBusy} onClick={()=>{if(pendingRequirements.length)jumpTo(pendingRequirements[0].key);else setReview(true);}}>Concluir</button></>}
    </div>}
    </fieldset>
    {confirmed&&<button type="button" className={styles.secondaryAction} onClick={()=>void onSaved()}>Atualizar dados após gravação</button>}
    {review&&!pendingSubmission&&!confirmed&&<section ref={reviewPanel} tabIndex={-1} className={styles.reviewPanel} aria-label="Revisar conclusão"><h3>Confira antes de concluir</h3>{reportConsistency({report,diagnosis,beforeCount:(order.photoCounts?.before||0)+beforePhotos.length+Number(Boolean(before)),afterCount:(order.photoCounts?.after||0)+afterPhotos.length+Number(Boolean(after)),materials:order.appliedMaterials?.length||0,measurements}).map(message=><p key={message} className={styles.warning}>{message}</p>)}<dl className={styles.detailList}><div><dt>Diagnóstico</dt><dd>{diagnosis}</dd></div><div><dt>Serviço executado</dt><dd>{report}</dd></div><div><dt>Equipamentos • opcional</dt><dd>{equipmentIds.map(id=>order.equipmentOptions?.find(item=>item.id===id)?.label||id).join(", ")||"Sem equipamento vinculado"}</dd></div><div><dt>Etiqueta do equipamento</dt><dd>{equipmentLabelPhotos.length+(order.photoCounts?.equipmentLabel||0)>0?"Foto anexada":equipmentLabelAbsent?"Marcada como ausente":"Pendente"}</dd></div><div><dt>Fotos antes / depois</dt><dd>{(order.photoCounts?.before||0)+beforePhotos.length+Number(Boolean(before))} / {(order.photoCounts?.after||0)+afterPhotos.length+Number(Boolean(after))}</dd></div><div><dt>Aceite</dt><dd>{signature?signerName||"Informe o nome de quem assina":order.evidence.signature?"Assinatura registrada":approved("signature")?"Dispensa aprovada pelo gestor":"Pendente"}</dd></div></dl><h4>Materiais aplicados</h4>{order.appliedMaterials?.length?<ul>{order.appliedMaterials.map((item,index)=><li key={index}>{item.quantity} × {item.name}</li>)}</ul>:<p>Nenhum material aplicado registrado.</p>}<h4>Solicitações</h4>{order.requests?.length?<ul>{order.requests.map(item=><li key={item.id}>{item.note} • {item.status}{item.date?` • ${item.date} ${item.time||""}`:""}</li>)}</ul>:<p>Nenhuma solicitação registrada.</p>}<h4>Condição financeira</h4>{order.billing?.scope==="contract"||order.billing?.scope==="no-charge"?<p>Esta OS segue {order.annualMaintenanceIncluded?"plano anual de manutenção (inclusa nas mensalidades)":order.billing.scope==="contract"?"contrato / empenho":"condição sem cobrança"}; não há cobrança direta nesta etapa.</p>:<><p>Informe apenas valor acordado com o cliente. Nenhum recebimento será confirmado nem nota emitida neste passo.</p>{order.billing?.registeredAmount!=null&&<p>Valor registrado na OS: <strong>{order.billing.registeredAmount.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></p>}<label>Conferência do valor<select aria-label="Conferência do valor" value={billingDraft.mode} onChange={event=>setBillingDraft(prev=>({...prev,mode:event.target.value==="confirmed"?"confirmed":"review"}))}><option value="review">Encaminhar para conferência financeira</option><option value="confirmed">Valor acordado confirmado</option></select></label>{billingDraft.mode==="confirmed"&&<><label>Valor acordado (R$)<input aria-label="Valor acordado (R$)" inputMode="decimal" value={billingDraft.amount} onChange={e=>setBillingDraft(prev=>({...prev,amount:e.target.value}))}/></label><label>Forma prevista de pagamento<select aria-label="Forma prevista de pagamento" value={billingDraft.method} onChange={e=>setBillingDraft(prev=>({...prev,method:e.target.value}))}>{fieldPaymentMethods.map(method=><option key={method}>{method}</option>)}</select></label></>}</>}<button type="button" className={styles.finishAction} disabled={busy||mediaBusy} onClick={()=>void execute("finish")}>Confirmar conclusão{typeof navigator!=="undefined"&&!navigator.onLine?" quando sincronizar":""}</button><button type="button" className={styles.secondaryAction} disabled={busy} onClick={()=>changeStep("conclusao")}>Voltar para editar</button></section>}
    {pendingSubmission&&<section className={styles.pendingPanel} aria-label="Envio pendente" role="status"><h3>{busy?"Enviando…":pendingSubmission.blocked?"Envio precisa de revisão":"Aguardando confirmação do servidor"}</h3><p>{pendingSubmission.command.action==="finish"?"A OS só será considerada concluída após confirmação do servidor.":"O registro está preservado neste aparelho."} A jornada e as permissões serão verificadas no envio.</p>{pendingSubmission.error&&<p>{pendingSubmission.error}</p>}{pendingSubmission.blocked?<button type="button" disabled={busy} className={styles.secondaryAction} onClick={()=>void reviewConflict()}>Atualizar OS e revisar rascunho</button>:<button type="button" disabled={busy} className={styles.primaryAction} onClick={()=>void retrySubmission()}>Sincronizar / consultar envio</button>}{!pendingSubmission.sentAt&&<button type="button" disabled={busy} className={styles.secondaryAction} onClick={()=>void cancelUnsent()}>Voltar ao rascunho • envio ainda não transmitido</button>}</section>}
  </article>;
}
