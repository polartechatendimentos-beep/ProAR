"use client";
import {useMemo,useState} from "react";
import {profitabilityByLink} from "@/lib/pricing-intelligence";
import styles from "./CatalogMarginOverview.module.css";
type Row=Record<string,unknown>;
const cash=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function ProfitabilityPortfolioEvidence({orders,products,services,ledger,tenders=[]}:{orders:Row[];products:Row[];services:Row[];ledger:Row[];tenders?:Row[]}){
 const [mode,setMode]=useState<"customerId"|"certameId">("customerId");
 const result=useMemo(()=>profitabilityByLink(orders,[...products.map(r=>({...r,kind:"Produto"})),...services.map(r=>({...r,kind:"Serviço"}))],ledger,mode),[orders,products,services,ledger,mode]);
 return <details className={"panel erp-card "+styles.panel}><summary><strong>Rentabilidade por cliente e certame</strong><span>Somente OS concluídas com vínculo confirmado</span></summary><p>Os valores abaixo representam somente OS com todos os custos registrados, não recebimentos ou lucro líquido contábil. Registros incompletos não entram nos totais.</p><label>Agrupar por<select value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option value="customerId">Cliente</option><option value="certameId">Licitação / certame</option></select></label><p>{result.unlinked} OS concluída(s) sem vínculo para este agrupamento.</p><div className="w-full overflow-x-auto"><table><thead><tr><th>{mode==="customerId"?"Cliente":"Certame"}</th><th>OS completas / total</th><th>Receita registrada</th><th>Custo registrado</th><th>Resultado conhecido</th></tr></thead><tbody>{result.groups.slice(0,100).map(row=><tr key={row.id}><td>{mode==="certameId"?String(tenders.find(t=>t.id===row.id)?.name||row.id):row.label}</td><td>{row.complete}/{row.count} {!row.allComplete&&"· parcial"}</td><td>{row.complete?cash(row.revenue):"—"}</td><td>{row.complete?cash(row.cost):"—"}</td><td>{row.complete?cash(row.result):"—"}</td></tr>)}</tbody></table></div>{!result.groups.length&&<p>Nenhuma OS vinculada neste agrupamento.</p>}{result.groups.length>100&&<small>Exibindo os 100 agrupamentos com mais OS.</small>}</details>;
}
