"use client";
import {useState} from "react";
import type {materialCostPreview} from "@/lib/automation-material-cost-preview";
import styles from "../automation.module.css";
type Result=ReturnType<typeof materialCostPreview>;
const money=(v:number|null)=>v===null?"Não disponível":(v/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const labels={estimated:"Estimado ao custo atual",returned:"Consumo líquido zerado",missing_cost:"Custo ou cadastro a conferir",inconsistent:"Movimento inconsistente"};
export default function MaterialCostPreview(){
 const [orderId,setOrderId]=useState(""),[data,setData]=useState<{result:Result;observedAt:string}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function load(){setBusy(true);setData(null);setError("");try{const r=await fetch("/api/automation/material-cost-preview?"+new URLSearchParams({orderId:orderId.trim()}),{cache:"no-store"});const b=await r.json();if(!r.ok||b.result?.valuation!=="current_catalog"||b.result?.persisted!==false)throw Error(b.error||"Consulta não confirmada.");setData(b);}catch(e){setError(e instanceof Error?e.message:"Consulta indisponível.");}finally{setBusy(false);}}
 const result=data?.result;
 return <section className={styles.panel}><h2>Estimativa de materiais por ordem de serviço</h2><p>Consulta o consumo líquido registrado no livro de estoque durante toda a vida da OS, incluindo estornos. Valoriza as quantidades pelo preço de custo atual do catálogo, não pelo custo histórico. Não soma títulos financeiros ou calcula lucro.</p>
 <form onSubmit={e=>{e.preventDefault();if(!busy&&orderId.trim())void load();}}><label>Identificador da OS<input required maxLength={200} value={orderId} disabled={busy} onChange={e=>{setOrderId(e.target.value);setData(null);setError("");}} placeholder="#OS-00000"/></label><button type="submit" disabled={busy||!orderId.trim()}>Conferir materiais</button></form>
 {error&&<p role="alert">{error}</p>}{data&&result&&<><p>{result.orderId} • {result.orderStatus??"Situação não informada"}</p><div className={styles.metrics}><article><strong>{money(result.estimatedCents)}</strong><span>Subtotal estimado dos materiais valorizados</span></article><article><strong>{result.pricedCount}</strong><span>Produtos valorizados</span></article><article><strong>{result.unpricedCount}</strong><span>Produtos a conferir</span></article></div>
 {!result.complete&&<p role="alert">Cobertura incompleta. O subtotal não representa o custo total da OS.</p>}{!result.tracked&&<p>Não há consumo rastreável pelos tipos reconhecidos. Isso não comprova custo zero.</p>}
 {result.rows.map(row=><article className={styles.run} key={row.productId}><div><b>{row.name} • {row.productId}</b><p>Quantidade líquida: {row.netQuantity===null?"A conferir":row.netQuantity.toLocaleString("pt-BR")} {row.unit??""} • Custo unitário: {money(row.unitCostCents)}</p><p>{labels[row.status as keyof typeof labels]} • Estimativa: {money(row.estimatedCents)}</p><small>{row.withdrawals} saídas • {row.returns} estornos</small></div></article>)}
 <p>{result.rows.length} de {result.rowCount} produtos exibidos. {result.unsupported} movimentos não reconhecidos, {result.unidentified} sem produto e {result.invalidMovements} inconsistentes.</p><small>Consulta: {new Date(data.observedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}. Nenhuma alteração de estoque ou financeira.</small></>}</section>;
}
