"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {HeartHandshake,RefreshCw} from "lucide-react";
import Link from "next/link";
import {ProarModuleTitle} from "@/components/ProarModuleTitle";
import styles from "../automation.module.css";
import LifecycleReminders from "./LifecycleReminders";
import RelationshipInsights from "./RelationshipInsights";
import CommercialReviewPanel from "./CommercialReviewPanel";
import ServiceOrderNpsPanel from "@/components/ServiceOrderNpsPanel";
import FollowupEditor,{type FollowupRow} from "./FollowupEditor";
type Row=FollowupRow&{kind:"feedback"|"billing";sourceId:string;customerId:string|null;eligible:boolean;reason:string;dueDate:string|null;balance:number|null;score:number|null};
type Summary={kind:string;reason:string;total:number;average:number|null};
type Data={rows:Row[];summary:Summary[];checkedAt:string;limit:number};
const reasons:Record<string,string>={review:"Revisão disponível",unlinked:"Cliente sem vínculo único",duplicate:"Registro duplicado",changed_customer:"Cliente alterado após registro",recorded:"Resposta registrada",direction:"Tipo financeiro não confirmado",status:"Situação financeira exige revisão"};
const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export default function LifecyclePage(){
 const [data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[selected,setSelected]=useState<Row|null>(null),[score,setScore]=useState(""),[channel,setChannel]=useState(""),[confirmed,setConfirmed]=useState(false),[draft,setDraft]=useState("");
 const [followup,setFollowup]=useState<Row|null>(null);
 const [reminderRefresh,setReminderRefresh]=useState(0);
 const request=useRef("");
 const load=useCallback(async()=>{setBusy(true);setError("");try{const r=await fetch("/api/automation/lifecycle",{cache:"no-store"});const b=await r.json();if(!r.ok)throw Error(b.error);setData(b);setReminderRefresh(n=>n+1);}catch(e){setError(e instanceof Error?e.message:"Consulta indisponível.");setData(null);}finally{setBusy(false);}},[]);
 useEffect(()=>{void load();},[load]);
 function choose(row:Row){setFollowup(null);setSelected(row);setScore("");setChannel("");setConfirmed(false);setDraft("");setNotice("");setError("");request.current=crypto.randomUUID();}
 async function submit(){
  if(!selected?.customerId||!confirmed||busy)return;setBusy(true);setError("");setDraft("");
  const payload=selected.kind==="feedback"?{orderId:selected.sourceId,customerId:selected.customerId,requestId:request.current,score:Number(score),channel,confirmed}:{operation:"billing_draft",sourceId:selected.sourceId,customerId:selected.customerId,confirmed};
  try{const r=await fetch("/api/automation/lifecycle",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});const b=await r.json();if(!r.ok)throw Error(b.error);if(selected.kind==="feedback"){setSelected(null);setNotice("Resposta declarada registrada.");await load();}else{setDraft(b.draft);setNotice("Prévia atualizada. Nenhuma mensagem enviada.");}}
  catch(e){setError(e instanceof Error?e.message:"Operação indisponível.");}finally{setBusy(false);}
 }
 const sum=(kind:string,reason?:string)=>data?.summary.filter(s=>s.kind===kind&&(!reason||s.reason===reason)).reduce((n,s)=>n+s.total,0)??0;
 const recorded=data?.summary.find(s=>s.kind==="feedback"&&s.reason==="recorded");
 return <main className={styles.shell}><Link href="/automacoes" className={styles.back}>Voltar à Automação 360</Link><header className={styles.hero}><div><small>AUTOMAÇÃO 360 • RELACIONAMENTO</small><ProarModuleTitle icon={HeartHandshake} moduleName="Atendimento">Pós-venda e cobranças</ProarModuleTitle><p>Pesquisa registrada pelo responsável e preparação de retorno financeiro, sem contato automático.</p></div><button disabled={busy} onClick={()=>{setSelected(null);setFollowup(null);setDraft("");void load();}}><RefreshCw size={16}/> Atualizar</button></header>
 {error&&<p className={styles.error} role="alert">{error}</p>}{notice&&<p className={styles.notice} role="status">{notice}</p>}
 <ServiceOrderNpsPanel/>
 <LifecycleReminders refreshKey={reminderRefresh}/>
 <RelationshipInsights refreshKey={reminderRefresh}/>
 <CommercialReviewPanel refreshKey={reminderRefresh}/>
 {data&&<><div className={styles.metrics}>{[["OS concluídas",sum("feedback")],["Respostas registradas",recorded?.total??0],["Nota média (1–5)",recorded?.average==null?"—":recorded.average.toFixed(1)],["Títulos vencidos consultados",sum("billing")],["Títulos para revisão",sum("billing","review")]].map(([label,value])=><article key={label}><strong>{value}</strong><span>{label}</span></article>)}</div>
 {(["feedback","billing"] as const).map(kind=><section className={styles.panel} key={kind}><h2>{kind==="feedback"?"Pesquisa de satisfação":"Cobrança assistida"}</h2><p>{kind==="feedback"?"Registre apenas uma resposta efetivamente recebida, com cliente vinculado e OS ainda concluída. Não é uma pesquisa disparada pelo sistema.":"Confira titularidade, saldo, comprovantes, acordos, contestação e autorização de contato no Financeiro antes de preparar uma prévia. Não emite cobrança ou baixa."}</p>{!data.rows.some(r=>r.kind===kind)&&<p>Nenhum registro nesta consulta.</p>}{data.rows.filter(r=>r.kind===kind).map(r=><article key={r.kind+":"+r.sourceId} className={styles.run}><div><b>{r.sourceId}</b><p>{reasons[r.reason]??"Revisão necessária"}{r.score!=null?" • Nota "+r.score:""}</p>{r.dueDate&&<small>Vencimento: {r.dueDate.split("-").reverse().join("/")} • {r.balance==null?"Saldo não disponível":money(r.balance)}</small>}</div><button disabled={busy||!r.eligible||!r.customerId||(r.kind==="billing"&&r.contactPaused)} onClick={()=>choose(r)}>{kind==="feedback"?"Registrar resposta":"Preparar retorno"}</button><button disabled={busy||!r.eligible||!r.customerId} onClick={()=>{setSelected(null);setDraft("");setFollowup(r);}}>Acompanhamento</button>{r.followupDecision&&<small>{r.contactPaused?"Revisão de contato suspensa":"Revisão interna disponível"}{r.reviewOn?" • Revisão: "+r.reviewOn:""}</small>}</article>)}</section>)}
 <small>Até {data.limit} registros exibidos; indicadores consolidados da base atual. Consulta em {new Date(data.checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}.</small></>}
 {selected&&<section className={styles.panel}><h2>{selected.kind==="feedback"?"Registrar satisfação":"Conferir título"} · {selected.sourceId}</h2>{selected.kind==="feedback"&&<><label>Nota<select value={score} disabled={busy} onChange={e=>{setScore(e.target.value);setConfirmed(false);request.current=crypto.randomUUID();}}><option value="">Selecione</option>{[1,2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label><label>Canal da resposta<select value={channel} disabled={busy} onChange={e=>{setChannel(e.target.value);setConfirmed(false);request.current=crypto.randomUUID();}}><option value="">Selecione</option><option value="whatsapp">WhatsApp</option><option value="phone">Telefone</option><option value="email">E-mail</option><option value="in_person">Presencial</option></select></label></>}
 <label className={styles.check}><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>{selected.kind==="feedback"?"Confirmo que o cliente vinculado informou esta nota; não estou estimando uma avaliação.":"Confirmei cliente, saldo, ausência de baixa, acordo ou contestação e autorização do canal de contato."}</label><div className={styles.actions}><button className={styles.primary} disabled={busy||!confirmed||(selected.kind==="feedback"&&(!score||!channel))} onClick={()=>void submit()}>{selected.kind==="feedback"?"Registrar resposta":"Gerar prévia atualizada"}</button><button disabled={busy} onClick={()=>{setSelected(null);setDraft("");}}>Fechar</button></div>{draft&&<label>Prévia para revisão (não enviada)<textarea readOnly value={draft}/></label>}</section>}
 {followup&&<FollowupEditor key={followup.kind+":"+followup.sourceId+":"+followup.followupRevision} row={followup} onClose={()=>setFollowup(null)} onSaved={()=>{setFollowup(null);setNotice("Decisão registrada.");void load();}}/>}
 <p className={styles.foot}>Piloto administrativo. Não envia WhatsApp, e-mail ou cobrança, não registra pagamento e não inventa consentimento.</p></main>;
}
