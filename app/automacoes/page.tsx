"use client";
import {useCallback,useEffect,useState} from "react";
import {Workflow,ArrowLeft,Zap,GitBranch,ClipboardList,RefreshCw,ShieldCheck,Plus} from "lucide-react";
import Link from "next/link";
import AdvancedEditor from "./AdvancedEditor";
import styles from "./automation.module.css";
import type {Definition,Trigger,Condition,Action} from "@/lib/automation-production";

type Flow=Definition&{id:string};
type Run={id:string;flowId:string;mode:string;status:string;title:string;detail:string;sourceId?:string;createdAt:string;dueAt?:string;overdue?:boolean;responsible?:string;stepNo?:number};
type Process={id:string;flowId:string;sourceId?:string;branch:string;stepNo:number;stepCount:number;nextAt?:string;finishedAt?:string;outcome?:string};
type Audit={id:string;entity:string;actor:string;status?:string;createdAt:string};
const labels:Record<Trigger,string>={manual:"Manual","os.criada":"Nova ordem de serviço","orcamento.criado":"Novo orçamento","venda.criada":"Nova venda","compra.criada":"Nova compra","financeiro.criado":"Novo lançamento financeiro","pmoc.criado":"Novo plano PMOC","licitacao.importada":"Nova oportunidade importada","cliente.criado":"Novo cliente","estoque.criado":"Novo registro de estoque","produto.criado":"Novo produto","fornecedor.criado":"Novo fornecedor","equipamento.criado":"Novo equipamento"};
const statusLabels:Record<string,string>={ignored:"Condição não atendida",simulated:"Simulação aprovada",pending_task:"Tarefa pendente",awaiting_approval:"Aguardando aprovação",completed:"Concluído",rejected:"Rejeitado"};
const blank=():Definition=>({name:"",trigger:"manual",condition:{field:"always",equals:""},action:{kind:"task",title:"",detail:""},enabled:false});
const templates:Definition[]=[
  {...blank(),name:"Ordem de serviço: conferir agendamento",trigger:"os.criada",action:{kind:"task",title:"Conferir nova OS",detail:"Revisar técnico, horário e endereço."}},
  {...blank(),name:"Orçamento: acompanhamento",trigger:"orcamento.criado",action:{kind:"task",title:"Acompanhar orçamento",detail:"Conferir proposta e programar retorno."}},
  {...blank(),name:"Compra: aprovação",trigger:"compra.criada",action:{kind:"approval",title:"Revisar compra",detail:"Conferir necessidade, preço e fornecedor."}},
  {...blank(),name:"PMOC: planejar manutenção",trigger:"pmoc.criado",action:{kind:"task",title:"Conferir plano PMOC",detail:"Validar periodicidade e cronograma."}},
  {...blank(),name:"Licitação: analisar oportunidade",trigger:"licitacao.importada",action:{kind:"task",title:"Analisar oportunidade",detail:"Conferir edital, prazo e habilitação."}}
];
export default function AutomationPage(){
  const [flows,setFlows]=useState<Flow[]>([]),[runs,setRuns]=useState<Run[]>([]),[draft,setDraft]=useState<Definition>(blank);
  const [processes,setProcesses]=useState<Process[]>([]),[audit,setAudit]=useState<Audit[]>([]),[summary,setSummary]=useState({tasks:0,approvals:0,overdue:0,completed:0});
  const [editing,setEditing]=useState<string|null>(null),[status,setStatus]=useState("Pendente"),[category,setCategory]=useState("");
  const [busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const load=useCallback(async()=>{const res=await fetch("/api/automation",{cache:"no-store"});const data=await res.json();if(!res.ok)throw Error(data.error||"Falha ao carregar.");setFlows(data.flows);setRuns(data.runs);setProcesses(data.processes??[]);setAudit(data.audit??[]);setSummary(data.summary??{tasks:0,approvals:0,overdue:0,completed:0});setLoaded(true);},[]);
  useEffect(()=>{void load().catch(e=>setError(e.message));},[load]);
  async function mutate(body:Record<string,unknown>,message:string){
    setBusy(true);setError("");setNotice("");
    try{const res=await fetch("/api/automation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await res.json();if(!res.ok)throw Error(data.error||"Falha na operação.");if(data.flow){setEditing(data.flow.id);setDraft(data.flow);}setNotice(message);await load();}
    catch(e){setError(e instanceof Error?e.message:"Falha na operação.");}finally{setBusy(false);}
  }
  function reset(t=blank()){setEditing(null);setDraft(t);setNotice("");}
  const saved=flows.find(f=>f.id===editing);
  return <main className={styles.shell}>
    <Link className={styles.back} href="/"><ArrowLeft size={17}/> Voltar ao ProAR</Link>
    <header className={styles.hero}><div><small>CENTRAL DE GESTÃO • POLARTECH</small><h1><Workflow size={26}/> Automação Inteligente</h1><p>Fluxos internos, tarefas e aprovações com dados reais do ERP.</p></div><button disabled={!loaded||busy} onClick={()=>reset()}><Plus size={17}/> Novo fluxo</button></header>
    {error&&<p role="alert" className={styles.error}>{error}</p>}{notice&&<p role="status" className={styles.notice}>{notice}</p>}
    {!loaded?<section className={styles.panel}><p>{error?"Entre com a conta administrativa da PolarTech para acessar a central.":"Carregando central..."}</p><button onClick={()=>void load().catch(e=>setError(e.message))}>Tentar novamente</button></section>:<>
      <div className={styles.metrics}>{[[flows.length,"Fluxos"],[flows.filter(f=>f.enabled).length,"Ativos"],[summary.approvals,"Aprovações pendentes"],[summary.tasks,"Tarefas pendentes"]].map(([n,t])=><article key={t}><strong>{n}</strong><span>{t}</span></article>)}</div>
      <div className={styles.grid}>
        <aside className={styles.panel}><h2>Meus fluxos</h2>{!flows.length&&<p>Nenhum fluxo cadastrado.</p>}{flows.map(f=><button className={styles.flow} aria-pressed={editing===f.id} key={f.id} onClick={()=>{setEditing(f.id);setDraft(f);}}><b>{f.name}</b><small>{f.enabled?"Ativo":"Desativado"}</small></button>)}<h2>Modelos prontos</h2>{templates.map(t=><button className={styles.flow} key={t.name} onClick={()=>reset(t)}>{t.name}</button>)}</aside>
        <section className={styles.panel}><h2>{editing?"Editar fluxo":"Criar fluxo"}</h2>
          <label>Nome<input value={draft.name} maxLength={120} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
          <div className={styles.step} data-tone="blue"><h3><Zap size={18}/> 1. Gatilho</h3><label>Quando iniciar<select disabled={editing!==null} value={draft.trigger} onChange={e=>setDraft({...draft,trigger:e.target.value as Trigger})}>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
          <label className={styles.check}><input type="checkbox" checked={!!draft.advanced} onChange={e=>{if(e.target.checked){setDraft({...draft,advanced:{join:"all",rules:draft.condition.field==="always"?[]:[{field:draft.condition.field,operator:"eq",equals:draft.condition.equals}],onTrue:[{...draft.action,responsible:"",delayMinutes:0,slaMinutes:1440}],onFalse:[]}});}else{const {advanced,...base}=draft;setDraft({...base,action:advanced?.onTrue[0]?{kind:advanced.onTrue[0].kind,title:advanced.onTrue[0].title,detail:advanced.onTrue[0].detail}:base.action});}}}/> Modo avançado (regras E/OU e etapas)</label>
          {draft.advanced?<AdvancedEditor value={draft.advanced} onChange={advanced=>setDraft({...draft,advanced,condition:{field:"always",equals:""},action:{kind:advanced.onTrue[0]?.kind??"task",title:advanced.onTrue[0]?.title??"",detail:advanced.onTrue[0]?.detail??""}})}/>:<>
          <div className={styles.step} data-tone="violet"><h3><GitBranch size={18}/> 2. Condição</h3><label>Campo<select value={draft.condition.field} onChange={e=>setDraft({...draft,condition:{field:e.target.value as Condition["field"],equals:""}})}><option value="always">Sempre</option><option value="status">Status igual a</option><option value="category">Categoria igual a</option></select></label>{draft.condition.field!=="always"&&<label>Valor<input value={draft.condition.equals} maxLength={120} onChange={e=>setDraft({...draft,condition:{...draft.condition,equals:e.target.value}})}/></label>}</div>
          <div className={styles.step} data-tone="green"><h3><ClipboardList size={18}/> 3. Ação</h3><label>Tipo<select value={draft.action.kind} onChange={e=>setDraft({...draft,action:{...draft.action,kind:e.target.value as Action["kind"]}})}><option value="task">Criar tarefa interna</option><option value="approval">Solicitar aprovação</option></select></label><label>Título<input value={draft.action.title} maxLength={160} onChange={e=>setDraft({...draft,action:{...draft.action,title:e.target.value}})}/></label><label>Instruções<textarea value={draft.action.detail} maxLength={1000} onChange={e=>setDraft({...draft,action:{...draft.action,detail:e.target.value}})}/></label></div>
          </>}
          <label className={styles.check}><input type="checkbox" checked={draft.enabled} onChange={e=>setDraft({...draft,enabled:e.target.checked})}/> Ativar após salvar (apenas novos registros)</label><button className={styles.primary} disabled={busy} onClick={()=>void mutate({operation:"save",id:editing,definition:draft},"Fluxo salvo.")}>Salvar fluxo</button>
          {saved&&<div className={styles.test}><h3><ShieldCheck size={18}/> Testar fluxo salvo</h3><label>Status de exemplo<input value={status} onChange={e=>setStatus(e.target.value)}/></label><label>Categoria de exemplo<input value={category} onChange={e=>setCategory(e.target.value)}/></label><div className={styles.actions}><button disabled={busy} onClick={()=>void mutate({operation:"test",id:editing,status,category,requestId:crypto.randomUUID()},"Simulação registrada.")}>Simular</button><button disabled={busy||!saved.enabled||saved.trigger!=="manual"} onClick={()=>void mutate({operation:"run",id:editing,status,category,requestId:crypto.randomUUID()},"Execução registrada.")}>Executar manualmente</button></div></div>}
        </section>
      </div>
      <section className={styles.panel}><div className={styles.history}><div><h2>Histórico e tarefas internas</h2><p>100 registros recentes. Novos registros são consultados a cada 5 minutos.</p></div><div className={styles.actions}><button disabled={busy} onClick={()=>void load().catch(e=>setError(e.message))}><RefreshCw size={15}/> Atualizar</button><button disabled={busy} onClick={()=>void mutate({operation:"process_queue"},"Consulta de novos registros concluída.")}>Processar agora</button></div></div>{!runs.length&&<p>Sem execuções.</p>}{runs.map(r=><article className={styles.run} key={r.id}><div><strong>{r.title}</strong><p>{r.detail}</p><small>{r.mode==="test"?"Simulação":"Real"} • {statusLabels[r.status]||r.status} • {new Date(r.createdAt).toLocaleString("pt-BR")}{r.sourceId?" • Registro "+r.sourceId:""}{r.stepNo?" • Etapa "+r.stepNo:""}{r.responsible?" • "+r.responsible:""}{r.dueAt?" • Prazo "+new Date(r.dueAt).toLocaleString("pt-BR"):""}{r.overdue?" • ATRASADO":""}</small></div><div className={styles.actions}>{r.mode==="live"&&r.status==="awaiting_approval"&&<><button disabled={busy} onClick={()=>void mutate({operation:"resolve",id:r.id,decision:"approve"},"Aprovação registrada.")}>Aprovar</button><button disabled={busy} onClick={()=>void mutate({operation:"resolve",id:r.id,decision:"reject"},"Rejeição registrada.")}>Rejeitar</button></>}{r.mode==="live"&&r.status==="pending_task"&&<button disabled={busy} onClick={()=>void mutate({operation:"resolve",id:r.id,decision:"complete"},"Tarefa concluída.")}>Concluir</button>}</div></article>)}</section>
      <section className={styles.panel}><h2>Indicadores e processos</h2><p>{summary.completed} etapas concluídas • {summary.overdue} etapas atrasadas</p>{processes.map(p=><article className={styles.run} key={p.id}><div><strong>{flows.find(f=>f.id===p.flowId)?.name??"Fluxo"} — etapa {p.stepNo}/{p.stepCount}</strong><p>Caminho {p.branch==="true"?"principal":"alternativo"} {p.sourceId?" • Registro "+p.sourceId:""}</p><small>{p.finishedAt?(p.outcome==="rejected"?"Rejeitado":"Concluído"):p.nextAt?"Próxima etapa "+new Date(p.nextAt).toLocaleString("pt-BR"):"Aguardando decisão ou conclusão"}</small></div></article>)}</section>
      <section className={styles.panel}><h2>Auditoria de automações</h2><p>Últimas 100 alterações.</p>{audit.map(a=><article className={styles.run} key={a.id}><div><b>{a.entity.endsWith("flows")?"Configuração do fluxo":"Execução"} {a.status??""}</b><p>{a.actor} • {new Date(a.createdAt).toLocaleString("pt-BR")}</p></div></article>)}</section>
      <p className={styles.foot}>Piloto administrativo da PolarTech. Não envia WhatsApp, e-mail, notas fiscais ou cobranças. Registros existentes antes da ativação não geram tarefas retroativas.</p>
    </>}
  </main>;
}
