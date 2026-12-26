"use client";
import {useState} from "react";
import {PackageCheck,AlertCircle} from "lucide-react";
import {WORK_CONSUMPTION_STAGES,workStageCandidates,stageConsumptionPreview} from "@/lib/work-stage-consumption";
import {discreteCompositionUnit} from "@/lib/work-stage-composition";
import type {WorkMaterialPlanning} from "@/lib/work-material-estimate";
type Row=Record<string,unknown>;
type Props={project:{blocks:{block:string;houses:number}[];materialPlanning?:WorkMaterialPlanning};houses:Row[];products:Row[];works:Row[];ledger:Row[];synced:boolean;canPost:boolean;onPost:(body:Row)=>Promise<boolean>};
const fmt=(n:number|null)=>n===null?"Não comprovado":n.toLocaleString("pt-BR",{maximumFractionDigits:3});
export function WorkStageConsumptionPanel({project,houses,products,works,ledger,synced,canPost,onPost}:Props){
 const [selected,setSelected]=useState(""),[amounts,setAmounts]=useState<Record<string,string>>({}),[notice,setNotice]=useState(""),[note,setNote]=useState(""),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false);
 const candidates=workStageCandidates(project,{houses});
 const candidate=candidates.find(c=>JSON.stringify([c.unitId,c.eventId])===selected);
 const actual=Object.fromEntries(Object.entries(amounts).filter(([,v])=>v.trim()!=="").map(([k,v])=>[k,Number(v)]));
 const posted=Boolean(candidate&&ledger.some(row=>row.workUnitId===candidate.unitId&&row.workStageId===candidate.stageId&&row.workProjectId===(project as Row).id));
 const preview=candidate?stageConsumptionPreview(project.materialPlanning,candidate.stageId,products,works,ledger,actual,candidate.unitId):null;
 const submit=async()=>{if(!candidate||!preview?.ready||!synced||!canPost||!checked||!note.trim()||posted||busy)return;if(!window.confirm("Registrar saída real do estoque desta obra para a casa e etapa selecionadas?"))return;setBusy(true);try{if(await onPost({unitId:candidate.unitId,stageId:candidate.stageId,eventId:candidate.eventId,actual,note:note.trim(),previousConsumptionChecked:true,confirmed:true})){setNotice("Baixa registrada com sucesso no livro de estoque.");setAmounts({});setNote("");setChecked(false);setSelected("");}}finally{setBusy(false);}};
 return <section className="work-stage-schedule"><header><div><span><PackageCheck size={17}/> Consumo por etapa</span><h3>Preparação da baixa de materiais</h3></div><small>{candidates.length} transição(ões) explícita(s)</small></header>
 <p>O registro da conclusão sugere os materiais. O técnico informa as quantidades realmente utilizadas; material fornecido pelo cliente não entra na baixa. A baixa só é registrada após conferência do histórico, confirmação do consumo real e autorização de estoque e aprovação. Não dispara ao mudar o status.</p>
 <details><summary>Regras de conclusão por etapa</summary><ul>{WORK_CONSUMPTION_STAGES.map(s=><li key={s.id}><b>{s.label}</b>: {s.from} → {s.to}</li>)}</ul><small>Fichas personalizadas substituem a previsão padrão da etapa. Não presumimos consumo por etiqueta ou etapa pulada.</small></details>
 {!synced&&<p role="status"><AlertCircle size={14}/> Mapa ou estoque possivelmente desatualizado. Atualize antes de conferir.</p>}
 <div className="work-schedule-fields"><label>Casa e etapa registrada<select value={selected} disabled={!synced} onChange={e=>{setSelected(e.target.value);setAmounts({});setNotice("");setNote("");setChecked(false);}}><option value="">Selecione</option>{candidates.map(c=><option key={JSON.stringify([c.unitId,c.eventId])} value={JSON.stringify([c.unitId,c.eventId])}>Quadra {c.block} · Casa {c.lot} · {c.label}</option>)}</select></label></div>
 {synced&&!candidates.length&&<small>Nenhuma transição comprovada para as etapas configuráveis.</small>}
 {preview&&<>{preview.issues.map(x=><p key={x} role="alert">{x}</p>)}<div className="work-requisition-list">{preview.rows.map(row=><details key={row.key} open><summary><b>{row.label}</b> · Previsto {fmt(row.planned)} {row.unit}</summary>{row.skipped?<p>Não utilizado nesta casa. Sem baixa.</p>:row.supplied?<p>Material fornecido pelo cliente. Sem baixa do estoque da empresa.</p>:<><p>Saldo localizado: {fmt(row.balance)} {row.unit} · Produto: {row.productId||"Não vinculado"}</p><label>Consumo real<input type="number" min="0" step={discreteCompositionUnit(row.unit)?1:0.001} value={amounts[row.key]??""} disabled={!synced} onChange={e=>{setAmounts(v=>({...v,[row.key]:e.target.value}));setNotice("");}}/></label>{row.issues.map(x=><small key={x} role="status">{x}</small>)}</>}</details>)}</div>{posted?<p role="status">Esta casa e etapa já possuem baixa registrada. Consulte o livro de estoque.</p>:canPost?<div className="work-requisition-actions"><label>Justificativa da baixa<input maxLength={300} value={note} onChange={e=>setNote(e.target.value)}/></label><label><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/> Confirmei que o consumo não foi baixado anteriormente.</label><button type="button" className="primary-btn" disabled={!synced||!preview.ready||!checked||!note.trim()||busy} onClick={()=>void submit()}>Confirmar baixa de estoque</button></div>:<small>Seu perfil permite consultar. Solicite a confirmação de um responsável autorizado.</small>}</>}
 {notice&&<p role="status">{notice}</p>}
 </section>;
}
