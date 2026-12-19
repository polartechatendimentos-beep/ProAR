"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calculator, CheckCircle2, CircleDollarSign, Package, Plus, Save, Trash2 } from "lucide-react";
import "./work-material-planning.css";

import { calculateWorkMaterials, materialPurchases, parseWorkMaterialPlan, RESERVA_MATERIAL_PLANNING, sameMaterialPlan, type WorkMaterialPlanning, type WorkMaterialHistory, type WorkMaterialKey } from "@/lib/work-material-plan";
export { RESERVA_MATERIAL_PLANNING, type WorkMaterialPlanning } from "@/lib/work-material-plan";

const money=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const qty=(value:number,digits=2)=>value.toLocaleString("pt-BR",{minimumFractionDigits:0,maximumFractionDigits:digits});

export type WorkPlanningSaveResult={ok:true}|{ok:false;message:string;conflict?:boolean};
export function WorkMaterialPlanningPanel({planning,history=[],draftKey,totalHouses,onSave}:{planning?:WorkMaterialPlanning;history?:WorkMaterialHistory[];draftKey:string;totalHouses:number;onSave:(next:WorkMaterialPlanning,previous:WorkMaterialPlanning)=>Promise<WorkPlanningSaveResult>}){
  const committed=planning??RESERVA_MATERIAL_PLANNING;
  const [draft,updateDraft]=useState(committed);
  const [saving,setSaving]=useState(false);
  const [notice,setNotice]=useState("");
  const [ready,setReady]=useState(false);
  const [pending,setPending]=useState(false);
  const [stored,setStored]=useState(false);
  const [conflict,setConflict]=useState(false);
  const active=useRef({draft:committed,previous:committed,dirty:false,busy:false});
  useEffect(()=>{
    const state=active.current;
    if(!state.dirty&&!state.busy){
      try{
        const local=JSON.parse(localStorage.getItem(draftKey)||"null");
        const restored=parseWorkMaterialPlan(local?.draft), previous=parseWorkMaterialPlan(local?.previous);
        if(restored&&previous&&!sameMaterialPlan(restored,committed)){
          active.current={draft:restored,previous,dirty:true,busy:false};
          updateDraft(restored);setPending(true);setStored(true);setNotice("Rascunho recuperado neste aparelho.");
          setConflict(!sameMaterialPlan(previous,committed));
          setReady(true);return;
        }
        if(local&&restored&&sameMaterialPlan(restored,committed))localStorage.removeItem(draftKey);
      }catch{}
      active.current={draft:committed,previous:committed,dirty:false,busy:false};
      updateDraft(committed);
    }else if(state.dirty&&!state.busy&&!sameMaterialPlan(state.previous,committed))setConflict(true);
    setReady(true);
  },[committed,draftKey]);
  const setDraft=(change:(current:WorkMaterialPlanning)=>WorkMaterialPlanning)=>{
    const state=active.current;
    if(state.busy||!ready)return;
    const next=change(state.draft);
    state.draft=next;state.dirty=!sameMaterialPlan(state.previous,next);
    updateDraft(next);setPending(state.dirty);setNotice("");
    try{
      if(state.dirty)localStorage.setItem(draftKey,JSON.stringify({draft:next,previous:state.previous}));
      else localStorage.removeItem(draftKey);
      setStored(state.dirty);
    }catch{setStored(false);}
  };
  const discard=()=>{
    if(!window.confirm("Descartar as alterações não salvas e carregar a versão confirmada?"))return;
    try{localStorage.removeItem(draftKey);}catch{}
    active.current={draft:committed,previous:committed,dirty:false,busy:false};
    updateDraft(committed);setPending(false);setConflict(false);setStored(false);setNotice("");
  };
  const calc=useMemo(()=>calculateWorkMaterials(draft),[draft]);
  const purchases=useMemo(()=>materialPurchases(draft),[draft]);
  const setNumber=(key:Exclude<keyof WorkMaterialPlanning,"environments"|"materialCoverage">,value:string)=>setDraft(current=>({...current,[key]:Math.min(100_000_000,Math.max(0,Number(value)||0))}));
  const setSupply=(key:WorkMaterialKey,column:"stock"|"incoming",value:string)=>setDraft(current=>({
    ...current,materialCoverage:{...current.materialCoverage,[key]:{stock:0,incoming:0,...current.materialCoverage?.[key],[column]:Math.min(100_000_000,Math.max(0,Number(value)||0))}},
  }));
  const save=async()=>{
    const state=active.current;
    if(state.busy||!state.dirty||conflict)return;
    state.busy=true;setSaving(true);setNotice("");
    try{
      const result=await onSave(state.draft,state.previous);
      if(result.ok){
        state.dirty=false;state.previous=state.draft;setPending(false);setStored(false);setConflict(false);
        try{localStorage.removeItem(draftKey);}catch{}
        setNotice("Planejamento salvo com sucesso.");
      }else{setNotice(result.message);if(result.conflict)setConflict(true);}
    }catch{setNotice("Não consegui confirmar o salvamento. Tente novamente.");}
    finally{state.busy=false;setSaving(false);}
  };
  return <section className="material-planning">
    <header className="material-planning-head"><div><span><Calculator size={17}/> PLANEJAMENTO DE MATERIAIS</span><h3>Consumo e custo para concluir a obra</h3><p>Composição configurável por obra. Metros, pesos, preços e quantidades podem ser diferentes em cada empreendimento.</p></div><button type="button" className="primary-btn" onClick={()=>void save()} disabled={saving||!ready||!pending||conflict}><Save size={15}/>{saving?"Salvando...":"Salvar planejamento"}</button></header>
    {(notice||pending||conflict)&&<div className="material-notice material-draft-notice" role="status">
      {notice&&<p>{notice}</p>}
      {pending&&<p><b>Pendente de salvar.</b> {stored?"Rascunho guardado neste aparelho.":"Alterações mantidas apenas nesta tela."}</p>}
      {conflict&&<p>A versão salva mudou. Anote o que deseja reaplicar antes de carregar a versão atual.</p>}
      {(pending||conflict)&&<button type="button" disabled={saving} onClick={discard}>{conflict?"Carregar versão atual":"Descartar rascunho"}</button>}
    </div>}
    <div className="material-planning-kpis"><article><small>CASAS DA OBRA</small><strong>{totalHouses}</strong><em>casas, sem as áreas comuns</em></article><article><small>FRIGORÍGENA PENDENTE</small><strong>{draft.remainingFridgeHouses}</strong><em>casas para cálculo</em></article><article><small>EXAUSTÃO PENDENTE</small><strong>{draft.remainingExhaustPipeHouses}</strong><em>casas com tubulação</em></article><article><small>CUSTO PROJETADO</small><strong>{money(calc.total)}</strong><em>materiais desta composição</em></article></div>
    <div className="material-planning-grid">
      <section><h4>Casas pendentes por etapa</h4><div className="material-fields three"><label>Frigorígena<input readOnly={saving||!ready} type="number" min="0" value={draft.remainingFridgeHouses} onChange={e=>setNumber("remainingFridgeHouses",e.target.value)}/></label><label>Tubulação exaustão<input readOnly={saving||!ready} type="number" min="0" value={draft.remainingExhaustPipeHouses} onChange={e=>setNumber("remainingExhaustPipeHouses",e.target.value)}/></label><label>Exaustor/acabamento<input readOnly={saving||!ready} type="number" min="0" value={draft.remainingExhaustFinishHouses} onChange={e=>setNumber("remainingExhaustFinishHouses",e.target.value)}/></label></div></section>
      <section><h4>Preços e conversões</h4><div className="material-fields"><label>Cobre (R$/kg)<input readOnly={saving||!ready} type="number" step=".01" value={draft.copperKgPrice} onChange={e=>setNumber("copperKgPrice",e.target.value)}/></label><label>1/4 kg/m<input readOnly={saving||!ready} type="number" step=".001" value={draft.copperQuarterKgPerMeter} onChange={e=>setNumber("copperQuarterKgPerMeter",e.target.value)}/></label><label>3/8 kg/m<input readOnly={saving||!ready} type="number" step=".001" value={draft.copperThreeEighthKgPerMeter} onChange={e=>setNumber("copperThreeEighthKgPerMeter",e.target.value)}/></label><label>Isol. 1/4 R$/m<input readOnly={saving||!ready} type="number" step=".01" value={draft.insulationQuarterPriceMeter} onChange={e=>setNumber("insulationQuarterPriceMeter",e.target.value)}/></label><label>Isol. 3/8 R$/m<input readOnly={saving||!ready} type="number" step=".01" value={draft.insulationThreeEighthPriceMeter} onChange={e=>setNumber("insulationThreeEighthPriceMeter",e.target.value)}/></label><label>PP R$/m<input readOnly={saving||!ready} type="number" step=".01" value={draft.ppPriceMeter} onChange={e=>setNumber("ppPriceMeter",e.target.value)}/></label><label>Margem de perda %<input readOnly={saving||!ready} type="number" step=".1" value={draft.lossPercent} onChange={e=>setNumber("lossPercent",e.target.value)}/></label></div></section>
    </div>
    <section className="material-environments">
      <header>
        <div><h4>Composição frigorígena por casa</h4><small>A metragem vale para cada linha de cobre e isolamento (1/4 e 3/8). O cabo PP recebe +1 m por ambiente.</small></div>
        <button type="button" disabled={saving||!ready||draft.environments.length>=200} onClick={()=>setDraft(current=>({...current,environments:[...current.environments,{id:crypto.randomUUID(),name:"Novo ambiente",copperMeters:1}]}))}><Plus size={15}/> Adicionar ambiente</button>
      </header>
      <ul className="material-room-list">
        {draft.environments.map((item,index)=><li key={item.id} className="material-room">
          <label>Ambiente<input readOnly={saving||!ready} value={item.name} maxLength={150} onChange={e=>setDraft(current=>({...current,environments:current.environments.map((row,i)=>i===index?{...row,name:e.target.value}:row)}))}/></label>
          <label>Por linha (m)<input readOnly={saving||!ready} type="number" min="0" step=".1" value={item.copperMeters} onChange={e=>setDraft(current=>({...current,environments:current.environments.map((row,i)=>i===index?{...row,copperMeters:Math.max(0,Number(e.target.value)||0)}:row)}))}/></label>
          <div><small>Cabo PP</small><strong>{qty(item.copperMeters+1)} m</strong></div>
          <button type="button" className="material-remove-room" aria-label={`Remover ambiente ${item.name || index+1}`} disabled={saving||!ready||draft.environments.length===1} onClick={()=>setDraft(current=>({...current,environments:current.environments.filter((_,i)=>i!==index)}))}><Trash2 size={16}/></button>
        </li>)}
      </ul>
      <footer className="material-room-totals"><strong>Total por casa</strong><span>Cobre e isolamento: <b>{qty(calc.baseMeters)} m por linha</b></span><span>Cabo PP: <b>{qty(calc.ppMeters)} m</b></span></footer>
    </section>
    <section className="material-exhaust"><h4>Composição da exaustão</h4><div className="material-fields"><label>Exaustor / tubulação forçada R$/un.<input readOnly={saving||!ready} type="number" step=".01" value={draft.exhaustUnitPrice} onChange={e=>setNumber("exhaustUnitPrice",e.target.value)}/></label><label>Acabamento externo R$/un.<input readOnly={saving||!ready} type="number" step=".01" value={draft.exhaustFinishUnitPrice} onChange={e=>setNumber("exhaustFinishUnitPrice",e.target.value)}/></label><label>Tubulação exaustão R$/m<input readOnly={saving||!ready} type="number" step=".01" value={draft.exhaustPipePriceMeter} onChange={e=>setNumber("exhaustPipePriceMeter",e.target.value)}/></label><label>Metros por casa<input readOnly={saving||!ready} type="number" step=".1" value={draft.exhaustPipeMetersPerHouse} onChange={e=>setNumber("exhaustPipeMetersPerHouse",e.target.value)}/></label></div></section>
    <section className="material-summary"><header><div><CircleDollarSign size={18}/><span><b>Necessidade projetada</b><small>Conversão automática de kg ↔ metros para o cobre.</small></span></div></header><div className="material-summary-list">
      <article><span><Package size={15}/><b>Cobre 1/4</b></span><em>{qty(calc.copperMeters)} m • {qty(calc.qKg)} kg</em><strong>{money(calc.qCopper)}</strong></article>
      <article><span><Package size={15}/><b>Cobre 3/8</b></span><em>{qty(calc.copperMeters)} m • {qty(calc.eKg)} kg</em><strong>{money(calc.eCopper)}</strong></article>
      <article><span><Package size={15}/><b>Isolamento 1/4</b></span><em>{qty(calc.copperMeters)} m</em><strong>{money(calc.qIns)}</strong></article>
      <article><span><Package size={15}/><b>Isolamento 3/8</b></span><em>{qty(calc.copperMeters)} m</em><strong>{money(calc.eIns)}</strong></article>
      <article><span><Package size={15}/><b>Cabo PP</b></span><em>{qty(calc.ppTotal)} m</em><strong>{money(calc.pp)}</strong></article>
      <article><span><Package size={15}/><b>Exaustor / tubulação forçada</b></span><em>{calc.exhaustUnits} un.</em><strong>{money(calc.exhaust)}</strong></article>
      <article><span><Package size={15}/><b>Acabamento externo</b></span><em>{calc.exhaustUnits} un.</em><strong>{money(calc.finish)}</strong></article>
      <article><span><Package size={15}/><b>Tubulação de exaustão</b></span><em>{qty(calc.pipeMeters)} m</em><strong>{money(calc.pipe)}</strong></article>
    </div><footer><span><CheckCircle2 size={16}/> Total previsto dos materiais configurados</span><strong>{money(calc.total)}</strong></footer></section>
    <details className="material-summary material-purchases">
      <summary>Lista de compras · estimativa de {money(purchases.reduce((total,row)=>total+row.estimated,0))}</summary>
      <p>Informe apenas o material reservado para esta obra e os pedidos pendentes de entrega. Ao receber um pedido, retire a quantidade de “A receber” antes de somá-la ao estoque. Esta lista não movimenta estoque nem cria pedidos.</p>
      <div className="material-purchase-list">
        {purchases.map(row=><article key={row.key}>
          <h4>{row.label} <small>· {row.unit}</small></h4>
          <p>Necessidade: <b>{qty(row.required,3)} {row.unit}</b></p>
          <div className="material-fields">
            <label>Em estoque ({row.unit})<input type="number" min="0" step="any" readOnly={saving||!ready} value={draft.materialCoverage?.[row.key]?.stock??0} onChange={e=>setSupply(row.key,"stock",e.target.value)}/></label>
            <label>A receber ({row.unit})<input type="number" min="0" step="any" readOnly={saving||!ready} value={draft.materialCoverage?.[row.key]?.incoming??0} onChange={e=>setSupply(row.key,"incoming",e.target.value)}/></label>
          </div>
          <ul><li>Separar do estoque: <b>{qty(row.stock,3)} {row.unit}</b></li><li>Aguardar entrega: <b>{qty(row.incoming,3)} {row.unit}</b></li><li>Comprar: <b>{qty(row.buy,3)} {row.unit}</b> · {money(row.estimated)}</li></ul>
        </article>)}
      </div>
    </details>
    <details className="material-summary material-history">
      <summary>Histórico do planejamento{history.length? ` · últimas ${history.length} alterações`:""}</summary>
      {!history.length?<p>Nenhuma alteração registrada ainda.</p>:<ol>{history.map((item,i)=><li key={`${item.at}-${i}`}>
        <strong>{item.author}</strong> <time dateTime={item.at}>{new Date(item.at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</time>
        <p>Total projetado: {money(item.beforeTotal)} → {money(item.afterTotal)}</p>
        <ul>{item.changes.map((change,k)=><li key={k}>{change.label}: <b>{typeof change.before==="number"?qty(change.before,4):change.before} → {typeof change.after==="number"?qty(change.after,4):change.after}</b></li>)}</ul>
      </li>)}</ol>}
    </details>
  </section>;
}
