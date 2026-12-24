"use client";
import {useMemo,useState} from "react";
import {technicianProfitability} from "@/lib/technician-profitability";
import styles from "./CatalogMarginOverview.module.css";
type Row=Record<string,unknown>;
const cash=(v:number)=>v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const hours=(v:number)=>(v/60).toLocaleString("pt-BR",{maximumFractionDigits:2})+" h";
export function TechnicianProfitability({orders,employees,products,services,ledger,costEntries}:{orders:Row[];employees:Row[];products:Row[];services:Row[];ledger:Row[];costEntries:Row[]}){
 const [from,setFrom]=useState(""),[to,setTo]=useState(""),[filter,setFilter]=useState<"all"|"review"|"negative">("all");
 const data=useMemo(()=>technicianProfitability(orders,employees,[...products.map(r=>({...r,kind:"Produto"})),...services.map(r=>({...r,kind:"Serviço"}))],ledger,costEntries,from,to),[orders,employees,products,services,ledger,costEntries,from,to]);
 const linked=data.groups.reduce((s,g)=>s+g.count,0),complete=data.groups.reduce((s,g)=>s+g.complete,0);
 const negative=data.groups.filter(g=>g.complete>0&&g.result<0).length;
 const rows=data.groups.filter(g=>filter==="all"||(filter==="review"&&(g.complete<g.count||g.travelCount<g.count||g.timeCount<g.count))||(filter==="negative"&&g.complete>0&&g.result<0));
 return <details className={"panel erp-card "+styles.panel}><summary><strong>Rentabilidade por responsável técnico</strong><span>{complete}/{linked} OS vinculadas com custos completos</span></summary>
 <p>OS concluídas, agrupadas pelo responsável registrado (não pela equipe que efetivamente executou). Resultado conhecido considera somente OS com todos os custos identificados; não equivale a lucro contábil ou caixa recebido.</p>
 <div className="catalog-simulator-fields"><label>Data da OS de<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Até<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div>
 {data.invalidRange?<p role="alert">Confira o período informado.</p>:<>
 <div className={styles.filters} aria-label="Filtrar responsáveis"><button type="button" aria-pressed={filter==="all"} onClick={()=>setFilter("all")}>Todos <b>{data.groups.length}</b></button><button type="button" aria-pressed={filter==="review"} onClick={()=>setFilter("review")}>Dados pendentes <b>{data.groups.filter(g=>g.complete<g.count||g.travelCount<g.count||g.timeCount<g.count).length}</b></button><button type="button" data-state="below-cost" aria-pressed={filter==="negative"} onClick={()=>setFilter("negative")}>Resultado conhecido negativo <b>{negative}</b></button></div>
 <div className="erp-balance-row"><span>OS concluídas com vínculo válido</span><strong>{linked}/{data.eligible}</strong></div><div className="erp-balance-row"><span>Cobertura dos custos das OS vinculadas</span><strong>{linked?Math.round(100*complete/linked)+"%":"—"}</strong></div>
 <p>{data.unlinked} sem responsável por ID · {data.ambiguous} com vínculo inválido ou conflitante · {data.invalidOrders} com ID da OS ausente/duplicado. {data.undated>0?data.undated+" sem data válida"+(from||to?" (fora do filtro).":"."):""}</p>
 <div className={styles.rows}>{rows.slice(0,100).map(g=><article key={g.id} data-state={g.complete>0&&g.result<0?"below-cost":g.complete<g.count||g.travelCount<g.count||g.timeCount<g.count?"review":"healthy"}>
 <div><strong>{g.label}</strong><small>{g.count} OS · {g.complete} com custos completos</small></div>
 <div><span>Receita / custo conhecidos</span><b>{g.complete?cash(g.revenue):"—"}</b><small>{g.complete?cash(g.cost):"—"}</small></div>
 <div><span>Resultado conhecido</span><b>{g.complete?cash(g.result):"—"}</b><small>{g.margin===null?"Margem —":g.margin.toLocaleString("pt-BR")+"% de margem"} · {g.negativeOrders} OS negativas</small></div>
 <div><span>Deslocamento registrado</span><b>{g.travelCount?cash(g.travel):"—"}</b><small>{g.travelCount}/{g.count} OS informadas</small></div>
 <div><span>Tempo previsto / decorrido</span><b>{g.timeCount?hours(g.plannedMinutes):"—"}</b><small>{g.timeCount?hours(g.elapsedMinutes)+" · diferença "+(g.varianceMinutes>0?"+":"")+hours(g.varianceMinutes):"Sem comparação"} · {g.timeCount}/{g.count} OS</small></div>
 </article>)}</div>
 {!rows.length&&<p>Nenhum responsável neste filtro.</p>}{rows.length>100&&<small>Exibindo os 100 primeiros responsáveis.</small>}
 <p>Tempo decorrido é o intervalo entre check-in e check-out nas OS com previsão, não horas produtivas. Retrabalhos não são inferidos por nome ou retorno; precisam de vínculo registrado.</p></>}
 </details>;
}
