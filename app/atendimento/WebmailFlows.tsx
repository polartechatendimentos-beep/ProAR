"use client";

import {useState} from "react";
import {ArrowRight, Inbox, ListFilter, MessageSquareText, Workflow} from "lucide-react";
import {evaluateMailFlow,flowTextMax,flowWordsMax,mailFlowCatalog,validateMailFlows,type MailFlow,type MailFlowsConfig} from "@/lib/webmail-flows";
import styles from "./webmail.module.css";
import {WebmailCampaignDraft} from "./WebmailCampaignDraft";

const path="/api/atendimento/webmail/fluxos";
export async function mailFlowConfig(companyId:string,signal:AbortSignal,config?:MailFlowsConfig):Promise<MailFlowsConfig>{
 const response=await fetch(path,{signal,cache:"no-store",method:config?"POST":"GET",
  headers:{"X-Proar-Company-ID":companyId,...(config?{"Content-Type":"application/json"}:{})},
  ...(config?{body:JSON.stringify(config)}:{})});
 const data=await response.json();
 if(!response.ok)throw new Error(data.error||"Não foi possível acessar os fluxos.");
 return {revision:data.revision,rules:validateMailFlows(data.rules)};
}

export function WebmailFlowEditor({config,companyId,companyName,onSave}:{config:MailFlowsConfig;companyId:string;companyName:string;onSave:(config:MailFlowsConfig)=>void}){
 const [selected,setSelected]=useState<MailFlow["id"]>("orcamento");
 const [rules,setRules]=useState(config.rules);
 const [subject,setSubject]=useState("Gostaria de um orçamento");
 const [body,setBody]=useState("");
 const [busy,setBusy]=useState(false);
 const [feedback,setFeedback]=useState("");
 const item=mailFlowCatalog.find(i=>i.id===selected)!;
 const rule=rules.find(r=>r.id===selected)!;
 const update=(value:Partial<MailFlow>)=>setRules(previous=>previous.map(r=>r.id===selected?{...r,...value}:r));
 const result=evaluateMailFlow(rules,{subject,text:body},companyName);
 const dirty=JSON.stringify(rules)!==JSON.stringify(config.rules);
 const save=async()=>{
  if(!dirty||busy)return;
  setBusy(true);setFeedback("");
  try{
   const next=await mailFlowConfig(companyId,AbortSignal.timeout(15000),{revision:config.revision,rules:validateMailFlows(rules)});
   setRules(next.rules);onSave(next);setFeedback("Fluxos salvos. Nenhum e-mail foi enviado.");
  }catch(error){setFeedback(error instanceof Error?error.message:"Não foi possível salvar.");}
  finally{setBusy(false);}
 };
 return <details className={styles.flowEditor}>
   <summary><Workflow size={17} aria-hidden="true"/> Fluxos de e-mail <small>Revisão antes do envio</small></summary>
   <p>As regras são compartilhadas pelas caixas desta empresa. Elas sugerem respostas ao abrir uma mensagem, mas não enviam nem encaminham e-mails.</p>
   <div className={styles.flowSteps} aria-label="Etapas do fluxo">
     <span><Inbox size={16} aria-hidden="true"/> E-mail recebido</span><ArrowRight size={15} aria-hidden="true"/><span><ListFilter size={16} aria-hidden="true"/> Palavras-chave</span><ArrowRight size={15} aria-hidden="true"/><span><MessageSquareText size={16} aria-hidden="true"/> Rascunho ou revisão</span>
   </div>
   <div className={styles.flowGrid}>
     <fieldset disabled={busy}>
       <legend>Configurar fluxo</legend>
       <label>Categoria<select value={selected} onChange={e=>setSelected(e.target.value as MailFlow["id"])}>{mailFlowCatalog.map(flow=><option key={flow.id} value={flow.id}>{flow.name}</option>)}</select></label>
       <label><input type="checkbox" checked={rule.enabled} onChange={e=>update({enabled:e.target.checked})}/> {item.human?"Usar palavras-chave adicionais":"Sugerir rascunho neste fluxo"}</label>
       <label>Palavras-chave<textarea rows={2} maxLength={flowWordsMax} value={rule.words} onChange={e=>update({words:e.target.value})}/></label>
       <small>Separe as palavras ou expressões com vírgula.</small>
       {item.human?<p>Este assunto sempre exige revisão da equipe. As palavras de segurança continuam valendo.</p>:<label>Texto do rascunho<textarea rows={6} maxLength={flowTextMax} value={rule.text} onChange={e=>update({text:e.target.value})}/><small>Use {"{{empresa_nome}}"} para inserir o nome da empresa.</small></label>}
     </fieldset>
     <fieldset>
       <legend>Simular com dados fictícios</legend>
       <label>Assunto de teste<input maxLength={300} value={subject} onChange={e=>setSubject(e.target.value)}/></label>
       <label>Mensagem de teste<textarea rows={3} maxLength={3000} value={body} onChange={e=>setBody(e.target.value)}/></label>
       <output className={styles.flowResult} aria-label="Resultado do teste" data-kind={result.kind}>
         <strong>{result.title}{result.team?" · "+result.team:""}</strong>
         <span>{result.kind==="draft"?result.text:result.reason}</span>
       </output>
     </fieldset>
   </div>
   <WebmailCampaignDraft key={companyId} companyId={companyId}/>
   <div className={styles.tools}><button type="button" className={styles.primary} disabled={busy||!dirty} onClick={()=>void save()}>{busy?"Salvando…":"Salvar fluxos"}</button><small role="status">{feedback}</small></div>
 </details>;
}
