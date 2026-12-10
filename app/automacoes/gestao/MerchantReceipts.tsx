"use client";
import {useState} from "react";
import styles from "../automation.module.css";
type Result={items:{id:string;date:string;gross:number;status:string}[];excluded:number;total:number;partial:boolean};
export default function MerchantReceipts(){
 const [data,setData]=useState<Result|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function load(){setBusy(true);setMessage("");try{const r=await fetch("/api/automation/merchant",{method:"POST"});const b=await r.json();if(!r.ok)throw Error(b.error);setData(b);}catch(e){setData(null);setMessage(e instanceof Error?e.message:"Consulta não confirmada.");}finally{setBusy(false);}}
 return <section className={styles.panel}><h2>Recebimentos Mercado Pago</h2><p>Consulta somente leitura, dos últimos sete dias de criação dos pagamentos, limitada aos 50 registros mais recentes. Exibe pagamentos aprovados em BRL, em produção e sem reembolso informado. Valor bruto não é valor líquido, disponibilidade ou saldo de extrato.</p><button disabled={busy} onClick={()=>void load()}>Consultar recebimentos</button>{message&&<p role="alert" className={styles.error}>{message}</p>}{data&&<><p>{data.items.length} recebimentos filtrados • {data.excluded} registros excluídos • {data.total} registros no resultado do provedor{data.partial?" • Consulta parcial":""}</p>{data.items.map(i=><article className={styles.run} key={i.id}><div><b>Pagamento {i.id}</b><p>{new Date(i.date).toLocaleString("pt-BR")} • {i.status==="approved"?"Aprovado":"Conferir"}</p></div><strong>{i.gross.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></article>)}<p>Não registra recebimentos, conciliações, pagamentos nem alterações de saldo.</p></>}</section>;
}
