"use client";
import {useMemo,useState} from "react";
import {billingLabels,orderBillingReconciliation,type BillingState} from "@/lib/order-billing-reconciliation";
import {managerBillingCandidate} from "@/lib/manager-os-billing";
import {fieldPaymentMethods,fieldBillingAmount} from "@/lib/field-billing";
import type {OperationalCommand} from "@/lib/operational-ledger";
import styles from "./CatalogMarginOverview.module.css";
type Row=Record<string,unknown>;
const cash=(c:number|null)=>c===null?"—":(c/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function OrderBillingReconciliation({orders,customers,modules,dataStatus,onReview}:{orders:Row[];customers:Row[];modules:Record<string,Row[]>;dataStatus:"synced"|"offline"|"pending";onReview?:(command:OperationalCommand)=>Promise<void>}){
 const [filter,setFilter]=useState<BillingState|"attention"|"all">("attention"),[search,setSearch]=useState("");
 const [selection,setSelection]=useState<{id:string;expected:string;customerId:string;client:string}|null>(null),[amount,setAmount]=useState(""),[method,setMethod]=useState<string>("A definir"),[competence,setCompetence]=useState(""),[due,setDue]=useState(""),[reason,setReason]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const today=new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
 const active=selection?managerBillingCandidate(orders,customers,modules,selection.id):null;
 const value=fieldBillingAmount(/^\d{1,8}(?:[.,]\d{1,2})?$/.test(amount.trim())?Number(amount.trim().replace(",",".")):null);
 const unchanged=Boolean(selection&&active?.eligible&&active.fingerprint===selection.expected);
 const ready=Boolean(onReview&&unchanged&&confirmed&&value!==null&&competence&&competence<=today&&due>=competence&&reason.trim().length>=10&&dataStatus==="synced"&&!busy);
 const select=(id:string)=>{const c=managerBillingCandidate(orders,customers,modules,id);if(!c.eligible)return;setSelection({id,expected:c.fingerprint,customerId:c.customerId,client:String(c.order.client||"")});setAmount("");setMethod("A definir");setCompetence("");setDue("");setReason("");setConfirmed(false);setNotice("");};
 const submit=async()=>{if(!ready||!onReview||!selection)return;setBusy(true);setNotice("");try{await onReview({idempotencyKey:crypto.randomUUID(),action:"os-financial-review",recordId:selection.id,data:{expected:selection.expected,customerId:selection.customerId,amount:value,method,competenceDate:competence,dueDate:due,reason:reason.trim(),confirmed:true}});setSelection(null);setNotice("Conta a receber registrada. Nenhuma baixa ou nota emitida.");}catch(e){setNotice(e instanceof Error?e.message:"Operação não confirmada. Confira a base antes de tentar novamente.");}finally{setBusy(false);}};
 const result=useMemo(()=>orderBillingReconciliation(orders,modules),[orders,modules]);
 const attention=result.rows.filter(r=>r.state==="review"||r.state==="finance"||r.state==="fiscal"||r.state==="processing");
 const query=search.trim().toLocaleLowerCase("pt-BR");
 const visible=result.rows.filter(r=>(filter==="all"||filter==="attention"&&attention.includes(r)||r.state===filter)&&(!query||[r.id,r.client,r.service,...r.financeIds].some(x=>x.toLocaleLowerCase("pt-BR").includes(query))));
 return <details className={"panel erp-card "+styles.panel} aria-label="Fechamento financeiro das ordens de serviço"><summary><strong>Conferência de faturamento das OS</strong><span>{dataStatus==="pending"?"Aguardando sincronização":attention.length+" OS para conferir"}</span></summary>
 <p>Compara o valor informado, vínculos financeiros e documentos fiscais registrados para cada OS encerrada. Não emite notas nem confirma recebimento. O gestor pode registrar individualmente um título ausente após conferência explícita.</p>
 {dataStatus==="pending"?<p role="status">Aguarde a sincronização antes de interpretar a lista.</p>:<>
 {dataStatus==="offline"&&<p role="status">Base local, possivelmente desatualizada. Reconecte antes de tomar qualquer ação financeira.</p>}
 <div className={styles.filters}><button type="button" aria-pressed={filter==="attention"} data-state="below-cost" onClick={()=>setFilter("attention")}>Pendências <b>{attention.length}</b></button>{(Object.keys(billingLabels) as BillingState[]).map(key=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{billingLabels[key]} <b>{result.rows.filter(r=>r.state===key).length}</b></button>)}<button type="button" aria-pressed={filter==="all"} onClick={()=>setFilter("all")}>Todas <b>{result.rows.length}</b></button></div>
 <label>Buscar cliente, OS ou título<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Ex.: OS-15562"/></label><p>{result.invalidOrders} registros sem ID único foram excluídos. OS de contratos públicos aparecem à parte; a ausência de lançamento direto não implica falta de faturamento.</p>
 {notice&&<p role="status">{notice}</p>}
 {selection&&<section className="panel" aria-label="Conferir valor acordado da OS"><h3>Conferir {selection.id} • {selection.client}</h3>
 <p>Informe o valor acordado, a competência efetiva e o vencimento. O lançamento será em aberto, sem baixa, link de cobrança ou emissão fiscal.{active?.eligible&&active.registered!==null?` Valor informado na OS: ${cash(Math.round(active.registered*100))}.`:""}</p>
 {!unchanged&&<p role="alert">O registro mudou. Feche e reabra a conferência.</p>}
 <div className={styles.filters}>
 <label>Valor acordado (R$)<input inputMode="decimal" value={amount} onChange={e=>{setAmount(e.target.value);setConfirmed(false);}}/></label>
 <label>Forma prevista de pagamento<select value={method} onChange={e=>{setMethod(e.target.value);setConfirmed(false);}}>{fieldPaymentMethods.map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Competência da receita<input type="date" max={today} value={competence} onChange={e=>{setCompetence(e.target.value);setConfirmed(false);}}/></label>
 <label>Vencimento do título<input type="date" min={competence} value={due} onChange={e=>{setDue(e.target.value);setConfirmed(false);}}/></label>
 </div>
 <label>Origem da conferência<input maxLength={240} value={reason} onChange={e=>{setReason(e.target.value);setConfirmed(false);}} placeholder="Ex.: proposta confirmada pelo cliente"/></label>
 <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Conferi cliente, valor e datas. Autorizo registrar somente a conta a receber desta OS.</label>
 <div className={styles.filters}><button type="button" disabled={!ready} onClick={()=>void submit()}>{busy?"Confirmando…":"Registrar conta a receber"}</button><button type="button" disabled={busy} onClick={()=>{setSelection(null);setNotice("");}}>Cancelar conferência</button></div>
 </section>}
 <div className="w-full overflow-x-auto min-w-0 table-wrap"><table><thead><tr><th>CLIENTE / OS</th><th>SITUAÇÃO</th><th>VALOR INFORMADO</th><th>FINANCEIRO</th><th>FISCAL</th><th>PRÓXIMA AÇÃO</th></tr></thead><tbody>{visible.slice(0,100).map(r=><tr key={r.id}><td><strong>{r.client}</strong><br/><small>{r.id} · {r.service}</small></td><td><strong>{billingLabels[r.state]}</strong></td><td>{cash(r.value)}</td><td>{r.finValue===0&&!r.financeIds.length?"Sem título direto":cash(r.finValue)}<br/><small>{r.financeIds.length} vínculo(s){r.empValue!==null?" · Empenho "+cash(r.empValue):""}</small></td><td>{r.fiscalNumber||"Sem número comprovado na base"}<br/><small>{r.queueCount} preparação(ões) fiscal(is)</small></td><td>{r.reasons.map(reason=><div key={reason}>{reason}</div>)}<a href={"/?tab=os&registro="+encodeURIComponent(r.id)}>Abrir OS</a>{onReview&&dataStatus==="synced"&&(()=>{const candidate=managerBillingCandidate(orders,customers,modules,r.id);return candidate.eligible?<button type="button" disabled={busy} onClick={()=>select(r.id)}>Conferir valor</button>:r.state==="review"||r.state==="finance"?<small>{candidate.reason}</small>:null;})()}</td></tr>)}</tbody></table></div>
 {!visible.length&&<p>Nenhuma OS corresponde aos filtros. A consulta não substitui conferência dos documentos e lançamentos.</p>}{visible.length>100&&<small>Exibindo 100 registros; filtre pelos demais.</small>}
 </>}
 </details>;
}
