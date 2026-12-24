"use client";
import {useMemo,useState} from "react";
import {agendaToday} from "@/lib/agenda-calendar";
import {contractPortfolioMonitor} from "@/lib/public-contract-monitor";
import styles from "./CatalogMarginOverview.module.css";
type Row=Record<string,unknown>;
const money=(v:number|null)=>v===null?"A conferir":(v/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const date=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)?v.split("-").reverse().join("/"):"—";
export function ContractPortfolioMonitor({contracts,commitments,orders}:{contracts:Row[];commitments:Row[];orders:Row[]}){
 const [filter,setFilter]=useState<"all"|"attention"|"billing">("all"),[search,setSearch]=useState("");
 const today=agendaToday();
 const data=useMemo(()=>contractPortfolioMonitor(contracts,commitments,orders,today),[contracts,commitments,orders,today]);
 const attention=data.rows.filter(r=>r.dateAlert||r.low||r.needsReview),billing=data.rows.filter(r=>r.ready!==null&&r.ready>0||r.awaiting!==null&&r.awaiting>0);
 const q=search.trim().toLocaleLowerCase("pt-BR"),rows=data.rows.filter(r=>(filter==="all"||filter==="attention"&&(r.dateAlert||r.low||r.needsReview)||filter==="billing"&&(r.ready!==null&&r.ready>0||r.awaiting!==null&&r.awaiting>0))&&(!q||[r.name,r.id,r.client].some(v=>v.toLocaleLowerCase("pt-BR").includes(q))));
 return <details className={"panel erp-card "+styles.panel}><summary><strong>Controle de contratos e empenhos</strong><span>{attention.length} para revisar · {billing.length} com faturamento/empenho a revisar</span></summary>
 <p>Conferência gerencial dos registros carregados no ProAR. Não modifica saldo, vigência, preços ou emissão fiscal. Faturamento e recebimento abaixo são etapas registradas; não representam nota emitida ou pagamento comprovado.</p>
 <div className="catalog-simulator-fields"><label>Buscar certame ou cliente<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label></div>
 <div className={styles.filters}><button type="button" aria-pressed={filter==="all"} onClick={()=>setFilter("all")}>Todos <b>{data.rows.length}</b></button><button data-state="below-cost" type="button" aria-pressed={filter==="attention"} onClick={()=>setFilter("attention")}>Atenção <b>{attention.length}</b></button><button type="button" aria-pressed={filter==="billing"} onClick={()=>setFilter("billing")}>Empenho / faturamento <b>{billing.length}</b></button></div>
 <small>{data.invalidContracts} registros contratuais sem ID único · {data.unlinkedCommitments} empenhos ativos sem certame único.</small>
 <div className="w-full overflow-x-auto min-w-0 table-wrap"><table><thead><tr><th>CONTRATO</th><th>VIGÊNCIA / REVISÃO</th><th>SALDO CONTRATUAL</th><th>EMPENHOS</th><th>FATURAMENTO</th></tr></thead><tbody>{rows.slice(0,100).map(r=><tr key={r.id}><td><strong>{r.name}</strong><br/><small>{r.client} · {r.recordStatus||"Situação não informada"}</small>{r.needsReview&&<p role="status">Conferência pendente</p>}</td><td><strong>{r.status}</strong><br/><small>{date(r.start)} – {date(r.end)}{r.until!==null?" · "+(r.until<0?Math.abs(r.until)+" dias após o prazo":r.until+" dias restantes"):""}</small><br/><small>{r.reviewDate&&!r.reviewError?"Revisão prevista "+date(r.reviewDate)+" · "+r.reviewRef:r.reviewError||"Reajuste: revisão não cadastrada"}</small></td><td><strong>{money(r.available)}</strong>{r.low&&<small> · saldo baixo (≤20%)</small>}<br/><small>Contratado {money(r.contracted)} · reservado {money(r.reserved)}<br/>Executado {money(r.executed)} · {r.verified}/{r.items} itens conferidos</small></td><td><strong>{money(r.face)}</strong><br/><small>Vinculado {money(r.allocated)} · saldo não alocado {money(r.unallocated)}<br/>{r.registered}/{r.commitmentCount} empenhos com vínculos válidos</small></td><td><small>Execução aguardando empenho</small><br/><strong>{money(r.awaiting)}</strong><br/><small>Pronto para faturar {money(r.ready)}<br/>Status faturado {money(r.billed)} · recebido {money(r.received)}</small></td></tr>)}</tbody></table></div>
 {!rows.length&&<p>Nenhum contrato corresponde ao filtro.</p>}{rows.length>100&&<small>Exibindo os 100 primeiros; utilize a busca.</small>}
 <p><small>Saldo disponível segue as movimentações do certame; não é saldo de caixa. A previsão usa apenas execução com vínculo confirmado e alocações conciliadas. Datas de revisão são referências cadastradas, não reajustes automáticos.</small></p>
 </details>;
}
