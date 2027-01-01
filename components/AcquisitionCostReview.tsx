"use client";
import {useState} from "react";
import {ACQUISITION_COST_MODULE,acquisitionCostEvidence,acquisitionCostHistory,acquisitionCostReport} from "@/lib/crm-acquisition-cost";
import {crmAcquisitionSources} from "@/lib/crm-acquisition-source";
import type {BudgetAcquisitionContext} from "./BudgetAcquisitionReview";
import styles from "./CatalogMarginOverview.module.css";
const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
const monthLabel=(value:string)=>/^\d{4}-\d{2}$/.test(value)?value.slice(5)+"/"+value.slice(0,4):value;
export function AcquisitionCostReview({context}:{context:BudgetAcquisitionContext}){
 const currentMonth=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit"}).format(new Date());
 const [period,setPeriod]=useState(currentMonth),[source,setSource]=useState(""),[amount,setAmount]=useState(""),[evidence,setEvidence]=useState(""),[reference,setReference]=useState(""),[reason,setReason]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const [expected,setExpected]=useState<{revision:number;previousId:string|null}|null>(null);
 const rows=context.modules[ACQUISITION_COST_MODULE]??[],history=acquisitionCostHistory(rows,period,source);
 const validPeriod=/^20\d{2}-(0[1-9]|1[0-2])$/.test(period)&&period<=currentMonth;
 const amountCents=/^\d{1,9}([,.]\d{1,2})?$/.test(amount)?Math.round(Number(amount.replace(",","."))*100):null;
 const unchanged=expected?.revision===context.revision&&expected?.previousId===(history.latest?.id??null)&&history.status==="ok";
 const ready=Boolean(context.online&&validPeriod&&source&&unchanged&&amountCents!==null&&evidence&&reference.trim().length>=4&&reason.trim().length>=12&&confirmed&&!busy);
 function reset(){setAmount("");setEvidence("");setReference("");setReason("");setConfirmed(false);setExpected(null);setNotice("");}
 function choose(value:string){reset();setSource(value);const h=acquisitionCostHistory(rows,period,value);if(value&&h.status==="ok")setExpected({revision:context.revision,previousId:h.latest?.id??null});}
 async function save(){if(!ready||!expected||amountCents===null)return;setBusy(true);setNotice("");try{
  await context.onReview({action:"crm-acquisition-cost",idempotencyKey:crypto.randomUUID(),data:{companyId:context.companyId,stateRevision:expected.revision,period,source,amountCents,evidence,reference:reference.trim(),reason:reason.trim(),expectedPreviousId:expected.previousId,confirmed:true}});
  reset();setSource("");setNotice("Custo gerencial registrado. Nenhum lançamento financeiro foi criado.");
 }catch(error){setNotice(error instanceof Error?error.message:"Registro não confirmado. Confira antes de repetir.");}finally{setBusy(false);}}
 return <details className={"panel erp-card "+styles.panel} data-crm-source-review="" data-crm-cost-review="" aria-label="Custos gerenciais por canal"><summary><strong>Custos de aquisição por canal</strong><span>Conferência gerencial</span></summary>
 <p>Informe o custo total conferido do canal no mês, não uma despesa adicional. Zero exige confirmação. É um registro gerencial separado do caixa; nenhum pagamento ou cobrança é feito.</p>
 <label>Mês de referência<input type="month" value={period} max={currentMonth} disabled={busy} onChange={e=>{reset();setSource("");setPeriod(e.target.value);}}/></label>
 <div className={styles.costGrid} aria-label="Resumo do mês">{validPeriod&&acquisitionCostReport(rows,period).map(row=><div key={row.source}><strong>{row.source}</strong><span>{row.amountCents===null?row.status:money(row.amountCents)}</span></div>)}</div>
 <p role="note">CAC indisponível: exige identificação comprovada dos novos clientes e histórico completo. Valores não informados não são zero.</p>
 {!context.online&&<p role="status">Reconecte e sincronize para registrar.</p>}
 <label>Canal de aquisição<select disabled={busy||!context.online||!validPeriod} value={source} onChange={e=>choose(e.target.value)}><option value="">Selecione o canal</option>{crmAcquisitionSources.map(v=><option key={v}>{v}</option>)}</select></label>
 {source&&<section aria-label="Registrar custo conferido" className="panel">
 <h3>{source} · {monthLabel(period)}</h3>
 {history.status==="review"?<p role="alert">Histórico inconsistente. Não é possível registrar neste canal.</p>:<><p>{history.latest?"Valor anterior: "+money(history.latest.amountCents)+" · revise o total, sem somar novamente.":"Sem custo informado para este mês."}</p>
 {history.history.length>0&&<details><summary>Histórico de conferências ({history.history.length})</summary>{history.history.slice().reverse().map(row=><p key={row.id}><strong>{money(row.amountCents)}</strong> · revisão {row.version} · {row.evidence} · {row.reference} · {row.reason} · {row.recordedBy} · {new Date(row.recordedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</p>)}</details>}
 {!unchanged&&<p role="alert">A base mudou. Selecione novamente o canal antes de confirmar.</p>}
 <label>Total conferido (R$)<input inputMode="decimal" disabled={busy} placeholder="0,00" value={amount} onChange={e=>{setAmount(e.target.value);setConfirmed(false);}}/></label>
 <label>Comprovante conferido<select disabled={busy} value={evidence} onChange={e=>{setEvidence(e.target.value);setConfirmed(false);}}><option value="">Selecione</option>{acquisitionCostEvidence.map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Referência de conferência<input maxLength={100} disabled={busy} value={reference} placeholder="Referência interna, sem dados sensíveis" onChange={e=>{setReference(e.target.value);setConfirmed(false);}}/></label>
 <label>Motivo do registro ou revisão<input maxLength={240} disabled={busy} value={reason} onChange={e=>{setReason(e.target.value);setConfirmed(false);}}/></label>
 <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> Confirmei o total e a evidência deste mês e canal.</label>
 <button type="button" disabled={!ready} onClick={()=>void save()}>{busy?"Confirmando…":"Salvar custo gerencial"}</button></>}
 </section>}
 {notice&&<p role="status">{notice}</p>}
 </details>;
}
