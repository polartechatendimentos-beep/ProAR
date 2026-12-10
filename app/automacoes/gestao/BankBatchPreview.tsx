"use client";
import {useState} from "react";
import {parseBankCsv,type BankRow,type PreviewLine} from "@/lib/automation-bank-preview";
import styles from "../automation.module.css";
type Preview=PreviewLine&{status:string};
const labels:Record<string,string>={unique:"Correspondência única sugerida",ambiguous:"Ambígua — revisão necessária",none:"Sem correspondência"};
export default function BankBatchPreview({accounts}:{accounts:{id:string;name:string}[]}){
 const [account,setAccount]=useState(""),[rows,setRows]=useState<BankRow[]>([]),[preview,setPreview]=useState<Preview[]|null>(null),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 async function open(file?:File){setRows([]);setPreview(null);setMessage("");if(!file)return;setBusy(true);try{if(file.size>65536)throw Error("Arquivo acima de 64 KB.");setRows(parseBankCsv(await file.text()));}catch(e){setMessage(e instanceof Error?e.message:"Arquivo inválido.");}finally{setBusy(false);}}
 async function search(){setBusy(true);setPreview(null);setMessage("");try{const r=await fetch("/api/automation/backoffice",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation:"batch_preview",account,rows})});const b=await r.json();if(!r.ok)throw Error(b.error);setPreview(b.preview);}catch(e){setMessage(e instanceof Error?e.message:"Consulta não confirmada.");}finally{setBusy(false);}}
 const brl=(v:number|string)=>Number(v).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 return <section className={styles.panel}><h2>Importar extrato para conferência</h2><p>CSV de até 100 linhas, cabeçalho data;valor, datas DD/MM/AAAA ou AAAA-MM-DD. Use valores positivos para entradas e negativos para saídas. Não envie outras colunas ou dados bancários sensíveis. Nenhuma baixa ou conciliação é registrada automaticamente.</p>
 <label>Conta<select disabled={busy} value={account} onChange={e=>{setAccount(e.target.value);setPreview(null);}}><option value="">Selecione</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
 <label>Extrato CSV<input disabled={busy} type="file" accept=".csv,text/csv" onChange={e=>void open(e.target.files?.[0])}/></label><p>{rows.length} lançamento(s) preparados.</p><button disabled={busy||!account||!rows.length} onClick={()=>void search()}>Conferir lote</button>{message&&<p role="alert" className={styles.error}>{message}</p>}
 {preview&&<><div className={styles.metrics}>{["unique","ambiguous","none"].map(k=><article key={k}><strong>{preview.filter(r=>r.status===k).length}</strong><span>{labels[k]}</span></article>)}</div>{preview.map(p=><article key={p.line_no} className={styles.run}><div><b>Lançamento {p.line_no} • {rows[p.line_no-1]?.date} • {brl(rows[p.line_no-1]?.amount??0)}</b><p>{labels[p.status]}</p>{p.candidates.length>50?<p>Mais de 50 candidatos; refine a conferência no Financeiro.</p>:p.candidates.map(c=><p key={c.movement_id}>{c.title} • {c.movement_date} • {brl(c.amount)} • {c.movement_id}</p>)}</div></article>)}<p>O resultado é uma fotografia consultiva. Confirme no Financeiro existente antes de concluir a conciliação.</p></>}</section>;
}
