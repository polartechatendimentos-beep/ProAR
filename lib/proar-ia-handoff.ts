import {reviewedAudioText} from "./proar-attendance-audio-evidence.ts";
import {reviewedPhotoReading} from "./proar-attendance-photo-evidence.ts";
import {localTriage,updateServiceIntake,type ChatConversation,type ServiceIntake} from "./chatdesk-local.ts";
import {isNewTechnicalCase} from "./proar-technical-dialogue.ts";
import {customerMatchForChat} from "./proar-inbound-customer.ts";
const plain=(s:string)=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
const sensitive=(s:string)=>/\b(?:pix|boleto|cpf|cnpj|senha|cartao|codigo de barras|pagamento|nota fiscal|dados bancarios|chave de acesso)\b/.test(plain(s));
const brief=(v:unknown,limit=180)=>typeof v==="string"?v.replace(/\s+/g," ").trim().slice(0,limit):"";
const allowed=(v:unknown)=>typeof v==="string"&&!sensitive(v)?brief(v):"";
type Summary={status:"ready";text:string;urgent:boolean;at:string;partial:boolean}|{status:"unverified"|"empty";reason:string};
/** Operator-only draft, re-derived from literal recent messages. Does not
 * reuse an old intake, identify the customer by name, or send anything. */
export function attendanceHandoffDraft(chat:ChatConversation,companyId:string,channel:string,accountNumber?:string):Summary{
 const blocked=(reason:string):Summary=>({status:"unverified",reason});
 if(chat.companyId!==companyId||(chat.channelId??"principal")!==channel||!accountNumber)return blocked("Número ou empresa não confirmado.");
 const visible=chat.messages.filter(m=>m.direction==="in"||m.direction==="out"),latest=visible.findLast(m=>m.direction==="in");
 if(!latest)return {status:"empty",reason:"Ainda não há mensagem do cliente para resumir."};
 const at=Date.parse(latest.at),origin=latest.origin;
 if(!Number.isFinite(at)||!origin?.instance||origin.accountNumber!==accountNumber||origin.channel!==channel||latest.hiddenLocally||latest.editedAt)return blocked("Origem da última mensagem precisa de conferência.");
 const recent=visible.filter(m=>Date.parse(m.at)>=at-30*60_000&&Date.parse(m.at)<=at+5*60_000);
 // Any mixed, altered or hidden turn in the current window prevents copying.
 if(recent.some(m=>!m.origin||m.origin.instance!==origin.instance||m.origin.accountNumber!==accountNumber||m.origin.channel!==channel||m.hiddenLocally||m.editedAt)||new Set(recent.map(m=>m.direction+":"+m.id)).size!==recent.length)return blocked("Há mensagens misturadas ou alteradas neste trecho. Confira o histórico antes de resumir.");
 const boundary=recent.findLastIndex(m=>m.direction==="in"&&isNewTechnicalCase(m.text));
 const caseMessages=recent.slice(Math.max(0,boundary)),selected=caseMessages.slice(-32);
 const partial=visible.length>selected.length;
 const selectedInbound=selected.filter(m=>m.direction==="in");
 if(!selectedInbound.length)return {status:"empty",reason:"Nenhuma mensagem recente elegível."};
 // Financial and credential-like content is omitted rather than copied for a
 // technician. The original conversation remains available to authorized staff.
 const clean=selected.map(m=>sensitive(m.text)?{...m,text:"",mediaKind:undefined}:m);
 let intake:ServiceIntake|undefined;
 for(const m of clean)if(m.direction==="in"&&(m.text.trim()||m.mediaKind))intake=updateServiceIntake(intake,clean,m.id);
 const urgent=selectedInbound.some(m=>localTriage(m.text).urgent);
 const customer=customerMatchForChat(chat,companyId,channel,accountNumber);
 const fields:[string,unknown][]=[
  ["Serviço solicitado",intake?.service],["Problema relatado",intake?.symptom],["Início informado",intake?.since],
  ["Equipamento informado",intake?.appliance],["Capacidade",intake?.capacity],["Cidade",intake?.city],["Bairro",intake?.district],
  ["Endereço do atendimento",intake?.address],["Unidade",intake?.site],["Setor ou ambiente",intake?.room],["Período desejado",intake?.preference]
 ];
 const lines=["Resumo interno • informações relatadas pelo cliente","Contato WhatsApp: +"+chat.phone,
  "Cadastro: "+(customer?.status==="found"?"encontrado pelo telefone; conferir titularidade":customer?.status==="ambiguous"?"mais de um vínculo possível; conferir":"não confirmado nesta consulta"),
  "Prioridade: "+(urgent?"risco relatado; avaliação humana prioritária":"avaliar conforme o caso")];
 for(const [label,value] of fields){const text=allowed(value);if(text)lines.push(label+": "+text);}
 const observations=intake?.technicalObservations?.filter(item=>allowed(item.text)).slice(-6)??[];
 if(observations.length){lines.push("Observações do diálogo:");for(const item of observations)lines.push("• "+brief(item.label,80)+": "+allowed(item.text));}
 const notes=selectedInbound.slice(-4).map(m=>{if(m.mediaKind==="áudio"){const text=reviewedAudioText(chat,m.id,origin);if(text&&allowed(text))return "Transcrição revisada (confirme dados): "+allowed(text);}if(m.mediaKind==="foto"){const reading=reviewedPhotoReading(chat,m.id,origin);if(reading){const values=[reading.fields.brand,reading.fields.model,reading.fields.capacityBtus,reading.displayCode].filter(v=>v&&allowed(v));if(values.length)return "Foto revisada: "+values.join(" • ");}}return m.mediaKind?"Anexo recebido ("+m.mediaKind+"); conferir conteúdo.":allowed(m.text);}).filter(Boolean);
 if(notes.length){lines.push("Últimas informações literais:");for(const note of notes)lines.push("• "+note);}
 if(selectedInbound.some(m=>sensitive(m.text)))lines.push("Há assunto financeiro/cadastral sensível não incluído neste resumo.");
 if(intake?.pending.length)lines.push("A conferir: "+intake.pending.map(s=>brief(s,90)).slice(0,8).join("; "));
 else lines.push("A conferir: identidade, dados técnicos e próximos passos necessários.");
 lines.push("Nenhum diagnóstico, cobrança, orçamento ou agendamento é confirmado por este resumo.");
 return {status:"ready",text:lines.join("\n"),urgent,at:latest.at,partial};
}
