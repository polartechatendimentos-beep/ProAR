"use client";
import {useMemo,useState} from "react";
import {BUDGET_PRICE_TABLES,type BudgetPriceTable} from "../lib/pdv-price-tables";
import {splitBudgetRequest,budgetAssistantDraft,type BudgetAssistantCustomer,type BudgetAssistantProduct,type BudgetAssistantSeed} from "../lib/proar-budget-assistant";
import styles from "./ChatGPTAssistant.module.css";
export function BudgetAssistant({initialText,customers,catalog,onPrepare}:{initialText:string;customers:BudgetAssistantCustomer[];catalog:BudgetAssistantProduct[];onPrepare:(seed:BudgetAssistantSeed)=>boolean}){
 const initial=useMemo(()=>splitBudgetRequest(initialText),[initialText]);
 const [customer,setCustomer]=useState(initial.customer),[lines,setLines]=useState(initial.lines),[table,setTable]=useState<BudgetPriceTable>("Padrão"),[review,setReview]=useState(false),[error,setError]=useState("");
 const result=useMemo(()=>budgetAssistantDraft(customer,lines,table,customers,catalog),[customer,lines,table,customers,catalog]);
 const money=(v:number)=>v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 return <div className={styles.trainingForm}>
  <div className={styles.welcome}><strong>Orçamento pela tabela comercial</strong>Informe o cliente e os itens em texto. Use o nome completo ou código do cadastro. Nenhum preço será inventado e nada será salvo aqui.</div>
  <label className={styles.trainingField}>Cliente<input value={customer} onChange={e=>{setCustomer(e.target.value);setReview(false);setError("");}} maxLength={180} placeholder="Nome ou código do cliente" list="proar-ia-budget-customers"/></label>
  <datalist id="proar-ia-budget-customers">{customers.filter(c=>customer.trim()&&c.name.toLowerCase().includes(customer.toLowerCase())).slice(0,10).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</datalist>
  <label className={styles.trainingField}>Produtos e serviços (um por linha)<textarea value={lines} onChange={e=>{setLines(e.target.value);setReview(false);setError("");}} maxLength={3000} rows={5} placeholder={"2 x HIGIENIZAÇÃO 12.000 BTU\n1 x código do produto"}/></label>
  <label className={styles.trainingField}>Tabela<select value={table} onChange={e=>{setTable(e.target.value as BudgetPriceTable);setReview(false);setError("");}}>{BUDGET_PRICE_TABLES.map(t=><option key={t}>{t}</option>)}</select></label>
  <button type="button" className={styles.trainingSecondary} onClick={()=>{setReview(true);setError("");}}>Conferir itens e preços</button>
  {review&&<div className={styles.welcome} role="status">{result.customer&&<strong>{result.customer.name} • {result.customer.id}</strong>}{result.items.map(r=><div key={r.productId} className={styles.budgetPreviewLine}><strong>{r.name}</strong><small>{r.quantity.toLocaleString("pt-BR")} {r.unitOfMeasure} × {money(r.unitValue)} · {r.priceRule}</small><span>{money(r.quantity*r.unitValue)}</span></div>)}{result.issues.length>0?<p className={styles.error}>{result.issues.join("\n")}</p>:<><strong>Subtotal: {money(result.subtotal)}</strong><p>Revise as condições, desconto e validade no formulário oficial antes de salvar.</p><button type="button" disabled={!result.ready} className={styles.trainingPrimary} onClick={()=>{if(!result.customer||!result.ready)return;const seed={requestId:crypto.randomUUID(),customerId:result.customer.id,table,items:result.items.map(({productId,quantity})=>({productId,quantity}))};if(!onPrepare(seed))setError("Não foi possível abrir o orçamento. Confira se o catálogo está atualizado e se não há outro orçamento em edição.");}}>Abrir orçamento para revisão</button></>}</div>}
  {error&&<p className={styles.error} role="alert">{error}</p>}
 </div>;
}
