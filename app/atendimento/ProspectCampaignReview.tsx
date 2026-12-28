"use client";
import {useEffect,useRef,useState} from "react";
import {ShieldCheck,Search,X,ImagePlus,Send} from "lucide-react";
import type {ReviewRow,ReviewStatus} from "@/lib/chatdesk-prospect-campaign";
import {localProspectImage,localProspectImageKey} from "@/lib/chatdesk-prospect-image-local";
import {matchesWhatsAppImage,maxWhatsAppImageBytes,maxWhatsAppCaption,whatsappImageAccept} from "@/lib/chatdesk-whatsapp-image";
import {optOutText} from "@/lib/chatdesk-prospect-sdr";
import styles from "./workspace.module.css";
import prospect from "./prospect.module.css";
import {ProspectFolderResults} from "./ProspectFolderResults";
const labels:Record<ReviewStatus,string>={bloqueado:"Bloqueado / recusa",fora_raio:"Fora do raio",nao_qualificado:"Não qualificado",sem_rascunho:"Sem abordagem SDR",canal_desativado:"Canal desativado",canal_nao_revisado:"Canal não revisado",duplicado:"Canal duplicado",email_pendente:"E-mail: base legal e bloqueios a verificar",whatsapp_pendente:"WhatsApp: autorização não confirmada",whatsapp_consentido:"WhatsApp: consentimento registrado"};
type Recipient={id:string;name:string;phone:string};
type Snapshot={rows:ReviewRow[];folderRecipients?:Recipient[];sender?:{channel:"principal"|"2"|"3"|"4";accountNumber:string};checkedAt:string;revision:number;planName:string;complete:boolean;checkedPhones:number;totalPhones:number;blockCount:number;mode:"review-only"};
export function ProspectCampaignReview({companyId,operator,planId,planName,onClose}:{companyId:string;operator:string;principalNumber:string;planId:string;planName:string;onClose:()=>void}){
 const [result,setResult]=useState<Snapshot|null>(null);
 const [resultsOpen,setResultsOpen]=useState(false);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[filter,setFilter]=useState("todos");
 const [folder,setFolder]=useState<{file:File;url:string}|null>(null),[folderBusy,setFolderBusy]=useState(true),[folderNotice,setFolderNotice]=useState("");
 const [selected,setSelected]=useState<string[]>([]),[caption,setCaption]=useState("Segue nossa apresentação comercial. "+optOutText);
 const [sendingId,setSendingId]=useState(""),[outcomes,setOutcomes]=useState<Record<string,{label:string;message:string}>>({});
 const [imageVersion,setImageVersion]=useState(0);
 const folderKey=localProspectImageKey(companyId,operator,planId),sendLock=useRef(false),imageLock=useRef(false);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 useEffect(()=>{
  let alive=true,url="";
  setFolderBusy(true);setFolder(null);
  localProspectImage(folderKey).then(async file=>{
   if(!file||!file.size||file.size>maxWhatsAppImageBytes||!matchesWhatsAppImage(file.type,new Uint8Array(await file.slice(0,8).arrayBuffer())))return;
   if(alive){url=URL.createObjectURL(file);setFolder({file,url});}
  }).catch(()=>{if(alive)setFolderNotice("Não foi possível carregar a arte neste aparelho.");}).finally(()=>{if(alive)setFolderBusy(false);});
  return ()=>{alive=false;if(url)URL.revokeObjectURL(url);};
 },[folderKey,imageVersion]);
 async function saveFolder(file:File){
  if(folderBusy||sendingId||busy||imageLock.current)return;imageLock.current=true;setFolderBusy(true);setFolderNotice("");
  try{
   if(!file.size||file.size>maxWhatsAppImageBytes||!matchesWhatsAppImage(file.type,new Uint8Array(await file.slice(0,8).arrayBuffer())))throw Error("Escolha uma imagem JPG ou PNG válida de até 4 MB.");
   await localProspectImage(folderKey,file);
   setSelected([]);setOutcomes({});setFolderNotice("Folder salvo neste aparelho. Revise a arte e selecione os destinatários.");setImageVersion(n=>n+1);
  }catch(error){setFolderNotice(error instanceof Error?error.message:"Não foi possível salvar a arte.");}
  finally{imageLock.current=false;setFolderBusy(false);}
 }
 function toggleRecipient(id:string){setSelected(old=>old.includes(id)?old.filter(item=>item!==id):[...old,id]);}
 async function sendSelected(recipient:Recipient){
  if(!folder||!result||!result.sender?.accountNumber||!selected.includes(recipient.id)||outcomes[recipient.id]||sendLock.current||busy||folderBusy||!caption.includes(optOutText)||caption.length>maxWhatsAppCaption)return;
  if(!window.confirm("Enviar o folder de prospecção para "+recipient.name+" (+"+recipient.phone+") pelo WhatsApp de prospecção +"+result.sender.accountNumber+"? O consentimento será revalidado antes do envio."))return;
  sendLock.current=true;setSendingId(recipient.id);setFolderNotice("");
  try{
   const data=new FormData();data.set("file",folder.file);data.set("caption",caption);data.set("phone",recipient.phone);data.set("channel",result.sender.channel);data.set("expectedAccountNumber",result.sender.accountNumber);data.set("requestId",crypto.randomUUID());data.set("prospectPlanId",planId);data.set("prospectLeadId",recipient.id);data.set("prospectRevision",String(result.revision));
   const response=await fetch("/api/atendimento/midia",{method:"POST",headers:{"X-Proar-Company-ID":companyId},body:data});
   const json=await response.json();
   const label=response.ok&&json.folderStatus==="accepted"?"Aceito pelo WhatsApp":json.folderStatus==="already_registered"?"Já registrado":json.folderStatus==="blocked"?"Bloqueado":"Sem confirmação";
   setOutcomes(old=>({...old,[recipient.id]:{label,message:json.message||"Confira o histórico antes de repetir."}}));
   setSelected(old=>old.filter(id=>id!==recipient.id));
  }catch{setOutcomes(old=>({...old,[recipient.id]:{label:"Sem confirmação",message:"Confira o histórico antes de repetir. Não há tentativa automática."}}));setSelected(old=>old.filter(id=>id!==recipient.id));}
  finally{sendLock.current=false;setSendingId("");}
 }
 async function check(){
  if(busy||sendingId)return;
  const controller=new AbortController();active.current=controller;setBusy(true);setResult(null);setSelected([]);setNotice("");
  try{
   const response=await fetch("/api/atendimento/prospeccao/campanhas?id="+encodeURIComponent(planId),{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});
   const data=await response.json();
   if(controller.signal.aborted)return;
   if(!response.ok||data.mode!=="review-only"||!Array.isArray(data.rows))throw Error(data.error||"Conferência indisponível.");
   setResult(data);
  }catch(e){if(!controller.signal.aborted)setNotice(e instanceof Error?e.message:"Falha na conferência.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 const recipients=result?.folderRecipients||[],recipientById=new Map(recipients.map(r=>[r.id,r]));
 const rows=result?.rows||[],visible=rows.filter(r=>filter==="todos"||r.status===filter);
 const counts={total:rows.length,consent:rows.filter(r=>r.status==="whatsapp_consentido").length,blocked:rows.filter(r=>r.status==="bloqueado").length,pending:rows.filter(r=>r.status!=="bloqueado"&&r.status!=="whatsapp_consentido").length};
 return <section className={styles.panel} aria-label="Revisão de campanha">
  <h2><ShieldCheck size={20}/> Revisão de campanha — {planName}</h2>
  <p>Consulta a pesquisa salva no servidor, não alterações locais. Conferência de rascunhos, duplicidades, bloqueios conhecidos e consentimento de marketing existente na Central de Atendimento. Após conferir, selecione as empresas para o folder.</p>
  <div className={prospect.actions}><button type="button" disabled={busy||Boolean(sendingId)} onClick={()=>void check()}><Search size={16}/>{busy?"Conferindo…":"Conferir público salvo"}</button><button type="button" disabled={Boolean(sendingId)} onClick={onClose}><X size={16}/> Fechar</button></div>
  <details className={prospect.savedResearch} onToggle={event=>setResultsOpen(event.currentTarget.open)}><summary>Monitorar resultado dos folders</summary>{resultsOpen&&<ProspectFolderResults companyId={companyId} planId={planId}/>}</details>
  {result&&<>
   <div className={prospect.metrics}>{Object.entries({Empresas:counts.total,"Consentimento WhatsApp":counts.consent,"Bloqueadas":counts.blocked,"Outras pendências":counts.pending}).map(([label,value])=><article key={label}><span><small>{label}</small><strong>{value}</strong></span></article>)}</div>
   <p>Pesquisa consultada: {result.planName} · {new Date(result.checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}. {result.blockCount} identificadores bloqueados no módulo.</p>
   {!result.complete&&<p role="alert">Verificação parcial: {result.checkedPhones} de {result.totalPhones} telefones consultados. Os demais permanecem sem confirmação. Divida a pesquisa para revisar mais contatos.</p>}
   <label>Filtrar situação<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="todos">Todas</option>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
   <div className={prospect.tableWrap}><table><thead><tr><th>Selecionar</th><th>Empresa</th><th>Canal planejado</th><th>Resultado da revisão</th></tr></thead><tbody>{visible.map(row=><tr key={row.id}><td><input type="checkbox" aria-label={"Selecionar empresa "+row.name} checked={selected.includes(row.id)} disabled={!recipientById.has(row.id)||Boolean(outcomes[row.id])||Boolean(sendingId)} onChange={()=>toggleRecipient(row.id)}/></td><td>{row.name}</td><td>{row.channel==="email"?"E-mail":row.channel==="whatsapp"?"WhatsApp":"—"}</td><td>{labels[row.status]}{outcomes[row.id]&&<small> · {outcomes[row.id].label}</small>}</td></tr>)}</tbody></table></div>
   <fieldset className={prospect.waImage}>
    <legend><ImagePlus size={17}/> Folder de prospecção (WhatsApp)</legend>
    <p>Selecione a arte da pesquisa e as empresas com autorização confirmada. O envio é individual, pelo número dedicado à prospecção, sem disparo em massa.</p>
    <label>Carregar folder JPG ou PNG até 4 MB<input aria-label="Carregar folder de prospecção" type="file" accept={whatsappImageAccept} disabled={folderBusy||busy||Boolean(sendingId)} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(file)void saveFolder(file);}}/></label>
    {folder&&<div className={prospect.waImagePreview}>{/* eslint-disable-next-line @next/next/no-img-element -- prévia de imagem local */}<img src={folder.url} alt="Prévia do folder de prospecção"/><small>{folder.file.name}</small></div>}
    {!folder&&!folderBusy&&<p>Nenhum folder válido neste aparelho.</p>}
    <label>Legenda com opção de recusa<textarea rows={3} maxLength={maxWhatsAppCaption} value={caption} disabled={Boolean(sendingId)} onChange={e=>setCaption(e.target.value)}/></label>
    <p>Origem: {result.sender?.accountNumber?"+"+result.sender.accountNumber+" · Prospecção":"WhatsApp de prospecção não confirmado"} · {selected.length} empresa(s) selecionada(s).</p>
    <div className={prospect.actions}><button type="button" disabled={Boolean(sendingId)||!recipients.length} onClick={()=>setSelected(recipients.filter(r=>visible.some(row=>row.id===r.id)&&!outcomes[r.id]).map(r=>r.id))}>Selecionar autorizadas desta lista</button><button type="button" disabled={Boolean(sendingId)||!selected.length} onClick={()=>setSelected([])}>Limpar seleção</button></div>
    {recipients.filter(r=>selected.includes(r.id)||outcomes[r.id]).map(r=><article className={prospect.portfolioRow} key={r.id}><div><strong>{r.name}</strong><small>+{r.phone}</small></div>{outcomes[r.id]?<p role="status">{outcomes[r.id].label}: {outcomes[r.id].message}</p>:<button type="button" disabled={!folder||folderBusy||!result.sender?.accountNumber||!caption.includes(optOutText)||Boolean(sendingId)||busy} onClick={()=>void sendSelected(r)}><Send size={15}/> {sendingId===r.id?"Enviando…":"Enviar folder"}</button>}</article>)}
    {folderNotice&&<p role="status">{folderNotice}</p>}
   </fieldset>
   {!visible.length&&<p>Nenhuma empresa nesta visão.</p>}
  </>}
  <p className={prospect.notice}><ShieldCheck size={18}/> Conferência pontual; cada envio exige consentimento revalidado e confirmação individual. E-mail permanece pendente de avaliação da base legal. O aceite do WhatsApp não confirma entrega.</p>
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
