"use client";

import { useEffect, useMemo, useState } from "react";
import { Calculator, CheckCircle2, CircleDollarSign, Package, Plus, Save, Trash2 } from "lucide-react";
import "./work-material-planning.css";
import {WorkStageCompositionEditor} from "./WorkStageCompositionEditor";
import {WorkMaterialSourcePanel} from "./WorkMaterialSourcePanel";
import {workStockLocations} from "@/lib/work-located-stock";
import type {MaterialPlanningHistoryEntry} from "@/lib/work-material-history";
import {reconcileMaterialEditor,hasMaterialConflict,rebaseMaterialEditor,sameMaterialPlan,type MaterialEditor} from "@/lib/work-material-draft";

import {emptyWorkMaterialPlanning,estimateWorkMaterials,estimateWorkPurchases,workPurchasePriorities,workPlanningBusinessDate,transferIncomingToReserved,compatibleMaterialCost,MATERIAL_KEYS,MATERIAL_LABELS,type MaterialKey,type WorkPurchaseFlag,type WorkMaterialCoverageEntry,type WorkMaterialPlanning} from "@/lib/work-material-estimate";
export type {WorkMaterialEnvironment,WorkMaterialPlanning} from "@/lib/work-material-estimate";
export const RESERVA_MATERIAL_PLANNING:WorkMaterialPlanning={
  remainingFridgeHouses:42,
  remainingExhaustPipeHouses:42,
  remainingExhaustFinishHouses:42,
  lossPercent:0,
  copperKgPrice:129,
  copperQuarterKgPerMeter:0.150,
  copperThreeEighthKgPerMeter:0.203,
  insulationQuarterPriceMeter:1.70,
  insulationThreeEighthPriceMeter:1.80,
  ppPriceMeter:7.50,
  exhaustUnitPrice:89,
  exhaustFinishUnitPrice:25,
  exhaustPipePriceMeter:7,
  exhaustPipeMetersPerHouse:8,
  environments:[
    {id:"sala",name:"Sala",copperMeters:2.5},
    {id:"quarto-frente",name:"Quarto frente",copperMeters:10},
    {id:"quarto-meio",name:"Quarto meio",copperMeters:2},
    {id:"quarto-fundo",name:"Quarto fundo",copperMeters:2},
    {id:"home",name:"Home",copperMeters:6},
  ],
};

const money=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const qty=(value:number,digits=2)=>value.toLocaleString("pt-BR",{minimumFractionDigits:0,maximumFractionDigits:digits});
const purchaseFlagLabels:Record<WorkPurchaseFlag,string>={overdue:"Entrega prevista em atraso",today:"Prevista para hoje",upcoming:"Prevista em até 3 dias",buy:"Falta comprar",missingDate:"Sem previsão",missingReference:"Sem referência do pedido",missingPrice:"Preço a conferir"};
const purchaseFlagTone:Record<WorkPurchaseFlag,string>={overdue:"danger",today:"info",upcoming:"info",buy:"warning",missingDate:"warning",missingReference:"neutral",missingPrice:"warning"};

