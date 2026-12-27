"use client";
import {useState} from "react";
import type {MediaProof} from "@/lib/proar-media-review-proof";
import {labelFields,type LabelReading} from "@/lib/proar-attendance-photo-evidence";
import type {AudioEvidence} from "@/lib/proar-attendance-audio-evidence";
import type {PhotoEvidence} from "@/lib/proar-attendance-photo-evidence";
import styles from "@/components/ChatGPTAssistant.module.css";
const fieldLabels:Record<typeof labelFields[number],string>={brand:"Marca",model:"Modelo",equipmentType:"Tipo",capacityBtus:"Capacidade (BTU/h)",serialNumber:"Série",voltage:"Tensão",frequency:"Frequência",current:"Corrente",power:"Potência",refrigerant:"Fluido",refrigerantCharge:"Carga indicada",manufactureDate:"Data de fabricação",manufacturerCode:"Código do fabricante"};
export function AttendanceMediaReview({companyId,channel,accountNumber,phone,messageId,kind,canDraft}:{companyId:string;channel:string;accountNumber:string;phone:string;messageId:string;kind:"audio"|"photo";canDraft:boolean}){
 const [authorized,setAuthorized]=useState(false),[busy,setBusy]=useState(false),[proof,setProof]=useState<MediaProof|null>(null),[signature,setSignature]=useState(""),[text,setText]=useState(""),[reading,setReading]=useState<LabelReading|null>(null),[saved,setSaved]=useState(false),[error,setError]=useState("");
 async function run(action:"prepare"|"review"){
  if(!authorized||!canDraft||busy)return;
  setBusy(true);setError("");
  try{
   const res=await fetch("/api/atendimento/ia-midia",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({phone,channel,accountNumber,messageId,kind,action,authorized:true,...(action==="review"?{proof,signature,confirmedText:text,confirmedReading:reading}:{})})}),data=await res.json();
   if(!res.ok)throw Error(data.error||"Operação não confirmada.");
   if(data.saved===true&&data.reviewed===true){if(kind==="audio")setText(String(data.reading));else setReading(data.reading);setProof(null);setSignature("");setSaved(true);return;}
   if(!data.proof||!data.signature||data.requiresReview!==true)throw Error("Revisão não confirmada.");
   setProof(data.proof);setSignature(data.signature);if(kind==="audio")setText((data.proof.draft as AudioEvidence).text);else setReading((data.proof.draft as PhotoEvidence).reading);
  }catch(e){setError(e instanceof Error?e.message:"Falha na análise.");}
  finally{setBusy(false);}
 }
 return <details className={styles.welcome}><summary>{kind==="audio"?"Transcrever áudio recebido":"Ler etiqueta ou visor da foto"}</summary><small>Recurso piloto, depende da autorização da empresa e chave de IA validada. O anexo específico será processado pelo provedor de IA. Não analisa todo o histórico nem envia respostas.</small>
 {!saved&&<><label className={styles.learningPrivacy}><input type="checkbox" checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/> Confirmei a autorização para analisar este anexo com IA.</label><button type="button" disabled={!authorized||busy||!canDraft||Boolean(proof)} onClick={()=>void run("prepare")}>{busy?"Processando…":proof?"Análise pronta para revisão":"Analisar anexo"}</button></>}
 {error&&<p role="alert">{error}</p>}{saved&&<p role="status">Evidência revisada salva. Nenhuma resposta foi enviada.</p>}
 {kind==="audio"&&(proof||saved)&&<><label className={styles.trainingField}>Transcrição {saved?"revisada":"para conferência"}<textarea rows={5} maxLength={6000} value={text} disabled={saved||busy} onChange={e=>setText(e.target.value)}/></label><small>Confirme nomes, números, endereço e modelo com o cliente antes de qualquer operação.</small></>}
 {kind==="photo"&&reading&&(proof||saved)&&<><label className={styles.trainingField}>Tipo da foto<select value={reading.kind} disabled={saved||busy} onChange={e=>setReading({kind:e.target.value as LabelReading["kind"],fields:{}})}><option value="label">Etiqueta</option><option value="display">Visor</option><option value="other">Outra imagem</option><option value="unreadable">Ilegível</option></select></label>{reading.kind==="label"&&labelFields.map(field=><label key={field} className={styles.trainingField}>{fieldLabels[field]}<input maxLength={120} disabled={saved||busy} value={reading.fields[field]||""} onChange={e=>setReading({...reading,fields:{...reading.fields,[field]:e.target.value}})}/></label>)}{reading.kind==="display"&&<label className={styles.trainingField}>Código visível<input maxLength={15} disabled={saved||busy} value={reading.displayCode||""} onChange={e=>setReading({...reading,displayCode:e.target.value})}/></label>}<small>Campos ilegíveis devem ficar em branco. Isso não é diagnóstico nem comprova compatibilidade do modelo.</small></>}
 {proof&&!saved&&<button type="button" disabled={!authorized||busy||!canDraft||kind==="audio"&&!text.trim()} onClick={()=>void run("review")}>Conferi o anexo · salvar evidência revisada</button>}
 </details>;
}
