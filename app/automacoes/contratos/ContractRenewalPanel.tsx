"use client";
import {useMemo,useState} from "react";
import {CalendarClock} from "lucide-react";
import Link from "next/link";
import {agendaToday} from "@/lib/agenda-calendar";
import {contractRenewalInsights} from "@/lib/contract-renewal-insights";
import styles from "../automation.module.css";
type Contract=Parameters<typeof contractRenewalInsights>[0][number];
type Obligation=Parameters<typeof contractRenewalInsights>[1][number];
export function ContractRenewalPanel<T extends Contract>({contracts,obligations,customers,onManage}:{contracts:T[];obligations:Obligation[];customers:{id:string;name:string}[];onManage:(c:T)=>void}){
 const [days,setDays]=useState(60),today=agendaToday();
 const d=useMemo(()=>contractRenewalInsights(contracts,obligations,today,days),[contracts,obligations,today,days]);
 return <section className={styles.panel}><h2><CalendarClock size={20}/> Vigências e renovações</h2><p>Contratos privados ativos com vencimento próximo ou vigência cadastrada expirada. Não confirma obrigação de renovar, prorrogação ou extinção jurídica.</p><label>Janela de revisão<select value={days} onChange={e=>setDays(Number(e.target.value))}><option value={30}>30 dias</option><option value={60}>60 dias</option><option value={90}>90 dias</option></select></label><div className={styles.metrics}>{[[d.expired,"Vigência expirada"],[d.due,"Vencem na janela"],[d.invalid,"Dados a revisar"],[d.future,"Início futuro"]].map(([v,t])=><article key={t}><strong>{v}</strong><span>{t}</span></article>)}</div>{d.partial&&<p role="status">Limite da consulta atingido: até 500 contratos e 1.000 obrigações. Resultado parcial.</p>}{d.rows.map(r=><article className={styles.run} key={r.contract.id}><div><b>{r.contract.number} — {r.contract.title}</b><p>{customers.find(c=>c.id===r.contract.customerId)?.name??"Cliente não localizado"} • {r.daysLeft<0?"Expirado há "+(-r.daysLeft)+" dias":r.daysLeft===0?"Vence hoje":"Vence em "+r.daysLeft+" dias"}</p><small>{r.pending} obrigações pendentes registradas • {r.overdue} vencidas • {r.invalidObligations} a revisar</small></div><button type="button" onClick={()=>onManage(r.contract)}>Revisar contrato</button></article>)}{!d.rows.length&&<p>Nenhuma vigência elegível na base consultada.</p>}<p><Link href="/?tab=pmoc">Conferir vigências de planos PMOC no módulo existente</Link></p><p>Use o cadastro existente para registrar aditivo já autorizado; não há renovação automática, cobrança ou envio.</p></section>;
}
