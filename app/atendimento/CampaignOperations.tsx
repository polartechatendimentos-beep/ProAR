"use client";
import {useState} from "react";
import {campaignOperationalSummary,campaignReadiness,marketingContactDecision,marketingDecisionLabels,MARKETING_MIN_INTERVAL_DAYS,MARKETING_MAX_PER_30_DAYS,MARKETING_CHECK_MAX_AGE_MINUTES,type MarketingAttempt} from "@/lib/chatdesk-marketing-preflight";
import type {Campaign} from "@/lib/chatdesk-campaign-library";
import styles from "./workspace.module.css";
const scenarios=[
 {id:"ok",name:"Autorização válida, sem tentativas",consent:true,optOut:false,history:[]},
 {id:"stop",name:"Cliente recusou marketing",consent:true,optOut:true,history:[]},
 {id:"none",name:"Sem consentimento",consent:false,optOut:false,history:[]},
 {id:"repeat",name:"Campanha já tentada",consent:true,optOut:false,history:[{days:15,campaignId:"sim",status:"unknown"}]},
 {id:"recent",name:"Outra campanha há dois dias",consent:true,optOut:false,history:[{days:2,campaignId:"old",status:"accepted"}]},
 {id:"cap",name:"Três tentativas em 30 dias",consent:true,optOut:false,history:[{days:8,campaignId:"old1",status:"accepted"},{days:15,campaignId:"old2",status:"unknown"},{days:22,campaignId:"old3",status:"failed"}]}
] as const;
const readinessLabels={approval:"Aguardando aprovação editorial",check:"Conferência de público necessária",stale:"Conferência vencida",empty:"Nenhum contato elegível na conferência",provider_pending:"Conferência recente; provedor e histórico pendentes"};
export function CampaignOperations({campaigns,now}:{campaigns:Campaign[];now:number}){
 const [show,setShow]=useState(false),[complete,setComplete]=useState(true);
 const s=campaignOperationalSummary(campaigns,now);
 const simulationNow=Date.parse("2026-12-10T12:00:00Z");
 return <div className={styles.campaignLibrary}><h3>Indicadores operacionais de campanhas</h3><p>Dados da biblioteca carregada. Os totais de conferência não representam mensagens enviadas ou clientes únicos entre campanhas.</p>
 <div className={styles.campaignMetrics}>{[["Rascunhos",s.drafts],["Em revisão",s.review],["Aprovadas",s.approved],["Arquivadas",s.archived],["Programadas",s.scheduled],["Atrasadas",s.overdue],["Conferidas",s.checked],["Bloqueadas",s.blocked],["Conferências recentes",s.fresh],["Conferências vencidas",s.stale],["Conferências no histórico",s.historicalChecks],["Executadas automaticamente",s.automaticChecks],["Bloqueios no histórico",s.historicalBlocked]].map(([label,value])=><div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div>
 <p>Envios, entregas, leituras e conversões: indisponíveis (integração de marketing ainda não implementada).</p>
 {!!campaigns.filter(c=>c.status==="approved").length&&<details><summary>Pré-requisitos por campanha aprovada</summary>{campaigns.filter(c=>c.status==="approved").map(c=><p key={c.id}>{c.name} · {readinessLabels[campaignReadiness(c,now)]}</p>)}</details>}
 <button type="button" onClick={()=>setShow(x=>!x)}>{show?"Ocultar":"Abrir"} simulador de frequência</button>
 {show&&<><p>Exemplos fictícios: intervalo mínimo proposto de {MARKETING_MIN_INTERVAL_DAYS} dias, até {MARKETING_MAX_PER_30_DAYS} tentativas em 30 dias por cliente e conferência com validade de {MARKETING_CHECK_MAX_AGE_MINUTES} minutos. Nenhum dado ou envio real é processado.</p><label><input type="checkbox" checked={complete} onChange={e=>setComplete(e.target.checked)}/> Simular histórico completo de marketing</label>
 {scenarios.map(c=>{const history:MarketingAttempt[]=c.history.map(h=>({companyId:"fixture",contactKey:c.id,campaignId:h.campaignId,at:new Date(simulationNow-h.days*86400000).toISOString(),status:h.status}));const result=marketingContactDecision("fixture","sim",{companyId:"fixture",contactKey:c.id,consent:c.consent,optOut:c.optOut},history,complete,simulationNow);return <article className={styles.campaignRecord} key={c.id}><b>{c.name}</b><small>{marketingDecisionLabels[result]}</small></article>;})}</>}
 </div>;
}
