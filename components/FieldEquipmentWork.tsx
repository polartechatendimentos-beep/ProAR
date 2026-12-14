"use client";
import {useState} from "react";
import {compressFieldPhoto} from "@/lib/field-media";
import {countEquipmentWorkPhotos,maxEquipmentWorkPhotosPerSend,type EquipmentWorkDraft,type EquipmentWorkStatus} from "@/lib/mobile-equipment-work";
import type {EquipmentWorkKey} from "@/lib/order-equipment-checklist";
import styles from "./ProARFieldMobile.module.css";

/** Checklist técnico individual de cada equipamento vinculado à OS (mesmo registro do desktop). */
export function FieldEquipmentWork({orderId,rows,draft,onChange,disabled,onProcessing}:{orderId:string;rows:EquipmentWorkStatus[];draft:EquipmentWorkDraft;onChange:(value:EquipmentWorkDraft)=>void;disabled:boolean;onProcessing:(busy:boolean)=>void}){
  const [error,setError]=useState("");
  const photoCount=countEquipmentWorkPhotos(draft);
  const entry=(id:string)=>Object.hasOwn(draft,id)?draft[id]:{};
  function setStep(id:string,title:string,key:EquipmentWorkKey,value:{state:"feito"|"na";note:string}){
    const current=entry(id);
    onChange({...draft,[id]:{...current,title,steps:{...current.steps,[key]:value}}});
  }
  async function setPhoto(id:string,title:string,key:"before"|"after",files:FileList|null){
    const file=files?.[0];if(!file)return;setError("");
    if(!entry(id).photos?.[key]&&photoCount>=maxEquipmentWorkPhotosPerSend){setError(`Limite de ${maxEquipmentWorkPhotosPerSend} fotos de equipamentos por envio. Toque em Registrar execução e continue com os próximos aparelhos.`);return;}
    onProcessing(true);
    try{const image=await compressFieldPhoto(file,100000);const current=entry(id);onChange({...draft,[id]:{...current,title,photos:{...current.photos,[key]:image}}});}
    catch(e){setError(e instanceof Error?e.message:"Foto indisponível.");}
    finally{onProcessing(false);}
  }
  const complete=rows.filter(row=>row.complete).length;
  return <section id={`field-${orderId}-equipmentWork`} className={styles.progressPanel} aria-label="Checklist por equipamento">
    <h3>Checklist por equipamento <small>{complete}/{rows.length} concluído(s)</small></h3>
    <p>Registre cada aparelho separadamente. O supervisor confere estes registros antes de aprovar a conclusão.</p>
    <progress max={rows.length||1} value={complete}/>
    {error&&<p role="alert" className={styles.warning}>{error}</p>}
    {rows.map(row=><details key={row.id} className={styles.osDisclosure} open={!row.complete&&rows.length<=2?true:undefined}>
      <summary>{row.complete?"✓ ":""}{row.title}{row.complete?"":` • falta: ${row.missing.length}`}</summary>
      <label className={styles.formLabel}>Identificação do aparelho<input maxLength={150} value={entry(row.id).title??row.title} disabled={disabled} onChange={e=>onChange({...draft,[row.id]:{...entry(row.id),title:e.target.value}})}/></label>
      {row.steps.map(step=>step.photo
        ?<label key={step.key} className={styles.formLabel}>{step.label}{step.hasPhoto?" • registrada":" • obrigatória"}
          <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={disabled} onChange={e=>{void setPhoto(row.id,row.title,step.key as "before"|"after",e.target.files);e.target.value="";}}/>
          {entry(row.id).photos?.[step.key as "before"|"after"]&&<small>Nova foto pronta para envio.</small>}
        </label>
        :(()=>{const note=entry(row.id).steps?.[step.key]?.note??step.note;return <fieldset key={step.key} className={styles.formLabel} disabled={disabled}>
          <legend>{step.label}{step.done?" ✓":""}</legend>
          <label className={styles.checkLabel}><input type="radio" name={`${orderId}-${row.id}-${step.key}`} checked={step.state==="feito"} onChange={()=>setStep(row.id,row.title,step.key,{state:"feito",note})}/>Realizado</label>
          <label className={styles.checkLabel}><input type="radio" name={`${orderId}-${row.id}-${step.key}`} checked={step.state==="na"} onChange={()=>setStep(row.id,row.title,step.key,{state:"na",note})}/>Não se aplica (justificar)</label>
          <textarea maxLength={300} value={note} placeholder={"placeholder" in step?step.placeholder:""} onChange={e=>setStep(row.id,row.title,step.key,{state:step.state==="na"?"na":"feito",note:e.target.value})}/>
        </fieldset>;})())}
    </details>)}
  </section>;
}