export function WorkMaterialPlanningPanel({planning,totalHouses,unitIds=[],onSave,catalogProducts=[],history=[],sourceProducts=[],sourcePurchases=[],sourceWorks=[],sourceLedger=[],purchaseSourceStatus}:{planning?:WorkMaterialPlanning;history?:MaterialPlanningHistoryEntry[];sourceProducts?:Record<string,unknown>[];sourcePurchases?:Record<string,unknown>[];sourceWorks?:Record<string,unknown>[];sourceLedger?:Record<string,unknown>[];purchaseSourceStatus?:"synced"|"offline"|"pending";totalHouses:number;unitIds?:string[];onSave:(next:WorkMaterialPlanning)=>Promise<boolean>|boolean;catalogProducts?:{id:string;name:string;cost?:number;unitOfMeasure?:string;status?:string}[]}){
  const locationOptions=useMemo(()=>workStockLocations(sourceWorks),[sourceWorks]);
  const historyEntries=Array.isArray(history)?history.filter(entry=>entry&&typeof entry.author==="string"&&typeof entry.at==="string"&&Number.isSafeInteger(entry.revision)&&Array.isArray(entry.changes)&&entry.changes.every(change=>change&&typeof change.label==="string"&&typeof change.before==="string"&&typeof change.after==="string")).slice(0,30):[];
  const server=useMemo(()=>planning??emptyWorkMaterialPlanning(),[planning]);
  const [editor,setEditor]=useState<MaterialEditor>(()=>({base:server,draft:server}));
  const draft=editor.draft;
  const setDraft=(fn:(current:WorkMaterialPlanning)=>WorkMaterialPlanning)=>setEditor(current=>({...current,draft:fn(current.draft)}));
  const setCoverage=(key:MaterialKey,patch:Partial<WorkMaterialCoverageEntry>)=>setDraft(current=>({...current,materialCoverage:{...current.materialCoverage,[key]:{reserved:0,incoming:0,...current.materialCoverage?.[key],...patch}}}));
  const [saving,setSaving]=useState(false),[notice,setNotice]=useState(""),[material,setMaterial]=useState<MaterialKey>("copperQuarter"),[productId,setProductId]=useState("");
  const [receiptMaterial,setReceiptMaterial]=useState<MaterialKey>("copperQuarter"),[receiptQuantity,setReceiptQuantity]=useState("");
  const conflict=hasMaterialConflict(editor,server);
  const refreshing=!sameMaterialPlan(editor.base,server)&&!conflict;
  const dirty=!sameMaterialPlan(editor.base,draft);
  const rebased=conflict?rebaseMaterialEditor(editor,server):null;
  useEffect(()=>setEditor(current=>reconcileMaterialEditor(current,server)),[server]);
  const receive=()=>{const next=transferIncomingToReserved(draft,receiptMaterial,Number(receiptQuantity));if(!next){setNotice("Informe uma quantidade positiva que não ultrapasse o material a receber, na unidade indicada.");return;}setDraft(()=>next);setReceiptQuantity("");setNotice("Recebimento parcial aplicado à previsão. Salve o planejamento para confirmar.");};
  const reapply=()=>{if(!rebased)return;
    if(rebased.conflicts.length&&!window.confirm(`Existem ${rebased.conflicts.length} campos alterados por você e por outro operador. Reaplicar sua edição nesses campos? Revise os valores antes de salvar.`))return;
    setEditor(rebased.editor);setNotice("Rascunho reaplicado à versão recente. Revise os valores antes de salvar.");
  };
  const calc=useMemo(()=>estimateWorkMaterials(draft,totalHouses),[draft,totalHouses]);
  const purchases=useMemo(()=>estimateWorkPurchases(draft,calc),[draft,calc]);
  const [today,setToday]=useState(()=>workPlanningBusinessDate());
  const [purchaseFilter,setPurchaseFilter]=useState<"all"|"attention"|"overdue"|"buy">("all");
  useEffect(()=>{const refresh=()=>setToday(workPlanningBusinessDate());const timer=window.setInterval(refresh,60000);window.addEventListener("focus",refresh);return()=>{window.clearInterval(timer);window.removeEventListener("focus",refresh);};},[]);
  const priorities=useMemo(()=>workPurchasePriorities(draft,calc,today),[draft,calc,today]);
  const priorityRows=priorities.usable?priorities.rows:purchases.rows.map(row=>({...row,flags:[] as WorkPurchaseFlag[],expectedDate:"",days:null,priority:99}));
  const visiblePurchases=priorityRows.filter(row=>!priorities.usable||purchaseFilter==="all"||(purchaseFilter==="attention"?row.flags.length>0:row.flags.includes(purchaseFilter)));
  const edit=(fn:(current:WorkMaterialPlanning)=>WorkMaterialPlanning)=>setDraft(current=>({...fn(current),quantitiesConfirmed:false}));
  const setNumber=(key:keyof WorkMaterialPlanning,value:string)=>edit(current=>({...current,[key]:Number(value)||0}));
  const fieldByMaterial:Record<MaterialKey,keyof WorkMaterialPlanning>={copperQuarter:"copperQuarterKgPrice",copperThreeEighth:"copperThreeEighthKgPrice",insulationQuarter:"insulationQuarterPriceMeter",insulationThreeEighth:"insulationThreeEighthPriceMeter",pp:"ppPriceMeter",exhaust:"exhaustUnitPrice",finish:"exhaustFinishUnitPrice",exhaustPipe:"exhaustPipePriceMeter"};
  const candidates=catalogProducts.filter(product=>compatibleMaterialCost(product,material)!==null);
  const selectedProduct=candidates.find(product=>product.id===productId);
  const lineCost=(key:MaterialKey)=>{const row=calc.rows.find(item=>item.key===key);return row?.cost===null||row?.cost===undefined?"—":money(row.cost);};
  const save=async()=>{if(conflict||refreshing||saving)return;if(calc.errors.length){setNotice(calc.errors.join(" "));return;}setSaving(true);setNotice("");try{const ok=await onSave(draft);setNotice(ok?"Planejamento salvo com sucesso.":"Não foi possível salvar o planejamento. Suas alterações permanecem nesta tela.");}catch{setNotice("Não foi possível confirmar o salvamento. Suas alterações permanecem nesta tela.");}finally{setSaving(false);}};
  return <section className="material-planning">
    <header className="material-planning-head"><div><span><Calculator size={17}/> PLANEJAMENTO DE MATERIAIS</span><h3>Consumo e custo para concluir a obra</h3><p>Composição configurável por obra. Metros, pesos, preços e quantidades podem ser diferentes em cada empreendimento.</p></div><button type="button" className="primary-btn" onClick={()=>void save()} disabled={saving||conflict||refreshing||calc.errors.length>0}><Save size={15}/>{saving?"Salvando...":"Salvar planejamento"}</button></header>
    {notice&&<div className="material-notice" role="status">{notice}</div>}
    {conflict?<div className="material-notice" role="alert"><b>Outra versão foi carregada. Seu rascunho foi preservado.</b><p>Reaplique suas alterações à versão atual ou descarte o rascunho. Nenhum dado será enviado até você revisar e salvar.</p><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" className="primary-btn" disabled={saving} onClick={reapply}>Reaplicar meu rascunho{rebased?.conflicts.length?` (${rebased.conflicts.length} conflitos)`:""}</button><button type="button" className="outline-btn" disabled={saving} onClick={()=>{if(window.confirm("Descartar as alterações não salvas e carregar a versão atual?")){setEditor({base:server,draft:server});setNotice("Versão atual carregada.");}}}>Carregar versão atual</button></div></div>:dirty&&<small role="status">Alterações ainda não salvas.</small>}
    <fieldset disabled={saving||conflict||refreshing} className="material-editor-fields">
    <div className="material-planning-kpis"><article><small>CASAS DA OBRA</small><strong>{totalHouses}</strong><em>casas, sem as áreas comuns</em></article><article><small>FRIGORÍGENA PENDENTE</small><strong>{draft.remainingFridgeHouses}</strong><em>casas para cálculo</em></article><article><small>EXAUSTÃO PENDENTE</small><strong>{draft.remainingExhaustPipeHouses}</strong><em>casas com tubulação</em></article><article><small>{draft.stageCompositions?.length?"REFERÊNCIA PADRÃO":"CUSTO PROJETADO"}</small><strong>{draft.stageCompositions?.length?"Consultar consolidado":calc.total===null?"A conferir":money(calc.total)}</strong><em>{draft.stageCompositions?.length?"Fichas personalizadas substituem etapas":calc.complete?"materiais desta composição":"subtotal conhecido "+money(calc.knownTotal)}</em></article></div>
    <div className="material-planning-grid">
      <section><h4>Casas pendentes por etapa</h4><div className="material-fields three"><label>Frigorígena<input type="number" min="0" value={draft.remainingFridgeHouses} onChange={e=>setNumber("remainingFridgeHouses",e.target.value)}/></label><label>Tubulação exaustão<input type="number" min="0" value={draft.remainingExhaustPipeHouses} onChange={e=>setNumber("remainingExhaustPipeHouses",e.target.value)}/></label><label>Exaustor/acabamento<input type="number" min="0" value={draft.remainingExhaustFinishHouses} onChange={e=>setNumber("remainingExhaustFinishHouses",e.target.value)}/></label></div></section>
      <section><h4>Preços e conversões</h4><div className="material-fields"><label>Cobre (R$/kg)<input type="number" step=".01" value={draft.copperKgPrice} onChange={e=>setNumber("copperKgPrice",e.target.value)}/></label><label>Cobre 1/4 R$/kg (opcional)<input type="number" min="0" step=".01" value={draft.copperQuarterKgPrice??""} placeholder="Usa preço geral" onChange={e=>edit(current=>({...current,copperQuarterKgPrice:e.target.value===""?undefined:Number(e.target.value)}))}/></label><label>Cobre 3/8 R$/kg (opcional)<input type="number" min="0" step=".01" value={draft.copperThreeEighthKgPrice??""} placeholder="Usa preço geral" onChange={e=>edit(current=>({...current,copperThreeEighthKgPrice:e.target.value===""?undefined:Number(e.target.value)}))}/></label><label>1/4 kg/m<input type="number" step=".001" value={draft.copperQuarterKgPerMeter} onChange={e=>setNumber("copperQuarterKgPerMeter",e.target.value)}/></label><label>3/8 kg/m<input type="number" step=".001" value={draft.copperThreeEighthKgPerMeter} onChange={e=>setNumber("copperThreeEighthKgPerMeter",e.target.value)}/></label><label>Isol. 1/4 R$/m<input type="number" step=".01" value={draft.insulationQuarterPriceMeter} onChange={e=>setNumber("insulationQuarterPriceMeter",e.target.value)}/></label><label>Isol. 3/8 R$/m<input type="number" step=".01" value={draft.insulationThreeEighthPriceMeter} onChange={e=>setNumber("insulationThreeEighthPriceMeter",e.target.value)}/></label><label>PP R$/m<input type="number" step=".01" value={draft.ppPriceMeter} onChange={e=>setNumber("ppPriceMeter",e.target.value)}/></label><label>Margem de perda %<input type="number" step=".1" value={draft.lossPercent} onChange={e=>setNumber("lossPercent",e.target.value)}/></label></div></section>
    </div>
    {catalogProducts.length>0&&<details className="material-environments"><summary><b>Consultar custo do catálogo</b></summary><p>Selecione o produto cadastrado e a unidade compatível. Nenhuma alteração no estoque ou valor do produto será feita.</p><div className="material-fields"><label>Material<select value={material} onChange={e=>{setMaterial(e.target.value as MaterialKey);setProductId("");}}>{MATERIAL_KEYS.map(key=><option key={key} value={key}>{MATERIAL_LABELS[key]}</option>)}</select></label><label>Produto com custo e unidade compatíveis<select value={productId} onChange={e=>setProductId(e.target.value)}><option value="">Selecione</option>{candidates.map(product=><option key={product.id} value={product.id}>{product.name} · {money(product.cost??0)}/{product.unitOfMeasure}</option>)}</select></label></div><button type="button" className="outline-btn" disabled={!selectedProduct} onClick={()=>{if(selectedProduct){const cost=compatibleMaterialCost(selectedProduct,material);if(cost!==null)setNumber(fieldByMaterial[material],String(cost));}}}>Carregar custo no planejamento</button>{!candidates.length&&<small>Nenhum produto possui custo positivo e unidade compatível cadastrados.</small>}</details>}
    <section className="material-environments">
      <header>
        <div><h4>Composição frigorígena por casa</h4><small>A metragem vale para cada linha de cobre e isolamento (1/4 e 3/8). O cabo PP recebe +1 m por ambiente.</small></div>
        <button type="button" onClick={()=>edit(current=>({...current,environments:[...current.environments,{id:crypto.randomUUID(),name:"Novo ambiente",copperMeters:1}]}))}><Plus size={15}/> Adicionar ambiente</button>
      </header>
      <ul className="material-room-list">
        {draft.environments.map((item,index)=><li key={item.id} className="material-room">
          <label>Ambiente<input value={item.name} onChange={e=>edit(current=>({...current,environments:current.environments.map((row,i)=>i===index?{...row,name:e.target.value}:row)}))}/></label>
          <label>Por linha (m)<input type="number" min="0" step=".1" value={item.copperMeters} onChange={e=>edit(current=>({...current,environments:current.environments.map((row,i)=>i===index?{...row,copperMeters:Number(e.target.value)||0}:row)}))}/></label>
          <div><small>Cabo PP</small><strong>{qty(item.copperMeters+1)} m</strong></div>
          <button type="button" className="material-remove-room" aria-label={`Remover ambiente ${item.name || index+1}`} onClick={()=>edit(current=>({...current,environments:current.environments.filter((_,i)=>i!==index)}))}><Trash2 size={16}/></button>
        </li>)}
      </ul>
      <footer className="material-room-totals"><strong>Total por casa</strong><span>Cobre e isolamento: <b>{qty(calc.baseMeters)} m por linha</b></span><span>Cabo PP: <b>{qty(calc.ppMeters)} m</b></span></footer>
    </section>
    <section className="material-exhaust"><h4>Composição da exaustão</h4><div className="material-fields"><label>Exaustor / tubulação forçada R$/un.<input type="number" step=".01" value={draft.exhaustUnitPrice} onChange={e=>setNumber("exhaustUnitPrice",e.target.value)}/></label><label>Acabamento externo R$/un.<input type="number" step=".01" value={draft.exhaustFinishUnitPrice} onChange={e=>setNumber("exhaustFinishUnitPrice",e.target.value)}/></label><label>Tubulação exaustão R$/m<input type="number" step=".01" value={draft.exhaustPipePriceMeter} onChange={e=>setNumber("exhaustPipePriceMeter",e.target.value)}/></label><label>Metros por casa<input type="number" step=".1" value={draft.exhaustPipeMetersPerHouse} onChange={e=>setNumber("exhaustPipeMetersPerHouse",e.target.value)}/></label></div></section>
    <WorkStageCompositionEditor value={draft.stageCompositions??[]} products={sourceProducts} unitIds={unitIds} enabled={purchaseSourceStatus==="synced"} onChange={stageCompositions=>edit(current=>({...current,stageCompositions}))}/>
    <section className="material-environments"><h4>Materiais fornecidos pelo cliente</h4><div className="material-fields">{MATERIAL_KEYS.map(key=><label key={key}><span><input type="checkbox" checked={draft.customerSuppliedMaterials?.includes(key)??false} onChange={e=>edit(current=>({...current,customerSuppliedMaterials:e.target.checked?[...new Set([...(current.customerSuppliedMaterials||[]),key])]:(current.customerSuppliedMaterials||[]).filter(k=>k!==key)}))}/> {MATERIAL_LABELS[key]}</span></label>)}</div><label><input type="checkbox" checked={draft.quantitiesConfirmed===true} onChange={e=>setDraft(current=>({...current,quantitiesConfirmed:e.target.checked}))}/> Confirmei as quantidades, preços e materiais que não terão custo para a empresa.</label>{calc.errors.map(error=><p role="alert" key={error}>{error}</p>)}{calc.issues.map(issue=><p role="status" key={issue}>{issue}</p>)}</section>
    <details className="material-environments material-purchases"><summary><b>{draft.stageCompositions?.length?"Cobertura padrão — não somar ao consolidado":"Lista de compras prevista"}</b>{priorities.usable&&priorities.attention>0&&<span className="material-priority-count"> · {priorities.attention} item(ns) para conferir</span>}</summary>
      <p>Informe somente o estoque já reservado para esta obra e o material a receber confirmado, sempre na unidade exibida. Campos zerados significam que nenhuma cobertura foi considerada. Esta simulação não baixa estoque, não cria pedidos e não reduz o custo total da obra.</p>
      {purchaseSourceStatus&&<section className="material-priority-panel" aria-label="Localização de estoque da obra"><h4>Localização de estoque da obra</h4><label>Cadastro de Obra no Livro de Estoque<select value={draft.inventoryLocationId??""} disabled={purchaseSourceStatus!=="synced"} onChange={e=>setDraft(current=>({...current,inventoryLocationId:e.target.value}))}><option value="">Não vinculada</option>{draft.inventoryLocationId&&!locationOptions.some(row=>row.id===draft.inventoryLocationId)&&<option value={draft.inventoryLocationId} disabled>Localização a conferir</option>}{locationOptions.map(row=><option key={String(row.id)} value={String(row.id)}>{String(row.name??row.id)} · {String(row.id)}</option>)}</select></label><small>Selecione pelo código real de destino do estoque. O saldo é consultivo e não altera reserva, compra ou movimentação. {purchaseSourceStatus!=="synced"?"Aguardando base sincronizada.":!locationOptions.length?"Nenhuma localização de obra cadastrada.":""}</small></section>}
      <section className="material-priority-panel" aria-label="Prioridades das compras">
        <header><h4>Prioridades de compras</h4><small>{priorities.usable?(priorities.provisional||dirty?"Simulação provisória • revise e salve os dados":"Segundo o planejamento salvo"):"Revise os dados inválidos antes de classificar."}</small></header>
        {priorities.usable&&<><div className="material-priority-totals"><span data-tone="danger"><b>{priorities.overdue}</b> atrasadas</span><span data-tone="info"><b>{priorities.dueToday+priorities.upcoming}</b> próximas (0–3 dias)</span><span data-tone="warning"><b>{priorities.buy}</b> falta comprar</span><span data-tone="neutral"><b>{priorities.review}</b> a conferir</span></div><small>Datas e referências informadas manualmente. Não confirmam entrega ou estoque real.</small><label>Exibir<select value={purchaseFilter} onChange={e=>setPurchaseFilter(e.target.value as typeof purchaseFilter)}><option value="all">Todos os materiais</option><option value="attention">Com pendências / próximas entregas</option><option value="overdue">Entregas atrasadas</option><option value="buy">Falta comprar</option></select></label></>}
      </section>
      {!visiblePurchases.length&&<p role="status">Nenhum material neste filtro.</p>}
      <div className="material-purchase-grid">{visiblePurchases.map(row=><article key={row.key} data-priority={row.flags[0]??"none"}>
        <header><b>{row.label}</b><small>{qty(row.quantity,3)} {row.unit} de consumo</small>{row.flags.length>0&&<div className="material-priority-flags">{row.flags.map(flag=><span key={flag} data-tone={purchaseFlagTone[flag]}>{purchaseFlagLabels[flag]}</span>)}</div>}{row.days!==null&&<small>Previsão informada: {row.expectedDate.split("-").reverse().join("/")}{row.days<0?` · ${-row.days} dia(s) após a data prevista`:""}</small>}</header>
        {row.supplied?<p className="material-purchase-supplied">Fornecido pelo cliente • nenhuma compra prevista</p>:<>
          <div className="material-fields"><label>Estoque reservado ({row.unit})<input type="number" min="0" max="100000000" step={row.unit==="un."?1:".001"} value={draft.materialCoverage?.[row.key]?.reserved??0} onChange={e=>setCoverage(row.key,{reserved:Number(e.target.value)||0})}/></label>
          <label>A receber ({row.unit})<input type="number" min="0" max="100000000" step={row.unit==="un."?1:".001"} value={draft.materialCoverage?.[row.key]?.incoming??0} onChange={e=>setCoverage(row.key,{incoming:Number(e.target.value)||0})}/></label></div>
          <details className="material-reference"><summary>Referências e previsão de entrega</summary><small>Dados informados manualmente; não confirmam movimentações no estoque.</small><div className="material-fields"><label>Reserva / documento<input maxLength={100} value={draft.materialCoverage?.[row.key]?.reservationRef??""} onChange={e=>setCoverage(row.key,{reservationRef:e.target.value})}/></label><label>Pedido / documento<input maxLength={100} value={draft.materialCoverage?.[row.key]?.purchaseRef??""} onChange={e=>setCoverage(row.key,{purchaseRef:e.target.value})}/></label><label>Previsão de chegada<input type="date" value={draft.materialCoverage?.[row.key]?.expectedDate??""} onChange={e=>setCoverage(row.key,{expectedDate:e.target.value})}/></label></div></details>
          {purchaseSourceStatus&&<WorkMaterialSourcePanel material={row.key} entry={draft.materialCoverage?.[row.key]??{reserved:0,incoming:0}} products={sourceProducts} purchases={sourcePurchases} works={sourceWorks} ledger={sourceLedger} locationId={draft.inventoryLocationId??""} status={purchaseSourceStatus} onChange={patch=>setCoverage(row.key,patch)}/>}
          <footer><span>Falta comprar: <b>{qty(row.buy,3)} {row.unit}</b></span><strong>{row.purchaseCost===null?"Preço a conferir":money(row.purchaseCost)}</strong></footer>
        </>}
      </article>)}</div>
      <div className="material-environments"><h4>Recebimento parcial reservado</h4><p>Transfira a quantidade recebida e já reservada de “A receber” para “Estoque reservado”. Isso apenas atualiza a previsão; não registra entrada no estoque ou nota fiscal.</p><div className="material-fields"><label>Material<select value={receiptMaterial} onChange={e=>{setReceiptMaterial(e.target.value as MaterialKey);setReceiptQuantity("");}}>{purchases.rows.map(row=><option value={row.key} key={row.key} disabled={row.supplied}>{row.label} ({row.unit}){row.supplied?" • cliente":""}</option>)}</select></label><label>Quantidade recebida e reservada<input type="number" min="0" step={receiptMaterial==="exhaust"||receiptMaterial==="finish"?1:".001"} max={draft.materialCoverage?.[receiptMaterial]?.incoming??0} value={receiptQuantity} onChange={e=>setReceiptQuantity(e.target.value)}/></label></div><button type="button" className="outline-btn" disabled={!transferIncomingToReserved(draft,receiptMaterial,Number(receiptQuantity))} onClick={receive}>Aplicar à previsão</button></div>
      <div className="material-purchase-total" role="status"><span>{draft.stageCompositions?.length?"Referência padrão — consultar consolidado":purchases.complete?"Previsão de compra":"Simulação parcial • revise a composição"}</span><strong>{draft.stageCompositions?.length?"—":money(purchases.knownTotal)}</strong></div>
    </details>
    <section className="material-summary"><header><div><CircleDollarSign size={18}/><span><b>Necessidade projetada</b><small>Conversão automática de kg ↔ metros para o cobre.</small></span></div></header><div className="material-summary-list">
      <article><span><Package size={15}/><b>Cobre 1/4</b></span><em>{qty(calc.copperMeters)} m • {qty(calc.qKg)} kg</em><strong>{lineCost("copperQuarter")}</strong></article>
      <article><span><Package size={15}/><b>Cobre 3/8</b></span><em>{qty(calc.copperMeters)} m • {qty(calc.eKg)} kg</em><strong>{lineCost("copperThreeEighth")}</strong></article>
      <article><span><Package size={15}/><b>Isolamento 1/4</b></span><em>{qty(calc.copperMeters)} m</em><strong>{lineCost("insulationQuarter")}</strong></article>
      <article><span><Package size={15}/><b>Isolamento 3/8</b></span><em>{qty(calc.copperMeters)} m</em><strong>{lineCost("insulationThreeEighth")}</strong></article>
      <article><span><Package size={15}/><b>Cabo PP</b></span><em>{qty(calc.ppTotal)} m</em><strong>{lineCost("pp")}</strong></article>
      <article><span><Package size={15}/><b>Exaustor / tubulação forçada</b></span><em>{calc.exhaustUnits} un.</em><strong>{lineCost("exhaust")}</strong></article>
      <article><span><Package size={15}/><b>Acabamento externo</b></span><em>{calc.exhaustUnits} un.</em><strong>{lineCost("finish")}</strong></article>
      <article><span><Package size={15}/><b>Tubulação de exaustão</b></span><em>{qty(calc.pipeMeters)} m</em><strong>{lineCost("exhaustPipe")}</strong></article>
    </div><footer><span><CheckCircle2 size={16}/> {calc.complete?"Total previsto dos materiais configurados":"Subtotal conhecido; revisão pendente"}</span><strong>{money(calc.knownTotal)}</strong></footer></section>
    </fieldset>
    <details className="material-environments material-history"><summary><b>Histórico do planejamento</b> · {historyEntries.length} registro(s)</summary><p>Até as últimas 30 alterações confirmadas. Somente alterações gravadas entram no histórico.</p>{historyEntries.length?historyEntries.map((entry,index)=><details key={entry.revision??index}><summary><b>{entry.author}</b> · {new Date(entry.at).toLocaleString("pt-BR")} · {entry.changes.length} alteração(ões)</summary><ul>{entry.changes.map((change,i)=><li key={i}><b>{change.label}</b><span>{change.before} → {change.after}</span></li>)}</ul></details>):<small>Nenhuma alteração registrada desde a implantação deste recurso.</small>}</details>
  </section>;
}
