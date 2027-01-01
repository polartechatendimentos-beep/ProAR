"use client";
import {useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {FolderOpen,Save,Plus,RefreshCw,Trash2,Stethoscope,Building2} from "lucide-react";
import {ProspectPipeline,ProspectFollowupAgenda,ProspectCommercialIndicators,ProspectTaskAutomation} from "./ProspectPipeline";
import type {PipelineAgendaRow} from "@/lib/chatdesk-prospect-pipeline";
import {ProspectWhatsAppImage} from "./ProspectWhatsAppImage";
import {localProspectImage,localProspectImageKey} from "@/lib/chatdesk-prospect-image-local";
import {ProspectCampaignReview} from "./ProspectCampaignReview";
import {prospectEditorFingerprint,type ProspectFields,type ProspectPlan} from "@/lib/chatdesk-prospect-plans";
import {prospectQuickSegments,prospectPortfolio,prospectPortfolioMatches,type ProspectPortfolioFilter,type ProspectQuickSegment} from "@/lib/chatdesk-prospect-workbench";
import {normalizeProspect} from "@/lib/chatdesk-prospect";
import {clinicCampaignName,clinicSegments,type ClinicSegment} from "@/lib/chatdesk-prospect-clinics";
import styles from "./workspace.module.css";
import prospect from "./prospect.module.css";
type Library={revision:number;plans:ProspectPlan[]};
export function ProspectLibrary({companyId,operator,principalNumber,fields,valid,searchBusy,onLoad,onNew,onClinic,onSegment,libraryVisible,onReview,children}:{companyId:string;libraryVisible:boolean;onReview:()=>void;children?:ReactNode;operator:string;principalNumber:string;fields:Omit<ProspectFields,"name">;valid:boolean;searchBusy:boolean;onLoad:(plan:ProspectPlan,focusLead?:string)=>void;onNew:()=>void;onClinic?:(segment:ClinicSegment)=>void;onSegment?:(segment:ProspectQuickSegment)=>void}){
 const [library,setLibrary]=useState<Library|null>(null);
 const [id,setId]=useState("");
 const [reviewId,setReviewId]=useState("");
 const [pipelineId,setPipelineId]=useState("");
 const [pipelineFocus,setPipelineFocus]=useState("");
 const [agendaOpen,setAgendaOpen]=useState(false);
 const [indicatorsOpen,setIndicatorsOpen]=useState(false);
 const [taskAutomationOpen,setTaskAutomationOpen]=useState(false);
 const [agendaRefresh,setAgendaRefresh]=useState(0);
 const [name,setName]=useState("");
 const [libraryQuery,setLibraryQuery]=useState("");
 const [portfolioQuery,setPortfolioQuery]=useState("");
 const [portfolioOpen,setPortfolioOpen]=useState(false);
 const [portfolioFilter,setPortfolioFilter]=useState<ProspectPortfolioFilter>("todos");
 const [portfolioLimit,setPortfolioLimit]=useState(20);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const active=useRef<AbortController|null>(null);
 const [baseline,setBaseline]=useState("");
 const reviewing=library?.plans.find(p=>p.id===reviewId);
 const pipelinePlan=library?.plans.find(p=>p.id===pipelineId);
 const dirty=Boolean(baseline&&baseline!==prospectEditorFingerprint(name,fields));
 const newDraft=Boolean(!id&&(name.trim()||fields.leads.length||fields.draft.trim()));
 const namedPlans=(library?.plans||[]).filter(plan=>typeof plan.name==="string"&&Boolean(plan.name.trim()));
 const visiblePlans=namedPlans.filter(plan=>normalizeProspect([plan.name,plan.segment,plan.city].join(" ")).includes(normalizeProspect(libraryQuery)));
 const portfolio=useMemo(()=>prospectPortfolio(library?.plans||[]),[library]);
 const portfolioRows=useMemo(()=>portfolio.filter(row=>prospectPortfolioMatches(row,portfolioQuery,portfolioFilter)),[portfolio,portfolioQuery,portfolioFilter]);
 const portfolioCount=(filter:ProspectPortfolioFilter)=>portfolio.filter(row=>prospectPortfolioMatches(row,"",filter)).length;
 const endpoint="/api/atendimento/prospeccao/pesquisas";
 useEffect(()=>{
  const controller=new AbortController();active.current=controller;
  setBusy(true);
  fetch(endpoint,{headers:{"X-Proar-Company-ID":companyId},signal:controller.signal,cache:"no-store"}).then(async response=>{
   const result=await response.json();
   if(!response.ok)throw Error(result.error||"Biblioteca indisponível.");
   if(!controller.signal.aborted)setLibrary(result);
  }).catch(error=>{if(!controller.signal.aborted)setNotice(error instanceof Error?error.message:"Biblioteca indisponível.");}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});
  return ()=>{active.current?.abort();};
 },[companyId]);
 function openAgendaRow(row:PipelineAgendaRow){
  if(busy||searchBusy||pipelinePlan||!library?.plans.some(plan=>plan.id===row.planId&&plan.leads.some(lead=>lead.id===row.leadId)))return;
  setReviewId("");setPipelineFocus(row.leadId);setPipelineId(row.planId);
 }
 function openIndicatorPlan(planId:string){
  if(busy||searchBusy||pipelinePlan||!library?.plans.some(plan=>plan.id===planId))return;
  setReviewId("");setPipelineFocus("");setPipelineId(planId);
 }
 function tasksApplied(previous:number,next:number,count:number){
  setAgendaRefresh(n=>n+1);
  setLibrary(current=>current&&current.revision===previous?{...current,revision:next}:null);
  setNotice(count+" tarefa(s) internas salvas. Atualize a biblioteca se a revisão estiver desatualizada. Nenhuma mensagem foi enviada.");
 }
 function confirmReplace(){return (!dirty&&(Boolean(id)||!fields.leads.length&&!fields.draft.trim()&&!name.trim()))||window.confirm("Substituir o conteúdo atual? Salve ou exporte antes de continuar se necessário.");}
 async function refresh(){
  if(busy)return;
  setReviewId("");setPipelineId("");
  const controller=new AbortController();active.current=controller;setBusy(true);setNotice("");
  try{
   const response=await fetch(endpoint,{headers:{"X-Proar-Company-ID":companyId},signal:controller.signal,cache:"no-store"});
   const result=await response.json();
   if(controller.signal.aborted)return;
   if(!response.ok)throw Error(result.error||"Biblioteca indisponível.");
   setLibrary(result);setId("");setBaseline("");
   setNotice("Biblioteca atualizada. Abra uma pesquisa salva para editá-la; o conteúdo atual só pode ser salvo como nova pesquisa.");
  }catch(error){if(!controller.signal.aborted)setNotice(error instanceof Error?error.message:"Falha na consulta.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 function open(plan:ProspectPlan,focusLead?:string){
  if(searchBusy||busy||!confirmReplace())return;
  setReviewId("");setPipelineId("");
  const {id:planId,name:planName,createdAt:_created,updatedAt:_updated,updatedBy:_actor,...rest}=plan;
  void _created;void _updated;void _actor;
  setBaseline(prospectEditorFingerprint(planName,rest));
  setId(planId);setName(planName);onLoad(plan,focusLead);setNotice(focusLead?"Pesquisa carregada; lista filtrada pelo nome da empresa.":"Pesquisa carregada.");
 }
 function newPlan(){
  if(busy||searchBusy||!confirmReplace())return;
  setReviewId("");setPipelineId("");
  setBaseline("");setName("");setId("");onNew();setNotice("Nova pesquisa iniciada.");
 }
 function startClinic(segment:ClinicSegment){
  if(!onClinic||busy||searchBusy||!confirmReplace())return;
  const nextName=clinicCampaignName(segment);
  setReviewId("");setPipelineId("");setBaseline("");setId("");setName(nextName);
  onClinic(segment);
  setNotice("Campanha carregada como nova pesquisa. Se quiser guardá-la na biblioteca, selecione Salvar pesquisa. Nenhum envio foi feito.");
 }
 function startSegment(segment:ProspectQuickSegment){
  if(!onSegment||busy||searchBusy||!confirmReplace())return;
  setReviewId("");setPipelineId("");setBaseline("");setId("");setName((segment+" · "+fields.city+" · "+fields.radius+" km").slice(0,100));
  onSegment(segment);setNotice("Nova pesquisa por segmento preparada. Revise a região, consulte o radar e salve; nenhum envio realizado.");
 }
 async function command(operation:"save"|"delete",targetId:string){
  if(!library||busy||searchBusy)return;
  if(operation==="delete"&&!window.confirm("Excluir definitivamente esta pesquisa e seu histórico de acompanhamento? Bloqueios registrados serão mantidos."))return;
  setReviewId("");setPipelineId("");
  const controller=new AbortController();active.current=controller;setBusy(true);setNotice("");
  const snapshot={name:name.trim(),...fields};
  try{
   const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({revision:library.revision,operation,id:targetId,...(operation==="save"?{fields:snapshot}:{})}),signal:controller.signal});
   const result=await response.json();
   if(controller.signal.aborted)return;
   if(response.status===409){setLibrary(null);setId("");setBaseline("");throw Error(result.error||"Conflito de edição. Atualize a biblioteca.");}
   if(!response.ok)throw Error(result.error||"Não foi possível salvar.");
   setLibrary(result);
   if(operation==="save"){setId(targetId);setName(snapshot.name);setBaseline(prospectEditorFingerprint(snapshot.name,fields));setNotice("Pesquisa salva no cadastro da empresa. Nenhuma mensagem enviada.");}
   else{void localProspectImage(localProspectImageKey(companyId,operator,targetId),null).catch(()=>{});if(id===targetId){setId("");setBaseline("");}setNotice("Pesquisa removida da biblioteca. O conteúdo aberto permanece até ser substituído.");}
  }catch(error){if(!controller.signal.aborted)setNotice(error instanceof Error?error.message:"Falha ao salvar.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 return <>
 <section className={prospect.draftBar} aria-label="Rascunho da pesquisa">
  <div className={prospect.draftHeading}><strong>Pesquisa atual</strong><small data-dirty={dirty||newDraft}>{dirty||newDraft?"Alterações ainda não salvas":id?"Pesquisa salva":"Novo rascunho"}</small></div>
  <div className={prospect.draftFields}><label>Nome da pesquisa<input aria-label="Nome da pesquisa" value={name} maxLength={100} disabled={busy} onChange={e=>setName(e.target.value)} placeholder="Ex.: Odontologia – Mirassol 60 km"/></label><div className={prospect.actions}>
   <button type="button" disabled={!valid||!name.trim()||!library||busy||searchBusy||Boolean(pipelinePlan)} onClick={()=>void command("save",id||crypto.randomUUID())}><Save size={16}/> {id?"Salvar alterações":"Salvar pesquisa"}</button>
   <button type="button" disabled={busy||searchBusy} onClick={newPlan}><Plus size={16}/> Nova pesquisa</button>
   <button type="button" disabled={busy||searchBusy} onClick={()=>void refresh()}><RefreshCw size={16}/> Atualizar</button>
   {id&&<button type="button" disabled={busy||searchBusy||dirty||Boolean(pipelinePlan)||!library?.plans.some(plan=>plan.id===id)} onClick={()=>{setPipelineId("");setReviewId(id);onReview();}}>Revisar campanha salva</button>}
  </div></div>
  {notice&&<p className={prospect.draftNotice} role="status" aria-live="polite">{notice}</p>}
  {id&&dirty&&<small>Salve as alterações para revisar a campanha atualizada.</small>}
 </section>
 <div role="tabpanel" id="prospect-pesquisas-panel" aria-labelledby="prospect-tab-pesquisas" hidden={!libraryVisible}>
 <section id="prospect-pesquisas" className={styles.panel}>

  <h2><FolderOpen size={20}/> Biblioteca de pesquisas</h2><p>Até 20 pesquisas por empresa, com histórico da última edição. Resultados e mensagens permanecem em rascunho. A revisão de campanha utiliza apenas pesquisas salvas.</p>
  {onSegment&&<div className={prospect.quickSegments} aria-label="Iniciar pesquisa por segmento">{prospectQuickSegments.map(preset=><button key={preset.segment} type="button" disabled={busy||searchBusy} onClick={()=>startSegment(preset.segment)}><strong>{preset.segment}</strong><small>{preset.service}</small></button>)}</div>}
  {onClinic&&<details className={prospect.segmentStarter}><summary>Modelo PolarTech para clínicas · PMOC e preventiva</summary>
   <h3><Stethoscope size={19}/> Campanha por segmento: clínicas</h3>
   <p>Manutenção preventiva, higienização e PMOC. Comece escolhendo o público. O radar e a mensagem ficam preenchidos para revisão.</p>
   <div className={prospect.actions}>{clinicSegments.map(segment=><button type="button" key={segment} disabled={busy||searchBusy} onClick={()=>startClinic(segment)}>{segment}</button>)}</div>
   <small>Rascunho de prospecção. Não busca empresas nem envia mensagens ao selecionar o público.</small>
  </details>}
  {fields.whatsapp&&(id?<ProspectWhatsAppImage key={JSON.stringify([companyId,operator,id])} companyId={companyId} operator={operator} planId={id}/>:<p>Salve ou abra uma pesquisa para anexar uma imagem de WhatsApp.</p>)}
  {library&&library.plans.length>namedPlans.length&&<p role="status">{library.plans.length-namedPlans.length} registro(s) sem nome foram ocultados nesta lista e não serão excluídos automaticamente.</p>}
  {library&&namedPlans.length>0?<details className={prospect.savedResearch}><summary>Pesquisas salvas <span>{namedPlans.length}</span></summary><label>Buscar pesquisa<input type="search" value={libraryQuery} placeholder="Nome, segmento ou cidade" onChange={e=>setLibraryQuery(e.target.value)}/></label><p>{visiblePlans.length} de {namedPlans.length} pesquisas</p><div className={prospect.tableWrap}><table className={prospect.savedTable} role="table" aria-label="Pesquisas salvas"><thead><tr><th>Pesquisa</th><th>Segmento / região</th><th>Empresas</th><th>Última edição</th><th>Ações</th></tr></thead><tbody>{visiblePlans.map(plan=><tr key={plan.id}><td>{plan.name}{id===plan.id?" · aberta":""}</td><td>{plan.segment} · {plan.city} · {plan.radius} km</td><td>{plan.leads.length}</td><td>{new Date(plan.updatedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}<br/><small>{plan.updatedBy}</small></td><td><button type="button" disabled={busy||searchBusy} onClick={()=>open(plan)}><FolderOpen size={15}/> Abrir</button> <button type="button" disabled={busy||searchBusy} onClick={()=>{setPipelineId("");setReviewId(plan.id);}}>Revisar campanha</button> <button type="button" disabled={busy||searchBusy||Boolean(pipelinePlan)} onClick={()=>{setReviewId("");setPipelineFocus("");setPipelineId(plan.id);}}>Funil comercial</button> <button type="button" disabled={busy||searchBusy||Boolean(pipelinePlan)} aria-label={"Excluir "+plan.name} onClick={()=>void command("delete",plan.id)}><Trash2 size={15}/></button></td></tr>)}</tbody></table></div>{!visiblePlans.length&&<p>Nenhuma pesquisa encontrada para este filtro.</p>}</details>:<p>{busy?"Carregando biblioteca…":library?"Nenhuma pesquisa salva.":"Biblioteca indisponível; atualize para tentar novamente."}</p>}
  {library&&library.plans.length>0&&<section className={prospect.savedResearch}><button type="button" className={prospect.portfolioSummary} aria-expanded={portfolioOpen} aria-controls="prospect-portfolio-content" onClick={()=>setPortfolioOpen(value=>!value)}><Building2 size={17} aria-hidden="true"/><b>Carteira consolidada</b><span>{portfolio.length} registros</span></button><div id="prospect-portfolio-content" hidden={!portfolioOpen}>
   <p>Consulte todas as pesquisas salvas desta empresa. Uma coincidência de nome e cidade, fonte cartográfica ou canal indica possível repetição; filiais não são mescladas. Os totais contam registros, não empresas únicas.</p>
   <div className={prospect.portfolioCards} role="group" aria-label="Filtrar carteira comercial">{([
    ["todos","Registros","blue"],["recorrente","Em outras pesquisas","amber"],["revisar","Revisão pendente","amber"],["qualificado","Qualificados e revisados","green"],["bloqueado","Bloqueio na biblioteca","red"],["fora","Fora do raio","neutral"]
   ] as const).map(([key,label,tone])=><button key={key} type="button" data-tone={tone} aria-pressed={portfolioFilter===key} onClick={()=>{setPortfolioFilter(key);setPortfolioLimit(20);}}><strong>{portfolioCount(key)}</strong><small>{label}</small></button>)}</div>
   <div className={prospect.portfolioTools}><label>Buscar na carteira<input type="search" value={portfolioQuery} onChange={e=>{setPortfolioQuery(e.target.value);setPortfolioLimit(20);}} placeholder="Empresa, cidade, segmento ou contato"/></label><button type="button" onClick={()=>{setPortfolioQuery("");setPortfolioFilter("todos");setPortfolioLimit(20);}}>Limpar filtros</button></div>
   <p aria-live="polite">{Math.min(portfolioLimit,portfolioRows.length)} de {portfolioRows.length} registros nesta visão.</p>
   {portfolioRows.length?<div className={prospect.portfolioRows}>{portfolioRows.slice(0,portfolioLimit).map(row=><article key={row.key} className={prospect.portfolioRow}>
    <div><strong>{row.lead.name}</strong><small>{row.lead.city} · {row.lead.distance} km</small><small>{row.plan.name.trim()||"Pesquisa sem nome"} · {row.plan.segment}</small></div>
    <div className={prospect.portfolioBadges}>{row.relatedPlans>0&&<span data-tone="amber">Possível repetição · {row.relatedPlans} outra(s) pesquisa(s)</span>}{row.blocked?<span data-tone="red">Não contatar</span>:row.lead.status==="descartado"?<span data-tone="neutral">Descartada</span>:row.lead.status==="qualificado"&&row.lead.contact?.review==="revisado"?<span data-tone="green">Qualificada / revisada</span>:<span data-tone="amber">A revisar</span>}{row.outsideRadius&&<span data-tone="neutral">Fora do raio</span>}</div>
    <button type="button" disabled={busy||searchBusy} onClick={()=>open(row.plan,row.outsideRadius?undefined:row.lead.name)}><FolderOpen size={15}/> Abrir pesquisa</button>
   </article>)}</div>:<p>Nenhum registro neste filtro.</p>}
   {portfolioRows.length>portfolioLimit&&<button type="button" className={prospect.moreResults} onClick={()=>setPortfolioLimit(n=>n+20)}>Mostrar mais {Math.min(20,portfolioRows.length-portfolioLimit)} registros</button>}
   <p className={prospect.notice}>A carteira é consultiva e considera os dados das pesquisas salvas. Os bloqueios históricos e autorizações de envio são verificados na revisão de campanha.</p>
  </div></section>}
  {library&&library.plans.length>0&&<details className={prospect.savedResearch} onToggle={event=>setAgendaOpen(event.currentTarget.open)}><summary>Agenda de retornos comerciais</summary>{agendaOpen&&<ProspectFollowupAgenda companyId={companyId} revisionKey={library.revision+agendaRefresh} disabled={busy||searchBusy||Boolean(pipelinePlan)} onOpen={openAgendaRow}/>}</details>}
  {library&&library.plans.length>0&&<details className={prospect.savedResearch} onToggle={event=>setIndicatorsOpen(event.currentTarget.open)}><summary>Indicadores de conversão comercial</summary>{indicatorsOpen&&<ProspectCommercialIndicators companyId={companyId} revisionKey={library.revision+agendaRefresh} disabled={busy||searchBusy||Boolean(pipelinePlan)} onOpen={openIndicatorPlan}/>}</details>}
  {library&&library.plans.length>0&&<details className={prospect.savedResearch} onToggle={event=>setTaskAutomationOpen(event.currentTarget.open)}><summary>Automação de próximas tarefas</summary>{taskAutomationOpen&&<ProspectTaskAutomation companyId={companyId} revisionKey={library.revision+agendaRefresh} disabled={busy||searchBusy||Boolean(pipelinePlan)||dirty} onApplied={tasksApplied}/>}</details>}
  {reviewing&&<ProspectCampaignReview key={reviewing.id} companyId={companyId} operator={operator} principalNumber={principalNumber} planId={reviewing.id} planName={reviewing.name} onClose={()=>setReviewId("")}/>}
  {pipelinePlan&&<ProspectPipeline key={JSON.stringify([pipelinePlan.id,pipelineFocus])} companyId={companyId} planId={pipelinePlan.id} planName={pipelinePlan.name} focusLeadId={pipelineFocus} onChanged={()=>{setAgendaRefresh(n=>n+1);setId("");setBaseline("");setNotice("Funil alterado. Ao fechar, atualize a biblioteca antes de salvar a pesquisa.");}} onClose={()=>{setPipelineId("");void refresh();}}/>}
 </section>{children}</div>
 </>;
}
