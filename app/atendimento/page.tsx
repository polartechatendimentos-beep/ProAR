"use client";
import {ChatReplyAssistant} from "@/components/ChatReplyAssistant";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, MessageSquare, LayoutGrid, Bell, Bot, Plug, RefreshCw, Inbox, Search, Headphones, Building2, UserRound, ShieldCheck, Send, StickyNote, ChevronRight, Maximize2, Minimize2, Moon, Sun, Workflow } from "lucide-react";
import { ChatdeskCustomerContext } from "../../components/ChatdeskCustomerContext";
import { ChatdeskSystemActions } from "../../components/ChatdeskSystemActions";
import { WhatsAppWebConnection } from "../../components/WhatsAppWebConnection";
import { ChatAutomationBuilder } from "../../components/ChatAutomationBuilder";
import { chatSectors, chatStages, localTriage, localOrderDraft, chatQueuePriority, sortChatQueue, defaultChatQuickReplies, type ChatActor, type ChatConversation, type LocalChatSettings } from "../../lib/chatdesk-local";
import {latestChatEvidence} from "../../lib/chatdesk-message-evidence";
import {chatdeskSummary} from "../../lib/chatdesk-summary";
import {chatWaitingLabel, nextUnansweredChat, unansweredChats} from "../../lib/chatdesk-next-action";
import styles from "./workspace.module.css";
import { useAttendancePalette } from "./useAttendancePalette";

type HistoryItem = { status: string; recipient: string; createdAt: string; error?: string };
type Queue = { companyId: string; actor: ChatActor; items: ChatConversation[]; hasMore: boolean; nextOffset: number; settings: LocalChatSettings; history: HistoryItem[] };
const tabs = ["Atendimentos", "CRM", "Automações", "Lembretes", "Assistente local", "Ações no sistema", "Conexão"] as const;
const tabIcons = { Atendimentos: MessageSquare, CRM: LayoutGrid, Automações: Workflow, Lembretes: Bell, "Assistente local": Bot, "Ações no sistema": Bot, Conexão: Plug };
const initials = (name: string) => name.split(" ").filter(Boolean).slice(0, 2).map(word => word[0]).join("").toUpperCase();
const stamp = (value: string) => new Date(value).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const needsAttention = (chat: ChatConversation, now: number) => {
  const priority = chatQueuePriority(chat, now);
  return priority.waiting || Boolean(priority.deliveryIssue);
};
const deliveryLabel = (value?: string) => value === "delivered" ? "Entrega confirmada pelo WhatsApp"
  : value === "read" ? "Lida no WhatsApp" : value === "failed" ? "Falha informada pelo WhatsApp" : "";
