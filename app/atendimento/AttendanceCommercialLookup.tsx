"use client";
import {useEffect,useRef,useState} from "react";
import {commercialDraft,type ContextCatalogRow,type CommercialSeed} from "@/lib/proar-attendance-commercial";
import {commercialQuoteDraft,type CommercialQuotePreview,type QuoteSelection} from "@/lib/proar-commercial-quote-preview";
import {BUDGET_PRICE_TABLES,type BudgetPriceTable} from "@/lib/pdv-price-tables";
import styles from "@/components/ChatGPTAssistant.module.css";
import {AttendanceCapacityEstimate} from "./AttendanceCapacityEstimate";
import {AttendanceSavedQuotes} from "./AttendanceSavedQuotes";
import {commercialPaymentLabel,type PaymentQuote} from "@/lib/proar-commercial-payment-policy";
function AttendanceCommercialLookupInner({companyId,channel,accountNumber,phone,eventId,seed,canDraft,onDraft}:{companyId:string;channel:string;accountNumber:string;phone:string;eventId:string;seed:CommercialSeed;canDraft:boolean;onDraft:(text:string)=>void}){
 const [query,setQuery]=useState(seed.query),[quantity,setQuantity]=useState(seed.quantity),[table,setTable]=useState<BudgetPriceTable>("Padrão");
 const [rows,setRows]=useState<ContextCatalogRow[]>([]),[selected,setSelected]=useState(""),[confirmed,setConfirmed]=useState(false),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const [basket,setBasket]=useState<(QuoteSelection&{name:string})[]>([]),[quote,setQuote]=useState<CommercialQuotePreview|null>(null),[quoteNotice,setQuoteNotice]=useState(""),[quoteBusy,setQuoteBusy]=useState(false),[quoteConfirmed,setQuoteConfirmed]=useState(false),[quoteCheckedAt,setQuoteCheckedAt]=useState(0);
 const [paymentOptions,setPaymentOptions]=useState<PaymentQuote[]>([]),[paymentChoice,setPaymentChoice]=useState("");
 const pending=useRef<AbortController|null>(null),quotePending=useRef<AbortController|null>(null);
 useEffect(()=>()=>{pending.current?.abort();quotePending.current?.abort();},[]);
 function resetQuote(){quotePending.current?.abort();quotePending.current=null;setQuote(null);setQuoteNotice("");setQuoteBusy(false);setQuoteConfirmed(false);setQuoteCheckedAt(0);setPaymentOptions([]);setPaymentChoice("");}
 function addLine(row:ContextCatalogRow){resetQuote();setBasket(previous=>[...previous.filter(i=>i.id!==row.id),{id:row.id,name:row.name,quantity:row.quantity}].slice(0,30));}
 async function calculateQuote(){
  if(!basket.length)return;resetQuote();const controller=new AbortController();quotePending.current=controller;setQuoteBusy(true);
  try{const res=await fetch("/api/atendimento/ia-catalog/quote",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({companyId,channel,accountNumber,phone,eventId,table,items:basket.map(({id,quantity})=>({id,quantity}))}),cache:"no-store",signal:controller.signal});const data=await res.json();if(quotePending.current!==controller||controller.signal.aborted)return;if(!res.ok)throw Error(data.error||"Cotação indisponível.");if(data.eventId!==eventId||data.accountNumber!==accountNumber||data.quote?.table!==table)throw Error("Atendimento ou tabela mudou. Confira novamente.");const checked=Date.parse(data.checkedAt);if(!Number.isFinite(checked)||Math.abs(Date.now()-checked)>300000)throw Error("Consulta expirada. Confira novamente.");setQuoteCheckedAt(checked);setQuote(data.quote);setPaymentOptions(Array.isArray(data.paymentOptions)?data.paymentOptions:[]);setQuoteNotice(data.quote.notice);}
  catch(e){if(quotePending.current===controller&&!controller.signal.aborted)setQuoteNotice(e instanceof Error?e.message:"Cotação indisponível.");}
  finally{if(quotePending.current===controller){quotePending.current=null;setQuoteBusy(false);}}
 }
 const baseDraft=quote?commercialQuoteDraft(quote,quoteConfirmed):null;
 const chosenPayment=paymentChoice!==""?paymentOptions[Number(paymentChoice)]:undefined;
 const multiDraft=baseDraft?(chosenPayment?baseDraft+"\nCondição selecionada: "+commercialPaymentLabel(chosenPayment)+". Pagamento não realizado; vencimentos sujeitos à confirmação quando aplicáveis.":baseDraft):null;
 function clear(){pending.current?.abort();pending.current=null;setRows([]);setSelected("");setConfirmed(false);setNotice("");setBusy(false);}
 async function search(term=query,qty=quantity,priceTable=table,equipmentSearch=false){
  clear();if(term.trim().length<2)return;
  const controller=new AbortController();pending.current=controller;setBusy(true);
  try{const params=new URLSearchParams({companyId,channel,accountNumber,phone,eventId,query:term,quantity:qty,table:priceTable});
   const r=await fetch("/api/atendimento/ia-catalog?"+params,{cache:"no-store",headers:{"X-Proar-Company-ID":companyId},signal:controller.signal});const data=await r.json();
   if(!r.ok)throw Error(data.error||"Consulta indisponível.");if(pending.current!==controller||controller.signal.aborted)return;
   const results:ContextCatalogRow[]=Array.isArray(data.rows)?data.rows:[];const visible=equipmentSearch?results.filter(r=>r.kind==="Produto"):results;setRows(visible);setNotice(visible.length?data.notice:equipmentSearch?"Nenhum produto correspondente nesta classe. Confira o catálogo ou encaminhe para avaliação.":"Nenhuma correspondência disponível ao seu perfil. Ajuste o termo ou código.");
  }catch(e){if(pending.current===controller&&!controller.signal.aborted)setNotice(e instanceof Error?e.message:"Consulta indisponível.");}
  finally{if(pending.current===controller){pending.current=null;setBusy(false);}}
 }
 // Prefill and consult detected product/service once per verified conversation event.
 useEffect(()=>{if(seed.query)void search(seed.query,seed.quantity,"Padrão");return()=>pending.current?.abort();},[]); 
 const row=rows.find(r=>r.id===selected),draft=row?commercialDraft(row,confirmed):null,money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 return <details className={styles.copilot}><summary>Consulta de preços, estoque e orçamentos</summary><AttendanceSavedQuotes companyId={companyId} channel={channel} accountNumber={accountNumber} phone={phone} eventId={eventId} canDraft={canDraft} onDraft={onDraft}/><AttendanceCapacityEstimate key={[companyId,channel,accountNumber,phone,eventId].join(":")} canDraft={canDraft} onDraft={onDraft} onCatalogSearch={term=>{setQuery(term);setQuantity("1");void search(term,"1",table,true);}}/><form className={styles.trainingForm} onSubmit={e=>{e.preventDefault();void search();}}>
 <label className={styles.trainingField}>Produto ou serviço<input value={query} maxLength={100} onChange={e=>{clear();setQuery(e.target.value);}} placeholder="Nome ou código cadastrado"/></label>
 <label className={styles.trainingField}>Quantidade<input value={quantity} inputMode="decimal" onChange={e=>{clear();setQuantity(e.target.value.replace(",","."));}}/></label>
 <label className={styles.trainingField}>Tabela<select value={table} onChange={e=>{clear();resetQuote();setTable(e.target.value as BudgetPriceTable);}}>{BUDGET_PRICE_TABLES.map(t=><option key={t}>{t}</option>)}</select></label>
 <button type="submit" className={styles.trainingSecondary} disabled={busy||query.trim().length<2}> {busy?"Consultando…":"Consultar catálogo"}</button>
 {notice&&<p role="status">{notice}</p>}{rows.length>0&&<label className={styles.trainingField}>Confirme o item correspondente<select value={selected} onChange={e=>{setSelected(e.target.value);setConfirmed(false);}}><option value="">Selecione o item</option>{rows.map(r=><option key={r.id} value={r.id}>{r.name} • {r.id}</option>)}</select></label>}
 {row&&<div className={styles.welcome}><strong>{row.name}</strong><p>{row.unitPrice===null?"Preço não cadastrado":money(row.unitPrice)+" / "+row.unit} • {row.priceRule}</p><p>{row.total===null?"Subtotal a confirmar":"Subtotal "+money(row.total)}</p>{row.kind==="Produto"&&<p>{row.stock===null?"Estoque a confirmar":row.stock+" "+row.unit+" no cadastro"}{row.stock!==null&&row.stock<row.quantity?" • quantidade insuficiente":""}</p>}
 <button type="button" className={styles.trainingSecondary} disabled={basket.length>=30&&!basket.some(i=>i.id===row.id)} onClick={()=>addLine(row)}>{basket.some(i=>i.id===row.id)?"Atualizar item na cotação":"Adicionar à cotação"}</button>
 {canDraft&&<><label className={styles.learningPrivacy}><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Conferi item, quantidade, tabela e condições.</label><button type="button" disabled={!draft} className={styles.trainingPrimary} onClick={()=>draft&&onDraft(draft)}>Inserir prévia no rascunho</button></>}</div>}
 </form>{basket.length>0&&<div className={styles.welcome} aria-label="Cotação de múltiplos itens"><strong>Cotação • {basket.length} item(ns)</strong>{basket.map(item=><div key={item.id}><small>{item.quantity.toLocaleString("pt-BR")} × {item.name} </small><button type="button" className={styles.trainingSecondary} onClick={()=>{resetQuote();setBasket(prev=>prev.filter(i=>i.id!==item.id));}}>Remover</button></div>)}<button type="button" className={styles.trainingSecondary} onClick={()=>void calculateQuote()} disabled={quoteBusy}>{quoteBusy?"Calculando…":"Conferir todos os valores no ERP"}</button>{quoteNotice&&<p role="status">{quoteNotice}</p>}{quote&&<><strong>Total da prévia: {money(quote.totalCents/100)}</strong>{quote.reviewRequired&&<p role="status">Há estoque insuficiente ou não confirmado. Confira antes de enviar.</p>}{!quote.reviewRequired&&(paymentOptions.length?<label className={styles.trainingField}>Condição autorizada<select value={paymentChoice} onChange={e=>{setPaymentChoice(e.target.value);setQuoteConfirmed(false);}}><option value="">Condições a confirmar</option>{paymentOptions.map((p,i)=><option key={i} value={String(i)}>{commercialPaymentLabel(p)}</option>)}</select></label>:<p role="status">Nenhuma condição de pagamento ativa para esta tabela. Não informe parcelamento sem conferir.</p>)}{canDraft&&<><label className={styles.learningPrivacy}><input type="checkbox" checked={quoteConfirmed} onChange={e=>setQuoteConfirmed(e.target.checked)}/> Conferi todos os itens e condições.</label><button type="button" disabled={!multiDraft} className={styles.trainingPrimary} onClick={()=>{if(!multiDraft)return;if(!quoteCheckedAt||Math.abs(Date.now()-quoteCheckedAt)>300000){resetQuote();setQuoteNotice("Cotação expirada. Confira novamente no ERP.");return;}onDraft(multiDraft);}}>Inserir cotação completa no rascunho</button></>}</>}</div>}</details>;
}

// The cart, prices, confirmation and capacity data belong to one verified event only.
export function AttendanceCommercialLookup(props:Parameters<typeof AttendanceCommercialLookupInner>[0]){
 return <AttendanceCommercialLookupInner key={JSON.stringify([props.companyId,props.channel,props.accountNumber,props.phone,props.eventId])} {...props}/>;
}
