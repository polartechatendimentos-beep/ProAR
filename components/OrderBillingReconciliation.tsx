"use client";
import {useMemo,useState} from "react";
import {billingLabels,orderBillingReconciliation,type BillingState} from "@/lib/order-billing-reconciliation";
import styles from "./CatalogMarginOverview.module.css";
type Row=Record<string,unknown>;
const cash=(c:number|null)=>c===null?"—":(c/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function OrderBillingReconciliation({orders,modules,dataStatus}:{orders:Row[];modules:Record<string,Row[]>;dataStatus:"synced"|"offline"|"pending"}){
 const [filter,setFilter]=useState<BillingState|"attention"|"all">("attention"),[search,setSearch]=useState("");
 const result=useMemo(()=>orderBillingReconciliation(orders,modules),[orders,modules]);
 const attention=result.rows.filter(r=>r.state==="review"||r.state==="finance"||r.state==="fiscal"||r.state==="processing");
 const query=search.trim().toLocaleLowerCase("pt-BR");
 const visible=result.rows.filter(r=>(filter==="all"||filter==="attention"&&attention.includes(r)||r.state===filter)&&(!query||[r.id,r.client,r.service,...r.financeIds].some(x=>x.toLocaleLowerCase("pt-BR").includes(query))));
 return <details className={"panel erp-card "+styles.panel} aria-label="Fechamento financeiro das ordens de serviço"><summary><strong>Conferência de faturamento das OS</strong><span>{dataStatus==="pending"?"Aguardando sincronização":attention.length+" OS para conferir"}</span></summary>
 <p>Compara o valor informado, vínculos financeiros e documentos fiscais registrados para cada OS encerrada. Não emite notas, não lança títulos, não dá baixa e não confirma recebimento.</p>
 {dataStatus==="pending"?<p role="status">Aguarde a sincronização antes de interpretar a lista.</p>:<>
 {dataStatus==="offline"&&<p role="status">Base local, possivelmente desatualizada. Reconecte antes de tomar qualquer ação financeira.</p>}
 <div className={styles.filters}><button type="button" aria-pressed={filter==="attention"} data-state="below-cost" onClick={()=>setFilter("attention")}>Pendências <b>{attention.length}</b></button>{(Object.keys(billingLabels) as BillingState[]).map(key=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{billingLabels[key]} <b>{result.rows.filter(r=>r.state===key).length}</b></button>)}<button type="button" aria-pressed={filter==="all"} onClick={()=>setFilter("all")}>Todas <b>{result.rows.length}</b></button></div>
 <label>Buscar cliente, OS ou título<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Ex.: OS-15562"/></label><p>{result.invalidOrders} registros sem ID único foram excluídos. OS de contratos públicos aparecem à parte; a ausência de lançamento direto não implica falta de faturamento.</p>
 <div className="w-full overflow-x-auto min-w-0 table-wrap"><table><thead><tr><th>CLIENTE / OS</th><th>SITUAÇÃO</th><th>VALOR INFORMADO</th><th>FINANCEIRO</th><th>FISCAL</th><th>PRÓXIMA AÇÃO</th></tr></thead><tbody>{visible.slice(0,100).map(r=><tr key={r.id}><td><strong>{r.client}</strong><br/><small>{r.id} · {r.service}</small></td><td><strong>{billingLabels[r.state]}</strong></td><td>{cash(r.value)}</td><td>{r.finValue===0&&!r.financeIds.length?"Sem título direto":cash(r.finValue)}<br/><small>{r.financeIds.length} vínculo(s){r.empValue!==null?" · Empenho "+cash(r.empValue):""}</small></td><td>{r.fiscalNumber||"Sem número comprovado na base"}<br/><small>{r.queueCount} preparação(ões) fiscal(is)</small></td><td>{r.reasons.map(reason=><div key={reason}>{reason}</div>)}<a href={"/?tab=os&registro="+encodeURIComponent(r.id)}>Abrir OS</a></td></tr>)}</tbody></table></div>
 {!visible.length&&<p>Nenhuma OS corresponde aos filtros. A consulta não substitui conferência dos documentos e lançamentos.</p>}{visible.length>100&&<small>Exibindo 100 registros; filtre pelos demais.</small>}
 </>}
 </details>;
}
