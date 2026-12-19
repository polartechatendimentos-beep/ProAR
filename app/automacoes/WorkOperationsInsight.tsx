"use client";
import {useState} from "react";
import {HardHat,RefreshCw} from "lucide-react";
import {summarizeWorkPortfolio,type WorkInsight} from "@/lib/automation-work-insight";
import styles from "./automation.module.css";
type View={days:number;checkedAt:string;truncated:boolean;works:WorkInsight[]};
export default function WorkOperationsInsight(){
 const [workId,setWorkId]=useState(""),[days,setDays]=useState("7"),[view,setView]=useState<View|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function load(){
  if(busy)return;
  setBusy(true);setError("");setView(null);setWorkId("");
  try{
   const response=await fetch("/api/automation/work-insight?days="+days,{cache:"no-store"});
   const data=await response.json();if(!response.ok)throw Error(data.error||"Consulta indisponível.");
   setView(data);
  }catch(e){setError(e instanceof Error?e.message:"Consulta indisponível.");}finally{setBusy(false);}
 }
 const portfolio=view?summarizeWorkPortfolio(view.works,{sourceTruncated:view.truncated,workId}):null;
 const visible=view?.works.filter(work=>!workId||work.workId===workId)??[];
 return <section className={`${styles.panel} ${styles.workInsight}`}>
  <h2><HardHat size={20} aria-hidden="true"/> Gestão de obras</h2><p className={styles.eyebrow}>PROJECT OPERATIONS • ACOMPANHAMENTO OPERACIONAL</p>
  <p>Consulta dos mapas salvos nesta empresa. Unidade parada significa sem atualização registrada por mais que o período escolhido, não atraso contratual comprovado.</p>
  <div className={styles.actions}><label>Sem atualização há mais de<select disabled={busy} value={days} onChange={e=>{setDays(e.target.value);setView(null);setError("");}}><option value="7">7 dias</option><option value="14">14 dias</option><option value="30">30 dias</option></select></label><button type="button" disabled={busy} onClick={()=>void load()}><RefreshCw size={16}/>{busy?"Consultando…":"Consultar obras"}</button></div>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {view&&<>
   <p role="status">Consultado em {new Date(view.checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}. {view.truncated?"Limite de 25 mapas atingido; resultado parcial.":""}</p>
   {!view.works.length&&<p>Nenhum mapa de obra válido encontrado na base consultada.</p>}
   {view.works.length>0&&portfolio&&<section className={styles.step} aria-label="Portfólio de obras">
    <h3>Portfólio de obras</h3>
    <label>Obra<select value={workId} onChange={event=>setWorkId(event.target.value)}><option value="">Todas as obras consultadas</option>{view.works.map(work=><option key={work.workId} value={work.workId}>{work.name}</option>)}</select></label>
    <div className={styles.metrics}>
     <article><strong>{portfolio.works}</strong><span>Mapas sem duplicidade</span></article>
     <article><strong>{portfolio.observedUnits}/{portfolio.expectedUnits}</strong><span>Unidades analisadas</span></article>
     <article><strong>{portfolio.executionPercent===null?"—":portfolio.executionPercent+"%"}</strong><span>Progresso das etapas</span></article>
     <article><strong>{portfolio.completedPercent===null?"—":portfolio.completedPercent+"%"}</strong><span>Unidades concluídas</span></article>
    </div>
    {portfolio.partial&&<p>Resultado parcial: percentuais ocultos para não extrapolar dados incompletos ou ambíguos.</p>}
    <p>Cada unidade tem o mesmo peso. Avanço por etapa não representa execução medida, prazo contratual ou valor faturável.</p>
   </section>}
   {visible.map(w=><article key={w.workId} className={styles.step}>
    <h3>{w.name}</h3><p>{w.updatedAt?"Mapa atualizado em "+new Date(w.updatedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Data de atualização do mapa indisponível."}</p>
    {w.truncated&&<p>Resultado parcial: até 2.000 unidades analisadas de {w.sourceUnits} registros.</p>}
    <div className={styles.metrics}>{[[w.total,"Unidades analisadas"],[w.completed,"Concluídas"],[w.inProgress,"Em andamento"],[w.notStarted,"Início de obra"],[w.stale,"Sem atualização"],[w.missingDate,"Pendentes sem data válida"],[w.unknown,"Status desconhecido"]].map(([v,t])=><article key={t}><strong>{v}</strong><span>{t}</span></article>)}</div>
    {(w.duplicate>0||w.invalid>0)&&<p>Registros excluídos: {w.duplicate} duplicados e {w.invalid} sem identificador.</p>}
    <p>{w.completionPercent===null?"Percentual indisponível: dados incompletos.":w.completionPercent+"% das unidades concluídas."}</p>
    {w.bottleneck&&<p><b>Etapa para revisar primeiro:</b> {w.bottleneck} (maior número de unidades sem atualização).</p>}
    {w.completionPercent!==null&&<progress className={styles.progress} value={w.completionPercent} max={100} aria-label="Percentual de unidades concluídas"/>}{w.stages.map(s=><div key={s.status} className={styles.run}><span>{s.status}</span><span>{s.total} unidade(s) · {s.stale} sem atualização</span></div>)}
   </article>)}
   <p>Indicadores consultivos. Não altera obras, não gera tarefas e não estima prazo de entrega sem cronograma confiável.</p>
  </>}
 </section>;
}
