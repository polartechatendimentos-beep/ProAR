"use client";
import {useState} from "react";
import {PackageCheck,AlertCircle} from "lucide-react";
import {WORK_CONSUMPTION_STAGES,workStageCandidates,stageConsumptionPreview} from "@/lib/work-stage-consumption";
import type {MaterialKey,WorkMaterialPlanning} from "@/lib/work-material-estimate";
type Row=Record<string,unknown>;
type Props={project:{blocks:{block:string;houses:number}[];materialPlanning?:WorkMaterialPlanning};houses:Row[];products:Row[];works:Row[];ledger:Row[];synced:boolean};
const fmt=(n:number|null)=>n===null?"Não comprovado":n.toLocaleString("pt-BR",{maximumFractionDigits:3});
export function WorkStageConsumptionPanel({project,houses,products,works,ledger,synced}:Props){
 const [selected,setSelected]=useState(""),[amounts,setAmounts]=useState<Partial<Record<MaterialKey,string>>>({}),[notice,setNotice]=useState("");
 const candidates=workStageCandidates(project,{houses});
 const candidate=candidates.find(c=>JSON.stringify([c.unitId,c.eventId])===selected);
 const actual=Object.fromEntries(Object.entries(amounts).filter(([,v])=>v.trim()!=="").map(([k,v])=>[k,Number(v)]));
 const preview=candidate?stageConsumptionPreview(project.materialPlanning,candidate.stageId,products,works,ledger,actual):null;
 return <section className="work-stage-schedule"><header><div><span><PackageCheck size={17}/> Consumo por etapa</span><h3>Preparação da baixa de materiais</h3></div><small>{candidates.length} transição(ões) explícita(s)</small></header>
 <p>O registro da conclusão sugere os materiais. O técnico informa as quantidades realmente utilizadas; material fornecido pelo cliente não entra na baixa. Esta tela é consultiva: não altera estoque, não confirma consumo anterior e não gera saída automática.</p>
 <details><summary>Regras sugeridas para a Reserva</summary><ul>{WORK_CONSUMPTION_STAGES.map(s=><li key={s.id}><b>{s.label}</b>: {s.from} → {s.to}</li>)}</ul><small>Acabamentos e tampas ainda precisam de composição específica. Não presumimos consumo por uma etiqueta “Aguardando” ou por etapas puladas.</small></details>
 {!synced&&<p role="status"><AlertCircle size={14}/> Mapa ou estoque possivelmente desatualizado. Atualize antes de conferir.</p>}
 <div className="work-schedule-fields"><label>Casa e etapa registrada<select value={selected} disabled={!synced} onChange={e=>{setSelected(e.target.value);setAmounts({});setNotice("");}}><option value="">Selecione</option>{candidates.map(c=><option key={JSON.stringify([c.unitId,c.eventId])} value={JSON.stringify([c.unitId,c.eventId])}>Quadra {c.block} · Casa {c.lot} · {c.label}</option>)}</select></label></div>
 {synced&&!candidates.length&&<small>Nenhuma transição atual comprovada para as três etapas sugeridas.</small>}
 {preview&&<>{preview.issues.map(x=><p key={x} role="alert">{x}</p>)}<div className="work-requisition-list">{preview.rows.map(row=><details key={row.key} open><summary><b>{row.label}</b> · Previsto {fmt(row.planned)} {row.unit}</summary>{row.supplied?<p>Material fornecido pelo cliente. Sem baixa do estoque da empresa.</p>:<><p>Saldo localizado: {fmt(row.balance)} {row.unit} · Produto: {row.productId||"Não vinculado"}</p><label>Consumo real<input type="number" min="0" step={row.unit==="un."?1:0.001} value={amounts[row.key]??""} disabled={!synced} onChange={e=>{setAmounts(v=>({...v,[row.key]:e.target.value}));setNotice("");}}/></label>{row.issues.map(x=><small key={x} role="status">{x}</small>)}</>}</details>)}</div><button type="button" className="primary-btn" disabled={!synced||!preview.ready} onClick={()=>setNotice("Quantidades conferidas nesta simulação. Antes de baixar, confirme se a etapa já foi lançada no livro de estoque.")}>Conferir previsão da baixa</button></>}
 {notice&&<p role="status">{notice} Nenhum movimento foi registrado.</p>}
 </section>;
}
