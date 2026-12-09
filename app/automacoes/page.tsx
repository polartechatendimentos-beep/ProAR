"use client";
import {useCallback,useEffect,useState} from "react";
import {Workflow,ArrowLeft,Zap,GitBranch,ClipboardList,RefreshCw,ShieldCheck,Plus} from "lucide-react";
import Link from "next/link";
import styles from "./automation.module.css";
import {transitionTrigger,type Definition,type Trigger,type Condition,type Action} from "@/lib/automation-definition";

type Flow=Definition&{id:string};
type Run={id:string;flowId:string;mode:string;status:string;title:string;detail:string;sourceId?:string;createdAt:string};
const labels:Record<Trigger,string>={manual:"Manual","os.criada":"Nova ordem de serviço","orcamento.criado":"Novo orçamento","venda.criada":"Nova venda","compra.criada":"Nova compra","financeiro.criado":"Novo lançamento financeiro","pmoc.criado":"Novo plano PMOC","licitacao.importada":"Nova oportunidade importada","obra.criada":"Nova obra cadastrada","os.status_alterado":"OS: mudança de status observada","orcamento.status_alterado":"Orçamento: mudança de status observada"};
const statusLabels:Record<string,string>={ignored:"Condição não atendida",simulated:"Simulação aprovada",pending_task:"Tarefa pendente",awaiting_approval:"Aguardando aprovação",completed:"Concluído",rejected:"Rejeitado"};
const blank=():Definition=>({name:"",trigger:"manual",condition:{field:"always",equals:""},action:{kind:"task",title:"",detail:""},enabled:false});
const templates:Definition[]=[
  {...blank(),name:"Obra: revisar planejamento",trigger:"obra.criada",action:{kind:"task",title:"Conferir nova obra",detail:"Revisar cronograma, equipe, materiais e unidades."}},
  {...blank(),name:"OS: revisar alteração de status",trigger:"os.status_alterado",action:{kind:"task",title:"Conferir novo status da OS",detail:"Verificar próxima ação e registros de execução."}},
  {...blank(),name:"Orçamento: revisar alteração de status",trigger:"orcamento.status_alterado",action:{kind:"approval",title:"Revisar alteração do orçamento",detail:"Conferir situação e necessidade de acompanhamento."}},
  {...blank(),name:"Ordem de serviço: conferir agendamento",trigger:"os.criada",action:{kind:"task",title:"Conferir nova OS",detail:"Revisar técnico, horário e endereço."}},
  {...blank(),name:"Orçamento: acompanhamento",trigger:"orcamento.criado",action:{kind:"task",title:"Acompanhar orçamento",detail:"Conferir proposta e programar retorno."}},
  {...blank(),name:"Compra: aprovação",trigger:"compra.criada",action:{kind:"approval",title:"Revisar compra",detail:"Conferir necessidade, preço e fornecedor."}},
  {...blank(),name:"PMOC: planejar manutenção",trigger:"pmoc.criado",action:{kind:"task",title:"Conferir plano PMOC",detail:"Validar periodicidade e cronograma."}},
  {...blank(),name:"Licitação: analisar oportunidade",trigger:"licitacao.importada",action:{kind:"task",title:"Analisar oportunidade",detail:"Conferir edital, prazo e habilitação."}}
];
export default function AutomationPage(){
  const [flows,setFlows]=useState<Flow[]>([]),[runs,setRuns]=useState<Run[]>([]),[draft,setDraft]=useState<Definition>(blank);
  const [editing,setEditing]=useState<string|null>(null),[status,setStatus]=useState("Pendente"),[category,setCategory]=useState("");
  const [previousStatus,setPreviousStatus]=useState(""),[prompt,setPrompt]=useState("");
  const [busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const load=useCallback(async()=>{const res=await fetch("/api/automation",{cache:"no-store"});const data=await res.json();if(!res.ok)throw Error(data.error||"Falha ao carregar.");setFlows(data.flows);setRuns(data.runs);setLoaded(true);},[]);
  useEffect(()=>{void load().catch(e=>setError(e.message));},[load]);
  async function mutate(body:Record<string,unknown>,message:string){
    setBusy(true);setError("");setNotice("");
    try{const res=await fetch("/api/automation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await res.json();if(!res.ok)throw Error(data.error||"Falha na operação.");if(data.flow){setEditing(data.flow.id);setDraft(data.flow);}setNotice(message);await load();}
    catch(e){setError(e instanceof Error?e.message:"Falha na operação.");}finally{setBusy(false);}
  }
  async function suggest(){
    setBusy(true);setError("");setNotice("");
    try{const res=await fetch("/api/automation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation:"suggest",prompt})});const data=await res.json();if(!res.ok)throw Error(data.error||"Sugestão indisponível.");reset({...data.draft,enabled:false});setNotice("Rascunho sugerido. Revise gatilho, condições e ação antes de salvar.");}catch(e){setError(e instanceof Error?e.message:"Sugestão indisponível.");}finally{setBusy(false);}
  }
  function reset(t=blank()){setEditing(null);setDraft(t);setNotice("");}
  const saved=flows.find(f=>f.id===editing);
  const conditions=draft.conditions??[draft.condition];
  const setConditions=(list:Condition[])=>setDraft(d=>({...d,condition:list[0],conditions:list,match:d.match??"all"}));
  return <main className={styles.shell}>
    <Link className={styles.back} href="/"><ArrowLeft size={17}/> Voltar ao ProAR</Link>
    <header className={styles.hero}><div><small>CENTRAL DE GESTÃO • POLARTECH</small><h1><Workflow size={26}/> Automação Inteligente</h1><p>Fluxos internos, tarefas e aprovações com dados reais do ERP.</p></div><button disabled={!loaded||busy} onClick={()=>reset()}><Plus size={17}/> Novo fluxo</button></header>
    {error&&<p role="alert" className={styles.error}>{error}</p>}{notice&&<p role="status" className={styles.notice}>{notice}</p>}
    {!loaded?<section className={styles.panel}><p>{error?"Entre com a conta administrativa da PolarTech para acessar a central.":"Carregando central..."}</p><button onClick={()=>void load().catch(e=>setError(e.message))}>Tentar novamente</button></section>:<>
      <div className={styles.metrics}>{[[flows.length,"Fluxos"],[flows.filter(f=>f.enabled).length,"Ativos"],[runs.filter(r=>r.status==="awaiting_approval").length,"Aprovações recentes"],[runs.filter(r=>r.status==="pending_task").length,"Tarefas recentes"]].map(([n,t])=><article key={t}><strong>{n}</strong><span>{t}</span></article>)}</div>
      <div className={styles.grid}>
        <aside className={styles.panel}><h2>Meus fluxos</h2>{!flows.length&&<p>Nenhum fluxo cadastrado.</p>}{flows.map(f=><button className={styles.flow} aria-pressed={editing===f.id} key={f.id} onClick={()=>{setEditing(f.id);setDraft(f);}}><b>{f.name}</b><small>{f.enabled?"Ativo":"Desativado"}</small></button>)}<h2>Modelos prontos</h2>{templates.map(t=><button className={styles.flow} key={t.name} onClick={()=>reset(t)}>{t.name}</button>)}</aside>
        <section className={styles.panel}><h2>{editing?"Editar fluxo":"Criar fluxo"}</h2>
          <details><summary>Assistente de IA — sugerir fluxo</summary><p>Descreva uma rotina sem dados pessoais. A IA preenche somente um rascunho pausado; não salva nem ativa nada.</p><label>Descrição<textarea value={prompt} maxLength={1000} onChange={e=>setPrompt(e.target.value)}/></label><button type="button" disabled={busy||prompt.trim().length<10} onClick={()=>void suggest()}>Sugerir fluxo com IA</button></details>
          <label>Nome<input value={draft.name} maxLength={120} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
          <div className={styles.step} data-tone="blue"><h3><Zap size={18}/> 1. Gatilho</h3><label>Quando iniciar<select disabled={editing!==null} value={draft.trigger} onChange={e=>{const trigger=e.target.value as Trigger;const list=conditions.map(c=>c.field==="previousStatus"&&!transitionTrigger(trigger)?{field:"status" as const,equals:c.equals}:c);setDraft({...draft,trigger,condition:list[0],conditions:list,match:draft.match??"all"});}}>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
          <div className={styles.step} data-tone="violet"><h3><GitBranch size={18}/> 2. Condições</h3>
            <label>Combinação<select value={draft.match??"all"} onChange={e=>setDraft({...draft,conditions,condition:conditions[0],match:e.target.value as "all"|"any"})}><option value="all">Todas (E)</option><option value="any">Qualquer (OU)</option></select></label>
            {conditions.map((c,i)=><div key={i}><label>Campo {i+1}<select value={c.field} onChange={e=>setConditions(conditions.map((item,j)=>j===i?{field:e.target.value as Condition["field"],equals:""}:item))}>{conditions.length===1&&<option value="always">Sempre</option>}<option value="status">Status igual a</option><option value="category">Categoria igual a</option>{transitionTrigger(draft.trigger)&&<option value="previousStatus">Status anterior igual a</option>}</select></label>{c.field!=="always"&&<label>Valor<input value={c.equals} maxLength={120} onChange={e=>setConditions(conditions.map((item,j)=>j===i?{...item,equals:e.target.value}:item))}/></label>}{conditions.length>1&&<button type="button" onClick={()=>setConditions(conditions.filter((_,j)=>j!==i))}>Remover condição {i+1}</button>}</div>)}
            <button type="button" disabled={conditions.length>=5||conditions.some(c=>c.field==="always")} onClick={()=>setConditions([...conditions,{field:"status",equals:""}])}>Adicionar condição</button>
            {transitionTrigger(draft.trigger)&&<p>Compara os status observados em consultas sucessivas. Alterações intermediárias entre consultas podem não aparecer.</p>}
          </div>
          <div className={styles.step} data-tone="green"><h3><ClipboardList size={18}/> 3. Ação</h3><label>Tipo<select value={draft.action.kind} onChange={e=>setDraft({...draft,action:{...draft.action,kind:e.target.value as Action["kind"]}})}><option value="task">Criar tarefa interna</option><option value="approval">Solicitar aprovação</option></select></label><label>Título<input value={draft.action.title} maxLength={160} onChange={e=>setDraft({...draft,action:{...draft.action,title:e.target.value}})}/></label><label>Instruções<textarea value={draft.action.detail} maxLength={1000} onChange={e=>setDraft({...draft,action:{...draft.action,detail:e.target.value}})}/></label></div>
          <label className={styles.check}><input type="checkbox" checked={draft.enabled} onChange={e=>setDraft({...draft,enabled:e.target.checked})}/> Ativar após salvar (somente eventos futuros observados)</label><button className={styles.primary} disabled={busy} onClick={()=>void mutate({operation:"save",id:editing,definition:draft},"Fluxo salvo.")}>Salvar fluxo</button>
          {saved&&<div className={styles.test}><h3><ShieldCheck size={18}/> Testar fluxo salvo</h3><label>Status de exemplo<input value={status} onChange={e=>setStatus(e.target.value)}/></label><label>Categoria de exemplo<input value={category} onChange={e=>setCategory(e.target.value)}/></label>{transitionTrigger(saved.trigger)&&<label>Status anterior de exemplo<input value={previousStatus} onChange={e=>setPreviousStatus(e.target.value)}/></label>}<div className={styles.actions}><button disabled={busy} onClick={()=>void mutate({operation:"test",id:editing,status,category,previousStatus,requestId:crypto.randomUUID()},"Simulação registrada.")}>Simular</button><button disabled={busy||!saved.enabled||saved.trigger!=="manual"} onClick={()=>void mutate({operation:"run",id:editing,status,category,previousStatus,requestId:crypto.randomUUID()},"Execução registrada.")}>Executar manualmente</button></div></div>}
        </section>
      </div>
      <section className={styles.panel}><div className={styles.history}><div><h2>Histórico e tarefas internas</h2><p>100 registros recentes. Novos registros são consultados a cada 5 minutos.</p></div><div className={styles.actions}><button disabled={busy} onClick={()=>void load().catch(e=>setError(e.message))}><RefreshCw size={15}/> Atualizar</button><button disabled={busy} onClick={()=>void mutate({operation:"process_queue"},"Consulta de novos registros concluída.")}>Processar agora</button></div></div>{!runs.length&&<p>Sem execuções.</p>}{runs.map(r=><article className={styles.run} key={r.id}><div><strong>{r.title}</strong><p>{r.detail}</p><small>{r.mode==="test"?"Simulação":"Real"} • {statusLabels[r.status]||r.status} • {new Date(r.createdAt).toLocaleString("pt-BR")}{r.sourceId?" • Registro "+r.sourceId:""}</small></div><div className={styles.actions}>{r.mode==="live"&&r.status==="awaiting_approval"&&<><button disabled={busy} onClick={()=>void mutate({operation:"resolve",id:r.id,decision:"approve"},"Aprovação registrada.")}>Aprovar</button><button disabled={busy} onClick={()=>void mutate({operation:"resolve",id:r.id,decision:"reject"},"Rejeição registrada.")}>Rejeitar</button></>}{r.mode==="live"&&r.status==="pending_task"&&<button disabled={busy} onClick={()=>void mutate({operation:"resolve",id:r.id,decision:"complete"},"Tarefa concluída.")}>Concluir</button>}</div></article>)}</section>
      <p className={styles.foot}>Piloto administrativo da PolarTech. Não envia WhatsApp, e-mail, notas fiscais ou cobranças. Registros existentes antes da ativação não geram tarefas retroativas. As transições são comparações entre consultas, não um histórico de todas as alterações.</p>
    </>}
  </main>;
}
