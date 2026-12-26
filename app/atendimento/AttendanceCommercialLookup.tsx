"use client";
import {useEffect,useRef,useState} from "react";
import {commercialDraft,type ContextCatalogRow,type CommercialSeed} from "@/lib/proar-attendance-commercial";
import {BUDGET_PRICE_TABLES,type BudgetPriceTable} from "@/lib/pdv-price-tables";
import styles from "@/components/ChatGPTAssistant.module.css";
export function AttendanceCommercialLookup({companyId,channel,accountNumber,phone,eventId,seed,canDraft,onDraft}:{companyId:string;channel:string;accountNumber:string;phone:string;eventId:string;seed:CommercialSeed;canDraft:boolean;onDraft:(text:string)=>void}){
 const [query,setQuery]=useState(seed.query),[quantity,setQuantity]=useState(seed.quantity),[table,setTable]=useState<BudgetPriceTable>("Padrão");
 const [rows,setRows]=useState<ContextCatalogRow[]>([]),[selected,setSelected]=useState(""),[confirmed,setConfirmed]=useState(false),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 function clear(){pending.current?.abort();pending.current=null;setRows([]);setSelected("");setConfirmed(false);setNotice("");setBusy(false);}
 async function search(term=query,qty=quantity,priceTable=table){
  clear();if(term.trim().length<2)return;
  const controller=new AbortController();pending.current=controller;setBusy(true);
  try{const params=new URLSearchParams({companyId,channel,accountNumber,phone,eventId,query:term,quantity:qty,table:priceTable});
   const r=await fetch("/api/atendimento/ia-catalog?"+params,{cache:"no-store",headers:{"X-Proar-Company-ID":companyId},signal:controller.signal});const data=await r.json();
   if(!r.ok)throw Error(data.error||"Consulta indisponível.");if(pending.current!==controller||controller.signal.aborted)return;
   setRows(data.rows??[]);setNotice(data.rows?.length?data.notice:"Nenhuma correspondência disponível ao seu perfil. Ajuste o termo ou código.");
  }catch(e){if(pending.current===controller&&!controller.signal.aborted)setNotice(e instanceof Error?e.message:"Consulta indisponível.");}
  finally{if(pending.current===controller){pending.current=null;setBusy(false);}}
 }
 // Prefill and consult detected product/service once per verified conversation event.
 useEffect(()=>{if(seed.query)void search(seed.query,seed.quantity,"Padrão");return()=>pending.current?.abort();},[]); 
 const row=rows.find(r=>r.id===selected),draft=row?commercialDraft(row,confirmed):null,money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 return <details className={styles.copilot}><summary>Consulta de preços e estoque</summary><form className={styles.trainingForm} onSubmit={e=>{e.preventDefault();void search();}}>
 <label className={styles.trainingField}>Produto ou serviço<input value={query} maxLength={100} onChange={e=>{clear();setQuery(e.target.value);}} placeholder="Nome ou código cadastrado"/></label>
 <label className={styles.trainingField}>Quantidade<input value={quantity} inputMode="decimal" onChange={e=>{clear();setQuantity(e.target.value.replace(",","."));}}/></label>
 <label className={styles.trainingField}>Tabela<select value={table} onChange={e=>{clear();setTable(e.target.value as BudgetPriceTable);}}>{BUDGET_PRICE_TABLES.map(t=><option key={t}>{t}</option>)}</select></label>
 <button type="submit" className={styles.trainingSecondary} disabled={busy||query.trim().length<2}> {busy?"Consultando…":"Consultar catálogo"}</button>
 {notice&&<p role="status">{notice}</p>}{rows.length>0&&<label className={styles.trainingField}>Confirme o item correspondente<select value={selected} onChange={e=>{setSelected(e.target.value);setConfirmed(false);}}><option value="">Selecione o item</option>{rows.map(r=><option key={r.id} value={r.id}>{r.name} • {r.id}</option>)}</select></label>}
 {row&&<div className={styles.welcome}><strong>{row.name}</strong><p>{row.unitPrice===null?"Preço não cadastrado":money(row.unitPrice)+" / "+row.unit} • {row.priceRule}</p><p>{row.total===null?"Subtotal a confirmar":"Subtotal "+money(row.total)}</p>{row.kind==="Produto"&&<p>{row.stock===null?"Estoque a confirmar":row.stock+" "+row.unit+" no cadastro"}{row.stock!==null&&row.stock<row.quantity?" • quantidade insuficiente":""}</p>}
 {canDraft&&<><label className={styles.learningPrivacy}><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Conferi item, quantidade, tabela e condições.</label><button type="button" disabled={!draft} className={styles.trainingPrimary} onClick={()=>draft&&onDraft(draft)}>Inserir prévia no rascunho</button></>}</div>}
 </form></details>;
}
