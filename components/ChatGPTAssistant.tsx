"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Bot, Eraser, LoaderCircle, MessageCircle, Pencil, Send, Sparkles, Trash2, X } from "lucide-react";
import styles from "./ChatGPTAssistant.module.css";

type Message = { role: "user" | "assistant"; content: string };
type TrainingEntry = { id: string; topic: string; question: string; answer: string; updatedAt: string; updatedBy: string };
const suggestions = ["Como usar a agenda do ProAR?", "Revise este texto para um cliente", "Resuma estas informações", "Explique este problema de climatização"];

export function ChatGPTAssistant() {
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState("ProAR");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [available, setAvailable] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [trainingOpen, setTrainingOpen] = useState(false);
  const [trainingEntries, setTrainingEntries] = useState<TrainingEntry[]>([]);
  const [canManageTraining, setCanManageTraining] = useState(false);
  const [trainingTopic, setTrainingTopic] = useState("Atendimento");
  const [trainingQuestion, setTrainingQuestion] = useState("");
  const [trainingAnswer, setTrainingAnswer] = useState("");
  const [editingTrainingId, setEditingTrainingId] = useState("");
  const [trainingBusy, setTrainingBusy] = useState(false);
  const [trainingError, setTrainingError] = useState("");
  const [trainingNotice, setTrainingNotice] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, busy, open]);
  useEffect(() => {
    let active = true;
    void fetch("/api/ai-assistant", { cache: "no-store" }).then(async response => {
      if (!response.ok) return;
      const result = await response.json();
      if (active) { setAvailable(result.authenticated === true); setConfigured(result.configured === true); }
    }).catch(() => {});
    void fetch("/api/ai-knowledge", { cache: "no-store" }).then(async response => {
      if (!response.ok) return;
      const result = await response.json();
      if (active) { setTrainingEntries(Array.isArray(result.entries) ? result.entries : []); setCanManageTraining(result.canManage === true); }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const send = async (text = draft) => {
    const content = text.trim();
    if (!content || busy) return;
    setError("");
    setDraft("");
    const next = [...messages, { role: "user" as const, content }];
    setMessages(next);
    setBusy(true);
    try {
      const response = await fetch("/api/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: content, topic, history: messages.slice(-8) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível responder.");
      setMessages(current => [...current, { role: "assistant", content: String(result.answer || "") }]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Falha ao consultar o ChatGPT.");
      setMessages(current => current.filter((item, index) => !(index === current.length - 1 && item.role === "user" && item.content === content)));
      setDraft(content);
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

  return <div className={styles.root}>
    {open ? <section className={styles.panel} role="dialog" aria-label="Assistente ChatGPT do ProAR" aria-modal="false">
      <header className={styles.header}>
        <div className={styles.identity}><span className={styles.mark}><Sparkles size={17}/></span><div><h2>Assistente ChatGPT</h2><p>Ajuda e rascunhos para sua operação</p></div></div>
        <div className={styles.headerActions}>
          <button type="button" className={styles.iconButton} title="Nova conversa" aria-label="Limpar conversa" onClick={() => { setMessages([]); setError(""); setDraft(""); }}><Eraser size={15}/></button>
          <button type="button" className={styles.iconButton} title="Fechar" aria-label="Fechar assistente" onClick={() => setOpen(false)}><X size={17}/></button>
        </div>
      </header>
      <div className={styles.topic}><label className={styles.topicSelect}><span className="sr-only">Área de ajuda</span><select value={topic} onChange={event => setTopic(event.target.value)}><option>ProAR</option><option>Climatização</option><option>Atendimento</option><option>Comercial</option><option>Licitações</option><option>Relatórios</option><option>Laudos</option></select></label>{canManageTraining && <button type="button" className={styles.trainingToggle} onClick={() => { setTrainingOpen(value => !value); setTrainingError(""); setTrainingNotice(""); }}>{trainingOpen ? "Voltar ao chat" : "Ensinar IA"}</button>}</div>
      <div className={styles.messages} aria-live="polite">
        {trainingOpen ? <div className={styles.training}>
          <div className={styles.welcome}><strong>Ensinar a IA com uma resposta aprovada</strong>Registre uma dúvida e a resposta que a equipe deseja usar. O assistente consultará exemplos relacionados para redigir novas respostas.</div>
          <form className={styles.trainingForm} onSubmit={saveTraining}>
            <label className={styles.trainingField}>Área<select value={trainingTopic} onChange={event => setTrainingTopic(event.target.value)}><option>Atendimento</option><option>ProAR</option><option>Climatização</option><option>Comercial</option><option>Licitações</option><option>Relatórios</option><option>Laudos</option><option>Geral</option></select></label>
            <label className={styles.trainingField}>Dúvida ou situação<textarea value={trainingQuestion} onChange={event => setTrainingQuestion(event.target.value)} maxLength={600} rows={3} placeholder="Ex.: O que está incluído na instalação de 12.000 BTUs?" required /></label>
            <label className={styles.trainingField}>Resposta aprovada<textarea value={trainingAnswer} onChange={event => setTrainingAnswer(event.target.value)} maxLength={1600} rows={5} placeholder="Escreva a resposta correta da PolarTech..." required /></label>
            <div className={styles.trainingActions}><button type="button" className={styles.trainingSecondary} onClick={() => void refineTrainingAnswer()} disabled={!configured || trainingBusy || !trainingQuestion.trim() || !trainingAnswer.trim()} title={!configured ? "Configure a chave OpenAI para usar a formulação de texto" : "A chamada à IA pode gerar custo de API"}><Sparkles size={14}/>{trainingBusy ? "Processando..." : "Melhorar texto com IA"}</button><button type="submit" className={styles.trainingPrimary} disabled={trainingBusy || !trainingQuestion.trim() || !trainingAnswer.trim()}>{trainingBusy ? "Salvando..." : editingTrainingId ? "Atualizar exemplo" : "Salvar exemplo"}</button>{editingTrainingId && <button type="button" className={styles.trainingSecondary} onClick={() => { setEditingTrainingId(""); setTrainingQuestion(""); setTrainingAnswer(""); }}>Cancelar</button>}</div>
          </form>
          {trainingError && <p className={styles.error} role="alert">{trainingError}</p>}{trainingNotice && <p className={styles.trainingNotice} role="status">{trainingNotice}</p>}
          <div className={styles.trainingList}><strong>Exemplos aprovados ({trainingEntries.length}/100)</strong>{trainingEntries.length ? trainingEntries.map(entry => <article key={entry.id} className={styles.trainingItem}><div><span>{entry.topic}</span><strong>{entry.question}</strong><p>{entry.answer}</p></div><div className={styles.trainingItemActions}><button type="button" className={styles.iconButton} aria-label="Editar exemplo" title="Editar" onClick={() => editTraining(entry)}><Pencil size={14}/></button><button type="button" className={styles.iconButton} aria-label="Remover exemplo" title="Remover" disabled={trainingBusy} onClick={() => void removeTraining(entry.id)}><Trash2 size={14}/></button></div></article>) : <p className={styles.trainingEmpty}>Ainda não há exemplos. Os exemplos aprovados ficam restritos à empresa ativa.</p>}</div>
          <p className={styles.trainingFootnote}>Não inclua dados pessoais de clientes. Salvar exemplos não chama a API. Melhorar texto e pedir respostas ao ChatGPT envia o conteúdo necessário à OpenAI e pode gerar custo; a IA não aprende automaticamente com conversas nem altera o modelo.</p>
        </div> : <>
      
        {!configured && <p className={styles.error} role="status">A chave da OpenAI ainda não está configurada para esta empresa. Um administrador deve acessar Configurações → Inteligência Artificial.</p>}
        {!messages.length && <div className={styles.welcome}><strong>Olá! Como posso ajudar?</strong>Posso explicar como usar o sistema, revisar mensagens, resumir textos e ajudar com dúvidas de climatização. Cole apenas as informações necessárias.</div>}
        {messages.map((message, index) => <div key={`${index}-${message.role}`} className={`${styles.message} ${message.role === "user" ? styles.user : styles.assistant}`}>{message.content}</div>)}
        {!messages.length && <div className={styles.prompts}>{suggestions.map(item => <button type="button" key={item} onClick={() => void send(item)}>{item}</button>)}</div>}
        {busy && <div className={`${styles.message} ${styles.assistant}`}><LoaderCircle size={14} className="spin"/> Consultando...</div>}
        <div ref={endRef}/>
      </>}
      </div>
      {error && !trainingOpen && <p className={styles.error} role="alert">{error}</p>}
      <p className={styles.notice}>{trainingOpen ? "Somente administradores podem ensinar ou remover exemplos. Melhorar texto com IA usa a credencial OpenAI da empresa." : "A IA não consulta cadastros nem altera ou envia dados. Revise as respostas antes de usá-las. A conversa não é salva no ProAR."}</p>
      {!trainingOpen && <form className={styles.composer} onSubmit={event => { event.preventDefault(); void send(); }}>
        <textarea ref={inputRef} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={handleKeyDown} placeholder={configured ? "Escreva sua pergunta..." : "Configure a chave da OpenAI primeiro"} maxLength={2500} aria-label="Pergunte ao Assistente ChatGPT" disabled={!configured} />
        <button type="submit" className={styles.send} disabled={!configured || busy || !draft.trim()} aria-label="Enviar pergunta"><Send size={17}/></button>
      </form>}
    </section> : available ? <button type="button" className={styles.launcher} onClick={() => { setOpen(true); window.setTimeout(() => inputRef.current?.focus(), 0); }} aria-label="Abrir Assistente ChatGPT"><Bot size={18}/><span>ChatGPT</span><MessageCircle size={15}/></button> : null}
  </div>;
}
