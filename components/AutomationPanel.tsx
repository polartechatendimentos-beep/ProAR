"use client";
import { useEffect, useState } from "react";
import { Workflow, Zap, GitBranch, ClipboardList, Play, ShieldCheck, Plus, ArrowDown, RefreshCw } from "lucide-react";
import type { Definition, Trigger, Condition, Action } from "@/lib/automation-engine";

type Flow = Definition & { id: number };
type Run = { id: number; flowId: number; mode: string; status: string; title: string; detail: string; createdAt: string };
type QueueEvent = {id:number;trigger:string;eventKey:string;status:string;attempts:number;lastError:string|null;nextAttemptAt:string};
const triggerNames: Record<Trigger,string> = {manual:"Execução manual","obra.criada":"Nova obra cadastrada","licitacao.criada":"Nova licitação cadastrada","documento.cadastrado":"Novo documento cadastrado","checklist.criado":"Novo item de checklist"};
const blank = (): Definition => ({ name: "", trigger: "manual", condition: { field: "always", equals: "" }, action: { kind: "task", title: "", detail: "" }, enabled: false });
const templates: Definition[] = [
  { ...blank(), name:"Licitação: análise inicial", trigger:"licitacao.criada", action:{kind:"task",title:"Analisar edital e prazo",detail:"Conferir objeto, habilitação e viabilidade."}},
  { ...blank(), name:"Documento: revisão", trigger:"documento.cadastrado", action:{kind:"approval",title:"Revisar documento de habilitação",detail:"Conferir validade e requisitos antes de aprovar."}},
  { ...blank(), name:"Checklist: risco alto", trigger:"checklist.criado", condition:{field:"risco",equals:"alto"}, action:{kind:"task",title:"Tratar requisito de alto risco",detail:"Revisar evidências e registrar plano de ação."}},
  { ...blank(), name: "Nova obra: revisão de infraestrutura", trigger: "obra.criada", action: { kind: "task", title: "Revisar infraestrutura e planejar equipe", detail: "Conferir projeto, materiais, prazo e responsável." } },
  { ...blank(), name: "Nova obra: aprovação gerencial", trigger: "obra.criada", action: { kind: "approval", title: "Aprovar planejamento da obra", detail: "Validar recursos e cronograma antes da execução." } },
  { ...blank(), name: "Conferência operacional", action: { kind: "task", title: "Conferir pendências operacionais", detail: "Revisar documentos, prazos e responsáveis." } },
];
const statusLabels: Record<string,string> = { ignored:"Condição não atendida", simulated:"Teste aprovado", awaiting_approval:"Aguardando aprovação", pending_task:"Tarefa pendente", rejected:"Rejeitado", completed:"Concluído" };
const input = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500";
const button = "rounded-lg px-3 py-2 text-sm font-semibold border border-slate-300 hover:bg-slate-100 disabled:opacity-50";
export function AutomationPanel() {
  const [flows,setFlows] = useState<Flow[]>([]);
  const [runs,setRuns] = useState<Run[]>([]);
  const [events,setEvents] = useState<QueueEvent[]>([]);
  const [uf,setUf] = useState("SP");
  const [risco,setRisco] = useState("alto");
  const [tipo,setTipo] = useState("");
  const [draft,setDraft] = useState<Definition>(blank);
  const [editing,setEditing] = useState<number|null>(null);
  const [status,setStatus] = useState("em_andamento");
  const [cidade,setCidade] = useState("Mirassol");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  async function load() {
    const res = await fetch("/api/automation", { cache:"no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Falha ao carregar.");
    setFlows(data.flows); setRuns(data.runs); setEvents(data.events || []);
  }
  useEffect(() => { load().catch(e => setError(e.message)); }, []);
  async function mutate(body: Record<string,unknown>, message: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const res = await fetch("/api/automation", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Falha na operação.");
      if (data.flow) { setEditing(data.flow.id); setDraft(data.flow); }
      setNotice(message); await load();
    } catch(e) { setError(e instanceof Error ? e.message : "Falha na operação."); }
    finally { setBusy(false); }
  }
  const reset = (template: Definition = blank()) => { setEditing(null);setDraft(template);setNotice(""); };
  return <section className="space-y-5">
    <header className="rounded-2xl bg-slate-900 text-white p-5 flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-xl font-bold flex items-center gap-2"><Workflow className="text-cyan-400"/> ProAR Automação Inteligente</h1><p className="text-sm text-slate-300 mt-1">Fluxos empresariais • tarefas • aprovações • testes seguros</p></div>
      <button className="rounded-lg bg-blue-600 px-4 py-2 font-semibold flex items-center gap-2" onClick={()=>reset()}><Plus size={16}/> Novo fluxo</button>
    </header>
    {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-800">{notice}</p>}
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[[flows.length,"Fluxos cadastrados"],[flows.filter(f=>f.enabled).length,"Ativos"],[runs.filter(r=>r.status==="awaiting_approval").length,"Aprovações recentes"],[runs.filter(r=>r.status==="pending_task").length,"Tarefas recentes"]].map(([n,label])=><div key={label} className="bg-white border rounded-xl p-4"><strong className="text-2xl text-blue-700">{n}</strong><p className="text-sm text-slate-600">{label}</p></div>)}
    </div>
    <div className="grid lg:grid-cols-[280px_1fr] gap-4">
      <aside className="rounded-xl border bg-white p-4 space-y-3">
        <h2 className="font-bold">Meus fluxos</h2>
        {flows.length===0 && <p className="text-sm text-slate-500">Nenhum fluxo cadastrado.</p>}
        {flows.map(f=><button key={f.id} onClick={()=>{setEditing(f.id);setDraft(f);}} className={"w-full text-left border rounded-lg p-3 "+(editing===f.id?"border-blue-500 bg-blue-50":"border-slate-200")}><span className="font-semibold text-sm block">{f.name}</span><span className={"text-xs "+(f.enabled?"text-emerald-700":"text-slate-500")}>{f.enabled?"Ativo":"Desativado"}</span></button>)}
        <h2 className="font-bold pt-3 border-t">Modelos prontos</h2>
        {templates.map(t=><button key={t.name} onClick={()=>reset(t)} className="text-left w-full rounded-lg border border-slate-200 p-2 text-sm hover:bg-blue-50">{t.name}</button>)}
      </aside>
      <div className="rounded-xl border bg-white p-4 sm:p-6 space-y-4">
        <h2 className="font-bold">{editing?"Editar fluxo":"Criar fluxo"}</h2>
        <label className="block text-sm font-medium">Nome<input className={input} maxLength={120} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
        <div className="max-w-lg mx-auto space-y-2">
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 space-y-2">
            <h3 className="font-semibold text-blue-800 flex items-center gap-2"><Zap size={18}/> 1. Gatilho</h3>
            <label className="block text-sm">Quando iniciar<select className={input} value={draft.trigger} onChange={e=>setDraft({...draft,trigger:e.target.value as Trigger})}>{Object.entries(triggerNames).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
          </div>
          <ArrowDown className="mx-auto text-slate-400" size={20}/>
          <div className="rounded-xl border border-violet-200 bg-violet-50 p-4 space-y-2">
            <h3 className="font-semibold text-violet-800 flex items-center gap-2"><GitBranch size={18}/> 2. Condição</h3>
            <label className="block text-sm">Campo<select className={input} value={draft.condition.field} onChange={e=>setDraft({...draft,condition:{field:e.target.value as Condition["field"],equals:""}})}><option value="always">Sempre</option><option value="status">Status igual a</option><option value="cidade">Cidade igual a</option><option value="uf">UF igual a</option><option value="risco">Risco igual a</option><option value="tipo">Tipo igual a</option></select></label>
            {draft.condition.field!=="always" && <label className="block text-sm">Valor<input className={input} maxLength={120} value={draft.condition.equals} onChange={e=>setDraft({...draft,condition:{...draft.condition,equals:e.target.value}})}/></label>}
          </div>
          <ArrowDown className="mx-auto text-slate-400" size={20}/>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
            <h3 className="font-semibold text-emerald-800 flex items-center gap-2"><ClipboardList size={18}/> 3. Ação interna</h3>
            <label className="block text-sm">Tipo<select className={input} value={draft.action.kind} onChange={e=>setDraft({...draft,action:{...draft.action,kind:e.target.value as Action["kind"]}})}><option value="task">Criar tarefa</option><option value="approval">Solicitar aprovação</option></select></label>
            <label className="block text-sm">Título<input className={input} maxLength={160} value={draft.action.title} onChange={e=>setDraft({...draft,action:{...draft.action,title:e.target.value}})}/></label>
            <label className="block text-sm">Instruções<textarea className={input} maxLength={1000} value={draft.action.detail} onChange={e=>setDraft({...draft,action:{...draft.action,detail:e.target.value}})}/></label>
          </div>
        </div>
        <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={draft.enabled} onChange={e=>setDraft({...draft,enabled:e.target.checked})}/> Ativar após salvar</label>
        <button disabled={busy} className="rounded-lg bg-blue-700 text-white px-4 py-2 font-semibold disabled:opacity-50" onClick={()=>mutate({operation:"save",id:editing,definition:draft},"Fluxo salvo.")}>Salvar fluxo</button>
        {editing!==null && <div className="border-t pt-4 space-y-2">
          <h3 className="font-semibold flex gap-2 items-center"><ShieldCheck size={18}/> Teste e execução do fluxo salvo</h3>
          <div className="grid sm:grid-cols-2 gap-2"><label className="text-sm">Status de exemplo<input className={input} value={status} onChange={e=>setStatus(e.target.value)}/></label><label className="text-sm">Cidade de exemplo<input className={input} value={cidade} onChange={e=>setCidade(e.target.value)}/></label></div>
          <div className="grid sm:grid-cols-3 gap-2"><label className="text-sm">UF de exemplo<input className={input} value={uf} onChange={e=>setUf(e.target.value)}/></label><label className="text-sm">Risco de exemplo<input className={input} value={risco} onChange={e=>setRisco(e.target.value)}/></label><label className="text-sm">Tipo de exemplo<input className={input} value={tipo} onChange={e=>setTipo(e.target.value)}/></label></div>
          <div className="flex flex-wrap gap-2"><button disabled={busy} className={button} onClick={()=>mutate({operation:"test",id:editing,status,cidade,uf,risco,tipo},"Simulação registrada no histórico.")}>Simular sem criar tarefa</button><button disabled={busy||!flows.some(f=>f.id===editing&&f.enabled&&f.trigger==="manual")} className={button} onClick={()=>mutate({operation:"run",id:editing,status,cidade,uf,risco,tipo},"Execução registrada.")}><Play size={14} className="inline mr-1"/> Executar manualmente</button></div>
        </div>}
      </div>
    </div>
    <div className="rounded-xl border bg-white p-4 space-y-3">
      <div className="flex justify-between items-center"><h2 className="font-bold">Histórico e fila de tarefas (100 recentes)</h2><button className={button} onClick={()=>load().catch(e=>setError(e.message))}><RefreshCw size={16}/></button></div>
      {runs.length===0 && <p className="text-sm text-slate-500">Sem execuções registradas.</p>}
      {runs.map(r=><article key={r.id} className="border rounded-lg p-3 flex flex-wrap justify-between gap-3">
        <div><p className="font-semibold">{r.title}</p><p className="text-sm text-slate-600">{r.detail}</p><p className="text-xs text-slate-500">{r.mode==="test"?"Simulação":"Real"} • {statusLabels[r.status]||r.status} • {new Date(r.createdAt).toLocaleString("pt-BR")}</p></div>
        {r.mode==="live" && <div className="flex gap-2 items-center">{r.status==="awaiting_approval" && <><button disabled={busy} className={button} onClick={()=>mutate({operation:"resolve",id:r.id,decision:"approve"},"Aprovação registrada.")}>Aprovar</button><button disabled={busy} className={button} onClick={()=>mutate({operation:"resolve",id:r.id,decision:"reject"},"Rejeição registrada.")}>Rejeitar</button></>}{r.status==="pending_task" && <button disabled={busy} className={button} onClick={()=>mutate({operation:"resolve",id:r.id,decision:"complete"},"Tarefa concluída.")}>Concluir</button>}</div>}
      </article>)}
    </div>
    <div className="rounded-xl border bg-white p-4 space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-bold">Fila de eventos automáticos</h2><p className="text-sm text-slate-500">100 eventos recentes • até 5 tentativas automáticas</p></div><button disabled={busy} className={button} onClick={()=>mutate({operation:"process_queue"},"Processamento solicitado. Confira os resultados na fila.")}>Processar fila da empresa</button></div>{events.length===0&&<p className="text-sm text-slate-500">Nenhum evento registrado.</p>}{events.map(event=><div key={event.id} className="border rounded-lg p-3 flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{triggerNames[event.trigger as Trigger]||event.trigger} • {event.eventKey}</p><p className={"text-sm "+(event.status==="failed"?"text-red-700":event.status==="processed"?"text-emerald-700":"text-amber-700")}>{({pending:"Na fila",processed:"Processado",failed:"Falha"} as Record<string,string>)[event.status]||event.status} • {event.attempts} tentativa(s)</p>{event.lastError&&<p className="text-xs text-slate-600">{event.lastError}</p>}{event.status==="pending"&&<p className="text-xs text-slate-500">Próxima tentativa: {new Date(event.nextAttemptAt).toLocaleString("pt-BR")}</p>}</div>{event.status==="failed"&&<button disabled={busy} className={button} onClick={()=>mutate({operation:"retry_event",id:event.id},"Evento devolvido à fila.")}>Reprocessar</button>}</div>)}</div>
    <p className="text-xs text-slate-500">Esta versão executa somente tarefas e aprovações internas. Não envia mensagens, emite notas fiscais ou realiza cobranças.</p>
  </section>;
}
