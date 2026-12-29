"use client";
import {useMemo,useState} from "react";
import {ClipboardList} from "lucide-react";
import {equipmentMaintenanceCoverage,coverageLabels,type CoverageState} from "@/lib/equipment-maintenance-coverage";
import type {PmocVisitPlan} from "@/lib/pmoc-visit-monitor";
type Row=Record<string,unknown>;
const displayDate=(value:string)=>value?value.split("-").reverse().join("/"):"Não informada";
const tone:Record<CoverageState,string>={review:"amber",overdue:"red","due-soon":"amber","no-plan":"amber","no-evidence":"amber","no-date":"amber",scheduled:"green"};
export function EquipmentMaintenanceCoverage({equipment,orders,plans,today,onOpenOrder,dataStatus}:{equipment:Row[];orders:Row[];plans:PmocVisitPlan[];today:string;onOpenOrder:(id:string)=>void;dataStatus:"synced"|"offline"|"pending"}){
 const result=useMemo(()=>equipmentMaintenanceCoverage(equipment,orders,plans,today),[equipment,orders,plans,today]);
 const [search,setSearch]=useState(""),[filter,setFilter]=useState<CoverageState|"all">("all"),[limit,setLimit]=useState(20);
 const query=search.trim().toLocaleLowerCase("pt-BR");
 const filtered=result.rows.filter(row=>(filter==="all"||row.state===filter)&&(!query||[row.id,row.name,row.client,row.place,row.label,row.serial,row.brand].some(value=>value.toLocaleLowerCase("pt-BR").includes(query))));
 const overdue=result.rows.filter(row=>row.state==="overdue").length,review=result.rows.filter(row=>row.state==="review").length;
 return <details className="pmoc-table-card"><summary className="panel-head"><span><ClipboardList size={16}/> <b>Equipamentos • cobertura preventiva</b></span><small>{dataStatus==="pending"?"Sincronização pendente":dataStatus==="offline"?"Base local":`${result.rows.length} ativos • ${overdue} vencidos • ${review} a revisar`}</small></summary>
 <p>Histórico individual por vínculo confirmado. A série repetida da mesma marca é sinal de revisão, não prova de duplicidade; nenhum vínculo é alterado. Uma OS concluída ou um plano ativo não comprovam sozinhos a execução em todos os aparelhos.</p>
 {dataStatus==="pending"?<p role="status">Aguarde a sincronização antes de interpretar o histórico.</p>:<>{dataStatus==="offline"&&<p role="status">Base local, possivelmente desatualizada. Confirme online antes de agir.</p>}
 <div className="catalog-edit-form"><label>Buscar equipamento ou cliente<input value={search} onChange={e=>{setSearch(e.target.value);setLimit(20);}} placeholder="Nome, cliente, marca, série ou etiqueta"/></label><label>Situação<select value={filter} onChange={e=>{setFilter(e.target.value as typeof filter);setLimit(20);}}><option value="all">Todas</option>{Object.entries(coverageLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></div>
 {result.excluded>0&&<p role="status" className="pmoc-warning">{result.excluded} registro(s) sem identidade única excluídos da contagem. Confira o cadastro.</p>}
 <div className="table-wrap"><table className="pmoc-table"><thead><tr><th>EQUIPAMENTO / CLIENTE</th><th>ÚLTIMA EXECUÇÃO PMOC</th><th>PRÓXIMA PREVENTIVA</th><th>PLANOS / OS VINCULADOS</th><th>SITUAÇÃO</th></tr></thead><tbody>{filtered.slice(0,limit).map(row=><tr key={row.id}><td><strong>{row.name}</strong><small className="table-description">{row.client} • {row.label||row.id}{row.place?" • "+row.place:""}</small><small className="table-description">{row.brand?row.brand+" • ":""}Série: {row.serial||"Não informada"}</small></td><td>{displayDate(row.lastExecution)}{row.lastOrderId&&<small className="table-description"><button type="button" className="outline-btn compact" onClick={()=>onOpenOrder(row.lastOrderId)}>{row.lastOrderId}</button></small>}</td><td>{displayDate(row.due)}<small className="table-description">{row.source}</small></td><td>{row.planCount} vigentes • {row.orderCount} OS</td><td><span className="workflow-status" data-proar-tone={tone[row.state]}>{coverageLabels[row.state]}</span>{row.issues.map(issue=><small className="table-description" key={issue}>{issue}</small>)}</td></tr>)}</tbody></table>{!filtered.length&&<p className="pmoc-empty">Nenhum equipamento correspondente.</p>}</div>
 {filtered.length>limit&&<button type="button" className="outline-btn compact" onClick={()=>setLimit(value=>value+20)}>Mostrar mais ({limit} de {filtered.length})</button>}
 <small className="pmoc-muted">Consulta operacional, sem alterar cadastro, gerar OS, certificar conformidade ou modificar datas.</small></>}</details>;
}