const statusLabel = (value?: string) => value === "accepted" ? "Enviada ao WhatsApp; entrega não confirmada" : value === "processing" ? "Em processamento" : value === "blocked-optout" ? "Bloqueado por pedido do cliente" : value === "disconnected" ? "Desconectado; confira antes de reenviar" : value ? "Sem confirmação; conferir" : "";
export default function Atendimento() {
  const [tab, setTab] = useState<typeof tabs[number]>("Atendimentos");
  const { darkMode, toggleTheme } = useAttendancePalette();
  const [queue, setQueue] = useState<Queue | null>(null);
  const [selected, setSelected] = useState("");
  const [assistantOpen, setAssistantOpen] = useState(true);
  const [contextTab,setContextTab]=useState<"Cliente"|"OS e agenda"|"Assistente">("Cliente");
  const [mobilePane,setMobilePane]=useState<"fila"|"conversa"|"ficha">("fila");
  const [chat, setChat] = useState<ChatConversation | null>(null);
  const [search, setSearch] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [startBusy, setStartBusy] = useState(false);
  const [startNotice, setStartNotice] = useState("");
  const [sector, setSector] = useState("Todos");
  const [mine, setMine] = useState(false);
  const [waitingOnly, setWaitingOnly] = useState(false);
  const [supervisorOnly,setSupervisorOnly]=useState(false);
  const [responseTime,setResponseTime]=useState(15);
  const [queueClock, setQueueClock] = useState(0);
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState("");
  const [note, setNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [mediaSelection,setMediaSelection]=useState<{id:string;phone:string}|null>(null);
  const [mediaResult,setMediaResult]=useState<{id:string;phone:string;text:string}|null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<LocalChatSettings | null>(null);
  const [orderId, setOrderId] = useState("");
  const [historyFilter, setHistoryFilter] = useState("");
  const [historyDate, setHistoryDate] = useState("");
  const [consentReason, setConsentReason] = useState("");
  const selection = useRef("");
  const pending = useRef<{ key: string; id: string } | null>(null);
  const companyId = queue?.companyId || "";
  const requestHeaders = useCallback((): Record<string, string> => companyId ? { "X-Proar-Company-ID": companyId } : {}, [companyId]);
  const loadQueue = useCallback(async (offset = 0) => {
    try {
      const response = await fetch(`/api/atendimento?offset=${offset}`, { cache: "no-store", headers: requestHeaders() });
      const data: Queue & { error?: string } = await response.json();
      if (!response.ok) throw new Error(data.error || "Central indisponível.");
      setQueue(previous => ({ ...data, items: offset && previous ? [...new Map([...previous.items, ...data.items].map(item => [item.phone, item])).values()] : data.items }));
      setSettings(previous => previous || data.settings);
      setQueueClock(Date.now());
      setLoadError("");
    } catch (error) { setLoadError(error instanceof Error ? error.message : "Falha ao carregar."); }
    finally { setLoading(false); }
  }, [requestHeaders]);
  const loadChat = useCallback(async (phone: string) => {
    if (!phone) return;
    try {
      const response = await fetch(`/api/atendimento?phone=${encodeURIComponent(phone)}`, { cache: "no-store", headers: requestHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Atendimento indisponível.");
      if (selection.current === phone) setChat(data.chat);
    } catch (error) { if (selection.current === phone) { setChat(null); setFeedback(error instanceof Error ? error.message : "Falha ao carregar."); } }
  }, [requestHeaders]);
  // Initial synchronization with server data; state updates follow the HTTP response.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadQueue(); }, [loadQueue]);
  function selectConversation(phone: string) { selection.current = phone; setSelected(phone); setMobilePane(phone?"conversa":"fila"); setFeedback(""); setOrderId(""); setNote(false); setChat(null); setText(""); setConsentReason(""); pending.current = null; if (phone) void loadChat(phone); }
  useEffect(()=>{
    const phone=new URLSearchParams(window.location.hash.slice(1)).get("contato");
    if(!phone || !/^55[1-9]\d{9,10}$/.test(phone))return;
    selection.current=phone;
    setSelected(phone);
    setMobilePane("conversa");
    void loadChat(phone);
  },[loadChat]);
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") { void loadQueue(); if (selected) void loadChat(selected); } }, 15000);
    return () => window.clearInterval(timer);
  }, [loadQueue, loadChat, selected]);
  const matching = useMemo(() => (queue?.items || []).filter(item => (!mine || item.assignee === queue?.actor.username) && (sector === "Todos" || item.sector === sector) && `${item.name} ${item.phone} ${item.orderId || ""} ${item.messages.at(-1)?.text || ""}`.toLowerCase().includes(search.toLowerCase())),[queue,mine,sector,search]);
  const supervisorWaiting=useMemo(()=>queue?.actor.admin?unansweredChats(matching,queueClock):[],[queue?.actor.admin,matching,queueClock]);
  const supervisorOverdue=supervisorWaiting.filter(entry=>entry.elapsedMinutes>=responseTime);
  const supervisorAges=new Map(supervisorOverdue.map(entry=>[entry.chat.phone,entry.elapsedMinutes]));
  const filtered = supervisorOnly&&queue?.actor.admin ? supervisorOverdue.map(entry=>entry.chat) : sortChatQueue(matching.filter(item=>!waitingOnly||needsAttention(item,queueClock)),queueClock);
  const queueSummary=chatdeskSummary(queue?.items||[],queueClock);
  const nextChat=nextUnansweredChat(filtered,queueClock);
  const filteredHistory = (queue?.history || []).filter(item => (!historyFilter.trim() || item.recipient.toLowerCase().includes(historyFilter.trim().toLowerCase())) && (!historyDate || new Date(item.createdAt).toISOString().slice(0, 10) === historyDate));
  const assistant = localTriage(chat?.messages.filter(item => item.direction === "in").at(-1)?.text || "");
  const quickReplies = (queue?.settings.quickReplies ?? defaultChatQuickReplies).filter(reply=>reply.sector==="Todos" || reply.sector===chat?.sector);
  useEffect(()=>{if(!focused)return;const close=(event:KeyboardEvent)=>{if(event.key==="Escape")setFocused(false);};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close);},[focused]);
  const draft = chat ? localOrderDraft(chat) : null;
  const evidence=chat&&queue?.actor.admin?latestChatEvidence(chat.messages):null;
  const canWrite = Boolean(queue?.actor.admin || (chat && queue?.actor.writeSectors.includes(chat.sector)));
  async function command(action: string, extra: Record<string, unknown> = {}) {
    if (!chat || !queue) return;
    const body = { phone: chat.phone, action, ...extra };
    const key = JSON.stringify(body);
    if (pending.current?.key !== key) pending.current = { key, id: crypto.randomUUID() };
    setBusy(true); setFeedback("");
    try {
      const response = await fetch("/api/atendimento", { method: "POST", headers: { ...requestHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ ...body, requestId: pending.current.id }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível salvar.");
      setFeedback(data.message || "Alteração efetuada.");
      if (data.saved || data.status === "accepted") { pending.current = null; if (action === "note" || action === "send") setText(""); }
      if (action === "transfer") { selectConversation(""); } else await loadChat(chat.phone);
      await loadQueue();
    } catch (error) { setFeedback(error instanceof Error ? error.message : "Solicitação sem confirmação. Confira o histórico antes de repetir."); }
    finally { setBusy(false); }
  }
  async function startConversation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (startBusy || !queue) return;
    setStartBusy(true); setStartNotice("");
    try {
      const response = await fetch("/api/atendimento/iniciar", {
        method: "POST",
        headers: { ...requestHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ phone: newPhone }),
      });
      const data: {error?:string;phone?:string;exists?:boolean;message?:string;optOut?:boolean} = await response.json();
      if (!response.ok || !data.exists || !data.phone) throw new Error(data.error || "O WhatsApp não confirmou o número.");
      setStartNotice((data.message || "Número confirmado.") + (data.optOut ? " Atenção: cliente solicitou não receber mensagens." : ""));
      setNewPhone("");
      setSearch("");
      setSector("Todos"); setMine(false); setWaitingOnly(false);
      await loadQueue();
      selectConversation(data.phone);
    } catch (error) {
      setStartNotice(error instanceof Error ? error.message : "Não foi possível consultar o WhatsApp.");
    } finally { setStartBusy(false); }
  }
  async function moveCrmStage(phone: string, stage: typeof chatStages[number]) {
    const requestId = crypto.randomUUID();
    try {
      const response = await fetch("/api/atendimento", { method: "POST", headers: { ...requestHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ phone, action: "stage", stage, requestId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível mover o atendimento.");
      setFeedback(`Atendimento movido para ${stage}.`);
      await loadQueue();
      if (selected === phone) await loadChat(phone);
    } catch (error) { setFeedback(error instanceof Error ? error.message : "Não foi possível mover o atendimento."); }
  }
  async function runMediaTrial(id:string,phone:string) {
    setBusy(true);
    try {
      const response=await fetch("/api/atendimento/teste-midia",{method:"POST",headers:{...requestHeaders(),"Content-Type":"application/json"},body:JSON.stringify({id,confirmSynthetic:true})});
      const data=await response.json();
      setMediaResult({id,phone,text:response.ok ? data.text : data.error || "Análise indisponível."});
      void loadChat(phone);
    } catch {setMediaResult({id,phone,text:"Não consegui concluir o teste. Não vou reenviar automaticamente."});}
    finally {setMediaSelection(null);setBusy(false);}
  }
  async function toggleBotEnabled() {
    if (!settings) return;
    const next = { ...settings, botEnabled: !settings.botEnabled };
    setBusy(true);
    try {
      const response = await fetch("/api/atendimento", { method: "POST", headers: { ...requestHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ ...next, action: "settings" }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "Não foi possível atualizar o assistente.");
      setSettings(data.settings); setFeedback(`Assistente ${data.settings.botEnabled ? "ativado" : "desativado"} para novas mensagens.`);
    } catch (error) { setFeedback(error instanceof Error ? error.message : "Não foi possível atualizar o assistente."); }
    finally { setBusy(false); }
  }
  async function saveSettings() {
    if (!settings) return;
    setBusy(true);
    try {
      const response = await fetch("/api/atendimento", { method: "POST", headers: { ...requestHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ ...settings, action: "settings" }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      setSettings(data.settings); setFeedback("Configuração da empresa salva."); void loadQueue();
    } catch (error) { setFeedback(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setBusy(false); }
  }
  async function configureInbound() {
    setBusy(true);
    try {
      const response = await fetch("/api/atendimento/recebimento", { method: "POST", headers: requestHeaders() });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      setFeedback("Recebimento de mensagens e confirmações de entrega ativado nesta empresa.");
    } catch (error) { setFeedback(error instanceof Error ? error.message : "Recebimento indisponível."); }
    finally { setBusy(false); }
  }
  return <main className={`${styles.workspace} ${darkMode ? styles.workspaceDark : ""} ${focused ? styles.workspaceFocused : ""}`} aria-busy={loading || busy}>
    <aside className={styles.rail} aria-label="Navegação ProAR"><Link className={styles.brandMark} href="/" title="Voltar ao ProAR">P<span className={styles.srOnly}>ProAR</span></Link><span className={styles.railDivider}/><button className={tab === "Atendimentos" ? styles.railActive : ""} title="Atendimentos" aria-label="Atendimentos" onClick={() => setTab("Atendimentos")}><MessageSquare size={21}/></button><button className={tab === "CRM" ? styles.railActive : ""} title="CRM" aria-label="CRM" onClick={() => setTab("CRM")}><LayoutGrid size={20}/></button>{queue?.actor.admin && <button title="Conexão WhatsApp" aria-label="Conexão WhatsApp" onClick={() => setTab("Conexão")}><Plug size={21}/></button>}<Link className={styles.railBack} href="/" title="Voltar ao sistema" aria-label="Voltar ao sistema"><ArrowLeft size={20}/></Link></aside>
    <div className={styles.content}>
    <header className={styles.header}><div><div className={styles.breadcrumb}><Link href="/">ProAR</Link><ChevronRight size={12}/><span>Relacionamento com o cliente</span></div><h1>Central de atendimento</h1><p>Organize conversas, acompanhe sua equipe e dê continuidade a cada solicitação.</p></div><div className={styles.headerActions}><span className={styles.company}><Building2 size={15}/>{settings?.companyName || "Sua empresa"}</span><div className={styles.operator}><span className={styles.avatar}>{queue ? initials(queue.actor.displayName) : <UserRound size={17}/>}</span><span><b>{queue?.actor.displayName || (loading ? "Carregando…" : "Acesse sua conta")}</b><small>{queue?.actor.role || "Acesso por empresa"}</small></span></div><button type="button" className={styles.themeToggle} onClick={toggleTheme} aria-pressed={darkMode} aria-label={darkMode?"Ativar tema claro":"Ativar tema escuro"} title={darkMode?"Mudar para tema claro":"Mudar para tema escuro"}>{darkMode?<Sun size={16}/>:<Moon size={16}/>}<span>{darkMode?"Claro":"Escuro"}</span></button><button className={styles.focusToggle} aria-pressed={focused} onClick={()=>setFocused(value=>!value)} title={focused?"Reduzir painel (Esc)":"Ampliar painel"}>{focused?<Minimize2 size={16}/>:<Maximize2 size={16}/>}<span>{focused?"Reduzir":"Ampliar"}</span></button><button className={styles.refresh} disabled={busy || loading} title="Atualizar atendimentos" onClick={() => void loadQueue()}><RefreshCw size={16}/><span>Atualizar</span></button></div></header>
    <nav className={styles.tabs} aria-label="Áreas da central">{tabs.filter(item => queue?.actor.admin || !["Lembretes", "Assistente local", "Conexão"].includes(item)).map(item => { const Icon = tabIcons[item]; return <button key={item} aria-current={tab === item ? "page" : undefined} onClick={() => setTab(item)}><Icon size={17} aria-hidden="true"/>{item === "Assistente local" ? "Assistente" : item}{item === "Atendimentos" && queue && <span className={styles.tabCount}>{queue.items.length}</span>}</button>; })}{queue?.actor.admin && <Link href="/atendimento/pendencias" className={styles.privateBadge}><Bell size={14}/> Pendências do dia</Link>}<span className={styles.privateBadge}><ShieldCheck size={14}/> Ambiente da empresa</span></nav>
    {loadError && <p className={styles.loadError} role="alert">{loadError}</p>}
    {feedback && <p className={styles.feedback} role="status">{feedback}</p>}
    {!queue && <section className={styles.loginEmpty}><span className={styles.emptyIcon}><Headphones size={30}/></span><h2>{loading ? "Preparando sua central" : "Seu atendimento começa aqui"}</h2><p>{loading ? "Carregando as configurações da empresa e suas permissões de atendimento." : "Entre com sua conta para acessar as conversas, os lembretes e as configurações da sua empresa."}</p>{!loading && <Link href="/">Acessar o ProAR <ChevronRight size={15}/></Link>}</section>}
    {queue && tab === "Atendimentos" && <>{nextChat && !loadError && !focused && <section className={styles.nextChat} aria-label="Próxima ação no atendimento">
      <span className={styles.nextChatIcon} aria-hidden="true"><MessageSquare size={17}/></span>
      <div><h2>Conversa mais antiga sem resposta</h2><p><strong>{nextChat.chat.name || "Contato sem nome"}</strong> · {nextChat.chat.sector} · {chatWaitingLabel(nextChat.elapsedMinutes)}</p>
        {queue.hasMore && <small>Entre as conversas carregadas com os filtros atuais.</small>}</div>
      <button type="button" onClick={()=>selectConversation(nextChat.chat.phone)}>Abrir conversa <ChevronRight size={15} aria-hidden="true"/></button>
    </section>}<nav className={styles.mobileNav} aria-label="Visão do atendimento"><button aria-pressed={mobilePane==="fila"} onClick={()=>setMobilePane("fila")}>Fila {filtered.length}</button><button disabled={!selected} aria-pressed={mobilePane==="conversa"} onClick={()=>setMobilePane("conversa")}>Conversa</button><button disabled={!chat} aria-pressed={mobilePane==="ficha"} onClick={()=>{setAssistantOpen(true);setMobilePane("ficha");}}>Ficha</button></nav><div data-pane={mobilePane} className={`${styles.desk} ${!chat ? styles.deskIdle : ""} ${!assistantOpen ? styles.deskCollapsed : ""}`}>
      <aside className={styles.queue}><div className={styles.queueTitle}><div><span className={styles.eyebrow}>CAIXA DE ENTRADA</span><h2>Conversas <span>{filtered.length}</span></h2></div><Inbox size={20}/></div><div className={styles.queueTabs} role="group" aria-label="Filtro da fila"><button aria-pressed={!mine&&!waitingOnly&&!supervisorOnly} onClick={()=>{setMine(false);setWaitingOnly(false);setSupervisorOnly(false);}}>Geral</button><button aria-pressed={mine} onClick={()=>{setMine(true);setWaitingOnly(false);setSupervisorOnly(false);}}>Meus</button><button aria-pressed={waitingOnly} onClick={()=>{setMine(false);setWaitingOnly(true);setSupervisorOnly(false);}}>Aguardando</button></div><label className={styles.searchField}><Search size={16}/><input aria-label="Buscar atendimento" value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar cliente, telefone ou OS"/></label>{(queue.actor.admin || queue.actor.writeSectors.includes("Geral")) && <form className={styles.newContact} onSubmit={event=>void startConversation(event)}>
          <label htmlFor="chatdesk-new-phone">Nova conversa por número</label>
          <div className={styles.newContactRow}>
            <input id="chatdesk-new-phone" type="tel" inputMode="tel" autoComplete="off" placeholder="(17) 99999-9999" value={newPhone} maxLength={22} onChange={event=>{setNewPhone(event.target.value);setStartNotice("");}} required/>
            <button type="submit" disabled={startBusy || !newPhone.trim()}>{startBusy ? "Verificando…" : "Verificar e abrir"}</button>
          </div>
          <small>Consulta o WhatsApp conectado desta empresa. Não envia mensagem automaticamente.</small>
          {startNotice && <p role="status" className={styles.newContactNotice}>{startNotice}</p>}
        </form>}<div className={styles.filters}><select aria-label="Filtrar setor" value={sector} onChange={event => setSector(event.target.value)}><option>Todos</option>{queue.actor.sectors.map(item => <option key={item}>{item}</option>)}</select></div>{queue.actor.admin&&!loadError&&<section className={styles.supervisorQueue} aria-label="Supervisão de respostas">
          <div><b>Sem resposta ao cliente</b><small>{supervisorWaiting.length} na fila • {supervisorOverdue.length} no limite selecionado</small></div>
          <label>Tempo mínimo<select value={responseTime} onChange={event=>setResponseTime(Number(event.target.value))}><option value={0}>Qualquer tempo</option><option value={5}>5 minutos</option><option value={15}>15 minutos</option><option value={30}>30 minutos</option><option value={60}>1 hora</option></select></label>
          <button type="button" aria-pressed={supervisorOnly} onClick={()=>{setMine(false);setWaitingOnly(false);setSupervisorOnly(value=>!value);}}>{supervisorOnly?"Remover filtro sem resposta":"Mostrar sem resposta"}</button>
          <small>Contagem das conversas carregadas com os filtros atuais.{queue.hasMore?" Carregue mais para ampliar a busca.":""}</small>
        </section>}<small className={styles.queueScope}>{supervisorOnly&&queue.actor.admin?"Da espera mais antiga para a mais recente":"Prioridade dos atendimentos carregados"}</small>
        {!filtered.length && <div className={styles.queueEmpty}><span><Inbox size={26}/></span><b>{search || mine || waitingOnly || supervisorOnly || sector !== "Todos" ? "Nenhum resultado" : "Sua fila está organizada"}</b><p>{supervisorOnly ? "Nenhuma conversa carregada atingiu esse tempo de espera." : search || mine || waitingOnly || sector !== "Todos" ? "Experimente outro termo ou ajuste os filtros para encontrar o atendimento." : "As novas conversas aparecerão aqui quando o WhatsApp da empresa estiver conectado."}</p>{queue.actor.admin && !search && <button onClick={() => setTab("Conexão")}><Plug size={14}/> Configurar WhatsApp</button>}</div>}
        {filtered.map(item => <button key={item.phone} className={`${styles.contact} ${selected === item.phone ? styles.selected : ""}`} onClick={() => { selectConversation(item.phone); setTab("Atendimentos"); }}><strong>{item.name}</strong>{supervisorOnly&&supervisorAges.has(item.phone)&&<small className={styles.waitingBadge}>Sem resposta ao cliente • {chatWaitingLabel(supervisorAges.get(item.phone)!)}</small>}{(()=>{const priority=chatQueuePriority(item,queueClock);return <>{priority.urgent ? <small className={styles.urgentBadge}>Atenção • risco elétrico relatado</small> : priority.handoff ? <small className={styles.waitingBadge}>A equipe precisa continuar</small> : priority.followUp ? <small className={styles.waitingBadge}>Cliente pediu retorno</small> : priority.waiting ? <small className={styles.waitingBadge}>Aguardando resposta • {priority.waitingMinutes < 60 ? `${priority.waitingMinutes} min` : `${Math.floor(priority.waitingMinutes / 60)} h`}</small> : null}{priority.deliveryIssue && <small className={styles.urgentBadge}>{priority.deliveryIssue === "failed" ? "Falha no último envio" : "Envio sem confirmação"} • confira antes de reenviar</small>}</>;})()}<small>{item.sector} • {item.stage}</small><span>{item.messages.at(-1)?.text || "Sem mensagens"}</span><small>{item.assignee ? `Responsável: ${item.assignee}` : "Aguardando responsável"}</small></button>)}
        {queue.hasMore && <button disabled={busy} onClick={() => void loadQueue(queue.nextOffset)}>Carregar mais atendimentos</button>}
      </aside>
      <section className={styles.conversation} aria-label="Conversa">{!chat ? <div className={styles.chatEmpty}><Inbox size={36} aria-hidden="true"/><span className={styles.eyebrow}>CENTRAL DE TRABALHO</span><h2>{selected?"Abrindo atendimento…":"Sua fila, em um só lugar"}</h2><p>{selected?"Aguarde o carregamento. Se houver falha, confira o aviso acima e selecione novamente a conversa.":"Selecione uma conversa para responder, consultar o cliente ou programar o próximo serviço."}</p>{!selected&&<><div className={styles.queueSummary} aria-label="Resumo dos atendimentos carregados"><article><strong>{queueSummary.waiting}</strong><span>Aguardando resposta</span></article><article><strong>{queueSummary.unassigned}</strong><span>Sem responsável</span></article><article><strong>{queueSummary.today}</strong><span>Atualizados hoje</span></article></div><small>Indicadores dos registros carregados{queue.hasMore?" • há mais atendimentos para carregar":""}.</small></>}</div> : <>
        <header className={styles.chatHeader}><div><h2>{chat.name}</h2><p>+{chat.phone} • {chat.sector} • {chat.assignee || "Sem responsável"}</p></div><button disabled={busy || !canWrite} onClick={() => void command("claim")}>Assumir atendimento</button></header>
        <div className={styles.actions}><select aria-label="Etapa do atendimento" disabled={busy || !canWrite} value={chat.stage} onChange={event => void command("stage", { stage: event.target.value })}>{chatStages.map(item => <option key={item}>{item}</option>)}</select><select aria-label="Transferir para setor" disabled={busy || !canWrite} value="" onChange={event => { if (event.target.value) void command("transfer", { sector: event.target.value }); }}><option value="">Transferir para…</option>{chatSectors.filter(item => item !== chat.sector).map(item => <option key={item}>{item}</option>)}</select></div>
        {chat.optOut && <p className={styles.warning}>O cliente pediu a interrupção das mensagens. O envio está bloqueado.</p>}
        {evidence&&<section className={styles.messageEvidence} aria-label="Evidências da conversa">
          <details><summary>Recebimento e envio</summary>
            <div className={styles.messageEvidenceGrid}>
              <article data-tone={evidence.incoming?"confirmed":"neutral"}>
                <small>ÚLTIMA ENTRADA</small>
                {evidence.incoming?<><b>Mensagem recebida no ProAR</b><time dateTime={evidence.incoming.at}>{stamp(evidence.incoming.at)}</time></>:<><b>Sem entrada registrada</b><span>Não é possível confirmar o recebimento com o histórico disponível.</span></>}
              </article>
              <article data-tone={evidence.outbound?.tone||"neutral"}>
                <small>ÚLTIMA TENTATIVA DE SAÍDA</small>
                {evidence.outbound&&evidence.outgoing?<><b>{evidence.outbound.label}</b><span>{evidence.outbound.detail}</span><time dateTime={evidence.outgoing.at}>{stamp(evidence.outgoing.at)}</time></>:<b>Sem saída registrada no histórico disponível</b>}
              </article>
            </div>
            {evidence.outboundPrecedesInbound&&<p>A última saída é anterior à última entrada e não corresponde a ela.</p>}
            {evidence.outgoing&&(evidence.outgoing.assistantNudge||evidence.outgoing.hoursNoticeFor)&&<p>A última saída foi um lembrete ou aviso, não uma resposta de atendimento.</p>}
          </details>
        </section>}
        <div className={styles.messages}>{chat.messages.map(item => <article key={`${item.direction}-${item.id}`} className={item.direction === "in" ? styles.incoming : item.direction === "out" ? styles.outgoing : item.direction === "note" ? styles.note : styles.event}><small>{item.direction === "in" ? chat.name : item.direction === "note" ? `Nota interna • ${item.actor}` : item.actor || "Sistema"}</small><p>{item.text}</p>{queue.actor.admin && companyId==="polartech-principal" && settings?.botTestPhone===chat.phone && item.direction==="in" && item.pilotTurn && (item.mediaKind==="foto"||item.mediaKind==="áudio") && Date.parse(item.at)>Date.parse("2026-11-25T23:33:00Z") && queueClock<Date.parse("2026-11-26T23:33:00Z") && queueClock-Date.parse(item.at)<7200000 && !chat.mediaTrial?.[item.mediaKind] && <div>{mediaSelection?.id===item.id&&mediaSelection.phone===chat.phone ? <><p>Confirme apenas se este é o arquivo autorizado para o teste, sem dados de clientes. O arquivo será enviado à OpenAI e o resultado aparece só nesta tela.</p><button type="button" disabled={busy} onClick={()=>void runMediaTrial(item.id,chat.phone)}>Confirmar arquivo de teste</button><button type="button" disabled={busy} onClick={()=>setMediaSelection(null)}>Voltar</button></> : <button type="button" disabled={busy} onClick={()=>setMediaSelection({id:item.id,phone:chat.phone})}>{item.mediaKind==="foto"?"Testar foto com OpenAI":"Testar áudio com OpenAI"}</button>}</div>}{mediaResult?.id===item.id&&mediaResult.phone===chat.phone&&<p role="status">Resultado para revisão: {mediaResult.text}</p>}<time dateTime={item.at}>{stamp(item.at)}{item.direction === "in" ? " • Recebida" : item.deliveryStatus ? ` • ${deliveryLabel(item.deliveryStatus)}` : item.status ? ` • ${statusLabel(item.status)}` : ""}</time></article>)}</div>
        <div className={`${styles.composer} ${note?styles.composerNote:""}`}><div className={styles.actions}><button onClick={() => setTab("Ações no sistema")}>Cadastro e agendamento</button><button aria-pressed={!note} onClick={() => setNote(false)}><MessageSquare size={14}/> Mensagem ao cliente</button><button aria-pressed={note} onClick={() => setNote(true)}><StickyNote size={14}/> Nota interna</button></div>{!note && <div className={styles.quickReplies} role="group" aria-label="Respostas rápidas">{quickReplies.map(reply=><button key={reply.shortcut} title={reply.text} disabled={!canWrite||busy||chat.optOut} onClick={()=>setText(previous=>{const trimmed=previous.trim();return trimmed.toLowerCase()===reply.shortcut?reply.text:trimmed?`${previous}\n\n${reply.text}`:reply.text;})}>{reply.shortcut}</button>)}</div>}<label className={styles.srOnly} htmlFor="chat-message">{note ? "Nota interna" : "Mensagem ao cliente"}</label><textarea id="chat-message" onKeyDown={event=>{if(event.key==="Tab"&&!note){const reply=quickReplies.find(item=>item.shortcut===text.trim().toLowerCase());if(reply){event.preventDefault();setText(reply.text);}}}} value={text} maxLength={3000} onChange={event => setText(event.target.value)} placeholder={note ? "Observação visível somente para a equipe" : "Sua assinatura será adicionada pelo ProAR"}/>{!note&&<ChatReplyAssistant key={`${companyId}:${chat.phone}`} phone={chat.phone} companyId={companyId} draft={text} disabled={!canWrite||busy||chat.optOut} canRemember={queue.actor.admin} onApply={setText} onOpenSettings={()=>setTab("Assistente local")}/>}<div className={styles.sendBar}>{!note&&<a className={styles.attachmentLink} href={`https://wa.me/${chat.phone}`} target="_blank" rel="noopener noreferrer">Anexos no WhatsApp</a>}<small>{note ? "NOTA INTERNA • Não será enviada ao WhatsApp" : `${queue.actor.displayName} — ${queue.actor.role}`}</small><button disabled={busy || !canWrite || !text.trim() || (!note && chat.optOut)} onClick={() => void command(note ? "note" : "send", { text })}>{note ? <StickyNote size={15}/> : <Send size={15}/>} {busy ? "Salvando…" : note ? "Salvar nota" : "Enviar resposta"}</button></div></div>
      </>}</section>
      <aside className={`${styles.assistant} ${!assistantOpen?styles.assistantCollapsed:""}`} aria-label="Contexto do atendimento"><div className={styles.assistantTitle}><button type="button" className={styles.assistantToggle} aria-label={assistantOpen?"Recolher painel lateral":"Expandir painel lateral"} aria-expanded={assistantOpen} onClick={()=>setAssistantOpen(value=>!value)}><Bot size={19}/></button><div><h2>Contexto do atendimento</h2><span>Cliente, serviços e próxima ação</span></div></div><nav className={styles.contextTabs} aria-label="Informações do atendimento">{(["Cliente","OS e agenda","Assistente"] as const).map(item=><button key={item} aria-pressed={contextTab===item} onClick={()=>setContextTab(item)}>{item}</button>)}</nav>{chat?<><section hidden={contextTab!=="Cliente"} className={styles.contextPanel} aria-label="Cliente do atendimento"><ChatdeskCustomerContext key={`${companyId}:${chat.phone}`} companyId={companyId} phone={chat.phone} onAction={()=>setTab("Ações no sistema")}/></section><section hidden={contextTab!=="OS e agenda"} className={styles.contextPanel} aria-label="OS e agenda do atendimento"><h3>Serviços e agendamento</h3><button onClick={()=>setTab("Ações no sistema")}>Consultar, cadastrar ou agendar</button><details><summary>Rascunho da solicitação de OS</summary><p>{draft?.client} • +{draft?.phone}</p><pre>{draft?.symptoms}</pre><p>{draft?.notes}</p></details><label>Vincular OS existente<input value={orderId} maxLength={80} onChange={event => setOrderId(event.target.value)} placeholder="Número da OS"/></label><button disabled={busy || !canWrite || !orderId.trim()} onClick={() => void command("linkOrder", { orderId })}>Vincular OS</button>{chat.orderId && <p>OS vinculada: <b>{chat.orderId}</b></p>}</section><section hidden={contextTab!=="Assistente"} className={styles.contextPanel} aria-label="Assistente do atendimento"><span className={styles.badge}>ASSISTENTE LOCAL</span><strong>{assistant.sector}{assistant.urgent ? " • Atenção prioritária" : ""}</strong><p>{assistant.reason}</p>{assistant.mixed && <p>A mensagem envolve mais de um setor. Confira antes de transferir.</p>}<blockquote>{assistant.reply}</blockquote><button disabled={!canWrite} onClick={() => { setNote(false); setText(assistant.reply); setMobilePane("conversa"); }}>Usar sugestão na resposta</button><p>São sugestões por regras, sem diagnóstico técnico automático.</p>{chat.intake && <div aria-label="Ficha do atendimento"><h3>Ficha do atendimento</h3>{chat.intake.urgent&&<p role="status"><strong>Prioridade técnica:</strong> foi relatado possível risco.</p>}{!!chat.intake.intents?.length&&<p><strong>Assuntos:</strong> {chat.intake.intents.join(", ")}.</p>}<dl>{([
  ["Serviço",chat.intake.service],["Problema relatado",chat.intake.symptom],["Desde quando",chat.intake.since],["Município",chat.intake.city],["Bairro",chat.intake.district],["Unidade",chat.intake.site],["Endereço",chat.intake.address],["Sala ou setor",chat.intake.room],["Equipamento",chat.intake.appliance],["Capacidade",chat.intake.capacity],["Tubulação de cobre",chat.intake.infrastructure],["Período indicado",chat.intake.preference],["Anexo recebido",chat.intake.media]
] as const).filter(([,value])=>value).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{chat.intake.lastQuestion&&<p><strong>Última pergunta:</strong> {chat.intake.lastQuestion}</p>}{!!chat.intake.responses?.length&&<details><summary>Respostas recentes aceitas pelo WhatsApp</summary><ul>{chat.intake.responses.map((answer,index)=><li key={answer.at+":"+index}>{answer.text}</li>)}</ul></details>}{chat.intake.pending.length>0&&<p><strong>Dados que faltam:</strong> {chat.intake.pending.join(", ")}.</p>}<p>Dados informados na conversa, ainda sujeitos à conferência da equipe.</p></div>}<button disabled={!canWrite || busy} onClick={() => void command("bot", { paused: !chat.botPaused })}>{chat.botPaused ? "Liberar para assistente" : "Pausar assistente"}</button>{chat.optOut && queue.actor.admin && <details><summary>Registrar nova autorização do cliente</summary><label>Como o cliente autorizou a retomada?<textarea value={consentReason} maxLength={500} onChange={event => setConsentReason(event.target.value)}/></label><button disabled={busy || consentReason.trim().length < 10} onClick={() => void command("consent", { text: consentReason })}>Registrar autorização e manter assistente pausado</button></details>}</section></>:<div className={styles.assistantEmpty}><p>Selecione uma conversa para consultar o cliente, vincular uma OS ou revisar uma sugestão do assistente.</p></div>}</aside>
    </div></>}
    {queue && tab === "CRM" && <section className={styles.crmPanel}><h2>Funil dos atendimentos</h2><p>Arraste um cartão para atualizar a etapa ou selecione para abrir a conversa.</p><div className={styles.kanban}>{chatStages.map(stage => <section key={stage} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); const phone = event.dataTransfer.getData("text/plain"); if (phone) void moveCrmStage(phone, stage); }}><h3>{stage} <small>{queue.items.filter(item => item.stage === stage).length}</small></h3>{queue.items.filter(item => item.stage === stage).map(item => { const priority = chatQueuePriority(item, queueClock); const lastMessage = item.messages.at(-1); const canMove = queue.actor.admin || queue.actor.writeSectors.includes(item.sector); return <button key={item.phone} draggable={canMove} onDragStart={event => { event.dataTransfer.setData("text/plain", item.phone); event.dataTransfer.effectAllowed = "move"; }} onClick={() => { selectConversation(item.phone); setTab("Atendimentos"); }}><b>{item.name}</b><small>{item.sector} • {priority.waiting ? `Aguardando ${priority.waitingMinutes < 60 ? `${priority.waitingMinutes} min` : `${Math.floor(priority.waitingMinutes / 60)} h`}` : "Em dia"}</small><span>{lastMessage?.text || "Sem mensagens"}</span><small>{item.assignee ? `Responsável: ${item.assignee}` : "Aguardando responsável"}</small><small>{item.orderId ? `OS ${item.orderId}` : "Sem OS vinculada"}</small></button>})}</section>)}</div>{queue.hasMore && <button onClick={() => void loadQueue(queue.nextOffset)}>Carregar mais cartões</button>}</section>}
    {queue && tab === "Ações no sistema" && <ChatdeskSystemActions key={companyId} companyId={companyId} phone={chat?.phone} name={chat?.name}/>}
    {queue?.actor.admin && tab === "Lembretes" && <section className={styles.panel}><h2>Histórico de mensagens e lembretes</h2><p>Tentativas registradas exclusivamente nesta empresa. Aceitação pelo servidor não comprova entrega.</p><div className={styles.historyFilters}><label>Telefone<input type="search" value={historyFilter} onChange={event => setHistoryFilter(event.target.value)} placeholder="Filtrar destinatário"/></label><label>Data<input type="date" value={historyDate} onChange={event => setHistoryDate(event.target.value)}/></label><button type="button" onClick={() => { setHistoryFilter(""); setHistoryDate(""); }}>Limpar filtros</button></div>{!filteredHistory.length && <p>{queue.history.length ? "Nenhum registro corresponde aos filtros." : "Nenhuma tentativa registrada."}</p>}<div className={styles.tableWrap}><table><thead><tr><th>Data</th><th>Destinatário</th><th>Estado</th><th>Observação</th></tr></thead><tbody>{filteredHistory.map((item, index) => <tr key={`${item.createdAt}-${index}`}><td>{stamp(item.createdAt)}</td><td>{item.recipient}</td><td>{statusLabel(item.status)}</td><td>{item.error || "—"}</td></tr>)}</tbody></table></div></section>}
    {queue?.actor.admin && tab === "Automações" && settings && <ChatAutomationBuilder flows={settings.flows||[]} onChange={flows=>setSettings({...settings,flows})} onSave={()=>void saveSettings()} saving={busy}/>}
    {queue?.actor.admin && tab === "Assistente local" && settings && <section className={styles.panel}><span className={styles.badge}>REGRAS E MODELOS DE RESPOSTA</span><h2>Assistente da empresa</h2><div className={styles.botSwitch}><span><b>Respostas automáticas para mensagens novas</b><small>{settings.botEnabled ? "Ativo" : "Desativado"}</small></span><button type="button" aria-pressed={settings.botEnabled} disabled={busy} onClick={() => void toggleBotEnabled()}>{settings.botEnabled ? "Desativar" : "Ativar"}</button></div><p>Responde quando uma nova mensagem chega, sem ativar lembretes. Não responde ao histórico nem confirma defeitos, preços ou horários.</p><label>Nome da empresa nas respostas<input maxLength={100} value={settings.companyName} onChange={event => setSettings({ ...settings, companyName: event.target.value })}/></label><label>Saudação opcional<textarea maxLength={500} value={settings.greeting} onChange={event => setSettings({ ...settings, greeting: event.target.value })}/></label><label>Número de teste (opcional)<input type="tel" maxLength={40} value={settings.botTestPhone || ""} onChange={event => setSettings({ ...settings, botTestPhone: event.target.value })}/></label><p>Com um número de teste, somente ele recebe respostas automáticas. Salve deixando o campo vazio para liberar o atendimento aos clientes.</p><fieldset className={styles.replyEditor}><legend>Expediente da equipe (horário de Brasília)</legend><p>Configure os dias atendidos. Deixe fechados os dias sem expediente. O aviso não promete atendimento imediato.</p>{(["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"]).map((day,index)=>{
      const row=settings.businessHours?.find(item=>item.day===index);
      return <div key={day} className={styles.replyEditorRow}><strong>{day}</strong>
        <label>Abertura<input aria-label={day+" abertura"} type="time" value={row?.opens||""} onChange={event=>setSettings({...settings,businessHours:[...(settings.businessHours||[]).filter(item=>item.day!==index),{day:index,opens:event.target.value,closes:row?.closes||""}]})}/></label>
        <label>Fechamento<input aria-label={day+" fechamento"} type="time" value={row?.closes||""} onChange={event=>setSettings({...settings,businessHours:[...(settings.businessHours||[]).filter(item=>item.day!==index),{day:index,opens:row?.opens||"",closes:event.target.value}]})}/></label>
        <button type="button" disabled={!row} onClick={()=>setSettings({...settings,businessHours:(settings.businessHours||[]).filter(item=>item.day!==index)})}>Marcar fechado</button>
      </div>;
    })}</fieldset><fieldset className={styles.replyEditor}><legend>Acompanhamento do piloto</legend><p>Envia no máximo um lembrete por pergunta pendente, apenas no número de teste, dentro do expediente e após entrega confirmada.</p><label><input type="checkbox" disabled={!settings.botTestPhone || !settings.businessHours?.length} checked={settings.followUp?.enabled||false} onChange={event=>setSettings({...settings,followUp:{enabled:event.target.checked,delayMinutes:settings.followUp?.delayMinutes??120,enabledAt:settings.followUp?.enabledAt||""}})}/>Permitir lembrete de conversa sem resposta no piloto</label><label>Prazo do lembrete em minutos<input type="number" min={15} max={1380} value={settings.followUp?.delayMinutes??120} onChange={event=>setSettings({...settings,followUp:{enabled:settings.followUp?.enabled||false,delayMinutes:Number(event.target.value),enabledAt:settings.followUp?.enabledAt||""}})}/></label></fieldset><p>Conecte o WhatsApp da empresa para receber e responder às novas mensagens. Ao assumir uma conversa, o colaborador pausa o assistente naquele atendimento.</p><fieldset className={styles.replyEditor}><legend>Respostas rápidas da empresa</legend><p>Os atalhos preenchem a resposta para revisão. Digite um atalho e pressione Tab, ou clique no botão abaixo da conversa.</p>{(settings.quickReplies ?? defaultChatQuickReplies).map((reply,index)=><div key={index} className={styles.replyEditorRow}><label>Atalho<input value={reply.shortcut} maxLength={25} onChange={event=>setSettings({...settings,quickReplies:(settings.quickReplies ?? defaultChatQuickReplies).map((item,position)=>position===index?{...item,shortcut:event.target.value}:item)})}/></label><label>Setor<select value={reply.sector} onChange={event=>setSettings({...settings,quickReplies:(settings.quickReplies ?? defaultChatQuickReplies).map((item,position)=>position===index?{...item,sector:event.target.value as typeof item.sector}:item)})}>{["Todos",...chatSectors].map(sector=><option key={sector}>{sector}</option>)}</select></label><label className={styles.replyText}>Texto<textarea value={reply.text} maxLength={1200} onChange={event=>setSettings({...settings,quickReplies:(settings.quickReplies ?? defaultChatQuickReplies).map((item,position)=>position===index?{...item,text:event.target.value}:item)})}/></label><button type="button" onClick={()=>setSettings({...settings,quickReplies:(settings.quickReplies ?? defaultChatQuickReplies).filter((_,position)=>position!==index)})}>Remover atalho</button></div>)}<button type="button" disabled={(settings.quickReplies ?? defaultChatQuickReplies).length>=30} onClick={()=>setSettings({...settings,quickReplies:[...(settings.quickReplies ?? defaultChatQuickReplies),{shortcut:`/nova${Date.now()}`,sector:"Todos",text:"Edite a resposta para sua empresa."}]})}>Adicionar resposta rápida</button></fieldset><button disabled={busy} onClick={() => void saveSettings()}>Salvar configuração da empresa</button></section>}
    {queue?.actor.admin && tab === "Conexão" && <section className={styles.panel}><WhatsAppWebConnection key={companyId} companyId={companyId}/><hr/><h2>Recebimento de mensagens</h2><p>Sincronize novas mensagens e confirmações de entrega com a central de atendimento desta empresa.</p><button disabled={busy} onClick={() => void configureInbound()}>Ativar recebimento de mensagens</button></section>}
    <footer className={styles.footer}><span>ProAR • Central de relacionamento</span><span><ShieldCheck size={12}/> Informações protegidas por empresa e perfil de acesso</span></footer>
    </div>
  </main>;
}
