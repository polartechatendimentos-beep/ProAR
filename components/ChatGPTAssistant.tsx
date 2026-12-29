"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {createPortal} from "react-dom";
import {useHeaderToolDock} from "./useHeaderToolDock";
import { Bot, Eraser, ImagePlus, LoaderCircle, MessageCircle, Pencil, Send, Sparkles, Trash2, X } from "lucide-react";
import styles from "./ChatGPTAssistant.module.css";
import {InternalAssistant} from "./InternalAssistant";
import {TechnicalCodeLookup} from "./TechnicalCodeLookup";
import {QuickScheduleAssistant} from "./QuickScheduleAssistant";
import {BudgetAssistant} from "./BudgetAssistant";
import type {BudgetAssistantCustomer,BudgetAssistantProduct,BudgetAssistantSeed} from "../lib/proar-budget-assistant";
import type {QuickScheduleCustomer} from "../lib/quick-schedule-matching";
import type {OrderScheduleSeed} from "../lib/order-workspace-state";

type PhotoAttachment = { id: string; name: string; dataUrl: string; bytes: number };
type Message = { role: "user" | "assistant"; content: string; photos?: PhotoAttachment[] };
type TrainingEntry = { id: string; topic: string; question: string; answer: string; updatedAt: string; updatedBy: string };
type LearningSuggestion = { id: string; topic: string; question: string; answer: string; createdAt: string; createdBy: string };
type LearningDraft = { question: string; answer: string };
const suggestions = ["Como usar a agenda do ProAR?", "Revise este texto para um cliente", "Resuma estas informações", "Explique este problema de climatização"];

