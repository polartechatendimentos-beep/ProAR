"use client";
import {useState} from "react";
import Link from "next/link";
import {chatSectors,type ChatSector,type ChatAutomationFlow} from "../lib/chatdesk-local";
import {automationExpectation,diagnoseAutomationRules,simulateAutomationBatch,exportAutomationRules,prepareAutomationImport} from "../lib/chatdesk-automation-quality";
import styles from "./ChatAutomationBuilder.module.css";

export function ChatAutomationQuality({flows,onChange,saving}:{flows:ChatAutomationFlow[];onChange:(flows:ChatAutomationFlow[])=>void;saving:boolean}){
 const [sector,setSector]=useState<ChatSector>("Geral"),[includePaused,setIncludePaused]=useState(false),[batch,setBatch]=useState("Preciso instalar um ar-condicionado\nQuero cancelar a instalação\nGostaria da segunda via do boleto");
 const [backup,setBackup]=useState(""),[notice,setNotice]=useState(""),[confirmImport,setConfirmImport]=useState(false);
 const [showDetails,setShowDetails]=useState(false);
 const [expected,setExpected]=useState<Record<string,string>>({});
 let results:ReturnType<typeof simulateAutomationBatch>=[],error="";
 try{results=simulateAutomationBatch(flows,batch,sector,includePaused);}catch(e){error=e instanceof Error?e.message:"Não foi possível simular.";}
 const first=results[0]?.message||"";
 const trace=showDetails&&first?diagnoseAutomationRules(flows,first,sector,includePaused):[];
 const caseKey=(message:string,index:number)=>JSON.stringify([sector,includePaused,index,message]);
 const checks=results.map((r,i)=>automationExpectation(r.winnerId,expected[caseKey(r.message,i)]));
 function exportRules(){try{setBackup(exportAutomationRules(flows));setConfirmImport(false);setNotice("Cópia preparada. Guarde o JSON em local seguro. Não inclui histórico de conversas.");}catch(e){setNotice(e instanceof Error?e.message:"Falha ao preparar cópia.");}}
 function importRules(){try{const additions=prepareAutomationImport(backup,flows,()=>crypto.randomUUID());onChange([...flows,...additions]);setConfirmImport(false);setNotice(additions.length+" regras adicionadas como pausadas. Revise e salve pelo editor; nenhuma mensagem foi enviada.");}catch(e){setConfirmImport(false);setNotice(e instanceof Error?e.message:"Falha na importação.");}}
 return <section className={styles.quality}>
  <div className={styles.tool}><h3>Central operacional do ERP</h3><p>O motor de tarefas internas e aprovações já existe. Gerencie ordens de serviço, orçamentos, compras, PMOC e licitações no painel oficial. Piloto restrito ao administrador da PolarTech.</p><Link href="/automacoes" className={styles.qualityLink}>Abrir Automação Inteligente</Link></div>
  <div className={styles.tool}><h3>Homologação de fluxos em lote</h3><p>Teste até 20 mensagens fictícias, uma por linha. A simulação usa o motor de palavras-chave, sem envio ou alteração de CRM.</p><label>Setor<select value={sector} onChange={e=>{setSector(e.target.value as ChatSector);setExpected({});}}>{chatSectors.map(s=><option key={s}>{s}</option>)}</select></label><label>Mensagens de teste<textarea value={batch} onChange={e=>{setBatch(e.target.value);setExpected({});}} maxLength={24020} rows={5}/></label><label className={styles.check}><input type="checkbox" checked={includePaused} onChange={e=>{setIncludePaused(e.target.checked);setExpected({});}}/> Incluir regras pausadas hipoteticamente</label>
   {error?<p role="alert">{error}</p>:<><p>{results.length} testes · {results.filter(r=>r.winner).length} com regra · {results.filter(r=>r.matches>1).length} com concorrência</p><p>Resultado esperado (opcional, apenas nesta sessão): {checks.filter(c=>c==="passed").length} aprovados · {checks.filter(c=>c==="failed").length} divergentes · {checks.filter(c=>c==="unconfigured").length} sem expectativa.</p><div className={styles.qualityResults}>{results.map((r,i)=><div key={i}><b>{r.message}</b><span>{r.winner||"Nenhuma regra"}{r.winner?" · "+r.targetSector:""}{r.matches>1?" · "+r.matches+" candidatas":""}</span><label>Resultado esperado<select value={expected[caseKey(r.message,i)]||""} onChange={e=>setExpected(previous=>({...previous,[caseKey(r.message,i)]:e.target.value}))}><option value="">Não definido</option><option value="none">Nenhuma regra</option>{expected[caseKey(r.message,i)]?.startsWith("flow:")&&!flows.some(f=>"flow:"+f.id===expected[caseKey(r.message,i)])&&<option value={expected[caseKey(r.message,i)]}>Regra removida</option>}{flows.map(f=><option key={f.id} value={"flow:"+f.id}>{f.name}</option>)}</select></label>{checks[i]!=="unconfigured"&&<strong data-result={checks[i]}>{checks[i]==="passed"?"Resultado esperado confirmado":"Resultado divergente"}</strong>}</div>)}</div></>}
   <button type="button" disabled={!first} onClick={()=>setShowDetails(v=>!v)}>{showDetails?"Ocultar diagnóstico":"Diagnosticar primeira mensagem"}</button>
   {showDetails&&trace.length>0&&<div className={styles.qualityResults}>{trace.map(t=><div key={t.id}><b>{t.name}</b><span>{t.reason}</span><small>Encontradas: {t.hits.join(", ")||"—"} · Exclusões: {t.excluded.join(", ")||"—"}</small></div>)}</div>}
  </div>
  <div className={styles.tool}><h3>Cópia e recuperação das regras</h3><p>Exporte a configuração em edição, sem histórico ou credenciais. Não inclua dados pessoais nos textos. A importação adiciona cópias pausadas com novos IDs e não substitui regras existentes.</p><button type="button" disabled={saving} onClick={exportRules}>Preparar backup JSON</button><label>JSON de configuração<textarea value={backup} onChange={e=>{setBackup(e.target.value);setConfirmImport(false);}} maxLength={180000} rows={5} placeholder="Cole aqui uma cópia exportada pelo ProAR"/></label>
   {!confirmImport?<button type="button" disabled={saving||!backup.trim()} onClick={()=>setConfirmImport(true)}>Importar como cópias pausadas</button>:<><p>Confirma adicionar as regras ao editor? As regras atuais serão preservadas.</p><button type="button" disabled={saving} onClick={importRules}>Confirmar importação</button><button type="button" onClick={()=>setConfirmImport(false)}>Cancelar</button></>}
   {notice&&<p role="status">{notice}</p>}
  </div>
 </section>;
}
