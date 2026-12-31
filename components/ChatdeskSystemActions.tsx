"use client";
import { useEffect, useRef, useState } from "react";
import {BrazilianScheduleInput} from "./BrazilianScheduleInput";
import {ChatdeskCommercialLookup} from "./ChatdeskCommercialLookup";
import {exactContextCustomer} from "../lib/chatdesk-schedule-context";
import type {VisitDraft} from "../app/atendimento/ProspectVisitReview";
import type {ServiceIntake} from "../lib/chatdesk-local";
import { mentionsMultipleVisitSlots, parseAppointmentVoice, type AppointmentVoiceDraft } from "../lib/chatdesk-voice";
import styles from "../app/atendimento/workspace.module.css";
import compact from "../app/atendimento/CommercialCompact.module.css";
import {CalendarDays,CalendarClock,UserRound,Search,Package,Mic,ChevronRight,MessageSquare} from "lucide-react";
type Row = Record<string,string>;
type Context = { records: Row[]; customers: Row[]; orders: Row[]; technicians: Row[]; modules: {module:string;count:number}[]; capabilities: {customer:boolean;schedule:boolean;reschedule:boolean;confirmation:boolean} };
type VoiceRecognition = { lang:string; continuous:boolean; interimResults:boolean; maxAlternatives:number; onresult:((event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null; onerror:((event:{error?:string})=>void)|null; onend:(()=>void)|null; start:()=>void; stop:()=>void };
type VoiceConstructor = new()=>VoiceRecognition;
type CepMatch = {zipCode:string;street:string;complement:string;neighborhood:string;city:string;state:string};
export function ChatdeskSystemActions({ companyId, phone = "", name = "", intake, visitDraft, onOrderScheduled, allowWhatsAppConfirmation=true, workbench=false }: {companyId:string;workbench?:boolean;allowWhatsAppConfirmation?:boolean;phone?:string;name?:string;intake?:ServiceIntake;visitDraft?:VisitDraft;onOrderScheduled?:(orderId:string)=>void}) {
  const [actionView,setActionView]=useState<"inicio"|"operacao"|"consulta"|"comercial"|"audio">(workbench&&!visitDraft&&!phone&&!intake?"inicio":"operacao");
  const [actionQuery,setActionQuery]=useState("");
  const [context,setContext] = useState<Context|null>(null);
  const [query,setQuery] = useState(visitDraft?.phone||phone);
  const [module,setModule] = useState("");
  const [kind,setKind] = useState(visitDraft?"schedule":"customer");
  const [fields,setFields] = useState<Record<string,string>>(visitDraft?{name:visitDraft.customerName,phone:visitDraft.phone,customer:visitDraft.customerId,date:visitDraft.date,time:visitDraft.time,duration:String(visitDraft.duration),tech:visitDraft.tech,service:visitDraft.service,address:visitDraft.address}:{name,phone});
  const [review,setReview] = useState<{command:string;review:string;summary:string;kind:string}|null>(null);
  const [feedback,setFeedback] = useState("");
  const [slotCheck,setSlotCheck]=useState<{command:string;text:string}|null>(null);
  const [busy,setBusy] = useState(false);
  const [log,setLog] = useState<string[]>([]);
  const [voiceTranscript,setVoiceTranscript] = useState("");
  const [voiceDraft,setVoiceDraft] = useState<AppointmentVoiceDraft|null>(null);
  const [voiceCity,setVoiceCity] = useState("");
  const [voiceState,setVoiceState] = useState("SP");
  const [voiceStreet,setVoiceStreet] = useState("");
  const [cepMatches,setCepMatches] = useState<CepMatch[]>([]);
  const [cepFeedback,setCepFeedback] = useState("");
  const [cepBusy,setCepBusy] = useState(false);
  const [similarCustomers,setSimilarCustomers] = useState<Row[]>([]);
  const [similarCheck,setSimilarCheck] = useState<"idle"|"clear"|"matches">("idle");
  const [allowSimilarCreate,setAllowSimilarCreate] = useState(false);
  const [listening,setListening] = useState(false);
  const voiceRef = useRef<VoiceRecognition|null>(null);
  useEffect(()=>()=>{voiceRef.current?.stop();},[]);
  const headers = {"Content-Type":"application/json","X-Proar-Company-ID":companyId};
  async function consult(search=query):Promise<Context|null> {
    setBusy(true);setFeedback("");
    try {
      const response = await fetch(`/api/atendimento/acoes?q=${encodeURIComponent(search)}&module=${encodeURIComponent(module)}`,{headers,cache:"no-store"});
      const data = await response.json();if(!response.ok)throw new Error(data.error);
      setContext(data);return data as Context;
    } catch(error) {setFeedback(error instanceof Error?error.message:"Consulta indisponível.");return null;}
    finally{setBusy(false);}
  }
  const value = (key:string) => fields[key] || "";
  function edit(key:string,text:string){setFields(previous=>({...previous,[key]:text}));setReview(null);if(kind==="customer"&&["name","address"].includes(key)){setSimilarCheck("idle");setSimilarCustomers([]);setAllowSimilarCreate(false);}}
  const normalizeComparable=(input:string)=>input.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g," ").trim();
  async function checkSimilarCustomers() {
    const customerName=value("name").trim(), customerAddress=value("address").trim();
    if(customerName.length<3||customerAddress.length<5){setFeedback("Preencha nome e endereço para verificar cadastros parecidos.");return;}
    setBusy(true);setFeedback("");
    try {
      const searches=[customerName,customerAddress].filter(Boolean);
      const results=await Promise.all(searches.map(async term=>{
        const response=await fetch(`/api/atendimento/acoes?q=${encodeURIComponent(term)}&module=`,{headers,cache:"no-store"});
        const data=await response.json();if(!response.ok)throw new Error(data.error||"Consulta de clientes indisponível.");
        return (data.customers||[]) as Row[];
      }));
      const unique=new Map<string,Row>();results.flat().forEach(row=>unique.set(row.id,row));
      const nameKey=normalizeComparable(customerName), addressKey=normalizeComparable(customerAddress);
      const nameTokens=nameKey.split(" ").filter(token=>token.length>2), addressTokens=addressKey.split(" ").filter(token=>token.length>3&&!["rua","avenida","numero","cep","balsamo","mirassol","sp"].includes(token));
      const candidates=[...unique.values()].filter(row=>{
        const existingName=normalizeComparable(String(row.name||"")), existingAddress=normalizeComparable(String(row.address||""));
        const exactOrNearName=existingName===nameKey||(nameKey.length>=5&&(existingName.includes(nameKey)||nameKey.includes(existingName)));
        const sharedName=nameTokens.filter(token=>existingName.includes(token)).length;
        const similarName=nameTokens.length>0&&sharedName>=Math.min(2,nameTokens.length);
        const sharedAddress=addressTokens.filter(token=>existingAddress.includes(token)).length;
        const similarAddress=addressTokens.length>0&&sharedAddress>=Math.min(2,addressTokens.length);
        return exactOrNearName||similarName||similarAddress;
      }).slice(0,8);
      setSimilarCustomers(candidates);setSimilarCheck(candidates.length?"matches":"clear");setAllowSimilarCreate(false);
      setFeedback(candidates.length?"Encontramos possíveis cadastros semelhantes. Confira antes de criar outro.":"Nenhum cliente parecido foi localizado pelo nome ou endereço.");
    } catch(error){setSimilarCheck("idle");setFeedback(error instanceof Error?error.message:"Não foi possível verificar possíveis duplicados.");}
    finally{setBusy(false);}
  }
  function selectSimilarCustomer(row:Row) {
    setContext(previous=>previous?({...previous,customers:[row,...previous.customers.filter(item=>item.id!==row.id)]}):previous);
    setActionView("operacao");setKind("schedule");setFields(previous=>({...previous,customer:row.id,address:String(row.address||previous.address||""),voiceName:String(row.name||"")}));
    setFeedback("Cadastro existente selecionado. Complete data, horário e técnico para preparar o agendamento.");
    setSimilarCheck("idle");setAllowSimilarCreate(false);
  }
  function chooseReschedule(row: Row) {
    const matchedTechnicians = context?.technicians.filter(tech => row.technicianId ? tech.id === row.technicianId : normalizeComparable(tech.name) === normalizeComparable(row.tech || "")) || [];
    setActionView("operacao");setKind("reschedule");setReview(null);
    setFields(previous=>({...previous,order:row.id,date:row.date||"",time:row.time||"",duration:String(row.duration||60),tech:matchedTechnicians.length===1?matchedTechnicians[0].id:""}));
    setFeedback(`Altere apenas a programação da ${row.id}. O cliente e o serviço serão mantidos.`);
  }
  const currentCommand=()=>kind === "customer" ? ["cadastrar",value("name"),value("phone"),value("address")].join(" | ") : kind === "schedule" ? ["agendar",value("customer"),value("date"),value("time"),value("duration")||"60",value("tech"),value("service"),value("address")].join(" | ") : kind === "reschedule" ? ["reagendar",value("order"),value("date"),value("time"),value("duration")||"60",value("tech")].join(" | ") : ["confirmar",value("order")].join(" | ");
  async function run(execute=false) {
    if(!allowWhatsAppConfirmation&&(kind==="confirmation"||review?.kind==="confirmation")){setFeedback("Confirmação por WhatsApp indisponível nesta caixa. Use a conversa do número correto.");return;}
    const command=execute?review!.command:currentCommand();
    setBusy(true);setFeedback("");
    try {
      const response = await fetch("/api/atendimento/acoes",{method:"POST",headers,body:JSON.stringify({command,...(execute?{review:review!.review}:{})})});
      const data = await response.json();if(!response.ok)throw new Error(data.error);
      if(execute){const completedKind=review?.kind;setLog(previous=>[`${data.message}${data.recordId?` Registro: ${data.recordId}`:""}`,...previous].slice(0,10));setReview(null);
      if(completedKind==="schedule"&&data.saved){setFields(previous=>({...previous,date:"",time:"",service:""}));setVoiceDraft(null);setVoiceTranscript("");setFeedback(onOrderScheduled&&data.recordId?"OS salva. Confira o vínculo na conversa; o registro não deve ser repetido. Para uma segunda visita, informe novo serviço, data e horário.":"OS salva. Para uma segunda visita, informe o serviço, a data e o horário e faça uma nova revisão.");if(onOrderScheduled&&data.recordId)onOrderScheduled(String(data.recordId));}
      if(completedKind==="reschedule"&&data.saved){setFields(previous=>({...previous,order:"",date:"",time:"",tech:""}));setContext(previous=>previous?({...previous,orders:previous.orders.filter(row=>row.id!==data.recordId)}):previous);}
      if(completedKind==="customer"&&voiceDraft?.name&&data.recordId){setKind("schedule");setFields(previous=>({...previous,customer:data.recordId,voiceName:voiceDraft.name,address:voiceDraft.address||previous.address,service:voiceDraft.service||previous.service,date:voiceDraft.date||previous.date,time:voiceDraft.time||previous.time}));setFeedback("Cliente cadastrado. Complete data, horário e técnico para preparar o agendamento.");}}
      else setReview({...data,command});
    }catch(error){setFeedback(error instanceof Error?error.message:"Ação sem confirmação. Consulte o sistema antes de repetir.");}
    finally{setBusy(false);}
  }
  async function checkSlot(){
    const command=currentCommand();setBusy(true);setSlotCheck(null);
    try{const r=await fetch("/api/atendimento/acoes",{method:"POST",headers,body:JSON.stringify({command,checkSlot:true})});const d=await r.json();if(!r.ok)throw Error(d.error||"Consulta indisponível.");setSlotCheck({command,text:d.available?"Nenhum conflito identificado na validação atual do ProAR. Horário não reservado; confira deslocamento e confirme a ação.":d.reason||"Horário não validado."});}catch(e){setSlotCheck({command,text:e instanceof Error?e.message:"Consulta indisponível."});}finally{setBusy(false);}
  }
  async function prepareContextSchedule(){
    if(!phone&&!intake)return;
    setKind("schedule");setActionView("operacao");setReview(null);setSlotCheck(null);
    const service=[intake?.service,intake?.symptom].filter(Boolean).join(" • ").replace(/\|/g," ").slice(0,500);
    const address=[intake?.address,intake?.district,intake?.city,intake?.site,intake?.room].filter(Boolean).join(" • ").replace(/\|/g," ").slice(0,500);
    setFields(previous=>({...previous,service,address,date:"",time:"",tech:"",customer:""}));
    if(!phone){setFeedback("Rascunho preenchido. Consulte o cliente e confira os dados antes de gravar.");return;}
    const data=await consult(phone);
    if(!data)return;
    const existing=exactContextCustomer(phone,data.customers);
    if(!existing){setFeedback("Não há cadastro único pelo telefone. Selecione o cliente correto ou faça um cadastro após conferir possíveis duplicados.");return;}
    setFields(previous=>previous.customer?previous:{...previous,customer:existing.id,address:previous.address===address&&!address?String(existing.address||""):previous.address});
    setFeedback("Cadastro único localizado pelo telefone. Confira o endereço, serviço, data, horário e técnico. Nenhuma OS foi criada.");
  }
  function startVoice() {
    if(listening){voiceRef.current?.stop();return;}
    const voiceWindow=window as Window & {SpeechRecognition?:VoiceConstructor;webkitSpeechRecognition?:VoiceConstructor};
    const Constructor=voiceWindow.SpeechRecognition||voiceWindow.webkitSpeechRecognition;
    if(!Constructor){setFeedback("Este navegador não oferece ditado por voz. Digite o relato no campo de transcrição.");return;}
    const recognition=new Constructor();recognition.lang="pt-BR";recognition.continuous=false;recognition.interimResults=false;recognition.maxAlternatives=1;
    recognition.onresult=event=>{const transcript=event.results[0]?.[0]?.transcript||"";setVoiceTranscript(transcript);void applyVoice(transcript);};
    recognition.onerror=event=>{setFeedback(event.error==="not-allowed"?"Permissão de microfone negada. Você ainda pode digitar o relato.":"Não foi possível reconhecer o áudio. Tente novamente ou digite o relato.");};
    recognition.onend=()=>{setListening(false);voiceRef.current=null;};
    voiceRef.current=recognition;setFeedback("");setListening(true);recognition.start();
  }
  async function applyVoice(transcript=voiceTranscript) {
    if(mentionsMultipleVisitSlots(transcript)){
      setReview(null);setVoiceDraft(null);setFields(previous=>({...previous,date:"",time:"",service:""}));
      setFeedback("O relato parece ter mais de uma visita. Separe em um relato por visita e revise cada OS antes de salvar.");
      return;
    }
    const parsed=parseAppointmentVoice(transcript);
    setVoiceDraft(parsed);setVoiceCity(parsed.city);setVoiceState(parsed.state||"SP");setVoiceStreet(parsed.street);setCepMatches([]);setCepFeedback("");setKind("schedule");setReview(null);
    setFields(previous=>({...previous,voiceName:parsed.name,address:parsed.address||previous.address||"",service:parsed.service||previous.service||"",date:parsed.date,time:parsed.time,duration:previous.duration||"60",customer:""}));
    if(!parsed.name&&!parsed.address&&!parsed.service){setFeedback("Não consegui separar nome, endereço e problema. Revise o texto ou dite em frases curtas.");return;}
    setFeedback("Relato interpretado. Confira os campos e complete os dados que faltam antes de criar o agendamento.");
    const search=parsed.phone||parsed.name;
    if(search){
      const found=await consult(search);
      const normalize=(value:string)=>value.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
      const phoneDigits=(value:string)=>value.replace(/\\D/g,"").replace(/^55/,"");
      const parsedDigits=phoneDigits(parsed.phone);
      const matches=(found?.customers||[]).filter(row=>parsed.phone?[row.phone,row.whatsapp].some(value=>phoneDigits(String(value||""))===parsedDigits):normalize(row.name)===normalize(parsed.name));
      if(matches.length===1){setFields(previous=>({...previous,customer:matches[0].id,address:parsed.address||matches[0].address||previous.address}));setFeedback("Cliente localizado. Confira o endereço, relato, data, horário e técnico antes de gravar.");}
      else if(parsed.name)setFeedback("Relato interpretado, mas o cliente não foi localizado de forma única. Selecione o cadastro correto ou cadastre o cliente com telefone.");
    }
  }
  async function validateVoiceAddress() {
    if(voiceCity.trim().length<3||voiceStreet.trim().length<3||voiceState.trim().length!==2){setCepFeedback("Informe cidade, UF e ao menos 3 letras do logradouro.");return;}
    setCepBusy(true);setCepFeedback("");
    try {
      const params=new URLSearchParams({city:voiceCity.trim(),state:voiceState.trim().toUpperCase(),street:voiceStreet.trim()});
      const response=await fetch(`/api/cep/search?${params.toString()}`,{cache:"no-store"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Não foi possível localizar o CEP.");
      setCepMatches((data.matches||[]) as CepMatch[]);
      setCepFeedback(data.matches?.length===1?"Encontramos uma opção. Confira o logradouro e selecione para preencher o endereço.":"Selecione a correspondência correta para preencher o CEP e complementar o endereço.");
    } catch(error){setCepFeedback(error instanceof Error?error.message:"Consulta de CEP indisponível.");setCepMatches([]);}
    finally{setCepBusy(false);}
  }
  function applyCepMatch(match:CepMatch) {
    const number=voiceDraft?.address.match(/\b(?:n(?:ú|u)mero|n[º°o]|#)\s*(\d+[A-Za-z]?)\b/i)?.[1];
    const reference=voiceDraft?.address.match(/\(([^)]+)\)/)?.[1];
    const address=[match.street,number?`nº ${number}`:null,match.complement,match.neighborhood,match.city+`/${match.state}`,`CEP ${match.zipCode}`,reference?`Referência: ${reference}`:null].filter(Boolean).join(" • ");
    edit("address",address);
    setVoiceDraft(previous=>previous?({...previous,address,city:match.city,state:match.state,street:match.street}):previous);
    setCepFeedback("Endereço e CEP preenchidos. Confirme com o cliente o número, bloco e complemento.");
    setCepMatches([]);
  }
  function prepareVoiceCustomer() {
    if(!voiceDraft)return;
    setActionView("operacao");setKind("customer");setReview(null);setFields(previous=>({...previous,name:voiceDraft.name||previous.name,phone:voiceDraft.phone||previous.phone,address:voiceDraft.address||previous.address}));
    setFeedback("Complete o WhatsApp com DDD e confirme o cadastro. Depois consulte e selecione o cliente para agendar.");
  }
  const reviewPanel=review && <section className={styles.actionReview} aria-label="Revisão da ação"><h3>Confira os dados</h3><p>{review.summary}</p><div className={styles.actions}><button disabled={busy} onClick={()=>void run(true)}>{review.kind==="confirmation"?"Enviar confirmação pelo WhatsApp":"Executar no ProAR"}</button><button disabled={busy} onClick={()=>setReview(null)}>Descartar</button></div></section>;
  const shortcuts=[
    {label:"Agendar visita",detail:"Preparar cliente, técnico, data e endereço",view:"operacao",kind:"schedule",tone:"green",Icon:CalendarDays},
    {label:"Reagendar OS existente",detail:"Manter a OS e revisar o novo horário",view:"operacao",kind:"reschedule",tone:"purple",Icon:CalendarClock},
    {label:"Cadastrar cliente",detail:"Consultar cadastros semelhantes antes de salvar",view:"operacao",kind:"customer",tone:"cyan",Icon:UserRound},
    {label:"Consultar clientes e agenda",detail:"Buscar por cliente, OS, módulo ou data",view:"consulta",kind:"",tone:"cyan",Icon:Search},
    {label:"Consultar catálogo",detail:"Consultar serviços e produtos cadastrados",view:"comercial",kind:"",tone:"amber",Icon:Package},
    {label:"Agendar por áudio",detail:"Transcrever e revisar um rascunho",view:"audio",kind:"",tone:"purple",Icon:Mic},
    ...(allowWhatsAppConfirmation?[{label:"Preparar pedido de confirmação",detail:"Revisar destinatário e horário da OS",view:"operacao",kind:"confirmation",tone:"green",Icon:MessageSquare} as const]:[]),
  ] as const;
  const matchingShortcuts=shortcuts.filter(item=>normalizeComparable(item.label+" "+item.detail).includes(normalizeComparable(actionQuery)));
  return <section className={`${styles.panel} ${styles.systemActions} ${workbench?compact.operational:""}`} aria-label="Assistente operacional do sistema" data-operational-workbench={workbench}>
    <span className={styles.badge}>AÇÕES REAIS NO PROAR</span><h2>Assistente operacional</h2>
    {visitDraft&&<p role="status">Rascunho de visita comercial: {visitDraft.customerName}. Consulte o cadastro e os técnicos, confirme os campos e faça a revisão operacional. Nenhum horário reservado.</p>}
    <p>Consulte os dados da empresa, cadastre clientes e agende ou reagende atendimentos. Comandos guiados locais, sem serviço externo de IA. Cada ação respeita seu perfil e fica registrada no sistema.</p>
    {workbench&&<nav className={`${styles.systemActionsTabs} ${compact.actionTabs}`} aria-label="Áreas do assistente operacional">{([["inicio","Início"],["operacao","Cadastro e agenda"],["consulta","Consultar sistema"],["comercial","Consulta comercial"],["audio","Agendar por áudio"]] as const).map(([key,label])=><button key={key} type="button" aria-pressed={actionView===key} aria-controls={"operational-"+key} onClick={()=>setActionView(key)} disabled={busy||listening}>{label}</button>)}</nav>}
    {feedback && <p className={styles.operationFeedback} role="alert">{feedback}</p>}
    {workbench&&reviewPanel}
    {workbench&&<div id="operational-inicio" className={compact.homeMenu} hidden={actionView!=="inicio"}>
      <label className={compact.homeSearch}><Search size={18} aria-hidden="true"/><input type="search" aria-label="Buscar ação no sistema" placeholder="Buscar ação (ex.: OS, cliente, agenda)" value={actionQuery} onChange={event=>setActionQuery(event.target.value)}/></label>
      <div className={compact.shortcutList} aria-label="Atalhos operacionais">{matchingShortcuts.map(({label,detail,view,kind:nextKind,tone,Icon})=><button key={label} type="button" disabled={busy||listening||Boolean(review)} onClick={()=>{if(nextKind&&nextKind!==kind){setKind(nextKind);setReview(null);}setActionView(view);}}><span className={compact.shortcutIcon} data-tone={tone}><Icon size={20} aria-hidden="true"/></span><span><strong>{label}</strong><small>{detail}</small></span><ChevronRight size={18} aria-hidden="true"/></button>)}</div>
      {!matchingShortcuts.length&&<p role="status">Nenhuma ação encontrada. Tente outro termo.</p>}
    </div>}
    <div id={workbench?"operational-consulta":undefined} className={styles.systemActionsPane} hidden={workbench&&actionView!=="consulta"}>
    <form className={styles.actions} onSubmit={event=>{event.preventDefault();void consult();}}><label>Buscar cliente ou agendamento<input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Nome, telefone, OS ou data" maxLength={100}/></label><label>Módulo<select aria-label="Módulo" value={module} onChange={event=>setModule(event.target.value)}><option value="">Clientes e agenda</option>{context?.modules.map(item=><option key={item.module} value={item.module}>{item.module}</option>)}</select></label><button disabled={busy}>Consultar sistema</button></form>
    {context && <><p>Consulta limitada a 30 clientes e 50 OS por busca. Refine o termo para localizar outros registros.</p><details><summary>Módulos disponíveis ao seu perfil</summary><p>{context.modules.map(module=>`${module.module}: ${module.count}`).join(" • ") || "Nenhum módulo adicional disponível."}</p></details>
      {module && <div className={styles.tableWrap}><table><caption>Registros do módulo selecionado • até 50 resultados</caption><thead><tr><th>ID</th><th>Registro</th><th>Cliente</th><th>Data</th><th>Status</th></tr></thead><tbody>{context.records.map(row=><tr key={row.id}><td>{row.id}</td><td>{row.name}</td><td data-customer-name>{row.client}</td><td>{row.date}</td><td>{row.status}</td></tr>)}</tbody></table></div>}
      <div className={styles.tableWrap}><table><caption>Clientes encontrados</caption><thead><tr><th>Cliente</th><th>ID</th><th>Contato</th><th>Ação</th></tr></thead><tbody>{context.customers.map(row=><tr key={row.id}><td data-customer-name>{row.name}</td><td>{row.id}</td><td>{row.phone}</td><td><button onClick={()=>{setActionView("operacao");setKind("schedule");setFields(previous=>({...previous,customer:row.id,address:row.address||"",date:"",time:"",service:""}));setReview(null);}}>Agendar</button></td></tr>)}</tbody></table></div>
      <div className={styles.tableWrap}><table><caption>Agendamentos encontrados</caption><thead><tr><th>OS / Cliente</th><th>Data e hora</th><th>Técnico</th><th>Confirmação</th><th>Ação</th></tr></thead><tbody>{context.orders.map(row=><tr key={row.id}><td>{row.id}<br/>{row.client}</td><td>{row.date} {row.time}</td><td>{row.tech}</td><td>{row.confirmation}</td><td>{allowWhatsAppConfirmation&&<button onClick={()=>{setActionView("operacao");setKind("confirmation");edit("order",row.id);}}>Pedir confirmação</button>}{context.capabilities.reschedule&&/^(agendada|reagendada|cliente confirmado)$/i.test(row.status||"")&&<button type="button" disabled={busy} onClick={()=>chooseReschedule(row)}>Reagendar esta OS</button>}</td></tr>)}</tbody></table></div></>}
    </div><div id={workbench?"operational-comercial":undefined} className={styles.systemActionsPane} hidden={workbench&&actionView!=="comercial"}><ChatdeskCommercialLookup key={companyId+":"+phone} companyId={companyId} disabled={busy} onService={service=>{setActionView("operacao");setKind("schedule");edit("service",service);setFeedback("Serviço selecionado do catálogo. Complete os dados do agendamento.");}}/>
    </div><div id={workbench?"operational-operacao":undefined} className={styles.systemActionsPane} hidden={workbench&&actionView!=="operacao"}>
    {(phone||intake?.service||intake?.symptom)&&<section className={styles.actionReview}><h3>Agendamento desta conversa</h3><p>{[name,phone,intake?.service,intake?.symptom,intake?.city,intake?.district,intake?.address,intake?.appliance].filter(Boolean).join(" • ")}</p><button type="button" disabled={busy||Boolean(review)} onClick={()=>void prepareContextSchedule()}>Preparar agendamento pelo telefone</button><small>Localiza o cadastro e preenche um rascunho. Não cria uma OS até a revisão e confirmação.</small></section>}
    <form className={styles.operationForm} aria-label="Preparar cadastro ou agendamento" onSubmit={event=>{event.preventDefault();if(kind==="customer"){if(similarCheck==="idle"){void checkSimilarCustomers();return;}if(similarCheck==="matches"&&!allowSimilarCreate){setFeedback("Confira os resultados e selecione o cadastro existente ou confirme que é outra pessoa.");return;}}void run();}}>
      <label>O que deseja fazer?<select aria-label="O que deseja fazer?" value={kind} onChange={event=>{setKind(event.target.value);setReview(null);}}><option value="customer">Cadastrar cliente</option><option value="schedule">Criar agendamento</option><option value="reschedule">Reagendar OS existente</option>{allowWhatsAppConfirmation&&<option value="confirmation">Enviar pedido de confirmação</option>}</select></label>
      {kind === "customer" && <><label>Nome completo<input required value={value("name")} onChange={event=>edit("name",event.target.value)} maxLength={150}/></label><label>WhatsApp com DDD<input required type="tel" value={value("phone")} onChange={event=>edit("phone",event.target.value)} maxLength={20}/></label><label>Endereço<input required value={value("address")} onChange={event=>edit("address",event.target.value)} maxLength={500} placeholder="Rua, número, bairro, cidade e CEP"/></label><button type="button" disabled={busy} onClick={()=>void checkSimilarCustomers()}>{busy?"Verificando…":"Verificar nome e endereço parecidos"}</button>{similarCheck==="clear"&&<p role="status">Verificação concluída: nenhum cadastro parecido localizado.</p>}{similarCustomers.length>0&&<div className={styles.similarCustomers} role="status"><b>Possíveis cadastros existentes</b>{similarCustomers.map(row=><article key={row.id}><span><strong>{row.name}</strong> • {row.id}</span><small>{row.address||"Endereço não informado"}{row.phone?` • ${row.phone}`:""}</small><button type="button" onClick={()=>selectSimilarCustomer(row)}>Usar este cadastro</button></article>)}<label className={styles.similarConsent}><input type="checkbox" checked={allowSimilarCreate} onChange={event=>setAllowSimilarCreate(event.target.checked)}/>Conferi os resultados e este cadastro é de outra pessoa.</label></div>}</>}
      {kind === "reschedule" && <><label>Número da OS a manter<input required value={value("order")} onChange={event=>edit("order",event.target.value)} maxLength={90}/></label><p>Use a OS já salva. Esta ação não envia WhatsApp; o pedido de confirmação é separado.</p><div className={styles.actions}><label>Nova data<BrazilianScheduleInput kind="date" required value={value("date")} onValueChange={date=>edit("date",date)}/></label><label>Novo horário de Brasília<BrazilianScheduleInput kind="time" required value={value("time")} onValueChange={time=>edit("time",time)}/></label><label>Duração em minutos<input required type="number" min={15} max={480} value={value("duration")||"60"} onChange={event=>edit("duration",event.target.value)}/></label></div><label>Técnico<select aria-label="Técnico" required value={value("tech")} onChange={event=>edit("tech",event.target.value)}><option value="">Consulte e selecione o técnico</option>{context?.technicians.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label></>}
      {kind === "schedule" && <>{voiceDraft?.name&&<label>Nome informado por áudio<input value={value("voiceName")} onChange={event=>edit("voiceName",event.target.value)} maxLength={150}/></label>}<label>Cliente<select aria-label="Cliente" required value={value("customer")} onChange={event=>{const id=event.target.value;const selected=context?.customers.find(row=>row.id===id);setReview(null);setFields(previous=>({...previous,customer:id,address:selected?.address||""}));}}><option value="">Consulte e selecione o cliente</option>{context?.customers.map(row=><option key={row.id} value={row.id}>{row.name} • {row.id}</option>)}</select></label><div className={styles.actions}><label>Data<BrazilianScheduleInput kind="date" required value={value("date")} onValueChange={date=>edit("date",date)}/></label><label>Horário de Brasília<BrazilianScheduleInput kind="time" required value={value("time")} onValueChange={time=>edit("time",time)}/></label><label>Duração em minutos<input type="number" min={15} max={480} value={value("duration")||"60"} onChange={event=>edit("duration",event.target.value)}/></label></div><label>Técnico<select aria-label="Técnico" required value={value("tech")} onChange={event=>edit("tech",event.target.value)}><option value="">Consulte e selecione o técnico</option>{context?.technicians.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label><label>Serviço<input required value={value("service")} maxLength={500} onChange={event=>edit("service",event.target.value)}/></label></>}
      {kind === "schedule" && <label>Endereço do atendimento<input required maxLength={500} value={value("address")} onChange={event=>edit("address",event.target.value)}/></label>}
      {kind === "confirmation" && <><label>Número da OS<input required value={value("order")} onChange={event=>edit("order",event.target.value)}/></label><p>O destinatário e o horário serão carregados da OS. A resposta CONFIRMAR + número da OS registra a presença; REAGENDAR registra um pedido, sem mudar o horário automaticamente.</p></>}
      {["schedule","reschedule"].includes(kind)&&<><button type="button" disabled={busy} onClick={()=>void checkSlot()}>Verificar horário sem reservar</button>{slotCheck?.command===currentCommand()&&<p role="status">{slotCheck.text}</p>}</>}
      {workbench&&kind!=="customer"&&kind!=="confirmation"&&<button type="button" disabled={busy} onClick={()=>setActionView("consulta")}>Consultar cliente e técnico</button>}
      <button disabled={busy}>Preparar ação</button>
    </form>
    </div><div id={workbench?"operational-audio":undefined} className={styles.systemActionsPane} hidden={workbench&&actionView!=="audio"}>
    <section className={styles.voiceCapture} aria-label="Agendamento por áudio">
      <div><span className={styles.badge}>DITADO EM PORTUGUÊS</span><h3>Agendar por áudio</h3><p>Dite o nome, endereço, problema e, se souber, a data e o horário. Use um relato por visita. O ProAR prepara um rascunho para revisão; não cria a OS automaticamente.</p></div>
      <button type="button" disabled={busy} onClick={startVoice}>{listening?"Parar gravação":"Falar com o microfone"}</button>
      <label>Transcrição para revisar<textarea aria-label="Transcrição para revisar" value={voiceTranscript} onChange={event=>setVoiceTranscript(event.target.value)} maxLength={1500} placeholder="Ex.: José da Silva. Rua João Paulo II, 3017, bloco 6, AP 302, Mirassol. Ar não está gelando."/></label>
      <div className={styles.voiceButtons}><button type="button" disabled={busy||!voiceTranscript.trim()} onClick={()=>void applyVoice()}>Interpretar e preencher</button>{voiceDraft?.name&&<button type="button" disabled={busy} onClick={prepareVoiceCustomer}>Cadastrar novo cliente</button>}</div>
      <small>O reconhecimento usa o navegador ou serviço de voz do aparelho; o áudio não é enviado ao ProAR. Revise a transcrição antes de salvar.</small>
      {voiceDraft&&<div className={styles.voicePreview}><b>Confira o que foi entendido</b><span>Cliente: {voiceDraft.name||"não identificado"}</span><span>Endereço informado: {voiceDraft.address||"não identificado"}</span><div className={styles.addressLookup}><label>Cidade<input value={voiceCity} onChange={event=>setVoiceCity(event.target.value)} maxLength={80} placeholder="Ex.: Bálsamo"/></label><label>UF<input value={voiceState} onChange={event=>setVoiceState(event.target.value.toUpperCase().slice(0,2))} maxLength={2} placeholder="SP"/></label><label>Logradouro para busca de CEP<input value={voiceStreet} onChange={event=>setVoiceStreet(event.target.value)} maxLength={100} placeholder="Ex.: Elson Pelisson"/></label><button type="button" disabled={cepBusy||busy} onClick={()=>void validateVoiceAddress()}>{cepBusy?"Buscando CEP…":"Validar endereço e buscar CEP"}</button></div>{cepFeedback&&<small role="status">{cepFeedback}</small>}{cepMatches.length>0&&<div className={styles.cepMatches} aria-label="Endereços encontrados">{cepMatches.map(match=><button type="button" key={match.zipCode+match.street} onClick={()=>applyCepMatch(match)}><b>{match.street}</b><span>{[match.neighborhood,match.city+"/"+match.state,"CEP "+match.zipCode].filter(Boolean).join(" • ")}</span></button>)}</div>}<small>O CEP identifica o logradouro ou região. Confirme número, bloco e apartamento com o cliente antes de salvar.</small><span>Relato: {voiceDraft.service||"não identificado"}</span><span>Data e horário: {voiceDraft.date||"pendentes"} {voiceDraft.time||""}</span></div>}
    </section>
    {workbench&&voiceDraft&&<button type="button" disabled={busy} onClick={()=>setActionView("operacao")}>Conferir formulário de agendamento</button>}
    </div>
    {!workbench&&reviewPanel}
    <div role="log" aria-label="Resultados das ações">{log.map((message,index)=><p key={`${index}-${message}`}>{message}</p>)}</div>
  </section>;
}
