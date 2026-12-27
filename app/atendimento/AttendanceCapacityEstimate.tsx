"use client";
import {useState} from "react";
import {estimateResidentialCapacity,capacityDraft,capacityCatalogSearch} from "@/lib/proar-residential-capacity";
import styles from "@/components/ChatGPTAssistant.module.css";
export function AttendanceCapacityEstimate({canDraft,onDraft,onCatalogSearch}:{canDraft:boolean;onDraft:(text:string)=>void;onCatalogSearch?:(query:string)=>void}){
 const [area,setArea]=useState(""),[people,setPeople]=useState(""),[electronics,setElectronics]=useState(""),[height,setHeight]=useState(""),[sun,setSun]=useState(""),[space,setSpace]=useState(""),[confirmed,setConfirmed]=useState(false);
 const number=(s:string)=>s.trim()===""?NaN:Number(s.replace(",","."));
 const result=estimateResidentialCapacity({area:number(area),people:number(people),electronics:number(electronics),height:number(height),sun:sun as "none"|"direct",space:space as "single-residential"|"complex"});
 const draft=capacityDraft(result,confirmed),catalogHint=capacityCatalogSearch(result,confirmed);
 const change=(set:(v:string)=>void,value:string)=>{set(value);setConfirmed(false);};
 return <details className={styles.welcome}><summary>Estimativa inicial de capacidade (BTU/h)</summary>
 <p>Somente um cômodo residencial comum; use dados confirmados pelo cliente.</p>
 <div className={styles.trainingForm}>
 <label className={styles.trainingField}>Tipo de ambiente<select value={space} onChange={e=>change(setSpace,e.target.value)}><option value="">A confirmar</option><option value="single-residential">Um cômodo residencial fechado</option><option value="complex">Comercial, coletivo ou ambiente integrado</option></select></label>
 <label className={styles.trainingField}>Área (m²)<input inputMode="decimal" value={area} onChange={e=>change(setArea,e.target.value)} placeholder="Ex.: 15"/></label>
 <label className={styles.trainingField}>Altura (m)<input inputMode="decimal" value={height} onChange={e=>change(setHeight,e.target.value)} placeholder="Ex.: 2,70"/></label>
 <label className={styles.trainingField}>Pessoas no uso habitual<input inputMode="numeric" value={people} onChange={e=>change(setPeople,e.target.value)} placeholder="Ex.: 2"/></label>
 <label className={styles.trainingField}>Eletrônicos ligados com frequência<input inputMode="numeric" value={electronics} onChange={e=>change(setElectronics,e.target.value)} placeholder="Ex.: 1"/></label>
 <label className={styles.trainingField}>Sol direto<select value={sun} onChange={e=>change(setSun,e.target.value)}><option value="">A confirmar</option><option value="none">Não</option><option value="direct">Sim</option></select></label>
 </div>
 {result.status==="preliminary"&&<><strong>{result.low.toLocaleString("pt-BR")}{result.low!==result.high?" a "+result.high.toLocaleString("pt-BR"):""} BTU/h (aproximação)</strong><p><a href={result.reference} target="_blank" rel="noreferrer">Referência de cálculo LG Brasil</a></p></>}
 <p role="status">{result.notice}</p>
 {canDraft&&result.status==="preliminary"&&<><label className={styles.learningPrivacy}><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Conferi os dados do ambiente.</label><button type="button" className={styles.trainingSecondary} disabled={!draft} onClick={()=>draft&&onDraft(draft)}>Inserir orientação no rascunho</button>{onCatalogSearch&&<><p>Consulte a classe de capacidade no catálogo real. A seleção do equipamento e a disponibilidade precisam de conferência; não há reserva.</p><button type="button" className={styles.trainingSecondary} disabled={!catalogHint} onClick={()=>catalogHint&&onCatalogSearch(catalogHint.query)}>{catalogHint?"Consultar catálogo de "+catalogHint.capacity.toLocaleString("pt-BR")+" BTU/h":"Confirme os dados para consultar equipamentos"}</button></>}</>}
 </details>;
}
