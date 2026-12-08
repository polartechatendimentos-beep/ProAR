"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Info, Plus, Save, Trash2, Workflow } from "lucide-react";
import { chatSectors, chatStages, matchChatAutomation, explainChatAutomationMatch, polartechChatAutomationTemplates, type ChatAutomationFlow, type ChatAutomationReason, type ChatSector } from "../lib/chatdesk-local";
import styles from "./ChatAutomationBuilder.module.css";

export function ChatAutomationBuilder({flows,onChange,onSave,saving}:{flows:ChatAutomationFlow[];onChange:(flows:ChatAutomationFlow[])=>void;onSave:()=>void;saving:boolean}){
 const [simulationText,setSimulationText]=useState("");
 const [simulationSector,setSimulationSector]=useState<ChatSector>("Geral");
 const [simulation,setSimulation]=useState<{flow:ChatAutomationFlow|null;reason:ChatAutomationReason|null}|null>(null);
 const runSimulation=()=>{
  const flow=matchChatAutomation(flows,simulationText,simulationSector);
  setSimulation({flow,reason:flow?explainChatAutomationMatch(flow,simulationText,simulationSector):null});
 };
 const templates = polartechChatAutomationTemplates;
 const addTemplates=()=>{const known=new Set(flows.map(flow=>flow.id));onChange([...templates.filter(flow=>!known.has(flow.id)).slice(0,50-flows.length),...flows]);setSimulation(null);};
 const move=(index:number,direction:-1|1)=>{const target=index+direction;if(target<0||target>=flows.length)return;const next=[...flows];[next[index],next[target]]=[next[target],next[index]];onChange(next);setSimulation(null);};
 const update=(id:string,patch:Partial<ChatAutomationFlow>)=>{onChange(flows.map(flow=>flow.id===id?{...flow,...patch}:flow));setSimulation(null);};
 const add=()=>{onChange([...flows,{id:crypto.randomUUID(),name:"Nova automação",enabled:false,keywords:["orçamento"],matchMode:"any",sector:"Todos",response:"Olá! Para preparar seu atendimento, informe o serviço desejado, a capacidade do aparelho e a cidade.",targetSector:"Comercial",targetStage:"Aguardando cliente",addTags:[]}]);setSimulation(null);};
 return <section className={styles.builder}>
  <header className={styles.header}><div><span className={styles.kicker}><Workflow size={14}/> DOT • AUTOMAÇÕES</span><h2>Fluxos de conversa</h2><p>Organize respostas por assunto, revise a ordem das regras e encaminhe cada pedido à equipe certa.</p></div><div className={styles.headerActions}><button type="button" onClick={addTemplates} disabled={saving||flows.length>=50||templates.every(flow=>flows.some(item=>item.id===flow.id))}><Workflow size={15}/> Modelos PolarTech</button><button type="button" onClick={add} disabled={saving||flows.length>=50}><Plus size={15}/> Nova automação</button></div></header>
  <section className={styles.simulation} aria-label="Simular conversa fictícia">
   <div><h3>Simular conversa</h3><p>Confira qual regra responderia. O teste é local e não envia mensagens.</p></div>
   <div className={styles.simulationControls}>
    <label>Mensagem fictícia<textarea value={simulationText} maxLength={1000} onChange={event=>{setSimulationText(event.target.value);setSimulation(null);}} placeholder="Ex.: Preciso de um orçamento para instalar um ar-condicionado."/></label>
    <label>Setor da conversa<select value={simulationSector} onChange={event=>{setSimulationSector(event.target.value as typeof simulationSector);setSimulation(null);}}>{chatSectors.map(item=><option key={item}>{item}</option>)}</select></label>
    <button type="button" onClick={runSimulation} disabled={!simulationText.trim()||!flows.some(flow=>flow.enabled)}>Simular resposta</button>
   </div>
   {simulation&&<div className={simulation.flow?styles.simulationResult:styles.simulationEmpty} role="status">
    {simulation.flow&&simulation.reason ? <><strong>Fluxo encontrado: {simulation.flow.name}</strong><span>Regra: {simulation.reason.matchMode==="all"?"todas as palavras":"qualquer palavra"} · Identificou: {simulation.reason.matchedKeywords.map(word=>"“"+word+"”").join(", ")} · Setor: {simulation.reason.sector}</span><span>Encaminhamento: {simulation.flow.targetSector||"manter setor"} · Etapa: {simulation.flow.targetStage||"manter etapa"}{simulation.flow.addTags?.length?" · Etiquetas: "+simulation.flow.addTags.join(", "):""}</span><blockquote>{simulation.flow.response}</blockquote></> : <><strong>Nenhuma regra ativa correspondeu.</strong><span>Ajuste as palavras-chave, o setor ou ative um fluxo após revisar e salvar.</span></>}
   </div>}
  </section>
  <section className={styles.simulation} aria-label="Simular conversa fictícia">
   <div><h3>Simular conversa</h3><p>Confira qual regra responderia. O teste é local e não envia mensagens.</p></div>
   <div className={styles.simulationControls}>
    <label>Mensagem fictícia<textarea value={simulationText} maxLength={1000} onChange={event=>{setSimulationText(event.target.value);setSimulation(null);}} placeholder="Ex.: Preciso de um orçamento para instalar um ar-condicionado."/></label>
    <label>Setor da conversa<select value={simulationSector} onChange={event=>{setSimulationSector(event.target.value as ChatSector);setSimulation(null);}}>{chatSectors.map(item=><option key={item}>{item}</option>)}</select></label>
    <button type="button" onClick={runSimulation} disabled={!simulationText.trim()||!flows.some(flow=>flow.enabled)}>Simular resposta</button>
   </div>
   {simulation&&<div className={simulation.flow?styles.simulationResult:styles.simulationEmpty} role="status">
    {simulation.flow&&simulation.reason ? <><strong>Fluxo encontrado: {simulation.flow.name}</strong><span>Regra: {simulation.reason.matchMode==="all"?"todas as palavras":"qualquer palavra"} · Identificou: {simulation.reason.matchedKeywords.map(word=>"“"+word+"”").join(", ")} · Setor: {simulation.reason.sector}</span><span>Encaminhamento: {simulation.flow.targetSector||"manter setor"} · Etapa: {simulation.flow.targetStage||"manter etapa"}{simulation.flow.addTags?.length?" · Etiquetas: "+simulation.flow.addTags.join(", "):""}</span><blockquote>{simulation.flow.response}</blockquote></> : <><strong>Nenhuma regra ativa correspondeu.</strong><span>Ajuste as palavras-chave, o setor ou ative um fluxo após revisar e salvar.</span></>}
   </div>}
  </section>
  <aside className={styles.notice}><Info size={17} aria-hidden="true"/><span>A primeira regra ativa compatível responde. Reordene as regras pelas setas. Os modelos entram pausados para revisão. O Dot respeita pedidos para parar mensagens e pausa quando um atendente assume a conversa.</span></aside>
  {!flows.length?<div className={styles.empty}><Workflow size={24}/><b>Nenhuma automação criada</b><span>Comece com fluxos para orçamento, instalação, manutenção ou PMOC.</span><div className={styles.emptyActions}><button type="button" onClick={addTemplates} disabled={saving}><Workflow size={14}/> Adicionar modelos PolarTech</button><button type="button" onClick={add} disabled={saving}><Plus size={14}/> Criar fluxo em branco</button></div><small>Os modelos ficam pausados. Revise as respostas, salve e ative somente os fluxos que desejar usar.</small></div>:<div className={styles.list}>{flows.map((flow,index)=><article className={styles.flow} data-enabled={flow.enabled} key={flow.id}><header><span className={styles.number}>{String(index+1).padStart(2,"0")}</span><label className={styles.enabled}><input type="checkbox" checked={flow.enabled} onChange={event=>update(flow.id,{enabled:event.target.checked})}/><b>{flow.enabled?"Ativo":"Pausado"}</b></label><button type="button" className={styles.priority} disabled={saving||index===0} aria-label={`Aumentar prioridade de ${flow.name}`} title="Aumentar prioridade" onClick={()=>move(index,-1)}><ArrowUp size={15}/></button><button type="button" className={styles.priority} disabled={saving||index===flows.length-1} aria-label={`Diminuir prioridade de ${flow.name}`} title="Diminuir prioridade" onClick={()=>move(index,1)}><ArrowDown size={15}/></button><button type="button" className={styles.remove} aria-label={`Excluir ${flow.name}`} title="Excluir automação" onClick={()=>{onChange(flows.filter(item=>item.id!==flow.id));setSimulation(null);}}><Trash2 size={15}/></button></header>
   <div className={styles.fields}><label>Nome do fluxo<input value={flow.name} maxLength={80} onChange={event=>update(flow.id,{name:event.target.value})} placeholder="Ex.: Orçamento de instalação"/></label><label>Setor para aplicar<select value={flow.sector} onChange={event=>update(flow.id,{sector:event.target.value as ChatAutomationFlow["sector"]})}><option>Todos</option>{chatSectors.map(item=><option key={item}>{item}</option>)}</select></label>
    <label className={styles.wide}>Palavras-chave<textarea value={flow.keywords.join(", ")} onChange={event=>update(flow.id,{keywords:event.target.value.split(/[\n,;]+/).map(item=>item.trim()).filter(Boolean).slice(0,20)})} placeholder="orçamento, instalar, preço"/><small>Separe por vírgula. Busca sem diferenciar maiúsculas e acentos.</small></label>
    <label>Condição<select value={flow.matchMode} onChange={event=>update(flow.id,{matchMode:event.target.value as "any"|"all"})}><option value="any">Quando encontrar qualquer palavra</option><option value="all">Quando encontrar todas</option></select></label>
    <label>Encaminhar para<select value={flow.targetSector||""} onChange={event=>update(flow.id,{targetSector:(event.target.value||undefined) as ChatAutomationFlow["targetSector"]})}><option value="">Manter setor atual</option>{chatSectors.map(item=><option key={item}>{item}</option>)}</select></label>
    <label>Etapa do funil<select value={flow.targetStage||""} onChange={event=>update(flow.id,{targetStage:(event.target.value||undefined) as ChatAutomationFlow["targetStage"]})}><option value="">Manter etapa atual</option>{chatStages.map(item=><option key={item}>{item}</option>)}</select></label>
    <label>Etiquetas para adicionar<input value={(flow.addTags||[]).join(", ")} maxLength={320} onChange={event=>update(flow.id,{addTags:[...new Set(event.target.value.split(/[\n,;]+/).map(item=>item.trim()).filter(Boolean))].slice(0,10)})} placeholder="Orçamento, Ar-condicionado"/><small>Até 10 etiquetas por fluxo; elas aparecem no cartão do CRM.</small></label>
    <label className={styles.wide}>Resposta automática<textarea className={styles.response} value={flow.response} maxLength={1200} onChange={event=>update(flow.id,{response:event.target.value})} placeholder="Escreva a mensagem que o Dot enviará ao encontrar as palavras-chave."/><small>Máximo de 1.200 caracteres. O envio acontece uma vez por mensagem recebida, conforme as regras de pausa.</small></label>
   </div></article>)}</div>}
  <div className={styles.saveBar}><span>{flows.filter(flow=>flow.enabled).length} ativos • {flows.length}/50 fluxos • A regra compatível de maior prioridade responde primeiro</span><button type="button" className={styles.save} onClick={onSave} disabled={saving}><Save size={15}/>{saving?"Salvando…":"Salvar automações"}</button></div>
 </section>;
}
