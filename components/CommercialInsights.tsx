"use client";
import {useMemo} from "react";
import {ChartNoAxesCombined,Clock,CheckCircle2,AlertTriangle,Wallet} from "lucide-react";
import {agendaToday} from "@/lib/agenda-calendar";
import {commercialInsights,type CommercialRow} from "@/lib/commercial-insights";
import styles from "./CommercialInsights.module.css";
const money=(v:number)=>(v/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function CommercialInsights({quotes,sales,orders,onOpen}:{quotes:CommercialRow[];sales:CommercialRow[];orders:CommercialRow[];onOpen:(id:string)=>void}){
 const today=agendaToday();
 const d=useMemo(()=>commercialInsights(quotes,sales,orders,today),[quotes,sales,orders,today]);
 return <section className={"panel "+styles.shell}><header><div><span className="section-kicker"><ChartNoAxesCombined size={14}/> INTELIGÊNCIA COMERCIAL</span><h3>Prioridades de orçamentos</h3><p>Base carregada • {today.split("-").reverse().join("/")} • revisão gerencial, sem envio automático.</p></div></header>
 <div className={styles.metrics}>{[{label:"Em acompanhamento",value:d.open,Icon:Clock},{label:"Valor em aberto",value:money(d.openCents),Icon:Wallet},{label:"Conversões vinculadas",value:d.converted,Icon:CheckCircle2},{label:"Validades vencidas",value:d.expired,Icon:AlertTriangle}].map(({label,value,Icon})=><article key={label}><small><Icon size={15}/>{label}</small><strong>{value}</strong></article>)}</div>
 <p>{d.dueSoon} vencem em até 3 dias · {d.approvedPending} aceites sem conversão · {d.review} situações/vínculos a revisar · {d.missingDate} sem validade válida · {d.unpriced} em aberto sem valor válido · {d.excluded} registros sem ID único excluídos.</p>
 <details><summary>Fila de acompanhamento ({d.priorities.length})</summary><div className={styles.table}><table><thead><tr><th>Orçamento</th><th>Situação</th><th>Validade</th><th>Valor</th><th>Próxima ação sugerida</th></tr></thead><tbody>{d.priorities.slice(0,50).map(p=><tr key={p.id}><td><button type="button" className="outline-btn" onClick={()=>onOpen(p.id)}>{p.id}</button></td><td>{p.status||"Não informada"}</td><td>{p.due||"—"}</td><td>{p.value===null?"—":money(p.value)}</td><td>{p.reason}</td></tr>)}</tbody></table></div>{!d.priorities.length&&<p>Nenhuma prioridade identificada.</p>}{d.priorities.length>50&&<p>Exibindo as primeiras 50 prioridades.</p>}</details>
 <details><summary>Acompanhamento por vendedor</summary><div className={styles.table}><table><thead><tr><th>Vendedor cadastrado</th><th>Em aberto</th><th>Valor informado</th><th>Conversões vinculadas</th><th>Sem valor</th></tr></thead><tbody>{d.sellers.map(s=><tr key={s.seller}><td>{s.seller}</td><td>{s.open}</td><td>{money(s.openCents)}</td><td>{s.converted}</td><td>{s.unpriced}</td></tr>)}</tbody></table></div></details>
 <p className={styles.note}>Conversão exige vínculo de venda ou OS pelo ID do orçamento e cliente, sem ambiguidade. Os valores em aberto não são receita garantida. A fila é por regra de acompanhamento, não probabilidade de fechamento. Não altera validade, aprovação ou situação.</p></section>;
}
