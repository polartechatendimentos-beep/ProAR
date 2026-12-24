"use client";
import {useMemo,useState} from "react";
import {auditCatalogMargin,marginLabels,type CatalogMarginInput,type MarginState} from "@/lib/catalog-margin-audit";
import styles from "./CatalogMarginOverview.module.css";
type RecordType=CatalogMarginInput&{id:string;name:string;status?:string};
const money=(value:number|null)=>value===null?"—":value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const pct=(value:number|null)=>value===null?"—":value.toLocaleString("pt-BR",{maximumFractionDigits:2})+"%";
export function CatalogMarginOverview<T extends RecordType>({records,onOpen}:{records:T[];onOpen:(record:T)=>void}){
 const [filter,setFilter]=useState<"all"|MarginState>("all"),[limit,setLimit]=useState(20);
 const items=useMemo(()=>records.filter(item=>!/^inativ[oa]$/i.test(item.status||"")).map(record=>({record,margin:auditCatalogMargin(record)})),[records]);
 const counts=Object.fromEntries(Object.keys(marginLabels).map(state=>[state,items.filter(item=>item.margin.state===state).length]));
 const order:MarginState[]=["below-cost","missing-cost","missing-price","review","below-target","healthy"];
 const visible=items.filter(item=>filter==="all"||item.margin.state===filter).sort((a,b)=>order.indexOf(a.margin.state)-order.indexOf(b.margin.state)||a.record.name.localeCompare(b.record.name,"pt-BR"));
 return <details className={styles.panel}><summary><strong>Rentabilidade do catálogo</strong><span>{counts["below-cost"]||0} abaixo do custo • {counts["missing-cost"]||0} sem custo</span></summary><p>Simulação dos registros ativos da lista filtrada. O preço e o custo são os do cadastro; não há reajuste automático.</p><div className={styles.filters} role="group" aria-label="Filtrar saúde dos preços"><button type="button" aria-pressed={filter==="all"} onClick={()=>{setFilter("all");setLimit(20);}}>Todos <b>{items.length}</b></button>{order.map(state=><button type="button" key={state} aria-pressed={filter===state} data-state={state} onClick={()=>{setFilter(state);setLimit(20);}}>{marginLabels[state]} <b>{counts[state]||0}</b></button>)}</div>
 <div className={styles.rows}>{visible.slice(0,limit).map(({record,margin})=><article key={record.id} data-state={margin.state}><div><strong>{record.name}</strong><small>{record.id} · {marginLabels[margin.state]}</small><span>{margin.reason}</span></div><div><small>Custo</small><b>{money(margin.cost)}</b></div><div><small>Preço atual</small><b>{money(margin.price)}</b></div><div><small>Margem estimada</small><b>{pct(margin.estimatedMargin)}</b>{margin.estimatedMargin===null&&margin.grossMargin!==null&&<small>Bruta: {pct(margin.grossMargin)}</small>}</div><div><small>Preço sugerido</small><b>{money(margin.suggested)}</b></div><button type="button" className="outline-btn" onClick={()=>onOpen(record)}>Revisar</button></article>)}</div>{!visible.length&&<p>Nenhum item neste filtro.</p>}{visible.length>limit&&<button type="button" className="outline-btn" onClick={()=>setLimit(x=>x+20)}>Mostrar mais ({visible.length-limit})</button>}<small>Margem estimada depende dos custos e percentuais informados. Margem bruta exclui impostos, taxas e despesas variáveis.</small></details>;
}
