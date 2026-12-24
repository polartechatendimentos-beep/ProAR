"use client";
import {useMemo} from "react";
import {returnCostReview} from "@/lib/service-return-links";
import styles from "./CatalogMarginOverview.module.css";
type Row=Record<string,unknown>;
const cash=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function ReturnCostEvidence({orders,catalog,ledger,entries}:{orders:Row[];catalog:Row[];ledger:Row[];entries:Row[]}){
 const r=useMemo(()=>returnCostReview(orders,catalog,ledger,entries),[orders,catalog,ledger,entries]);
 return <details className={"panel erp-card "+styles.panel}><summary><strong>Retornos, garantia e retrabalho</strong><span>{r.valid} vínculos · {r.complete} custos completos</span></summary><p>Somente vínculos explícitos entre OS; garantia em análise não confirma cobertura. Valores conhecidos são custos das OS concluídas com todos os apontamentos preenchidos, não prejuízo comprovado ou lucro contábil.</p><div className="erp-balance-row"><span>Custo registrado conhecido</span><strong>{r.complete?cash(r.cost):"—"}</strong></div><p>{r.rows.length-r.valid} vínculos inválidos; {r.valid-r.complete} abertos ou sem custos completos.</p><div className="w-full overflow-x-auto"><table><thead><tr><th>OS de retorno</th><th>OS original</th><th>Classificação</th><th>Situação</th><th>Custo conhecido</th></tr></thead><tbody>{r.rows.slice(0,100).map((row,i)=><tr key={row.id+":"+i}><td>{row.id||"Sem ID"}</td><td>{row.originalOrderId||"Revisar vínculo"}</td><td>{row.kind||"—"}</td><td>{row.status}</td><td>{row.cost===null?"—":cash(row.cost)}</td></tr>)}</tbody></table></div>{!r.rows.length&&<p>Nenhuma OS com vínculo explícito de retorno.</p>}{r.rows.length>100&&<p>Exibindo as primeiras 100 OS.</p>}</details>;
}
