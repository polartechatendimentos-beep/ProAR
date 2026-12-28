"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {AudioLines,CheckCircle2,LoaderCircle,MapPin,Mic,MicOff,Phone,UserRound,WandSparkles} from "lucide-react";
import {normalizeScheduleText,rankScheduleCustomers,resolveQuickScheduleLocation,exactQuickScheduleCustomer,type CustomerCandidate,type QuickScheduleCustomer} from "@/lib/quick-schedule-matching";
import {isQuickClientName,parseQuickSchedule,type QuickFields,type QuickSlot} from "@/lib/quick-schedule-local";
import type {OrderScheduleSeed} from "@/lib/order-workspace-state";
import {validAgendaDate} from "@/lib/agenda-calendar";
type Extracted=Omit<QuickFields,"appointment">&{appointment:Omit<QuickFields["appointment"],"technician"|"service">&{technician:string|null;service:string|null}};
import type {HierarchyRecord} from "@/lib/customer-hierarchy";
type Props={initialText?:string;referenceDate?:string;customers:QuickScheduleCustomer[];structures?:HierarchyRecord[];technicians:string[];onCreate:(seed:OrderScheduleSeed)=>void;existingOrder?:(requestKey:string)=>{id:string;open:()=>void}|undefined};
type SpeechAlternative={transcript:string};type SpeechResult=ArrayLike<SpeechAlternative>&{isFinal?:boolean};type SpeechEvent={resultIndex:number;results:ArrayLike<SpeechResult>};
type SpeechRecognizer={lang:string;interimResults:boolean;continuous:boolean;onresult:((event:SpeechEvent)=>void)|null;onerror:((event:{error?:string})=>void)|null;onend:(()=>void)|null;start:()=>void;stop:()=>void;abort:()=>void};
type SpeechConstructor=new()=>SpeechRecognizer;
const speechApi=()=>{const browser=window as unknown as {SpeechRecognition?:SpeechConstructor;webkitSpeechRecognition?:SpeechConstructor};return browser.SpeechRecognition||browser.webkitSpeechRecognition||null};
const titleCase=(value:string)=>value.trim();
// Organization hits are suggestions only: never auto-link a contact to a company.
const rankExtracted=(fields:Extracted,customers:QuickScheduleCustomer[])=>{
 const ranked=rankScheduleCustomers({name:fields.client.name||"",phone:fields.client.phone,street:fields.address.street,number:fields.address.number},customers,10);
 const organization=fields.client.organization;
 if(!organization)return ranked;
 const companies=rankScheduleCustomers({name:organization},customers.map(customer=>{
  const aliases=[customer.name,customer.tradeName,customer.legalName].filter((name):name is string=>Boolean(name));
  const normalized=normalizeScheduleText(organization);
  const preferred=aliases.find(name=>normalized&&(" "+normalizeScheduleText(name)+" ").includes(" "+normalized+" "));
  return {...customer,name:preferred?organization:customer.name};
 }),10).map(item=>({...item,customer:customers.find(customer=>customer.id===item.customer.id)!,score:Math.min(item.score,74),kind:"probable" as const}));
 return [...ranked,...companies.filter(item=>!ranked.some(match=>match.customer.id===item.customer.id))].slice(0,10);
};
const buildAddress=(fields:Extracted["address"])=>[fields.street,fields.number,fields.complement,fields.neighborhood,[fields.city,fields.state].filter(Boolean).join(" - "),fields.zipCode].map(value=>value?.trim()).filter(Boolean).join(", ");
export function QuickScheduleAssistant({initialText="",referenceDate,customers,structures=[],technicians,onCreate,existingOrder}:Props){
 const [text,setText]=useState(initialText.slice(0,3000)),[busy,setBusy]=useState(false),[recording,setRecording]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [nameReviewed,setNameReviewed]=useState(false),[locationName,setLocationName]=useState("");
 const [fields,setFields]=useState<Extracted|null>(null),[candidates,setCandidates]=useState<CustomerCandidate[]>([]),[selectedId,setSelectedId]=useState(""),[homonymChoice,setHomonymChoice]=useState<"same"|"new"|null>(null);
 const [slots,setSlots]=useState<QuickSlot[]>([]),[slot,setSlot]=useState<QuickSlot|null>(null),[registeredAddress,setRegisteredAddress]=useState(false),[checked,setChecked]=useState(false),[requestKey,setRequestKey]=useState("");
 const recognitionRef=useRef<SpeechRecognizer|null>(null),speechBaseRef=useRef("");
 const selected=useMemo(()=>candidates.find(item=>item.customer.id===selectedId)||null,[candidates,selectedId]);
 const matchedLocation=useMemo(()=>selected&&locationName.trim()&&homonymChoice!=="new"?resolveQuickScheduleLocation(selected.customer,locationName,structures,customers):null,[selected,locationName,structures,customers,homonymChoice]);
 useEffect(()=>()=>{recognitionRef.current?.abort();},[]);
 const toggleVoice=()=>{
  setError("");setNotice("");
  if(recording){recognitionRef.current?.stop();return;}
  const Constructor=speechApi();
  if(!Constructor){setError("O navegador não oferece ditado. Digite o pedido; nenhuma integração é necessária.");return;}
  try{
   speechBaseRef.current=text.trim();
   const recognition=new Constructor();recognition.lang="pt-BR";recognition.interimResults=true;recognition.continuous=false;
   recognition.onresult=event=>{const phrases=[];for(let i=0;i<event.results.length;i++)phrases.push(event.results[i][0]?.transcript||"");setFields(null);setText([speechBaseRef.current,...phrases].filter(Boolean).join(" "));};
   recognition.onerror=()=>{setError("O ditado do navegador não funcionou. Digite ou cole o pedido.");setRecording(false);};
   recognition.onend=()=>setRecording(false);recognitionRef.current=recognition;recognition.start();setRecording(true);
  }catch{setError("Não foi possível iniciar o ditado. Digite ou cole o pedido.");}
 };
 const parse=async()=>{
  if(!text.trim()){setError("Digite ou fale os dados do agendamento.");return}
  setBusy(true);setError("");setNotice("");setFields(null);setCandidates([]);setSelectedId("");setHomonymChoice(null);setSlots([]);setSlot(null);setRegisteredAddress(false);setChecked(false);setRequestKey("");setNameReviewed(false);setLocationName("");
  try{
   const response=await fetch("/api/quick-schedule/parse",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:text.trim()})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Falha ao interpretar o agendamento.");
   const extracted=result.fields as Extracted;if(!extracted?.client||!extracted?.address||!extracted?.appointment)throw new Error("A IA retornou dados incompletos. Edite o texto e tente novamente.");
   const verifiedSlots:QuickSlot[]=Array.isArray(result.slots)?result.slots:[];
   setFields(extracted);setLocationName(typeof result.locationName==="string"?result.locationName:"");setSlots(verifiedSlots);setChecked(result.checked===true);setRequestKey(String(result.requestKey||""));
   if(result.flexibleTime===true&&result.checked===true&&verifiedSlots.length>0)setSlot(verifiedSlots[0]);
   const ranked=rankExtracted(extracted,customers);
   setCandidates(ranked);
   const strongMatches=ranked.filter(item=>item.kind==="strong");const strong=strongMatches.length===1?strongMatches[0]:null;const exact=exactQuickScheduleCustomer(extracted.client.name||"",customers);
   if(strong)setSelectedId(strong.customer.id);else if(result.locationName&&exact&&ranked.some(item=>item.customer.id===exact.id))setSelectedId(exact.id);
   setNotice(result.uncertainDate?"A data não pôde ser confirmada; escolha o dia no formulário de revisão.":result.flexibleTime===true&&verifiedSlots.length?"Horário flexível: selecionamos a primeira opção disponível para revisão. Confira cliente, local e equipe antes de salvar.":strong?"Encontramos um vínculo forte. Confira o endereço e os dados antes de abrir a OS.":"Confira os possíveis cadastros; o ProAR não criará nem vinculará um cliente sem sua confirmação.");
  }catch(reason){setError(reason instanceof Error?reason.message:"Não foi possível interpretar. Preencha manualmente.");}
  finally{setBusy(false)}
 };
 const manual=()=>{
  setError("");setNotice("Preencha os dados diretamente. A disponibilidade será conferida ao revisar a OS.");setSlots([]);setSlot(null);setChecked(false);setRegisteredAddress(false);setHomonymChoice(null);setNameReviewed(true);setRequestKey(fields&&requestKey?requestKey:crypto.randomUUID());
  let extracted:Extracted;try{const parsed=parseQuickSchedule(text);extracted=fields||parsed.fields;if(!fields)setLocationName(parsed.locationName||"");}catch{extracted=parseQuickSchedule("").fields;}
  if(!fields&&!text.trim()&&referenceDate&&validAgendaDate(referenceDate)){extracted={...extracted,appointment:{...extracted.appointment,date:referenceDate}};setNotice("Data da agenda preenchida para revisão. Confirme horário e técnico antes de salvar.");}
  const ranked=rankExtracted(extracted,customers);setFields(extracted);setCandidates(ranked);setSelectedId("");
 };
 const updateIdentity=(next:Extracted)=>{setFields(next);setCandidates(rankExtracted(next,customers));setSelectedId("");setHomonymChoice(null);setRegisteredAddress(false);setError("");};
 const updateAppointment=(patch:Partial<Extracted["appointment"]>)=>{if(!fields)return;setFields({...fields,appointment:{...fields.appointment,...patch}});setSlot(null);setSlots([]);setChecked(false);};
 const confirm=()=>{
  if(!fields)return;
  if(candidates.length&&!selected&&homonymChoice!=="new"){setError("Selecione o cadastro correto ou confirme que deseja revisar um novo cadastro.");return}
  if(selected?.kind==="homonym"&&fields.address.street&&fields.address.number&&!homonymChoice){setError("Escolha se este é o mesmo cliente em outro endereço ou um cadastro novo.");return}
  const useExisting=Boolean(selected&&!(selected.kind==="homonym"&&homonymChoice==="new"));
  const manualName=(fields.client.name||"").trim();
  const clientName=useExisting?selected!.customer.name:isQuickClientName(fields.client.name)||(nameReviewed&&manualName.length>0&&manualName.length<=180)?manualName:"";
  if(!clientName){setError("Informe o nome do novo cliente ou selecione um cadastro.");return;}
  const fullAddress=fields.address.street?.trim()&&fields.address.number?.trim()?buildAddress(fields.address):locationName.trim()?(matchedLocation?.address||""):registeredAddress&&useExisting?selected?.customer.address||"":"";
  const description=[fields.appointment.service,locationName.trim()?"Unidade/local: "+locationName.trim():null,fields.appointment.notes||fields.appointment.equipment,fields.address.street&&!fields.address.number?"Local citado: "+fields.address.street:null,!slot&&fields.appointment.time?"Horário solicitado (não verificado): "+fields.appointment.time:null].filter(Boolean).join(" • ");
  const serviceType=fields.appointment.service==="Instalação"?"Instalação / infraestrutura":fields.appointment.service==="PMOC"?"Manutenção preventiva (PMOC)":fields.appointment.service==="Remoção"?"Atendimento técnico":fields.appointment.service||undefined;
  const urgency=fields.appointment.urgency||"";
  const newCustomer=useExisting?undefined:{name:clientName,legalName:clientName,tradeName:clientName,phone:fields.client.phone||"",address:fullAddress,street:fields.address.street||"",addressNumber:fields.address.number||"",neighborhood:fields.address.neighborhood||"",complement:fields.address.complement||"",zipCode:fields.address.zipCode||"",city:fields.address.city||"",state:fields.address.state||"",organizationType:fields.client.organization?"Empresa":undefined};
  onCreate({quickSchedule:true,creationRequestId:requestKey||undefined,addressUnconfirmed:!fullAddress,date:fields.appointment.date||undefined,time:slot?.time||fields.appointment.time||undefined,tech:slot&&technicians.includes(slot.tech)?slot.tech:fields.appointment.technician&&technicians.includes(fields.appointment.technician)?fields.appointment.technician:undefined,customerId:useExisting?selected!.customer.id:undefined,requestedLocationName:locationName.trim()||undefined,structureId:useExisting?matchedLocation?.structureId:undefined,customerName:clientName||undefined,customerPhone:fields.client.phone||undefined,newCustomer,address:fullAddress||undefined,description:description||undefined,serviceType,priority:/urgente|cr[ií]tica/i.test(urgency)?"Urgente":undefined,equipment:fields.appointment.equipment||undefined});
 };
 const alreadySaved=requestKey?existingOrder?.(requestKey):undefined;
 const newClient=!selected||selected.kind==="homonym"&&homonymChoice==="new";
 return <section className="quick-schedule-card" aria-label="Agendamento rápido por voz ou texto">
  <header><div><span><AudioLines size={16}/> AGENDAMENTO RÁPIDO</span><h3>Agende por voz ou texto</h3><p>Descreva cliente, endereço, serviço e, se souber, dia e horário. Revise antes de abrir a OS.</p></div></header>
  <div className="quick-schedule-input-row"><textarea aria-label="Descreva o agendamento" value={text} disabled={busy||recording} onChange={event=>{setText(event.target.value);setFields(null);setNotice("");setError("");}} placeholder="Ex.: José da Silva, Rua João Paulo II, 3017, bloco 6, ap. 302, Mirassol. O ar não está gelando. Amanhã às 14h." maxLength={3000}/><div className="quick-schedule-actions"><button type="button" onClick={toggleVoice} disabled={busy} aria-pressed={recording}>{recording?<MicOff size={16}/>:<Mic size={16}/>} {recording?"Parar":"Falar"}</button><button type="button" className="quick-schedule-primary" onClick={()=>void parse()} disabled={busy||recording}>{busy?<LoaderCircle size={16} className="quick-schedule-spin"/>:<WandSparkles size={16}/>} {busy?"Interpretando...":"Interpretar"}</button><button type="button" disabled={busy||recording} onClick={manual}>Preencher sem IA</button></div></div>
  {notice&&<p className="quick-schedule-notice" role="status">{notice}</p>}{error&&<p className="quick-schedule-error" role="alert">{error}</p>}
  {fields && <div className="quick-schedule-review">
   <div className="quick-schedule-data"><b>Dados identificados</b><span className="quick-schedule-group-title">Cliente e unidade</span><label className="quick-schedule-wide"><span><UserRound size={14}/> Nome do cliente (confira antes de continuar)</span><input autoComplete="off" value={fields.client.name||""} placeholder="Informe o nome ou selecione um cadastro" onChange={event=>{const next={...fields,client:{...fields.client,name:event.target.value||null}};setNameReviewed(true);updateIdentity(next);}}/></label>{fields.client.name&&!isQuickClientName(fields.client.name)&&<small>O nome sugerido pode ser uma descrição do serviço. Corrija ou selecione o cadastro correto.</small>}{fields.client.contactRole&&<span>{fields.client.contactRole}{fields.client.organization?" • "+fields.client.organization:""}</span>}<label className="quick-schedule-wide"><span><MapPin size={14}/> Unidade / setor / local de execução</span><input value={locationName} onChange={event=>{setLocationName(event.target.value);setRegisteredAddress(false);}} placeholder="Ex.: Cemitério Municipal"/></label><label className="quick-schedule-wide"><span><Phone size={13}/> Telefone / WhatsApp (opcional)</span><input type="tel" value={fields.client.phone||""} placeholder="DDD + número" onChange={event=>updateIdentity({...fields,client:{...fields.client,phone:event.target.value||null}})}/></label><span className="quick-schedule-group-title">Endereço da visita</span><label className="quick-schedule-wide"><span><MapPin size={14}/> Logradouro da visita</span><input value={fields.address.street||""} placeholder="Rua / avenida" onChange={event=>{updateIdentity({...fields,address:{...fields.address,street:event.target.value||null}});}}/></label><label><span>Número</span><input value={fields.address.number||""} placeholder="Número ou s/n" onChange={event=>{updateIdentity({...fields,address:{...fields.address,number:event.target.value||null}});}}/></label><label><span>Bairro</span><input value={fields.address.neighborhood||""} onChange={event=>setFields({...fields,address:{...fields.address,neighborhood:event.target.value||null}})}/></label><label><span>Cidade</span><input value={fields.address.city||""} onChange={event=>setFields({...fields,address:{...fields.address,city:event.target.value||null}})}/></label><label><span>UF</span><input maxLength={2} value={fields.address.state||""} onChange={event=>setFields({...fields,address:{...fields.address,state:event.target.value.toUpperCase()||null}})}/></label><label><span>CEP</span><input value={fields.address.zipCode||""} onChange={event=>setFields({...fields,address:{...fields.address,zipCode:event.target.value||null}})}/></label><label><span>Complemento</span><input value={fields.address.complement||""} onChange={event=>setFields({...fields,address:{...fields.address,complement:event.target.value||null}})}/></label><small className="quick-schedule-address-note">{buildAddress(fields.address)||matchedLocation?.address||"Endereço não identificado"}</small><span className="quick-schedule-group-title">Serviço e programação</span><label className="quick-schedule-wide">Serviço solicitado<input value={fields.appointment.service||""} onChange={event=>updateAppointment({service:event.target.value||null})}/></label><label>Data<input type="date" value={fields.appointment.date||""} onChange={event=>updateAppointment({date:event.target.value||null})}/></label><label>Horário<input type="time" value={fields.appointment.time||""} onChange={event=>updateAppointment({time:event.target.value||null})}/></label><label className="quick-schedule-wide">Técnico<select value={fields.appointment.technician||""} onChange={event=>updateAppointment({technician:event.target.value||null})}><option value="">Escolher na revisão</option>{technicians.map(name=><option key={name}>{name}</option>)}</select></label>{fields.appointment.notes&&<small>Observações: {fields.appointment.notes}</small>}</div>
   <div className="quick-schedule-matches"><b>Vínculo de cliente</b>{candidates.length?candidates.map(item=><button type="button" key={item.customer.id} className={selectedId===item.customer.id?"selected":""} onClick={()=>{setSelectedId(item.customer.id);setHomonymChoice(null);setRegisteredAddress(false);setError("")}}><span className="quick-schedule-score">{item.score}%</span><span><strong data-proar-client-name="">{item.customer.name}</strong><small>{[item.customer.phone,item.customer.address||item.customer.city].filter(Boolean).join(" • ")||"Sem telefone ou endereço cadastrado"}</small></span>{item.kind==="strong"?<em>Match forte</em>:item.kind==="homonym"?<em>Possível homônimo</em>:<em>Possível vínculo</em>}</button>):<p className="quick-schedule-new"><CheckCircle2 size={15}/>Nenhum cadastro semelhante entre os clientes disponíveis. Revise os dados antes de cadastrar.</p>}
   {candidates.length>0&&<button type="button" aria-pressed={!selected&&homonymChoice==="new"} onClick={()=>{setSelectedId("");setHomonymChoice("new");setRegisteredAddress(false);setError("");}}>Nenhum destes • revisar novo cadastro</button>}
   {selected?.kind==="probable"&&<p className="quick-schedule-warning">Possível mesmo cliente: endereço e nome não coincidem com segurança. Confirme o cadastro antes de prosseguir.</p>}
   {selected?.kind==="homonym"&&fields.address.street&&fields.address.number&&<div className="quick-schedule-homonym"><b>O nome parece semelhante, mas o endereço é diferente.</b><button type="button" aria-pressed={homonymChoice==="same"} onClick={()=>setHomonymChoice("same")}>Mesmo cliente • usar este endereço nesta OS</button><button type="button" aria-pressed={homonymChoice==="new"} onClick={()=>setHomonymChoice("new")}>Pessoa/empresa diferente • novo cadastro</button></div>}
   {selected?.kind==="strong"&&<p className="quick-schedule-strong"><CheckCircle2 size={14}/>Vínculo forte {selected.phoneMatch?"pelo telefone":"pelo endereço e nome"}; confirme os dados.</p>}
   {locationName.trim()&&<p className={matchedLocation?"quick-schedule-strong":"quick-schedule-warning"}>{matchedLocation?`Local vinculado ao cliente: ${matchedLocation.path.join(" › ")}${matchedLocation.address?" • "+matchedLocation.address:" • endereço a conferir"}`:selected?"Local informado não localizado neste cadastro. Confira ou cadastre dentro do cliente na revisão da OS.":"Selecione o cliente principal para localizar a unidade."}</p>}{!fields.address.number&&!matchedLocation?.address&&<p>O endereço da visita não foi confirmado. Preencha na revisão. Para uma loja ou unidade, confira o endereço certo.</p>}
   {!locationName.trim()&&!fields.address.number&&selected?.customer.address&&homonymChoice!=="new"&&<label><input type="checkbox" checked={registeredAddress} onChange={event=>setRegisteredAddress(event.target.checked)}/> Confirmo que a visita será no endereço deste cadastro: {selected.customer.address}</label>}
   {fields.appointment.date&&<div><b>Agenda do ProAR</b><p>{slots.length?"Horários sem conflito nas OS registradas, para 120 minutos. Confirme jornada e deslocamento antes de salvar.":checked?(fields.appointment.time?"Horário solicitado não confirmado. Confira a agenda e a jornada na revisão.":"Nenhum horário livre pôde ser confirmado para este dia. Selecione um horário e técnico na revisão, sem confirmar a reserva."):"Não foi possível verificar a disponibilidade da equipe. Confira na revisão."}</p>{slots.map(item=><button type="button" key={item.time+":"+item.tech} aria-pressed={slot===item} onClick={()=>setSlot(previous=>previous===item?null:item)}>{item.time} • {item.tech}</button>)}</div>}
   <footer>{alreadySaved?<button type="button" onClick={alreadySaved.open}>Abrir OS existente {alreadySaved.id}</button>:<button type="button" className="quick-schedule-primary" onClick={confirm} disabled={busy||recording}>{newClient?"Preparar cliente e OS":"Usar cadastro e preparar OS"}</button>}</footer>
   </div>
  </div>}
 </section>;
}
