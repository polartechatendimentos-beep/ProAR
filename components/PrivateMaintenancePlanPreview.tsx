"use client";
import {useMemo,useState} from "react";
import {previewPrivateMaintenancePlan,privateMaintenanceServices,type PrivateMaintenanceDraft} from "@/lib/private-maintenance-plan";
import {privatePlanHistory} from "@/lib/private-maintenance-plan-draft";
import type {OperationalCommand} from "@/lib/operational-ledger";
import type {CadenceCustomer} from "@/lib/collection-cadence";
import styles from "./CatalogMarginOverview.module.css";
type Row=Record<string,unknown>;
const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
const date=(iso:string)=>iso.split("-").reverse().join("/");
const cleanAmount=(value:string)=>/^\d{1,7}([,.]\d{1,2})?$/.test(value)?Math.round(Number(value.replace(",","."))*100):NaN;
export function PrivateMaintenancePlanPreview({customers,titles,orders,pmoc,manager}:{customers:CadenceCustomer[];titles:Row[];orders:Row[];pmoc:Row[];manager?:{companyId:string;stateRevision:number;dataStatus:"synced"|"offline"|"pending";records:Row[];onOperation:(command:OperationalCommand)=>Promise<void>}}){
 const [draft,setDraft]=useState({contractId:"",customerId:"",service:"Higienização" as PrivateMaintenanceDraft["service"],scope:"",equipmentCount:"1",startDate:"",firstDue:"",firstVisit:"",amount:"",adjustment:""});
 const [requested,setRequested]=useState(false);
 const [reason,setReason]=useState(""),[confirmed,setConfirmed]=useState(false),[pmocReviewed,setPmocReviewed]=useState(false),[saving,setSaving]=useState(false),[feedback,setFeedback]=useState("");
 const set=(patch:Partial<typeof draft>)=>{setDraft(old=>({...old,...patch}));setRequested(false);setConfirmed(false);setPmocReviewed(false);setFeedback("");};
 const uniqueCustomers=useMemo(()=>{const counts=new Map<string,number>();for(const c of customers)if(c.id)counts.set(c.id,(counts.get(c.id)||0)+1);return customers.filter(c=>c.id&&counts.get(c.id)===1);},[customers]);
 const input=useMemo(()=>({contractId:draft.contractId.trim(),customerId:draft.customerId,service:draft.service,scope:draft.scope.trim(),equipmentCount:Number(draft.equipmentCount),startDate:draft.startDate,firstDue:draft.firstDue,firstVisit:draft.firstVisit,monthlyCents:cleanAmount(draft.amount),renewalAdjustmentBp:draft.adjustment===""?null:cleanAmount(draft.adjustment)}),[draft]);
 const {result,error}=useMemo(()=>{
  if(!requested)return {result:null,error:""};
  try{return {result:previewPrivateMaintenancePlan(input, {customers,titles,orders,pmoc}),error:""};}
  catch(e){return {result:null,error:e instanceof Error?e.message:"Confira o plano."};}
 },[requested,input,customers,titles,orders,pmoc]);
 const [reviewRevision,setReviewRevision]=useState<number|null>(null);
 let history:Row[]=[],historyError="";
 try{if(result&&manager)history=privatePlanHistory(manager.records,result.contractId);}catch(e){historyError=e instanceof Error?e.message:"Histórico inconsistente.";}
 const prior=history.at(-1);
 const canSave=!!(manager?.dataStatus==="synced"&&manager.stateRevision===reviewRevision&&result&&!result.conflicts&&!historyError&&(!prior||prior.customerId===result.customerId)&&confirmed&&(!result.otherPlans||pmocReviewed)&&reason.trim().length>=12&&!saving);
 async function save(){if(!canSave||!manager||!result)return;setSaving(true);setFeedback("");try{await manager.onOperation({action:"private-plan-draft",idempotencyKey:"plan-"+crypto.randomUUID(),data:{companyId:manager.companyId,stateRevision:manager.stateRevision,draft:input,reason:reason.trim(),confirmed:true,pmocReviewed,expectedPreviousId:prior?.id??null}});setFeedback("Rascunho confirmado. Nenhuma OS ou parcela foi gerada.");setConfirmed(false);setReason("");}catch(e){setFeedback(e instanceof Error?e.message:"Não foi possível confirmar o rascunho.");}finally{setSaving(false);}}
 return <details className={"panel "+styles.panel} data-crm-source-review="" data-crm-cost-review="" aria-label="Plano anual de manutenção"><summary><strong>Plano anual de manutenção</strong><span>2 visitas · 12 mensalidades</span></summary>
 <p>Monte uma simulação privada com valores acordados. Não gera ordens de serviço, títulos, cobranças ou reservas. A avaliação técnica, condições do contrato, agenda, feriados e eventual PMOC precisam de conferência.</p>
 {manager&&manager.records.length>0&&<details><summary>Rascunhos registrados</summary>{[...new Map(manager.records.map(row=>[row.contractId,row])).values()].map(row=><p key={String(row.id)}><button type="button" className="outline-btn" disabled={saving} onClick={()=>{const d=row.draft as PrivateMaintenanceDraft;if(!d)return;set({contractId:d.contractId,customerId:d.customerId,service:d.service,scope:d.scope,equipmentCount:String(d.equipmentCount),startDate:d.startDate,firstDue:d.firstDue,firstVisit:d.firstVisit,amount:String(d.monthlyCents/100),adjustment:d.renewalAdjustmentBp===null?"":String(d.renewalAdjustmentBp/100)});setReason("");}}>{String(row.contractId)} · {String(row.customerName)} · revisão {String(row.version)}</button></p>)}</details>}
 <div className={styles.costGrid}>
 <label>Identificador do plano<input disabled={saving} value={draft.contractId} maxLength={80} placeholder="MAN-2027-001" onChange={e=>set({contractId:e.target.value})}/></label>
 <label>Cliente do plano<select disabled={saving} value={draft.customerId} onChange={e=>set({customerId:e.target.value})}><option value="">Selecione</option>{uniqueCustomers.map(c=><option key={c.id} value={c.id}>{c.name.toLocaleUpperCase("pt-BR")}</option>)}</select></label>
 <label>Serviço incluído<select disabled={saving} value={draft.service} onChange={e=>set({service:e.target.value as PrivateMaintenanceDraft["service"]})}>{privateMaintenanceServices.map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Equipamentos por visita<input disabled={saving} type="number" min={1} max={1000} value={draft.equipmentCount} onChange={e=>set({equipmentCount:e.target.value})}/></label>
 <label>Escopo do serviço<input disabled={saving} value={draft.scope} maxLength={240} placeholder="Local, equipamentos e inclusões acordadas" onChange={e=>set({scope:e.target.value})}/></label>
 <label>Início da vigência<input disabled={saving} type="date" value={draft.startDate} onChange={e=>set({startDate:e.target.value})}/></label>
 <label>Primeiro vencimento do plano<input disabled={saving} type="date" value={draft.firstDue} onChange={e=>set({firstDue:e.target.value})}/></label>
 <label>Primeira visita prevista<input disabled={saving} type="date" value={draft.firstVisit} onChange={e=>set({firstVisit:e.target.value})}/></label>
 <label>Mensalidade acordada (R$)<input disabled={saving} inputMode="decimal" value={draft.amount} placeholder="0,00" onChange={e=>set({amount:e.target.value})}/></label>
 <label>Reajuste estimado na renovação (%)<input disabled={saving} inputMode="decimal" value={draft.adjustment} placeholder="Opcional" onChange={e=>set({adjustment:e.target.value})}/></label>
 </div>
 <button type="button" className="outline-btn" disabled={saving} onClick={()=>{setRequested(true);setConfirmed(false);setPmocReviewed(false);setReviewRevision(manager?.stateRevision??null);}}>Simular plano anual</button>
 {error&&<p role="alert">{error}</p>}
 {result&&<section aria-label="Prévia do plano anual">
 <h3>{result.customerName.toLocaleUpperCase("pt-BR")} · {result.contractId}</h3>
 <p>Vigência: {date(result.startDate)} a {date(result.endDate)}. Previsão contratual total: <b>{money(result.totalCents)}</b>. Não representa faturamento ou saldo recebido.</p>
 {result.conflicts>0&&<p role="alert">Já existem {result.conflicts} vínculo(s) com este identificador. Confira o histórico; não use este plano para duplicar registros.</p>}
 {result.otherPlans>0&&<p role="note">Este cliente possui {result.otherPlans} plano(s) PMOC ativo(s). Confira se as visitas se sobrepõem.</p>}
 <h4>2 visitas previstas (sem técnico ou horário reservado)</h4><div className={styles.costGrid}>{result.visits.map(v=><div key={v.number}><strong>Visita {v.number} · {date(v.plannedDate)}</strong><span>{v.service} · {v.equipmentCount} equipamento(s)</span>{v.weekend&&<span>Fim de semana: confirmar data útil.</span>}</div>)}</div>
 <h4>12 mensalidades previstas</h4><div className={styles.costGrid}>{result.billing.map(v=><div key={v.number}><strong>{v.number}/12 · {date(v.dueDate)}</strong><span>{money(v.amountCents)}</span></div>)}</div>
 <p>Renovação: {date(result.renewalDate)}. {result.renewalMonthlyCents===null?"Reajuste não informado.":"Estimativa de mensalidade após eventual reajuste: "+money(result.renewalMonthlyCents)+". Depende de novo aceite."}</p>
 <p role="status">Simulação somente. Nenhum registro foi criado por simular.</p>
 {manager&&<div aria-label="Controle do rascunho anual">
 {historyError&&<p role="alert">{historyError}</p>}
 {prior&&<p>Rascunho existente · revisão {String(prior.version)} · {String(prior.customerName)}. Uma nova revisão mantém o histórico anterior.</p>}
 {history.map(row=><p key={String(row.id)}>Revisão {String(row.version)} · {String(row.recordedBy)} · {String(row.reason)}</p>)}
 {manager.dataStatus!=="synced"||manager.stateRevision!==reviewRevision?<p role="note">Atualize a base e simule de novo para confirmar.</p>:null}
 <label>Motivo do registro ou revisão<input disabled={saving} value={reason} maxLength={240} onChange={e=>{setReason(e.target.value);setConfirmed(false);}}/></label>
 {result.otherPlans>0&&<label><input disabled={saving} type="checkbox" checked={pmocReviewed} onChange={e=>{setPmocReviewed(e.target.checked);setConfirmed(false);}}/>Conferi possíveis sobreposições com PMOC.</label>}
 <label><input disabled={saving} type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Confirmo o cliente, escopo, vigência e valores. Salvar apenas rascunho.</label>
 <button type="button" className="primary-btn" disabled={!canSave} onClick={()=>void save()}>{saving?"Salvando…":"Salvar rascunho anual"}</button>
 {feedback&&<p role="status">{feedback}</p>}
 </div>}
 </section>}
 </details>;
}
