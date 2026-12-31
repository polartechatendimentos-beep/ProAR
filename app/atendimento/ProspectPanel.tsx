"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { prospectSegments, normalizeProspect, type ProspectResult } from "@/lib/chatdesk-prospect";
import { Radar, Target, MapPin, Mail, MessageSquare, Search, Clipboard, Building2, ShieldCheck, Plus, Trash2, ArrowRight, Download, ExternalLink, Ellipsis, SlidersHorizontal } from "lucide-react";
import styles from "./workspace.module.css";
import prospect from "./prospect.module.css";

import { ProspectLibrary } from "./ProspectLibrary";
import { ProspectCadences } from "./ProspectCadences";
import { ProspectContactEditor } from "./ProspectContactEditor";
import { ProspectSdrEditor } from "./ProspectSdrEditor";
import {canPrepareSdr,sdrServices,type SdrDraft} from "@/lib/chatdesk-prospect-sdr";
import {clinicCampaignCity,clinicCampaignDraft,clinicCampaignEnabled,clinicCampaignRadius,clinicCampaignService,type ClinicSegment} from "@/lib/chatdesk-prospect-clinics";
import {prospectQuickDraft,prospectWorkbenchCounts,prospectWorkbenchMatches,prospectHasContact,prospectWorkbenchCsv,fillPendingProspectContact,prospectTriage,prospectTriageOptions,type ProspectTriageKey,type ProspectDataFilter,type ProspectQuickSegment} from "@/lib/chatdesk-prospect-workbench";
import { contactReadiness, type ProspectContact } from "@/lib/chatdesk-prospect-contact";
import { prospectPriority, type ProspectLead as Lead, type ProspectPlan } from "@/lib/chatdesk-prospect-plans";
const emptyLead = { name: "", city: "", distance: "", source: "" };
const services:readonly string[] = sdrServices;
const prospectTabs=[["pesquisas","Pesquisas"],["radar","Radar comercial"],["resultados","Empresas"],["abordagem","Abordagem"],["cadencias","Cadências"]] as const;
type ProspectTab=typeof prospectTabs[number][0];
function safeLeadSource(raw:string){
  try{const url=new URL(raw);return (url.protocol==="https:"||url.protocol==="http:")&&!url.username&&!url.password?url:null;}catch{return null;}
}
const statusLabels = { revisar: "A revisar", qualificado: "Qualificado", descartado: "Descartado" };
export function ProspectPanel({ companyId, operator, companyName, principalNumber, onCampaigns }: { companyId:string; operator:string; companyName: string; principalNumber: string; onCampaigns: () => void }) {
  const [cadencesOpen,setCadencesOpen]=useState(false);
  const [activeSubTab,setActiveSubTab]=useState<ProspectTab>("pesquisas");
  const [segment, setSegment] = useState("Clínicas odontológicas");
  const [city, setCity] = useState("Mirassol - SP");
  const [radius, setRadius] = useState(60);
  const [service, setService] = useState(services[0]);
  const [limit, setLimit] = useState(100);
  const [email, setEmail] = useState(true);
  const [whatsapp, setWhatsapp] = useState(true);
  const [includeContacts,setIncludeContacts]=useState(false);
  const [draft, setDraft] = useState("");
  const [lead, setLead] = useState(emptyLead);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [feedback, setFeedback] = useState("");
  const [filter, setFilter] = useState("todos");
  const [sort,setSort]=useState("distancia");
  const [editingId,setEditingId]=useState("");
  const [sdrId,setSdrId]=useState("");
  const [contactFilter,setContactFilter]=useState("todos");
  const [leadQuery,setLeadQuery]=useState("");
  const [dataFilter,setDataFilter]=useState<ProspectDataFilter>("todos");
  const [triageFilter,setTriageFilter]=useState<ProspectTriageKey|"todos">("todos");
  const pageSize=20;
  const [leadLimit,setLeadLimit]=useState(pageSize);
  const [expandedLeadId,setExpandedLeadId]=useState("");
  const [searchBusy,setSearchBusy]=useState(false);
  const [searchNote,setSearchNote]=useState("");
  const activeSearch=useRef<AbortController|null>(null);
  const editorAnchor=useRef<HTMLDivElement>(null);
  useEffect(()=>()=>activeSearch.current?.abort(),[]);
  const supported=prospectSegments.some(s=>s.label===segment);
  const valid = Boolean(segment.trim() && city.trim() && (email || whatsapp) && Number.isInteger(radius) && radius >= 10 && radius <= 250);
  const eligible = leads.filter(l => l.distance <= radius);
  const counts=prospectWorkbenchCounts(eligible);
  const triage=prospectTriage(leads,{email,whatsapp});
  const triageCount=(key:ProspectTriageKey)=>eligible.filter(lead=>triage.get(lead.id)?.bucket===key).length;
  const reviewed=eligible.filter(l=>l.contact?.review==="revisado").length;
  const blocked=eligible.filter(l=>l.contact?.review==="nao_contatar").length;
  const editingLead=leads.find(l=>l.id===editingId);
  const sdrLead=eligible.find(l=>l.id===sdrId);
  const editorOpen=Boolean(editingLead||sdrLead);
  useEffect(()=>{if(editorOpen)editorAnchor.current?.focus();},[editorOpen,editingId,sdrId]);
  const draftCount=eligible.filter(l=>l.sdrDraft).length;
  const visible = eligible.filter(l => (filter === "todos" || l.status === filter)&&(contactFilter==="todos"||(l.contact?.review||"pendente")===contactFilter)&&prospectWorkbenchMatches(l,leadQuery,dataFilter)&&(triageFilter==="todos"||triage.get(l.id)?.bucket===triageFilter)).sort((a,b)=>sort==="prioridade"?prospectPriority(b).score-prospectPriority(a).score||a.distance-b.distance:a.distance-b.distance);
  const researchUrl = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(segment.trim() + " em " + city.trim());

  async function searchCompanies(){
    if(!valid||!supported||searchBusy)return;
    const controller=new AbortController();
    activeSearch.current?.abort(); activeSearch.current=controller;setSearchBusy(true);setSearchNote("");setFeedback("");
    try{
      const params=new URLSearchParams({segment,city,radius:String(radius),limit:String(limit),includeContacts:String(includeContacts)});
      const response=await fetch("/api/atendimento/prospeccao?"+params,{cache:"no-store",headers:{"X-Proar-Company-ID":companyId},signal:controller.signal});
      const result=await response.json() as {items?:ProspectResult[];error?:string;note?:string};
      if(controller.signal.aborted)return;
      if(!response.ok||!Array.isArray(result.items))throw Error(result.error||"Não foi possível consultar o radar.");
      const items=result.items;
      setLeads(old=>{
        const next=[...old];
        for(const item of items){
          const existing=next.findIndex(l=>l.id===item.id);
          if(existing>=0){next[existing]=fillPendingProspectContact(next[existing],item);continue;}
          if(next.some(l=>normalizeProspect(l.name)===normalizeProspect(item.name)&&normalizeProspect(l.city)===normalizeProspect(item.city)&&Math.abs(l.distance-item.distance)<.1))continue;
          if(next.length<limit)next.push(item);
        }
        return next;
      });
      setSearchNote(items.length+" empresa(s) retornada(s) pela fonte, até o limite selecionado; "+items.filter(prospectHasContact).length+" com algum dado comercial público para conferência. "+(result.note||""));setLeadLimit(pageSize);
      setFeedback("Consulta concluída. Revise os resultados e as duplicidades; nenhum contato foi realizado.");
    }catch(error){if(!controller.signal.aborted)setFeedback(error instanceof Error?error.message:"Falha na consulta.");}
    finally{if(!controller.signal.aborted)setSearchBusy(false);}
  }
  function loadPlan(plan:ProspectPlan,focusLead?:string){
    setActiveSubTab(focusLead?"resultados":"radar");
    setEditingId("");setSdrId("");setContactFilter("todos");setLeadQuery(focusLead||"");setDataFilter("todos");setTriageFilter("todos");setLeadLimit(pageSize);
    setSegment(plan.segment);setCity(plan.city);setRadius(plan.radius);setService(plan.service);setLimit(plan.limit);setEmail(plan.email);setWhatsapp(plan.whatsapp);setDraft(plan.draft);setLeads(plan.leads);setLead(emptyLead);setFilter("todos");setSearchNote("");setFeedback("");
  }
  function newPlan(){
    setEditingId("");setSdrId("");setContactFilter("todos");setLeadQuery("");setDataFilter("todos");setTriageFilter("todos");setLeadLimit(pageSize);
    setSegment("Clínicas odontológicas");setCity("Mirassol - SP");setRadius(60);setService(services[0]);setLimit(100);setEmail(true);setWhatsapp(true);setDraft("");setLeads([]);setLead(emptyLead);setFilter("todos");setSearchNote("");setFeedback("");
  }
  function startClinic(selected:ClinicSegment){
    newPlan();setActiveSubTab("radar");
    setSegment(selected);setCity(clinicCampaignCity);setRadius(clinicCampaignRadius);
    setService(clinicCampaignService);setLimit(25);setDraft(clinicCampaignDraft);
  }
  function startSegment(selected:ProspectQuickSegment){
    setActiveSubTab("radar");
    const next=prospectQuickDraft(companyName,selected);
    setEditingId("");setSdrId("");setContactFilter("todos");setLeadQuery("");setDataFilter("todos");setTriageFilter("todos");setLeadLimit(pageSize);
    setSegment(selected);setService(next.service);setDraft(next.draft);setLeads([]);setLead(emptyLead);setFilter("todos");setSearchNote("");setFeedback("Público e abordagem preparados. Confira a região e busque empresas; nenhum contato foi realizado.");
  }
  function applyContact(contact:ProspectContact){
    setLeads(old=>old.map(l=>l.id===editingId?{...l,contact,sdrDraft:undefined}:l));setEditingId("");setFeedback("Ficha aplicada; rascunho individual anterior removido para nova revisão. Salve a pesquisa para persistir. Nenhum envio autorizado.");
  }
  function applySdr(draft:SdrDraft){
    setLeads(old=>old.map(l=>l.id===sdrId?{...l,sdrDraft:draft}:l));setSdrId("");setFeedback("Abordagem aplicada à empresa. Salve a pesquisa na biblioteca. Nenhuma mensagem enviada.");
  }
  function createDraft() {
    setDraft("Olá, tudo bem? Somos da " + (companyName.trim() || "nossa empresa") + ". Oferecemos " + service.toLowerCase() + " para empresas da região. Gostaríamos de apresentar nossas soluções para " + segment.trim().toLowerCase() + ". Podemos encaminhar uma apresentação comercial? Se não desejar receber novas comunicações, basta nos informar.");
    setFeedback("Modelo criado com os parâmetros atuais. Revise antes de utilizar.");
  }
  function addLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(searchBusy)return;
    const distance = Number(lead.distance.replace(",", "."));
    if (!valid || !lead.name.trim() || !lead.city.trim() || !lead.distance.trim() || !Number.isFinite(distance) || distance < 0 || distance > radius || !lead.source.trim()) {
      setFeedback("Informe empresa, município, distância conferida dentro do raio e origem da informação."); return;
    }
    if (leads.some(l => normalizeProspect(l.name) === normalizeProspect(lead.name) && normalizeProspect(l.city) === normalizeProspect(lead.city))) {
      setFeedback("Empresa já adicionada nesta sessão."); return;
    }
    if (leads.length >= limit) { setFeedback("Limite de empresas atingido."); return; }
    setLeads(old => [...old, { id: crypto.randomUUID(), name: lead.name.trim(), city: lead.city.trim(), distance, source: lead.source.trim(), status: "revisar" }]);
    setLead(emptyLead); setFeedback("Empresa adicionada à lista de revisão. Nenhum contato foi realizado.");
  }
  async function copyDraft() {
    try { await navigator.clipboard.writeText(draft); setFeedback("Modelo copiado."); }
    catch { setFeedback("Não foi possível copiar automaticamente; selecione o texto do modelo."); }
  }
  function downloadLeadCsv(){
    if(!visible.length)return;
    const url=URL.createObjectURL(new Blob([prospectWorkbenchCsv(visible)],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="proar-prospeccao-empresas.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    setFeedback("Lista filtrada exportada para Excel. Os canais precisam de conferência e autorização; nenhuma mensagem foi enviada.");
  }
  function downloadPlan() {
    const payload = { version: 1, segment, city, radiusKm: radius, service, limit, channels: { email, whatsapp }, draft, companies: eligible, attribution: "© colaboradores OpenStreetMap — ODbL, https://www.openstreetmap.org/copyright (quando aplicável)", mode: "draft-only" };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "proar-prospeccao-rascunho.json"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedback("Rascunho exportado. Nenhuma mensagem foi enviada.");
  }
  return <section className={prospect.root} aria-labelledby="prospect-title">
    <header className={prospect.hero}>
      <div className={prospect.heroIcon}><Radar size={30}/></div>
      <div><small>INTELIGÊNCIA COMERCIAL · PROAR</small><h2 id="prospect-title">Prospecção IA</h2><p>Encontre oportunidades, qualifique empresas e prepare sua próxima campanha.</p></div>
      <span className={prospect.flag}>Modo planejamento</span>
    </header>
    <details className={prospect.metricsDisclosure}><summary>Resumo da pesquisa · {counts.total} empresa(s)</summary><div className={prospect.metrics}>
      {([[Building2,"Empresas na lista",counts.total],[Target,"Qualificadas",counts.qualified],[Mail,"Com dados públicos",counts.withData],[ShieldCheck,"Não contatar",counts.blocked],[MapPin,"Raio configurado",radius+" km"]] as const).map(([MetricIcon,label,value]) => {
        return <article key={String(label)}><MetricIcon size={20}/><span><small>{String(label)}</small><strong>{String(value)}</strong></span></article>;
      })}
    </div></details>
    <nav className={prospect.workbenchNav} aria-label="Áreas da prospecção"><div role="tablist" aria-label="Etapas da prospecção">{prospectTabs.map(([key,label],index)=><button key={key} type="button" role="tab" id={"prospect-tab-"+key} aria-controls={"prospect-"+key+"-panel"} aria-selected={activeSubTab===key} tabIndex={activeSubTab===key?0:-1} disabled={editorOpen&&key!==activeSubTab} onClick={()=>{if(key==="cadencias")setCadencesOpen(true);setActiveSubTab(key);}} onKeyDown={event=>{
      if(editorOpen||!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;event.preventDefault();
      const target=prospectTabs[event.key==="Home"?0:event.key==="End"?prospectTabs.length-1:(index+(event.key==="ArrowLeft"?-1:1)+prospectTabs.length)%prospectTabs.length][0];if(target==="cadencias")setCadencesOpen(true);setActiveSubTab(target);document.getElementById("prospect-tab-"+target)?.focus();
    }}>{label}</button>)}</div><button className={prospect.campaignShortcut} type="button" disabled={editorOpen||searchBusy} onClick={onCampaigns}>Campanhas <ArrowRight size={14} aria-hidden="true"/></button></nav>
    <ProspectLibrary libraryVisible={activeSubTab==="pesquisas"} onReview={()=>setActiveSubTab("pesquisas")} companyId={companyId} operator={operator} principalNumber={principalNumber} fields={{segment,city,radius,service,limit,email,whatsapp,draft,leads}} valid={valid} searchBusy={searchBusy||editorOpen} onLoad={loadPlan} onNew={()=>{newPlan();setActiveSubTab("radar");}} onSegment={startSegment} onClinic={clinicCampaignEnabled(companyId)?startClinic:undefined}/>
    <div id="prospect-cadencias-panel" role="tabpanel" aria-labelledby="prospect-tab-cadencias" hidden={activeSubTab!=="cadencias"}>{cadencesOpen&&<ProspectCadences key={companyId} companyId={companyId}/>}</div>
    {feedback&&<p className={prospect.stageFeedback} role="status" aria-live="polite">{feedback}</p>}
    <section id="prospect-radar-panel" role="tabpanel" aria-labelledby="prospect-tab-radar" hidden={activeSubTab!=="radar"} className={styles.panel}>
        <h2><Search size={20}/> Radar comercial</h2><p>Configure os critérios da pesquisa regional.</p>
        <div className={prospect.fields}>
          <label>Segmento<input value={segment} disabled={searchBusy||leads.length>0} maxLength={120} onChange={e=>setSegment(e.target.value)} placeholder="Ex.: clínicas odontológicas" list="prospect-segments"/><datalist id="prospect-segments">{prospectSegments.map(s=><option key={s.label} value={s.label}/>)}</datalist></label>
          <label>Cidade de referência<input value={city} disabled={searchBusy||leads.length>0} maxLength={120} onChange={e=>setCity(e.target.value)}/></label>
          <label>Raio (km)<input type="number" min={10} max={250} disabled={searchBusy||editorOpen} value={radius} onChange={e=>setRadius(Number(e.target.value))}/></label>
          <label>Limite de empresas<select value={limit} disabled={searchBusy} onChange={e=>setLimit(Number(e.target.value))}>{[25,50,100,250,500].map(v=><option key={v} value={v} disabled={v<leads.length}>{v}</option>)}</select></label>
        </div>
        <label>Serviço oferecido<select value={service} disabled={editorOpen} onChange={e=>setService(e.target.value)}>{services.map(v=><option key={v}>{v}</option>)}</select></label>
        <div className={prospect.channels}><label><input type="checkbox" disabled={editorOpen} checked={email} onChange={e=>setEmail(e.target.checked)}/> <Mail size={16}/> E-mail</label><label><input type="checkbox" disabled={editorOpen} checked={whatsapp} onChange={e=>setWhatsapp(e.target.checked)}/> <MessageSquare size={16}/> WhatsApp autorizado</label></div>
        <label className={prospect.contactOption}><input type="checkbox" checked={includeContacts} disabled={searchBusy||editorOpen} onChange={e=>setIncludeContacts(e.target.checked)}/> Incluir telefone e e-mail comerciais publicados na fonte, para revisão (opcional)</label>
        <div className={prospect.actions}><button type="button" disabled={!valid||!supported||searchBusy||editorOpen} onClick={()=>void searchCompanies()}><Radar size={16}/>{searchBusy?"Buscando…":"Buscar empresas"}</button><a className={prospect.external} href={valid?researchUrl:undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!valid}><Search size={16}/> Consultar mapa externo</a><button disabled={!valid} type="button" onClick={createDraft}><Plus size={16}/> Criar modelo</button><button type="button" disabled={searchBusy||editorOpen} onClick={()=>setActiveSubTab("resultados")}><ArrowRight size={16}/> Conferir empresas ({eligible.length})</button></div>
        <p className={prospect.notice}>Use um segmento da lista e cidade - UF para busca automática. Distâncias em linha reta. Outros segmentos podem ser pesquisados manualmente. A cobertura depende da fonte. O assistente SDR prepara rascunhos individuais para empresas qualificadas e com canal revisado. Segmento e cidade ficam bloqueados enquanto houver empresas na lista.</p>
        {searchNote&&<p role="status">{searchNote}</p>}
        <small>Dados cartográficos: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© colaboradores OpenStreetMap · ODbL</a>.</small>
      </section>
      <section id="prospect-abordagem-panel" role="tabpanel" aria-labelledby="prospect-tab-abordagem" hidden={activeSubTab!=="abordagem"} className={styles.panel}>
        <h2><Mail size={20}/> Abordagem comercial</h2><p>Modelo editável, sem disparo automático.</p>
        <label>Mensagem<textarea aria-label="Mensagem da abordagem" rows={7} value={draft} maxLength={3000} onChange={e=>setDraft(e.target.value)} placeholder="Crie ou escreva uma apresentação comercial…"/></label>
        <div className={prospect.actions}><button type="button" disabled={!draft.trim()} onClick={()=>void copyDraft()}><Clipboard size={16}/> Copiar texto</button><button type="button" disabled={editorOpen||searchBusy} onClick={onCampaigns}><ArrowRight size={16}/> Abrir campanhas existentes</button></div>
        <div className={prospect.notice}><ShieldCheck size={19}/> WhatsApp exige autorização registrada. No e-mail, avalie a base legal, a pertinência e o direito de recusa. Nenhuma mensagem é enviada por esta aba.</div>
      </section>
    {editorOpen&&<div ref={editorAnchor} className={prospect.leadEditor} tabIndex={-1} aria-label="Editor da empresa">
    {editingLead&&<ProspectContactEditor key={editingLead.id} lead={editingLead} onSave={applyContact} onClose={()=>setEditingId("")}/>}
    {sdrLead&&<ProspectSdrEditor key={sdrLead.id} lead={sdrLead} companyId={companyId} companyName={companyName} segment={segment} service={service} email={email} whatsapp={whatsapp} onSave={applySdr} onClose={()=>setSdrId("")}/>}
    </div>}
    <section id="prospect-resultados-panel" role="tabpanel" aria-labelledby="prospect-tab-resultados" hidden={activeSubTab!=="resultados"} className={styles.panel}>
      <h2><Building2 size={20}/> Empresas e qualificação</h2><p>Adicione empresas conferidas em fontes permitidas. Salve a pesquisa na biblioteca para manter os resultados. A qualificação é manual e a prioridade segue regras de proximidade e revisão, não uma previsão de compra.</p>
      <details className={prospect.manualLead}><summary><Plus size={15}/> Adicionar empresa manualmente</summary><form className={prospect.leadForm} onSubmit={addLead}>
        <label>Empresa<input required maxLength={160} value={lead.name} onChange={e=>setLead({...lead,name:e.target.value})}/></label>
        <label>Município<input required maxLength={120} value={lead.city} onChange={e=>setLead({...lead,city:e.target.value})}/></label>
        <label>Distância conferida (km)<input required inputMode="decimal" value={lead.distance} onChange={e=>setLead({...lead,distance:e.target.value})}/></label>
        <label>Fonte da informação<input required maxLength={300} value={lead.source} onChange={e=>setLead({...lead,source:e.target.value})} placeholder="Site institucional, diretório…"/></label>
        <button type="submit" disabled={!valid||searchBusy}><Plus size={16}/> Adicionar</button>
      </form></details>
      <p>Dados públicos para conferir: <strong>{counts.withData}</strong> · Revisão pendente: <strong>{counts.pending}</strong> · Contatos revisados: <strong>{reviewed}</strong> · Não contatar nesta pesquisa: <strong>{blocked}</strong>. Abordagens individuais: <strong>{draftCount}</strong>. Dados revisados não são autorização de marketing.</p>
      <div className={prospect.triageHeader}><strong>Fila de trabalho</strong><button type="button" disabled={editorOpen} onClick={()=>setActiveSubTab("abordagem")}>Revisar abordagem <ArrowRight size={14}/></button><small>Selecione uma etapa para ver as empresas. Alertas são locais à pesquisa; não concedem consentimento.</small></div>
      <div className={prospect.triageGrid} role="group" aria-label="Filtrar pela próxima ação comercial">{prospectTriageOptions.map(option=><button key={option.key} type="button" aria-pressed={triageFilter===option.key} data-tone={option.tone} onClick={()=>{setTriageFilter(triageFilter===option.key?"todos":option.key);setLeadQuery("");setDataFilter("todos");setFilter("todos");setContactFilter("todos");setLeadLimit(pageSize);}}><span><strong>{triageCount(option.key)}</strong><small>{option.label}</small></span><small>{option.hint}</small></button>)}</div>
      <label className={prospect.leadSearch}><span><Search size={15} aria-hidden="true"/> Buscar empresa ou município</span><input type="search" value={leadQuery} placeholder="Nome, cidade ou contato comercial" onChange={e=>{setLeadQuery(e.target.value);setLeadLimit(pageSize);}}/></label><details className={prospect.advancedFilters}><summary><SlidersHorizontal size={16} aria-hidden="true"/> Filtros avançados e exportação</summary><div className={prospect.listTools}><label>Dados comerciais<select value={dataFilter} onChange={e=>{setDataFilter(e.target.value as ProspectDataFilter);setLeadLimit(pageSize);}}><option value="todos">Todos</option><option value="comDados">Com site, telefone ou e-mail</option><option value="semDados">Sem dados de contato</option><option value="comTelefone">Com telefone</option><option value="comEmail">Com e-mail</option></select></label><label>Filtrar<select value={filter} onChange={e=>{setFilter(e.target.value);setLeadLimit(pageSize);}}><option value="todos">Todas</option>{Object.entries(statusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label>Revisão de contatos<select value={contactFilter} onChange={e=>{setContactFilter(e.target.value);setLeadLimit(pageSize);}}><option value="todos">Todas</option><option value="pendente">Pendentes</option><option value="revisado">Revisados</option><option value="nao_contatar">Não contatar</option></select></label><label>Ordenar<select value={sort} onChange={e=>{setSort(e.target.value);setLeadLimit(pageSize);}}><option value="distancia">Proximidade</option><option value="prioridade">Prioridade comercial</option></select></label><button type="button" disabled={!valid||searchBusy||editorOpen} onClick={downloadPlan}><Download size={16}/> Exportar rascunho</button><button type="button" disabled={!visible.length||searchBusy||editorOpen} onClick={downloadLeadCsv}><Download size={16}/> Exportar para Excel</button></div></details>
      {leads.length > eligible.length && <p>{leads.length-eligible.length} empresa(s) fora do raio atual, excluídas desta visão e da exportação.</p>}
      <div className={prospect.resultsStatus}><strong aria-live="polite">{Math.min(visible.length,leadLimit)} de {visible.length} resultado(s)</strong>{(leadQuery||dataFilter!=="todos"||filter!=="todos"||contactFilter!=="todos"||triageFilter!=="todos")&&<button type="button" onClick={()=>{setLeadQuery("");setDataFilter("todos");setFilter("todos");setContactFilter("todos");setTriageFilter("todos");setLeadLimit(pageSize);}}>Limpar filtros</button>}</div>
      {visible.length ? <div className={prospect.tableWrap}><table className={prospect.leadTable} role="table" aria-label="Empresas em prospecção">
        <thead role="rowgroup"><tr role="row"><th role="columnheader">Empresa</th><th role="columnheader">Qualificação</th><th role="columnheader">Prioridade</th><th role="columnheader">Ficha comercial</th><th role="columnheader">Abordagem</th><th role="columnheader">Origem</th><th role="columnheader">Ação</th></tr></thead>
        <tbody role="rowgroup">{visible.slice(0,leadLimit).map(l=>{
          const priority=prospectPriority(l),source=safeLeadSource(l.source),nextAction=triage.get(l.id);
          const reviewTone=l.contact?.review==="nao_contatar"?"blocked":l.contact?.review==="revisado"?"ready":"pending";
          return <tr role="row" key={l.id} data-qualification={l.status} data-lead-expanded={expandedLeadId===l.id||editingId===l.id||sdrId===l.id}>
            <th scope="row" role="rowheader" className={prospect.leadIdentity}><div className={prospect.leadSummary}><span className={prospect.leadAvatar} aria-hidden="true">{l.name.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join("").toUpperCase()}</span><div><strong>{l.name}</strong><small><MapPin size={13} aria-hidden="true"/>{l.city} · {l.distance} km</small>{l.contact?.phone&&<small>{l.contact.phone}</small>}</div><button type="button" className={prospect.leadExpand} aria-label={"Detalhes de "+l.name} aria-expanded={expandedLeadId===l.id||editingId===l.id||sdrId===l.id} onClick={()=>setExpandedLeadId(current=>current===l.id?"":l.id)}><Ellipsis size={18} aria-hidden="true"/></button></div>{nextAction&&<span className={prospect.nextAction} data-tone={prospectTriageOptions.find(o=>o.key===nextAction.bucket)?.tone} title={nextAction.reason}>{prospectTriageOptions.find(o=>o.key===nextAction.bucket)?.label}{nextAction.duplicate&&nextAction.bucket!=="duplicidade"?" · possível duplicidade":""}</span>}</th>
            <td role="cell" className={prospect.leadQualification}><span className={prospect.mobileFieldLabel}>Qualificação</span><select data-tone={l.status==="qualificado"?"ready":l.status==="descartado"?"neutral":"pending"} aria-label={"Qualificação de "+l.name} value={l.status} disabled={editorOpen} onChange={e=>{const status=e.target.value as Lead["status"];setLeads(old=>old.map(item=>item.id===l.id?{...item,status,...(status!=="qualificado"?{sdrDraft:undefined}:{})}:item));}}>{Object.entries(statusLabels).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></td>
            <td role="cell" className={prospect.leadPriority}><strong className={prospect.leadPill} data-tone={priority.label==="Alta"?"ready":priority.label==="Média"?"blue":priority.label==="Não contatar"?"blocked":"neutral"} aria-label={"Prioridade "+priority.label+", "+priority.score+" de 100"}>{priority.label} · {priority.score}/100</strong></td>
            <td role="cell" className={prospect.leadReview}><span className={prospect.leadPill} data-tone={reviewTone}>{contactReadiness(l.contact)}</span>{prospectHasContact(l)&&<small className={prospect.contactIndicators}>{[l.contact?.website?"Site":null,l.contact?.phone?"Telefone":null,l.contact?.email?"E-mail":null].filter(Boolean).join(" · ")}</small>}<button type="button" className={prospect.reviewLeadButton} disabled={editorOpen} onClick={()=>setEditingId(l.id)}>Editar ficha</button></td>
            <td role="cell" className={prospect.leadSdr}><button type="button" className={prospect.sdrLeadButton} disabled={editorOpen||nextAction?.blocked||!supported||!((email&&canPrepareSdr(l,"email"))||(whatsapp&&canPrepareSdr(l,"whatsapp")))} onClick={()=>setSdrId(l.id)}>{l.sdrDraft?"Rever abordagem":"Preparar abordagem"}</button><small>{nextAction?.blocked?"Bloqueio identificado nesta pesquisa":l.sdrDraft?"Rascunho "+(l.sdrDraft.channel==="email"?"e-mail":"WhatsApp"):"Requer qualificação e canal revisado"}</small></td>
            <td role="cell" className={prospect.leadSource}>{source?<a href={source.href} target="_blank" rel="noopener noreferrer" aria-label={"Abrir fonte de "+l.name+" ("+source.hostname+")"} title={source.href}><ExternalLink size={14} aria-hidden="true"/> Abrir fonte</a>:<span title={l.source}>{l.source}</span>}</td>
            <td role="cell" className={prospect.leadRemove}><button type="button" disabled={editorOpen} aria-label={"Remover "+l.name} onClick={()=>setLeads(old=>old.filter(item=>item.id!==l.id))}><Trash2 size={16}/></button></td>
          </tr>;
        })}</tbody>
      </table></div> : <div className={prospect.empty}><Radar size={28}/><strong>Nenhuma empresa nesta visão</strong><small>{eligible.length?"Ajuste os filtros para encontrar empresas da pesquisa.":"Configure o radar e adicione os resultados conferidos."}</small></div>}
      {visible.length>leadLimit&&<button className={prospect.moreResults} type="button" onClick={()=>setLeadLimit(n=>n+pageSize)}>Mostrar mais {Math.min(pageSize,visible.length-leadLimit)} empresas</button>}
    </section>
  </section>;
}
