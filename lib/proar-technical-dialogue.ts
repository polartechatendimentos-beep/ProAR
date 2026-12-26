import type {ChatMessage,ServiceIntake} from "./chatdesk-local.ts";
type Kind="frio"|"gelo"|"liga"|"ruido"|"erro";
type Step="fluxo"|"inicio"|"gelo_codigo"|"local"|"liga"|"codigo"|"modelo";
const fold=(s:string)=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
const keyPrefix="tecnico:dialogo:";
const questions:Record<Step,string>={
 fluxo:"Entendi. Mesmo sem gelar, o aparelho está soltando ar normalmente?",
 inicio:"Desde quando isso está acontecendo?",
 gelo_codigo:"Você percebeu gelo ou algum código no visor?",
 local:"Você consegue dizer se isso acontece na unidade de dentro ou na de fora?",
 liga:"Ele não liga de jeito nenhum ou chega a funcionar e desliga depois?",
 codigo:"Qual código aparece no visor? Se for mais fácil, pode mandar uma foto.",
 modelo:"Você sabe a marca e o modelo do aparelho? Se não souber, uma foto da etiqueta ajuda.",
};
const labels:Record<Step,string>={fluxo:"Ventilação",inicio:"Início do problema",gelo_codigo:"Gelo ou código",local:"Local do sintoma",liga:"Comportamento ao ligar",codigo:"Código relatado",modelo:"Equipamento"};
const steps:Record<Kind,Step[]>={frio:["fluxo","inicio","gelo_codigo","modelo"],gelo:["local","inicio","modelo"],liga:["liga","inicio","codigo","modelo"],ruido:["local","inicio","modelo"],erro:["codigo","modelo","inicio"]};
const code=/\b[a-z]{1,3}[-]?\d{1,3}\b/i;
const statedCode=(q:string)=>code.test(q)||/\b(?:erro|codigo)\s*[:#-]?\s*\d{1,3}\b/.test(q);
function classify(text:string):Kind|null{
 const q=fold(text);
 if(/\b(?:erro|codigo|falha)\b/.test(q)&&(/\b(?:ar|aparelho|visor|display|equipamento|split|condicionado)\b/.test(q)||statedCode(q)))return "erro";
 if(/\b(?:congel(?:a|ando|ou|ado)|formou gelo|cheio de gelo|com gelo|gelo na)\b/.test(q))return "gelo";
 if(/\b(?:nao liga|nao consigo ligar|liga e desliga|desliga sozinho|parou de ligar|apaga sozinho)\b/.test(q))return "liga";
 if(/\b(?:barulho|ruido|estalando|vibrando|roncando|rangendo)\b/.test(q))return "ruido";
 if(/\b(?:nao (?:gela|esfria|(?:esta|ta) gelando)|parou de gelar|so ventila|ventila mas nao gela|nao refrigera|gelando pouco)\b/.test(q))return "frio";
 return null;
}
function parseKey(key?:string):{kind:Kind;step:Step}|null{
 const parts=key?.split(":");if(!parts||parts.length!==4||!key?.startsWith(keyPrefix))return null;
 const kind=parts[2] as Kind,step=parts[3] as Step;
 return Object.hasOwn(steps,kind)&&steps[kind].includes(step)?{kind,step}:null;
}
function sameOrigin(a:ChatMessage,b:ChatMessage){
 return Boolean(a.origin?.channel==="principal"&&a.origin.accountNumber&&a.origin.instance&&b.origin?.channel===a.origin.channel&&b.origin.accountNumber===a.origin.accountNumber&&b.origin.instance===a.origin.instance);
}
function acceptedQuestion(m:ChatMessage){return m.direction==="out"&&m.actor==="local-assistant"&&m.status==="accepted"&&m.deliveryStatus!=="failed"&&!m.hiddenLocally&&!m.editedAt;}
const unknown=/^(?:nao sei|nao tenho certeza|nao consigo ver|nao consigo dizer|nao percebi|nao lembro|nao tenho como saber|nao sei informar)[.! ]*$/;
function answers(step:Step,text:string,media?:string){
 const q=fold(text);
 if(unknown.test(q))return true;
 if(media)return media==="foto"&&(step==="codigo"||step==="modelo");
 if(step==="fluxo")return /^(?:sim|nao)[.! ]*$|\b(?:ventila|sai ar|nao sai ar|vento|fraco|normalmente|turbina)\b/.test(q);
 if(step==="inicio")return /\b(?:hoje|ontem|anteontem|desde|faz|ha|segunda|terca|quarta|quinta|sexta|sabado|domingo|\d+\s*(?:dias?|horas?|semanas?|mes(?:es)?))\b/.test(q);
 if(step==="gelo_codigo")return /^(?:sim|nao)[.! ]*$|\b(?:gelo|congel|codigo|erro|visor|display)\w*\b/.test(q)||code.test(q);
 if(step==="local")return /\b(?:dentro|fora|interna|externa|evaporadora|condensadora|tubulacao)\b/.test(q);
 if(step==="liga")return /\b(?:liga|desliga|funciona|apaga|nao da sinal|sem sinal)\w*\b/.test(q);
 if(step==="codigo")return statedCode(q)||/^\d{1,3}[.! ]*$/.test(q)||/\b(?:sem codigo|nao aparece|nenhum|nao mostra|sem erro)\b/.test(q)||/^(?:nao)[.! ]*$/.test(q);
 return /\b(?:gree|midea|springer|elgin|tcl|carrier|samsung|lg|daikin|fujitsu|consul|agratto|philco|electrolux|inverter|modelo|btu)\b/.test(q);
}
function recentQuestion(messages:ChatMessage[],event:ChatMessage){
 const index=messages.findIndex(m=>m.id===event.id&&m.direction==="in");
 if(index<0)return null;
 const q=messages.slice(0,index).findLast(m=>m.direction==="in"||m.direction==="out");
 if(!q||!acceptedQuestion(q)||!sameOrigin(event,q)||!parseKey(q.assistantReplyKey)||!Number.isFinite(Date.parse(q.at))||Date.parse(event.at)-Date.parse(q.at)<0||Date.parse(event.at)-Date.parse(q.at)>20*60_000||event.replyToId&&event.replyToId!==q.id&&event.replyToId!==q.providerMessageId)return null;
 return q;
}
/** Only customer-observed information, never inferred diagnostic conclusions. */
export function technicalAnswerRecord(messages:ChatMessage[],event:ChatMessage){
 const question=recentQuestion(messages,event),parsed=parseKey(question?.assistantReplyKey);
 if(!question||!parsed||event.hiddenLocally||event.editedAt||!answers(parsed.step,event.text,event.mediaKind))return null;
 // Photos are deliberately not described or transcribed here.
 const text=event.mediaKind?"Foto recebida; conferir visualmente.":event.text.trim().slice(0,200);
 return {key:question.assistantReplyKey!,label:labels[parsed.step],text,at:event.at};
}
export function technicalDialoguePlan(messages:ChatMessage[],eventId:string,now:number,first:boolean,intake?:ServiceIntake){
 const event=messages.find(m=>m.id===eventId&&m.direction==="in");
 if(!event||event.hiddenLocally||event.editedAt||!event.origin?.accountNumber||event.origin.channel!=="principal"||!event.origin.instance||now-Date.parse(event.at)>15*60_000||Date.parse(event.at)>now+60_000)return null;
 const q=fold(event.text);
 if(/\b(?:fumaca|faisca|queimad[oa]|choque eletrico|disjuntor.*desarm|fio.*derret)\b/.test(q))return null;
 if(/\b(?:boleto|pix|nota fiscal|cobranca|quanto|preco|orcamento|garantia|licitacao|contrato|agendar|cancelar|atendente|humano|falar com)\b/.test(q))return null;
 const previous=recentQuestion(messages,event),prior=parseKey(previous?.assistantReplyKey);
 const direct=event.mediaKind?null:classify(event.text);
 const answer=technicalAnswerRecord(messages,event);
 if(!direct&&!answer)return null;
 const kind=prior&&answer?prior.kind:direct;
 if(!kind)return null;
 const done=new Set<Step>();
 let anchor=direct?event.text:"";
 // Sequence is limited to the immediately preceding accepted dialogue turns.
 if(prior&&answer){
  const history=messages.slice(0,messages.indexOf(event)).filter(m=>m.direction==="in"||m.direction==="out").slice(-12);
  for(let i=history.length-1;i>=0;i-=2){
   const sent=history[i],inbound=history[i-1],response=i===history.length-1?event:history[i+1],parsed=parseKey(sent?.assistantReplyKey);
   if(!inbound||!response||!parsed||parsed.kind!==kind||!acceptedQuestion(sent)||!sameOrigin(event,sent)||!sameOrigin(event,inbound)||!sameOrigin(event,response)||now-Date.parse(sent.at)>20*60_000||sent.id!=="local:"+inbound.id||!answers(parsed.step,response.text,response.mediaKind))break;
   done.add(parsed.step);
   if(classify(inbound.text)===kind)anchor=inbound.text;
  }
  done.add(prior.step);
 }
 if(intake?.since)done.add("inicio");
 if(intake?.appliance&&/\b(?:modelo|[a-z]{2,}\d{2,})\b/i.test(intake.appliance))done.add("modelo");
 if(kind==="erro"&&statedCode(fold(anchor)))done.add("codigo");
 if(kind==="frio"&&/\b(?:so ventila|ventila mas nao gela|nao sai ar)\b/.test(fold(anchor)))done.add("fluxo");
 // Ask at most one question, then let staff evaluate; no repeated demands,
 // no speculative technical diagnosis, no unsafe customer tests.
 const next=steps[kind].find(step=>!done.has(step));
 if(next){
  const lead=prior&&answer?(unknown.test(q)?"Tudo bem. ":"Certo. "):"";
  return {key:keyPrefix+kind+":"+next,reply:lead+questions[next],first,handoff:false};
 }
 const explanation:Record<Kind,string>={frio:"A falta de refrigeração pode ter causas diferentes. A equipe vai avaliar o fluxo de ar e o funcionamento do equipamento.",gelo:"Gelo pode ter mais de uma causa. Evite continuar usando o aparelho até a avaliação.",liga:"O funcionamento precisa ser avaliado no local. Não insista em religar se houver falha repetida.",ruido:"O ruído pode vir de diferentes componentes. A equipe precisa conferir o aparelho.",erro:"O significado do código depende da marca e do modelo. A equipe vai conferir o manual correto."};
 return {key:keyPrefix+kind+":equipe",reply:"Obrigado pelas informações. "+explanation[kind]+" Vou deixar seu atendimento com nosso time técnico.",first,handoff:true};
}
