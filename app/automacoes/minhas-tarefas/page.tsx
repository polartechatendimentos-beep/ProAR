"use client";
import {ProarModuleTitle} from "@/components/ProarModuleTitle";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {ArrowLeft,ClipboardList,RefreshCw} from "lucide-react";
import styles from "../automation.module.css";
type Task={id:string;title:string;detail:string;status:string;createdAt:string;dueAt?:string;escalatedAt?:string};
export default function MyTasksPage(){
 const [tasks,setTasks]=useState<Task[]>([]),[canApprove,setCanApprove]=useState(false),[loaded,setLoaded]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{const res=await fetch("/api/automation/my-tasks",{cache:"no-store"});const body=await res.json();if(!res.ok)throw Error(body.error||"Falha ao carregar.");setTasks(body.runs);setCanApprove(body.canApprove);setLoaded(true);},[]);
 useEffect(()=>{void load().catch(e=>setError(e.message));},[load]);
 async function decide(id:string,decision:string){setBusy(true);setError("");try{const res=await fetch("/api/automation/my-tasks",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,decision})});const b=await res.json();if(!res.ok)throw Error(b.error);await load();}catch(e){setError(e instanceof Error?e.message:"Falha ao atualizar.");}finally{setBusy(false);}}
 return <main className={styles.shell}><Link className={styles.back} href="/"><ArrowLeft size={17}/> Voltar ao ProAR</Link><header className={styles.hero}><div><small>AUTOMAÇÃO 360</small><ProarModuleTitle icon={ClipboardList} moduleName="Atividades">Minhas tarefas</ProarModuleTitle><p>Etapas atribuídas ao seu login.</p></div><button disabled={busy} onClick={()=>void load().catch(e=>setError(e.message))}><RefreshCw size={16}/> Atualizar</button></header>{error&&<p className={styles.error} role="alert">{error}</p>}<section className={styles.panel}><h2>Fila pessoal</h2>{!loaded&&!error&&<p>Carregando...</p>}{loaded&&!tasks.length&&<p>Nenhuma tarefa pendente atribuída.</p>}{tasks.map(t=><article key={t.id} className={styles.run}><div><b>{t.title}</b><p>{t.detail}</p><small>{t.status==="awaiting_approval"?"Aguardando aprovação":"Tarefa pendente"}{t.dueAt?" • Prazo "+new Date(t.dueAt).toLocaleString("pt-BR"):""}{t.escalatedAt?" • Escalonada":""}</small></div><div className={styles.actions}>{t.status==="pending_task"?<button disabled={busy} onClick={()=>void decide(t.id,"complete")}>Concluir</button>:canApprove?<><button disabled={busy} onClick={()=>void decide(t.id,"approve")}>Aprovar</button><button disabled={busy} onClick={()=>void decide(t.id,"reject")}>Rejeitar</button></>:null}</div></article>)}</section></main>;
}