type ScheduleAccess={customers:QuickScheduleCustomer[];technicians:string[];ready:boolean;onPrepare:(seed:OrderScheduleSeed)=>boolean;existingOrder?:(requestKey:string)=>{id:string;open:()=>void}|undefined};
type BudgetAccess={ready:boolean;customers:BudgetAssistantCustomer[];catalog:BudgetAssistantProduct[];onPrepare:(seed:BudgetAssistantSeed)=>boolean};
export function ChatGPTAssistant({companyId,schedule,budget}:{companyId?:string;schedule?:ScheduleAccess;budget?:BudgetAccess} = {}) {
  const [mode,setMode]=useState<"internal"|"schedule"|"budget"|"technical"|"cloud">(companyId?"internal":"cloud");
  const [internalReset,setInternalReset]=useState(0);
  const [scheduleText,setScheduleText]=useState("");
  const [budgetText,setBudgetText]=useState("");
  const [technicalText,setTechnicalText]=useState("");
  const openTechnical=(text="")=>{setTechnicalText(text.slice(0,500));setMode("technical");};
  const openBudget=(text="")=>{setBudgetText(text.slice(0,3000));setMode("budget");};
  const openSchedule=(text="")=>{setScheduleText(text.slice(0,3000));setMode("schedule");};
  const [open, setOpen] = useState(false);
  const headerDock=useHeaderToolDock("proar-header-assistant-dock");
  const [topic, setTopic] = useState("ProAR");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [photos, setPhotos] = useState<PhotoAttachment[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [available, setAvailable] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [trainingOpen, setTrainingOpen] = useState(false);
  const [trainingEntries, setTrainingEntries] = useState<TrainingEntry[]>([]);
  const [learningSuggestions, setLearningSuggestions] = useState<LearningSuggestion[]>([]);
  const [learningDraft, setLearningDraft] = useState<LearningDraft | null>(null);
  const [learningPrivacyReviewed, setLearningPrivacyReviewed] = useState(false);
  const [canManageTraining, setCanManageTraining] = useState(false);
  const [trainingTopic, setTrainingTopic] = useState("Atendimento");
  const [trainingQuestion, setTrainingQuestion] = useState("");
  const [trainingAnswer, setTrainingAnswer] = useState("");
  const [editingTrainingId, setEditingTrainingId] = useState("");
  const [trainingBusy, setTrainingBusy] = useState(false);
  const [trainingError, setTrainingError] = useState("");
  const [trainingNotice, setTrainingNotice] = useState("");
  const [trainingBulkOpen, setTrainingBulkOpen] = useState(false);
  const [trainingBulkText, setTrainingBulkText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, busy, open]);
  useEffect(() => {
    let active = true;
    void fetch("/api/ai-assistant", { cache: "no-store" }).then(async response => {
      if (!response.ok) return;
      const result = await response.json();
      if (active) { setAvailable(result.authenticated === true); setConfigured(result.configured === true); }
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  // A base de conhecimento (~860 KB) só é baixada quando o assistente é aberto pela primeira vez.
  const knowledgeRequested = useRef(false);
  useEffect(() => {
    if (!open || mode!=="cloud" || knowledgeRequested.current) return;
    knowledgeRequested.current = true;
    void fetch("/api/ai-knowledge", { cache: "no-store" }).then(async response => {
      if (!response.ok) { knowledgeRequested.current = false; return; }
      const result = await response.json();
      {
        setTrainingEntries(Array.isArray(result.entries) ? result.entries : []);
        const canManage = result.canManage === true;
        setCanManageTraining(canManage);
        if (canManage) void fetch("/api/ai-knowledge/suggestions", { cache: "no-store" })
          .then(async pending => { if (pending.ok) { const queue = await pending.json(); setLearningSuggestions(Array.isArray(queue.suggestions) ? queue.suggestions : []); } })
          .catch(() => {});
      }
    }).catch(() => { knowledgeRequested.current = false; });
  }, [open,mode]);

  const openLearningSuggestion = (answerIndex: number) => {
    const source = [...messages.slice(0, answerIndex)].reverse().find(item => item.role === "user");
    if (!source || source.photos?.length) {
      setError("Para aprender com esta resposta, use uma dúvida em texto sem dados pessoais nem fotos de clientes.");
      return;
    }
    setLearningDraft({ question: source.content, answer: messages[answerIndex]?.content || "" });
    setLearningPrivacyReviewed(false);
    setTrainingError("");
    setTrainingNotice("");
  };

  const submitLearningSuggestion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!learningDraft || !learningPrivacyReviewed || trainingBusy) return;
    setTrainingBusy(true); setError(""); setTrainingError(""); setTrainingNotice("");
    try {
      const response = await fetch("/api/ai-knowledge/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, question: learningDraft.question.trim(), answer: learningDraft.answer.trim(), privacyReviewed: true }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível enviar a sugestão.");
      setLearningDraft(null);
      setLearningPrivacyReviewed(false);
      setError("");
      setTrainingNotice("Sugestão enviada à fila de revisão. Ela só entra no aprendizado depois da aprovação de um administrador.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Falha ao enviar a sugestão."); }
    finally { setTrainingBusy(false); }
  };

  const reviewLearningSuggestion = async (suggestion: LearningSuggestion, decision: "approve" | "reject") => {
    if (trainingBusy) return;
    setTrainingBusy(true); setTrainingError(""); setTrainingNotice("");
    try {
      const response = await fetch("/api/ai-knowledge/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "review", id: suggestion.id, decision }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível revisar a sugestão.");
      setLearningSuggestions(Array.isArray(result.suggestions) ? result.suggestions : []);
      if (decision === "approve") {
        const knowledge = await fetch("/api/ai-knowledge", { cache: "no-store" });
        if (knowledge.ok) {
          const latest = await knowledge.json();
          setTrainingEntries(Array.isArray(latest.entries) ? latest.entries : []);
        }
      }
      setTrainingNotice(decision === "approve" ? "Resposta aprovada e adicionada ao aprendizado da empresa." : "Sugestão recusada.");
    } catch (reason) { setTrainingError(reason instanceof Error ? reason.message : "Falha ao revisar."); }
    finally { setTrainingBusy(false); }
  };

  const addPhotos = async (fileList: FileList | null) => {
    const files = fileList ? Array.from(fileList) : [];
    if (!files.length) return;
    setError("");
    if (photos.length + files.length > 3) { setError("Anexe até três fotos por análise."); return; }
    setPhotoBusy(true);
    let next = [...photos];
    let totalBytes = next.reduce((sum, photo) => sum + photo.bytes, 0);
    try {
      for (const file of files) {
        if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) throw new Error("Use fotos JPG, PNG, WEBP ou GIF.");
        if (file.size > 12_000_000) throw new Error("Cada foto original deve ter até 12 MB.");
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, 2000 / bitmap.width, 2000 / bitmap.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) { bitmap.close(); throw new Error("Não foi possível preparar a foto neste navegador."); }
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        let blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.84));
        if (!blob) throw new Error("Não foi possível preparar a foto.");
        if (blob.size > 1_400_000) blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.72));
        if (!blob || blob.size > 1_400_000) throw new Error("Uma foto continua grande depois da redução. Envie uma imagem menor.");
        totalBytes += blob.size;
        if (totalBytes > 2_600_000) throw new Error("O conjunto de fotos passou de 2,6 MB. Remova uma foto ou reduza o tamanho.");
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Falha ao ler a foto."));
          reader.onerror = () => reject(new Error("Falha ao ler a foto."));
          reader.readAsDataURL(blob);
        });
        next = [...next, { id: Date.now().toString(36) + Math.random().toString(36).slice(2), name: file.name.slice(0, 100), dataUrl, bytes: blob.size }];
        setPhotos(next);
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível carregar a foto."); }
    finally {
      setPhotoBusy(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  const send = async (text = draft) => {
    const typedContent = text.trim();
    const selectedPhotos = photos;
    if ((!typedContent && !selectedPhotos.length) || busy || photoBusy) return;
    const content = typedContent || "Analise as fotos anexadas para ajudar o técnico. Descreva o que está visível, o que não é possível confirmar pela imagem e quais verificações seguras são recomendadas.";
    setError("");
    setDraft("");
    setPhotos([]);
    const next = [...messages, { role: "user" as const, content, photos: selectedPhotos }];
    setMessages(next);
    setBusy(true);
    try {
      const response = await fetch("/api/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: content, topic, history: messages.slice(-8).map(({ role, content: itemContent }) => ({ role, content: itemContent })), images: selectedPhotos.map(({ dataUrl }) => ({ dataUrl })) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível responder.");
      setMessages(current => [...current, { role: "assistant", content: String(result.answer || "") }]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao consultar o ChatGPT.");
      setMessages(current => current.filter((item, index) => !(index === current.length - 1 && item.role === "user" && item.content === content)));
      setDraft(typedContent);
      setPhotos(selectedPhotos);
    } finally { setBusy(false); }
  };

  const saveTraining = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!trainingQuestion.trim() || !trainingAnswer.trim() || trainingBusy) return;
    setTrainingBusy(true); setTrainingError(""); setTrainingNotice("");
    try {
      const response = await fetch("/api/ai-knowledge", {
        method: editingTrainingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingTrainingId || undefined, topic: trainingTopic, question: trainingQuestion.trim(), answer: trainingAnswer.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível salvar o exemplo.");
      setTrainingEntries(current => editingTrainingId
        ? current.map(entry => entry.id === result.entry.id ? result.entry : entry)
        : [result.entry, ...current]);
      setTrainingQuestion(""); setTrainingAnswer(""); setEditingTrainingId("");
      setTrainingNotice("Exemplo aprovado salvo. O assistente poderá usá-lo quando a dúvida for relacionada.");
    } catch (reason) { setTrainingError(reason instanceof Error ? reason.message : "Falha ao salvar."); }
    finally { setTrainingBusy(false); }
  };

  const importTrainingBatch = async () => {
    if (!trainingBulkText.trim() || trainingBusy) return;
    let parsed: unknown;
    try { parsed = JSON.parse(trainingBulkText); }
    catch { setTrainingError("O conteúdo não está em JSON válido."); return; }
    const entries = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" && Array.isArray((parsed as { entries?: unknown }).entries) ? (parsed as { entries: unknown[] }).entries : [];
    if (!entries.length || entries.length > 100) { setTrainingError("Importe de 1 a 100 exemplos por lote."); return; }
    setTrainingBusy(true); setTrainingError(""); setTrainingNotice("");
    try {
      const response = await fetch("/api/ai-knowledge/bulk", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível importar o lote.");
      const saved = Array.isArray(result.entries) ? result.entries as TrainingEntry[] : [];
      setTrainingEntries(current => [...saved, ...current]);
      setTrainingBulkText("");
      setTrainingNotice(`${result.savedCount} exemplos importados. Eles já podem orientar respostas quando forem pertinentes.`);
    } catch (reason) { setTrainingError(reason instanceof Error ? reason.message : "Falha ao importar o lote."); }
    finally { setTrainingBusy(false); }
  };

  const refineTrainingAnswer = async () => {
    if (!trainingQuestion.trim() || !trainingAnswer.trim() || busy || trainingBusy) return;
    setTrainingBusy(true); setTrainingError(""); setTrainingNotice("");
    try {
      const message = `Melhore a redação da resposta aprovada abaixo para ficar clara, profissional e natural para um cliente da PolarTech. Preserve o sentido e todos os valores e condições informados. Não acrescente fatos, preços, garantias ou promessas. Retorne somente a resposta revisada.\n\nDúvida: ${trainingQuestion.trim()}\nResposta aprovada para revisar: ${trainingAnswer.trim()}`;
      const response = await fetch("/api/ai-assistant", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, topic: trainingTopic, history: [] }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível melhorar o texto.");
      setTrainingAnswer(String(result.answer || "").slice(0, 1600));
      setTrainingNotice("Revise a sugestão e salve somente se estiver correta.");
    } catch (reason) { setTrainingError(reason instanceof Error ? reason.message : "Falha ao melhorar o texto."); }
    finally { setTrainingBusy(false); }
  };

  const editTraining = (entry: TrainingEntry) => {
    setEditingTrainingId(entry.id); setTrainingTopic(entry.topic); setTrainingQuestion(entry.question); setTrainingAnswer(entry.answer);
    setTrainingError(""); setTrainingNotice("");
  };

  const removeTraining = async (id: string) => {
    if (!window.confirm("Remover este exemplo da memória da IA?")) return;
    setTrainingBusy(true); setTrainingError(""); setTrainingNotice("");
    try {
      const response = await fetch(`/api/ai-knowledge?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível remover o exemplo.");
      setTrainingEntries(Array.isArray(result.entries) ? result.entries : []);
      if (editingTrainingId === id) { setEditingTrainingId(""); setTrainingQuestion(""); setTrainingAnswer(""); }
      setTrainingNotice("Exemplo removido da memória da IA.");
    } catch (reason) { setTrainingError(reason instanceof Error ? reason.message : "Falha ao remover."); }
    finally { setTrainingBusy(false); }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); }
  };

  const launcher=(available||companyId)?<button type="button" className={headerDock?"header-tool-button proar-context-tool":styles.launcher} onClick={() => { setOpen(true); window.setTimeout(() => inputRef.current?.focus(), 0); }} aria-label="Abrir ProAR IA" title="Abrir ProAR IA"><Bot size={18}/>{!headerDock&&<><span>ProAR IA</span><MessageCircle size={15}/></>}</button>:null;
  return <>{headerDock&&!open&&launcher?createPortal(launcher,headerDock):null}<div className={`${styles.root} proar-assistant-float`}>
    {open ? <section className={styles.panel} role="dialog" aria-label="ProAR IA" aria-modal="false">
      <header className={styles.header}>
        <div className={styles.identity}><span className={styles.mark}><Sparkles size={17}/></span><div><h2>ProAR IA</h2><p>Assistente da sua operação</p></div></div>
        <div className={styles.headerActions}>
          <button type="button" className={styles.iconButton} title="Nova conversa" aria-label="Limpar conversa" onClick={() => { setInternalReset(v=>v+1); setScheduleText(""); setBudgetText(""); setTechnicalText(""); setMessages([]); setError(""); setDraft(""); setPhotos([]); }}><Eraser size={15}/></button>
          <button type="button" className={styles.iconButton} title="Fechar" aria-label="Fechar assistente" onClick={() => setOpen(false)}><X size={17}/></button>
        </div>
      </header>
      {companyId&&<div className={styles.internalModes} style={{gridTemplateColumns:"repeat("+(3+Number(Boolean(schedule))+Number(Boolean(budget)))+",minmax(0,1fr))"}}><button type="button" aria-pressed={mode==="internal"} onClick={()=>setMode("internal")}>Consultar</button>{schedule&&<button type="button" aria-pressed={mode==="schedule"} onClick={()=>openSchedule()}>Agendar OS</button>}{budget&&<button type="button" aria-pressed={mode==="budget"} onClick={()=>openBudget()}>Orçamento</button>}<button type="button" aria-pressed={mode==="technical"} onClick={()=>openTechnical()}>Acervo</button><button type="button" aria-pressed={mode==="cloud"} onClick={()=>setMode("cloud")}>ChatGPT</button></div>}
      {companyId&&mode==="internal"?<InternalAssistant key={companyId} companyId={companyId} reset={internalReset} onSchedule={schedule?openSchedule:undefined} onBudget={budget?openBudget:undefined} onTechnical={openTechnical}/>:companyId&&mode==="technical"?<div className={styles.messages}><TechnicalCodeLookup key={JSON.stringify([companyId,internalReset,technicalText])} companyId={companyId} initialText={technicalText}/></div>:companyId&&mode==="budget"?<div className={styles.messages}>{budget?.ready?<BudgetAssistant key={JSON.stringify([companyId,internalReset,budgetText])} initialText={budgetText} customers={budget.customers} catalog={budget.catalog} onPrepare={seed=>{if(!budget.onPrepare(seed))return false;setOpen(false);return true;}}/>:<p className={styles.error} role="status">Atualize o sistema para consultar o cadastro. Feche o orçamento que estiver em edição antes de preparar outro.</p>}</div>:companyId&&mode==="schedule"?<><div className={styles.messages+" "+styles.schedulePanel}>{schedule?.ready?<><div className={styles.welcome}><strong>Prepare uma OS com texto ou voz</strong>Revise os dados, escolha o cadastro e confira a disponibilidade. Nada será gravado até você confirmar no formulário de OS. Mensagens automáticas ficam desativadas por padrão.</div><QuickScheduleAssistant key={JSON.stringify([companyId,internalReset,scheduleText])} initialText={scheduleText} customers={schedule.customers} technicians={schedule.technicians} existingOrder={schedule.existingOrder?key=>{const existing=schedule.existingOrder?.(key);return existing?{id:existing.id,open:()=>{existing.open();setOpen(false);}}:undefined;}:undefined} onCreate={seed=>{if(schedule.onPrepare({...seed,suppressCommunication:true}))setOpen(false);else setError("Não foi possível abrir a revisão. Feche a janela aberta ou atualize os dados.");}}/></>:<p className={styles.error} role="status">Conecte-se e atualize a base para preparar uma OS com segurança, ou verifique suas permissões.</p>}</div>{error&&<p className={styles.error} role="alert">{error}</p>}</>:<>
      <div className={styles.topic}><label className={styles.topicSelect}><span className="sr-only">Área de ajuda</span><select value={topic} onChange={event => setTopic(event.target.value)}><option>ProAR</option><option>Climatização</option><option>Técnicos</option><option>Atendimento</option><option>Comercial</option><option>Licitações</option><option>Relatórios</option><option>Laudos</option></select></label>{canManageTraining && <button type="button" className={styles.trainingToggle} onClick={() => { const nextOpen = !trainingOpen; setTrainingOpen(nextOpen); setTrainingError(""); setTrainingNotice(""); if (nextOpen && canManageTraining) void fetch("/api/ai-knowledge/suggestions", { cache: "no-store" }).then(async response => { if (response.ok) { const result = await response.json(); setLearningSuggestions(Array.isArray(result.suggestions) ? result.suggestions : []); } }).catch(() => {}); }}>{trainingOpen ? "Voltar ao chat" : "Ensinar IA"}</button>}</div>
      <div className={styles.messages} aria-live="polite">
        {trainingOpen ? <div className={styles.training}>
          <div className={styles.welcome}><strong>Ensinar a IA com uma resposta aprovada</strong>Registre uma dúvida e a resposta que a equipe deseja usar. O assistente consultará exemplos relacionados para redigir novas respostas.</div>
          <form className={styles.trainingForm} onSubmit={saveTraining}>
            <label className={styles.trainingField}>Área<select value={trainingTopic} onChange={event => setTrainingTopic(event.target.value)}><option>Atendimento</option><option>ProAR</option><option>Climatização</option><option>Comercial</option><option>Licitações</option><option>Relatórios</option><option>Laudos</option><option>Técnicos</option><option>Geral</option></select></label>
            <label className={styles.trainingField}>Dúvida ou situação<textarea value={trainingQuestion} onChange={event => setTrainingQuestion(event.target.value)} maxLength={600} rows={3} placeholder="Ex.: O que está incluído na instalação de 12.000 BTUs?" required /></label>
            <label className={styles.trainingField}>Resposta aprovada<textarea value={trainingAnswer} onChange={event => setTrainingAnswer(event.target.value)} maxLength={1600} rows={5} placeholder="Escreva a resposta correta da PolarTech..." required /></label>
            <div className={styles.trainingActions}><button type="button" className={styles.trainingSecondary} onClick={() => void refineTrainingAnswer()} disabled={!configured || trainingBusy || !trainingQuestion.trim() || !trainingAnswer.trim()} title={!configured ? "Configure a chave OpenAI para usar a formulação de texto" : "A chamada à IA pode gerar custo de API"}><Sparkles size={14}/>{trainingBusy ? "Processando..." : "Melhorar texto com IA"}</button><button type="submit" className={styles.trainingPrimary} disabled={trainingBusy || !trainingQuestion.trim() || !trainingAnswer.trim()}>{trainingBusy ? "Salvando..." : editingTrainingId ? "Atualizar exemplo" : "Salvar exemplo"}</button>{editingTrainingId && <button type="button" className={styles.trainingSecondary} onClick={() => { setEditingTrainingId(""); setTrainingQuestion(""); setTrainingAnswer(""); }}>Cancelar</button>}</div>
          </form>
          {trainingError && <p className={styles.error} role="alert">{trainingError}</p>}{trainingNotice && <p className={styles.trainingNotice} role="status">{trainingNotice}</p>}
          <div className={styles.trainingActions}><button type="button" className={styles.trainingSecondary} onClick={() => { setTrainingBulkOpen(value => !value); setTrainingError(""); setTrainingNotice(""); }}>{trainingBulkOpen ? "Fechar importação em lote" : "Importar lote JSON"}</button></div>
          {trainingBulkOpen && <div className={styles.trainingForm}><p>Importe até 100 exemplos por vez. Formato: uma lista de objetos com <code>topic</code>, <code>question</code> e <code>answer</code>. Dúvidas repetidas serão recusadas.</p><label className={styles.trainingField}>Exemplos em JSON<textarea value={trainingBulkText} onChange={event => setTrainingBulkText(event.target.value)} maxLength={500000} rows={8} placeholder={'[{"topic":"Atendimento","question":"...","answer":"..."}]'} /></label><button type="button" className={styles.trainingPrimary} onClick={() => void importTrainingBatch()} disabled={trainingBusy || !trainingBulkText.trim()}>{trainingBusy ? "Importando..." : "Importar até 100 exemplos"}</button></div>}
          <section className={styles.learningQueue}>
            <strong>Sugestões das conversas ({learningSuggestions.length})</strong>
            <p>Revise cada exemplo antes de incluí-lo. Os dados de contato mais comuns são removidos automaticamente; confirme também nomes, endereços e informações do cliente.</p>
            {learningSuggestions.length ? learningSuggestions.map(suggestion => <article key={suggestion.id} className={styles.trainingItem}>
              <div><span>{suggestion.topic} · enviado por {suggestion.createdBy}</span><strong>{suggestion.question}</strong><p>{suggestion.answer}</p></div>
              <div className={styles.trainingItemActions}><button type="button" className={styles.trainingPrimary} disabled={trainingBusy} onClick={() => void reviewLearningSuggestion(suggestion, "approve")}>Aprovar</button><button type="button" className={styles.trainingSecondary} disabled={trainingBusy} onClick={() => void reviewLearningSuggestion(suggestion, "reject")}>Recusar</button></div>
            </article>) : <p className={styles.trainingEmpty}>Nenhuma sugestão aguardando revisão.</p>}
          </section>
          <div className={styles.trainingList}><strong>Exemplos aprovados ({trainingEntries.length}/1600)</strong>{trainingEntries.length ? trainingEntries.map(entry => <article key={entry.id} className={styles.trainingItem}><div><span>{entry.topic}</span><strong>{entry.question}</strong><p>{entry.answer}</p></div><div className={styles.trainingItemActions}><button type="button" className={styles.iconButton} aria-label="Editar exemplo" title="Editar" onClick={() => editTraining(entry)}><Pencil size={14}/></button><button type="button" className={styles.iconButton} aria-label="Remover exemplo" title="Remover" disabled={trainingBusy} onClick={() => void removeTraining(entry.id)}><Trash2 size={14}/></button></div></article>) : <p className={styles.trainingEmpty}>Ainda não há exemplos. Os exemplos aprovados ficam restritos à empresa ativa.</p>}</div>
          <p className={styles.trainingFootnote}>Exemplos aprovados ficam restritos à empresa. Sugestões de conversas exigem revisão e aprovação de administrador; elas não treinam o modelo automaticamente. Melhorar texto e pedir respostas ao ChatGPT envia o conteúdo necessário à OpenAI e pode gerar custo.</p>
        </div> : <>
      
        {learningDraft && <form className={styles.learningDraft} onSubmit={submitLearningSuggestion}>
          <strong>Revisar sugestão de aprendizado</strong>
          <p>Envie somente uma dúvida e uma resposta reutilizáveis. Não inclua nomes, contatos, endereços, números de documentos, fotos ou dados específicos de clientes.</p>
          <label className={styles.trainingField}>Dúvida<textarea value={learningDraft.question} onChange={event => setLearningDraft(current => current ? { ...current, question: event.target.value } : current)} maxLength={600} rows={3} required /></label>
          <label className={styles.trainingField}>Resposta<textarea value={learningDraft.answer} onChange={event => setLearningDraft(current => current ? { ...current, answer: event.target.value } : current)} maxLength={1600} rows={5} required /></label>
          <label className={styles.learningPrivacy}><input type="checkbox" checked={learningPrivacyReviewed} onChange={event => setLearningPrivacyReviewed(event.target.checked)} />Revisei e removi dados pessoais e informações identificáveis do cliente.</label>
          <div className={styles.trainingActions}><button className={styles.trainingPrimary} type="submit" disabled={!learningPrivacyReviewed || trainingBusy}>Enviar para revisão</button><button className={styles.trainingSecondary} type="button" onClick={() => setLearningDraft(null)}>Cancelar</button></div>
        </form>}
        {!configured && <p className={styles.error} role="status">A chave da OpenAI ainda não está configurada para esta empresa. Um administrador deve acessar Configurações → Inteligência Artificial.</p>}
        {!messages.length && <div className={styles.welcome}><strong>Olá! Como posso ajudar?</strong>Posso explicar como usar o sistema, revisar mensagens, resumir textos e ajudar com dúvidas de climatização. Cole apenas as informações necessárias.</div>}
        {messages.map((message, index) => <div key={`${index}-${message.role}`} className={`${styles.message} ${message.role === "user" ? styles.user : styles.assistant}`}>{message.photos?.length ? <div className={styles.messagePhotos}>{message.photos.map(photo => <img key={photo.id} src={photo.dataUrl} alt={`Foto enviada: ${photo.name}`} loading="lazy" />)}</div> : null}{message.content}{message.role === "assistant" && messages.slice(0, index).some(item => item.role === "user") && <button type="button" className={styles.learnFromConversation} onClick={() => openLearningSuggestion(index)}>Sugerir para o aprendizado</button>}</div>)}
        {!messages.length && <div className={styles.prompts}>{suggestions.map(item => <button type="button" key={item} onClick={() => void send(item)}>{item}</button>)}</div>}
        {busy && <div className={`${styles.message} ${styles.assistant}`}><LoaderCircle size={14} className="spin"/> Consultando...</div>}
        <div ref={endRef}/>
      </>}
      </div>
      {error && !trainingOpen && <p className={styles.error} role="alert">{error}</p>}
      {!trainingOpen && trainingNotice && <p className={styles.trainingNotice} role="status">{trainingNotice}</p>}
      <p className={styles.notice}>{trainingOpen ? "Somente administradores podem ensinar ou remover exemplos. Melhorar texto com IA usa a credencial OpenAI da empresa." : "A IA não consulta cadastros nem altera dados. Fotos enviadas são analisadas pela OpenAI e podem aumentar o custo; evite rostos e documentos pessoais. Revise as respostas antes de usá-las."}</p>
      {!trainingOpen && <form className={styles.composer} onSubmit={event => { event.preventDefault(); void send(); }}>
        <input ref={photoInputRef} className={styles.photoInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={event => void addPhotos(event.currentTarget.files)} aria-label="Selecionar fotos para análise" />
        {photos.length > 0 && <div className={styles.photoTray}>{photos.map(photo => <div className={styles.photoPreview} key={photo.id}><img src={photo.dataUrl} alt={`Prévia: ${photo.name}`} /><button type="button" aria-label={`Remover foto ${photo.name}`} title="Remover foto" onClick={() => setPhotos(current => current.filter(item => item.id !== photo.id))}><X size={12}/></button></div>)}</div>}
        <button type="button" className={styles.photoButton} onClick={() => photoInputRef.current?.click()} disabled={!configured || busy || photoBusy || photos.length >= 3} aria-label="Anexar foto" title={photoBusy ? "Preparando foto..." : "Anexar foto"}><ImagePlus size={18}/></button>
        <textarea ref={inputRef} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={handleKeyDown} placeholder={configured ? (photos.length ? "Descreva o que o técnico quer verificar..." : "Escreva a dúvida ou anexe uma foto...") : "Configure a chave da OpenAI primeiro"} maxLength={2500} aria-label="Pergunte ao Assistente ChatGPT" disabled={!configured || photoBusy} />
        <button type="submit" className={styles.send} disabled={!configured || busy || photoBusy || (!draft.trim() && !photos.length)} aria-label="Enviar pergunta ou fotos"><Send size={17}/></button>
      </form>}
      </>}
    </section> : headerDock ? null : launcher}
  </div></>;
}
