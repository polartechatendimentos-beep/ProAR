"use client";
import {useCallback,useEffect,useState} from "react";
import {Activity,RefreshCw,AlertTriangle,CheckCircle2} from "lucide-react";
import Link from "next/link";
import styles from "./automation.module.css";
type Signal={code:string;severity:string;total:string};
type Health={status:string;lastStartedAt:string;lastFinishedAt?:string;lastSuccessAt?:string;failureStage?:string;completedCycles:string;failedCycles:string;stale:boolean};
type Readiness={merchantConfigured:boolean;certificateAdapterConfigured:boolean;dfeConfigured:boolean;nfseConfigured:boolean;cronCredential:boolean;workerConfigured:boolean;documentAiEnabled:boolean;operationalAiCredential:boolean;privateStorageDeclared:boolean;outboundConfigured:boolean};
type Data={readiness?:Readiness;health:Health|null;signals:Signal[];workerConfigured:boolean;observedAt:string};
const labels:Record<string,string>={overdue_tasks:"Tarefas com SLA vencido",delayed_processes:"Processos prontos há mais de 15 minutos",rpa_failed:"Falhas RPA nas últimas 24 horas",rpa_expired_lease:"Execuções RPA com reserva expirada",rpa_waiting_worker:"Tarefas RPA liberadas há mais de 15 minutos",rpa_recent_workers:"Workers com contato nos últimos 5 minutos",outbound_uncertain:"Envios incertos ou sem confirmação",outbound_failed:"Falhas de envio nas últimas 24 horas",active_flows:"Fluxos ativos"};
const destinations:Record<string,string>={rpa_failed:"/automacoes/rpa",rpa_expired_lease:"/automacoes/rpa",rpa_waiting_worker:"/automacoes/rpa",outbound_uncertain:"/automacoes/gestao",outbound_failed:"/automacoes/gestao"};
const readinessLabels:Record<keyof Readiness,string>={merchantConfigured:"Mercado Pago — consulta de recebimentos",certificateAdapterConfigured:"Provedor autorizado de certidões",dfeConfigured:"Distribuição DF-e — adaptador fiscal",nfseConfigured:"NFS-e nacional — adaptador de emissão",cronCredential:"Credencial do processamento agendado",workerConfigured:"Credencial do worker RPA",documentAiEnabled:"IA documental habilitada com credencial",operationalAiCredential:"Credencial da IA operacional",privateStorageDeclared:"Configuração declarada do armazenamento privado",outboundConfigured:"Destino HTTPS e assinatura de saída"};
const stages:Record<string,string>={scan:"Consulta de eventos",escalate:"Escalonamento",report:"Relatório diário",schedule:"Agenda RPA"};
const date=(v?:string)=>v?new Date(v).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Sem registro";
export default function AutomationHealth(){
 const [data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const load=useCallback(async()=>{setBusy(true);setError("");try{const r=await fetch("/api/automation/health",{cache:"no-store"});const b=await r.json();if(!r.ok)throw Error(b.error||"Monitoramento indisponível.");setData(b);}catch(e){setError(e instanceof Error?e.message:"Falha ao consultar.");}finally{setBusy(false);}},[]);
 useEffect(()=>{void load();},[load]);
 const warnings=data?.signals.filter(s=>s.severity==="warning"&&Number(s.total)>0)??[];
 const h=data?.health;
 const state=!h?"Aguardando primeiro registro":h.stale?"Sem ciclo recente":h.status==="failed"?"Falha no último ciclo":h.status==="running"?"Ciclo iniciado":"Último ciclo concluído";
 return <section className={styles.panel}><div className={styles.history}><h2><Activity size={17} aria-hidden="true"/> Monitoramento preventivo</h2><button type="button" disabled={busy} onClick={()=>void load()}><RefreshCw size={15}/> Atualizar</button></div>
 <p>Diagnóstico de leitura. Não reenvia mensagens, não reinicia robôs e não conclui tarefas automaticamente.</p>
 {error&&<p className={styles.error} role="alert">{error}{data?" — Os dados abaixo são da última consulta bem-sucedida.":""}</p>}
 {!data&&!error&&<p>Consultando indicadores...</p>}
 {data&&<><div className={styles.metrics}><article><strong>{state}</strong><span>Processamento a cada 5 minutos</span></article><article><strong>{warnings.length}</strong><span>Tipos de pendências identificados</span></article><article><strong>{h?.completedCycles??"0"}</strong><span>Ciclos registrados</span></article><article><strong>{h?.failedCycles??"0"}</strong><span>Ciclos com falha</span></article></div>
 <p>Último início: {date(h?.lastStartedAt)} • Último sucesso: {date(h?.lastSuccessAt)}{h?.failureStage?" • Etapa com falha: "+(stages[h.failureStage]??"Não identificada"):""}</p>
 <p>Worker: {data.workerConfigured?"Credencial configurada":"Não configurado"} • Presença recente não garante execução do navegador.</p>
 {warnings.length===0&&<p><CheckCircle2 size={15} aria-hidden="true"/> Nenhum alerta nas fontes consultadas. Isso não confirma a disponibilidade de integrações externas.</p>}
 {data.signals.map(s=><article className={styles.run} key={s.code}><div><b>{s.severity==="warning"&&Number(s.total)>0&&<AlertTriangle size={15} aria-hidden="true"/>} {labels[s.code]??s.code}</b>{s.code==="outbound_uncertain"&&Number(s.total)>0&&<p>Confirme o recebimento no destino antes de tentar novo envio.</p>}</div><div className={styles.actions}><strong>{s.total}</strong>{destinations[s.code]&&Number(s.total)>0&&<Link href={destinations[s.code]}>Conferir</Link>}</div></article>)}
 {data.readiness&&<details><summary>Preparação das integrações</summary><p>Indicadores de configuração, não testes de conectividade. Nenhuma chave, destino ou valor secreto é exibido.</p>{Object.entries(readinessLabels).map(([k,label])=><article key={k} className={styles.run}><div><b>{label}</b></div><strong>{data.readiness?.[k as keyof Readiness]?"Declarada":"Pendente"}</strong></article>)}<p>A API de extrato Sicredi/Open Finance ainda depende da contratação e autorização da instituição. A importação CSV/OFX pode ser utilizada sem conexão bancária. As configurações declaradas dos demais conectores não comprovam disponibilidade ou autorização.</p><p><a href="https://developer.sicredi.com.br/pt" target="_blank" rel="noopener noreferrer">Portal do Desenvolvedor Sicredi</a> • <Link href="/automacoes/gestao">Financeiro e fiscal</Link> • <Link href="/automacoes/certidoes">Certidões</Link></p><Link href="/automacoes/rpa">Conferir worker e fila RPA</Link></details>}<small>Consulta registrada em {date(data.observedAt)}. Sinalização atualizada ao abrir o painel ou clicar em Atualizar.</small></>}</section>;
}
