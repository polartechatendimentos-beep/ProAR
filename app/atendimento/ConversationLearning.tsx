"use client";
import {useState} from "react";
import type {ChatConversation} from "@/lib/chatdesk-local";
import {learningTopics,reviewableLearningExamples,validateLearnedFaqs,type LearnedFaq,type LearningTopic} from "@/lib/proar-attendance-learning";
import styles from "./workspace.module.css";

export function ConversationLearning({chat,accountNumber,entries,onDraft}:{chat:ChatConversation;accountNumber:string;entries:LearnedFaq[];onDraft:(rows:LearnedFaq[])=>void}){
 const examples=reviewableLearningExamples(chat,accountNumber);
 const [source,setSource]=useState(""),[topic,setTopic]=useState<LearningTopic>("Serviços"),[question,setQuestion]=useState(""),[answer,setAnswer]=useState(""),[reviewed,setReviewed]=useState(false),[error,setError]=useState("");
 const chosen=examples.find(v=>v.id===source);
 function edit(fn:()=>void){fn();setReviewed(false);setError("");}
 function add(){
  if(!chosen||!reviewed||entries.length>=50)return;
  try{
   const id=crypto.randomUUID(),rows=validateLearnedFaqs([...entries,{id,topic,question,answer,enabled:true}]);
   onDraft(rows.map(row=>row.id===id?{...row,reviewRequested:true}:row));setReviewed(false);setQuestion("");setAnswer("");setError("");
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível preparar o aprendizado.");}
 }
 return <details className={`${styles.panel} ${styles.conversationLearning}`}><summary aria-label="Aprender com esta conversa">Aprender com esta conversa <span>{examples.length} referência(s)</span></summary>
  <p>Use uma resposta humana de um atendimento concluído como referência. O conteúdo original não entra na base da IA. Só a pergunta e a resposta gerais revisadas poderão ser incluídas, após salvar.</p>
  {!examples.length?<small>Conclua um atendimento com resposta humana confirmada nesta conta para revisar o aprendizado.</small>:<>
   <label>Resposta humana para revisar<select aria-label="Resposta humana para revisar" value={source} onChange={e=>edit(()=>{setSource(e.target.value);setQuestion("");setAnswer("");})}><option value="">Escolher exemplo</option>{examples.map((item,i)=><option key={item.id} value={item.id}>Resposta {i+1} · {new Date(item.at).toLocaleString("pt-BR")}</option>)}</select></label>
   {chosen&&<><div className={styles.routingReview}><strong>Referência interna, não será cadastrada</strong><p><b>Cliente:</b> {chosen.question}</p><p><b>Equipe:</b> {chosen.answer}</p></div>
    <label>Categoria<select value={topic} onChange={e=>edit(()=>setTopic(e.target.value as LearningTopic))}>{learningTopics.map(v=><option key={v}>{v}</option>)}</select></label>
    <label>Pergunta geral (reescreva sem dados do cliente)<input aria-label="Pergunta geral sem dados do cliente" maxLength={140} value={question} onChange={e=>edit(()=>setQuestion(e.target.value))} placeholder="Ex.: Vocês fazem PMOC?"/></label>
    <label>Resposta válida para qualquer cliente<textarea aria-label="Resposta válida para qualquer cliente" maxLength={400} rows={3} value={answer} onChange={e=>edit(()=>setAnswer(e.target.value))} placeholder="Escreva somente uma informação geral já confirmada pela empresa."/></label>
    <small>Não cadastre preços, diagnósticos, garantias, horários reservados, telefones ou dados pessoais. A IA continua consultando os módulos oficiais para operações.</small>
    <label><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> Revisei: a resposta é geral, correta e não contém dados pessoais.</label>
    {error&&<p role="alert">{error}</p>}
    <button type="button" disabled={!reviewed||!question.trim()||!answer.trim()||entries.length>=50} onClick={add}>Adicionar à base em rascunho</button>
    <small>Será necessário salvar a configuração antes de usar no atendimento.</small>
   </>}
  </>}
 </details>;
}
