"use client";
import {useMemo,useState} from "react";
import {previewPrivateMaintenancePlan,privateMaintenanceServices,type PrivateMaintenanceDraft} from "@/lib/private-maintenance-plan";
import type {CadenceCustomer} from "@/lib/collection-cadence";
import styles from "./CatalogMarginOverview.module.css";
type Row=Record<string,unknown>;
const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
const date=(iso:string)=>iso.split("-").reverse().join("/");
const cleanAmount=(value:string)=>/^\d{1,7}([,.]\d{1,2})?$/.test(value)?Math.round(Number(value.replace(",","."))*100):NaN;
export function PrivateMaintenancePlanPreview({customers,titles,orders,pmoc}:{customers:CadenceCustomer[];titles:Row[];orders:Row[];pmoc:Row[]}){
 const [draft,setDraft]=useState({contractId:"",customerId:"",service:"Higienização" as PrivateMaintenanceDraft["service"],scope:"",equipmentCount:"1",startDate:"",firstDue:"",firstVisit:"",amount:"",adjustment:""});
 const [requested,setRequested]=useState(false);
 const set=(patch:Partial<typeof draft>)=>{setDraft(old=>({...old,...patch}));setRequested(false);};
 const uniqueCustomers=useMemo(()=>{const counts=new Map<string,number>();for(const c of customers)if(c.id)counts.set(c.id,(counts.get(c.id)||0)+1);return customers.filter(c=>c.id&&counts.get(c.id)===1);},[customers]);
 const {result,error}=useMemo(()=>{
  if(!requested)return {result:null,error:""};
  try{return {result:previewPrivateMaintenancePlan({...draft,contractId:draft.contractId.trim(),scope:draft.scope.trim(),equipmentCount:Number(draft.equipmentCount),monthlyCents:cleanAmount(draft.amount),renewalAdjustmentBp:draft.adjustment===""?null:cleanAmount(draft.adjustment)}, {customers,titles,orders,pmoc}),error:""};}
  catch(e){return {result:null,error:e instanceof Error?e.message:"Confira o plano."};}
 },[requested,draft,customers,titles,orders,pmoc]);
 return <details className={"panel "+styles.panel} data-crm-source-review="" data-crm-cost-review="" aria-label="Plano anual de manutenção"><summary><strong>Plano anual de manutenção</strong><span>2 visitas · 12 mensalidades</span></summary>
 <p>Monte uma simulação privada com valores acordados. Não gera ordens de serviço, títulos, cobranças ou reservas. A avaliação técnica, condições do contrato, agenda, feriados e eventual PMOC precisam de conferência.</p>
 <div className={styles.costGrid}>
 <label>Identificador do plano<input value={draft.contractId} maxLength={80} placeholder="MAN-2027-001" onChange={e=>set({contractId:e.target.value})}/></label>
 <label>Cliente do plano<select value={draft.customerId} onChange={e=>set({customerId:e.target.value})}><option value="">Selecione</option>{uniqueCustomers.map(c=><option key={c.id} value={c.id}>{c.name.toLocaleUpperCase("pt-BR")}</option>)}</select></label>
 <label>Serviço incluído<select value={draft.service} onChange={e=>set({service:e.target.value as PrivateMaintenanceDraft["service"]})}>{privateMaintenanceServices.map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Equipamentos por visita<input type="number" min={1} max={1000} value={draft.equipmentCount} onChange={e=>set({equipmentCount:e.target.value})}/></label>
 <label>Escopo do serviço<input value={draft.scope} maxLength={240} placeholder="Local, equipamentos e inclusões acordadas" onChange={e=>set({scope:e.target.value})}/></label>
 <label>Início da vigência<input type="date" value={draft.startDate} onChange={e=>set({startDate:e.target.value})}/></label>
 <label>Primeiro vencimento do plano<input type="date" value={draft.firstDue} onChange={e=>set({firstDue:e.target.value})}/></label>
 <label>Primeira visita prevista<input type="date" value={draft.firstVisit} onChange={e=>set({firstVisit:e.target.value})}/></label>
 <label>Mensalidade acordada (R$)<input inputMode="decimal" value={draft.amount} placeholder="0,00" onChange={e=>set({amount:e.target.value})}/></label>
 <label>Reajuste estimado na renovação (%)<input inputMode="decimal" value={draft.adjustment} placeholder="Opcional" onChange={e=>set({adjustment:e.target.value})}/></label>
 </div>
 <button type="button" className="outline-btn" onClick={()=>setRequested(true)}>Simular plano anual</button>
 {error&&<p role="alert">{error}</p>}
 {result&&<section aria-label="Prévia do plano anual">
 <h3>{result.customerName.toLocaleUpperCase("pt-BR")} · {result.contractId}</h3>
 <p>Vigência: {date(result.startDate)} a {date(result.endDate)}. Previsão contratual total: <b>{money(result.totalCents)}</b>. Não representa faturamento ou saldo recebido.</p>
 {result.conflicts>0&&<p role="alert">Já existem {result.conflicts} vínculo(s) com este identificador. Confira o histórico; não use este plano para duplicar registros.</p>}
 {result.otherPlans>0&&<p role="note">Este cliente possui {result.otherPlans} plano(s) PMOC ativo(s). Confira se as visitas se sobrepõem.</p>}
 <h4>2 visitas previstas (sem técnico ou horário reservado)</h4><div className={styles.costGrid}>{result.visits.map(v=><div key={v.number}><strong>Visita {v.number} · {date(v.plannedDate)}</strong><span>{v.service} · {v.equipmentCount} equipamento(s)</span>{v.weekend&&<span>Fim de semana: confirmar data útil.</span>}</div>)}</div>
 <h4>12 mensalidades previstas</h4><div className={styles.costGrid}>{result.billing.map(v=><div key={v.number}><strong>{v.number}/12 · {date(v.dueDate)}</strong><span>{money(v.amountCents)}</span></div>)}</div>
 <p>Renovação: {date(result.renewalDate)}. {result.renewalMonthlyCents===null?"Reajuste não informado.":"Estimativa de mensalidade após eventual reajuste: "+money(result.renewalMonthlyCents)+". Depende de novo aceite."}</p>
 <p role="status">Simulação somente. Nenhum registro foi criado.</p>
 </section>}
 </details>;
}
