"use client";
import {useState} from "react";
import styles from "../automation.module.css";
type Candidate={id:string;reference:string;amountCents:string};
type Account={id:string;name:string};
type Result={id:string;titleId:string;status:"validated"|"review";reason?:string;preview?:{amountCents:number}};
type Batch={simulation:true;persisted:false;independent:true;validated:number;review:number;results:Result[]};
export default function BtgBatchSettlement({candidates}:{candidates:Candidate[]}){
 const [accounts,setAccounts]=useState<Account[]|null>(null),[accountId,setAccountId]=useState(""),[selected,setSelected]=useState<string[]>([]),[batch,setBatch]=useState<Batch|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const ids=selected.filter(id=>candidates.some(c=>c.id===id));
 async function load(){setBusy(true);setMessage("");setBatch(null);setAccounts(null);setAccountId("");try{const r=await fetch("/api/automation/btg-pix/settlement-preview",{cache:"no-store"});const b=await r.json();if(!r.ok)throw Error(b.error);setAccounts(b.accounts);}catch(e){setMessage(e instanceof Error?e.message:"Contas indisponíveis.");}finally{setBusy(false);}}
 async function simulate(){if(!ids.length||!accountId||!window.confirm("Conferir até cinco cobranças de teste, independentemente, sem gravar nenhuma baixa?"))return;setBusy(true);setMessage("");setBatch(null);try{const r=await fetch("/api/automation/btg-pix/settlement-preview",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ids,accountId,confirm:true})});const b=await r.json();if(!r.ok||b.batch?.simulation!==true||b.batch?.persisted!==false||b.batch?.independent!==true)throw Error(b.error||"Prévia não confirmada.");setBatch(b.batch);}catch(e){setMessage(e instanceof Error?e.message:"Simulação indisponível.");}finally{setBusy(false);}}
 return <div className={styles.panel}><h3>Conferência em lote — somente simulação</h3><p>Selecione até cinco cobranças vinculadas e uma conta bancária de referência. Cada resultado é independente, sem movimentação financeira ou confirmação real.</p>
 <button type="button" disabled={busy||!candidates.length} onClick={()=>void load()}>Preparar conferência em lote</button>
 {accounts&&<><label>Conta de referência<select disabled={busy} value={accountId} onChange={e=>{setAccountId(e.target.value);setBatch(null);}}><option value="">Selecione</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
 {candidates.map(c=><label key={c.id}><input type="checkbox" checked={ids.includes(c.id)} disabled={busy||(!ids.includes(c.id)&&ids.length>=5)} onChange={e=>{setSelected(e.target.checked?[...ids,c.id]:ids.filter(id=>id!==c.id));setBatch(null);}}/>{c.reference} • {(Number(c.amountCents)/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</label>)}
 <button type="button" disabled={busy||!ids.length||!accountId} onClick={()=>void simulate()}>Conferir {ids.length}/5 selecionadas</button></>}
 {message&&<p role="alert">{message}</p>}{batch&&<div role="status"><strong>Resultado hipotético, não gravado</strong><p>{batch.validated} validadas individualmente • {batch.review} para conferência</p>{batch.results.map(r=><p key={r.id}>{r.titleId} — {r.status==="validated"?"Regras de baixa e conciliação validadas":r.reason??"Conferir"}</p>)}<small>Resultado histórico da consulta. Não autoriza execução conjunta ou baixa real.</small></div>}</div>;
}
