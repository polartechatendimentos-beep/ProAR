import {normalizeAttendanceIntent} from "./proar-attendance-intent-normalization.ts";
import type {ChatMessage,ServiceIntake} from "./chatdesk-local.ts";
import {catalogCodeLookup,codeQuestion,technicalLookupBrands,isTechnicalCodeQuestion,technicalLedPattern,naturalTechnicalLookup} from "./proar-technical-code-lookup.ts";
type Kind="frio"|"gelo"|"liga"|"ruido"|"erro"|"cheiro";
type Step="fluxo"|"inicio"|"gelo_codigo"|"local"|"liga"|"codigo"|"modelo"|"modelo_exato"|"cidade"|"bairro"|"tipo_cheiro"|"momento_cheiro";
const fold=(s:string)=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
const keyPrefix="tecnico:dialogo:";
/** A new physical equipment/case must not inherit the previous diagnostic facts. */
export function isNewTechnicalCase(text:string){
 const q=fold(text);
 return /\b(?:outro (?:aparelho|equipamento|ar(?: condicionado)?)|outra (?:maquina|unidade)|segundo (?:aparelho|equipamento|ar)|segunda maquina|mais um (?:ar|aparelho|equipamento)|(?:agora|tambem) (?:tenho|tem|estou com) outro problema|um novo problema)\b/.test(q)&&!/\b(?:nao tenho outro|nao e outro|nenhum outro|nao tem outro)\b/.test(q);
}
const questions:Record<Step,string>={
 fluxo:"Entendi. Mesmo sem gelar, o aparelho está soltando ar normalmente?",
 tipo_cheiro:"Entendi, isso é bem incômodo. Parece cheiro de mofo, umidade ou outro tipo de cheiro?",
 momento_cheiro:"O cheiro aparece só quando liga o aparelho ou continua durante o funcionamento?",
 inicio:"Desde quando isso está acontecendo?",
 gelo_codigo:"Você percebeu gelo ou algum código no visor?",
 local:"Você consegue dizer se isso acontece na unidade de dentro ou na de fora?",
 liga:"Ele não liga de jeito nenhum ou chega a funcionar e desliga depois?",
 codigo:"Qual código aparece no visor? Se for mais fácil, pode mandar uma foto.",
 modelo:"Você sabe a marca e o modelo do aparelho? Se não souber, uma foto da etiqueta ajuda.",
 modelo_exato:"Qual é o modelo completo que está na etiqueta? Se não conseguir identificar, tudo bem.",
 cidade:"Em qual cidade fica o aparelho?",
 bairro:"Qual é o bairro ou o endereço do atendimento?",
};
const labels:Record<Step,string>={fluxo:"Ventilação",inicio:"Início do problema",gelo_codigo:"Gelo ou código",local:"Local do sintoma",liga:"Comportamento ao ligar",codigo:"Código relatado",modelo:"Equipamento",modelo_exato:"Modelo completo",cidade:"Município informado",bairro:"Bairro ou endereço informado",tipo_cheiro:"Tipo de odor relatado",momento_cheiro:"Momento em que o odor ocorre"};
const steps:Record<Kind,Step[]>={frio:["fluxo","inicio","gelo_codigo","modelo","cidade","bairro"],gelo:["local","inicio","modelo","cidade","bairro"],liga:["liga","inicio","codigo","modelo","cidade","bairro"],ruido:["local","inicio","modelo","cidade","bairro"],erro:["codigo","modelo","inicio","cidade","bairro"],cheiro:["tipo_cheiro","momento_cheiro","inicio","modelo","cidade","bairro"]};
const code=/\b[a-z]{1,3}[-]?\d{1,3}\b/i;
const statedCode=(q:string)=>technicalLedPattern(q)?.kind==="count"||code.test(q)||/\b(?:erro|codigo)\s*[:#-]?\s*\d{1,3}\b/.test(q);
function classify(text:string):Kind|null{
 const q=normalizeAttendanceIntent(text);
 if(isTechnicalCodeQuestion(text))return "erro";
 if(/\b(?:erro|codigo|falha)\b/.test(q)&&(/\b(?:ar|aparelho|visor|display|equipamento|split|condicionado)\b/.test(q)||statedCode(q)))return "erro";
 if(/\b(?:congel(?:a|ando|ou|ado)|formou gelo|cheio de gelo|com gelo|gelo na)\b/.test(q))return "gelo";
 if(/\b(?:nao liga|nao consigo ligar|liga e desliga|desliga sozinho|parou de ligar|apaga sozinho)\b/.test(q))return "liga";
 if(/\b(?:barulho|ruido|estalando|vibrando|roncando|rangendo)\b/.test(q))return "ruido";
 if(/\b(?:mau cheiro|cheiro ruim|cheiro forte|cheiro desagradavel|cheiro de (?:mofo|umidade)|odor (?:ruim|forte|desagradavel)|fedor|fedendo|cheirando (?:mal|mofo))\b/.test(q))return "cheiro";
 if(/\b(?:nao (?:gela|esfria|(?:esta|ta) gelando)|parou de gelar|so ventila|ventila mas nao gela|nao refrigera|gelando pouco)\b/.test(q))return "frio";
 return null;
}
function parseKey(key?:string):{kind:Kind;step:Step}|null{
 const parts=key?.split(":");if(!parts||parts.length!==4||!key?.startsWith(keyPrefix))return null;
 const kind=parts[2] as Kind,step=parts[3] as Step;
 return Object.hasOwn(steps,kind)&&(steps[kind].includes(step)||kind==="erro"&&step==="modelo_exato")?{kind,step}:null;
}
function sameOrigin(a:ChatMessage,b:ChatMessage){
 return Boolean(a.origin?.channel==="principal"&&a.origin.accountNumber&&a.origin.instance&&b.origin?.channel===a.origin.channel&&b.origin.accountNumber===a.origin.accountNumber&&b.origin.instance===a.origin.instance);
}
function acceptedQuestion(m:ChatMessage){return m.direction==="out"&&m.actor==="local-assistant"&&m.status==="accepted"&&m.deliveryStatus!=="failed"&&!m.hiddenLocally&&!m.editedAt;}
const unknown=/^(?:nao sei|nao tenho certeza|nao consigo ver|nao consigo dizer|nao percebi|nao lembro|nao tenho como saber|nao sei informar)[.! ]*$/;
type LocationFields={city?:string;district?:string;address?:string};
const localCities=/\b(?:são josé do rio preto|sao jose do rio preto|rio preto|mirassol|bálsamo|balsamo|jaci|olímpia|olimpia|tanabi|bady bassitt|neves paulista|votuporanga|catanduva|monte aprazível|monte aprazivel|guapiaçu|guapiacu|cedral|potirendaba|uirapuru|mirassolândia|mirassolandia|fronteira|pindorama|barretos|urupês|urupes)\b/iu;
const compactLocation=(s?:string)=>s?.trim().replace(/[.!?,;\s]+$/u,"").slice(0,125)||undefined;
/** Capture literal location reported by the customer. A bare place name is
 * only accepted following the corresponding verified question. Not a geocode. */
function locationFields(text:string,step?:Step):LocationFields{
 const q=fold(text),out:LocationFields={};
 if(!q||unknown.test(q)||/^(?:sim|nao|ok|certo|isso|obrigad[oa]|valeu|beleza|oi|bom dia|boa tarde|boa noite|tudo bem)[.! ]*$/.test(q))return out;
 if(/\b(?:preco|quanto|orcamento|pix|boleto|cancelar|agendar|atendente|humano|erro|codigo|queimado|fumaca|faisca)\b/.test(q)&&!localCities.test(text))return out;
 const namedCity=text.match(/\b(?:cidade de|sou de|moro em|fica em)\s+([\p{L}][\p{L} '’-]{1,55}?)(?=\s*(?:,|\bbairro\b|\/|[.!?]|$))/iu)?.[1];
 const known=text.match(localCities)?.[0];
 const knownPart=Boolean(known&&text.split(/[,/]/).some(part=>fold(part)===fold(known)));
 const city=namedCity||(known&&(knownPart||(fold(text).replace(/[.! ,]+$/,"")===fold(known)||step==="cidade"&&!/\b(?:rua|avenida|estrada|travessa|alameda)\b/i.test(text)||q.includes("em "+fold(known))||q.includes("cidade de "+fold(known))))?known:undefined);
 const district=text.match(/\bbairro\s+([\p{L}][\p{L} '’-]{1,55})(?=[,.!?/]|$)/iu)?.[1];
 const address=text.match(/\b(?:rua|avenida|av\.|estrada|travessa|alameda)\s+[^\n!?;]{3,125}/iu)?.[0];
 if(city)out.city=compactLocation(city);
 if(district)out.district=compactLocation(district);
 if(address)out.address=compactLocation(address);
 if(!address&&!district&&known&&(step==="cidade"||step==="bairro")){
  const parts=text.split(/[,/]/).map(v=>v.trim());
  if(parts.length===2){const town=parts.find(v=>fold(v)===fold(known));const other=parts.find(v=>v!==town);if(town&&other&&/^[\p{L}][\p{L} '’-]{1,55}$/u.test(other)&&!classify(other)&&!technicalLookupBrands.some(brand=>wordMatch(other,brand))){out.city=town;out.district=other;}}
 }
 const bare=/^[\p{L}][\p{L} '’-]{1,55}[.! ]*$/u.test(text)&&!/[?!]/.test(text)&&!classify(text)&&!technicalLookupBrands.some(brand=>wordMatch(text,brand))&&!/\b(?:nao|quero|preciso|pode|consegue|falar|atendimento|ainda|hoje|ontem|amanha|modelo|aparelho|ar condicionado|estou|esperando|estava|vou|manda|mandei|obrigado|obrigada|perfeito|beleza|legal|blz|obg|entendi|ja falei|bom dia|boa tarde|boa noite|tudo bem|aqui|casa)\b/.test(q);
 if(bare&&step==="cidade"&&!out.city&&!out.address&&!out.district&&!/^(?:(?:no|na|em|do|de)\s+)?centro[.! ]*$/i.test(text.trim()))out.city=compactLocation(text);
 if(bare&&step==="bairro"&&!out.city&&!out.address&&!out.district)out.district=compactLocation(text);
 return out;
}
function answers(step:Step,text:string,media?:string){
 const folded=normalizeAttendanceIntent(text);
 const q=["fluxo","gelo_codigo","codigo"].includes(step)&&/^(?:n|nn)[.! ]*$/.test(folded)?"nao":["fluxo","gelo_codigo"].includes(step)&&/^s[.! ]*$/.test(folded)?"sim":folded;
 if(unknown.test(q))return true;
 if(step==="cidade"||step==="bairro"){if(media)return false;const loc=locationFields(text,step);return step==="cidade"?Boolean(loc.city):Boolean(loc.district||loc.address);}
 if(media)return media==="foto"&&(step==="codigo"||step==="modelo"||step==="modelo_exato");
 if(step==="tipo_cheiro")return /\b(?:mofo|umidade|azedo|esgoto|poeira|sujo|outro|bolor|cheiro ruim|nao sei)\b/.test(q);
 if(step==="momento_cheiro")return /\b(?:ao ligar|quando liga|quando ligo|no inicio|so no comeco|o tempo todo|direto|durante|continua|depois|sempre|so quando|so ao ligar)\b/.test(q);
 if(step==="fluxo")return /^(?:sim|nao)[.! ]*$|\b(?:ventila|sai ar|nao sai ar|vento|fraco|normalmente|turbina)\b/.test(q);
 if(step==="inicio")return /\b(?:hoje|ontem|anteontem|desde|faz|ha|segunda|terca|quarta|quinta|sexta|sabado|domingo|\d+\s*(?:dias?|horas?|semanas?|mes(?:es)?))\b/.test(q);
 if(step==="gelo_codigo")return /^(?:sim|nao)[.! ]*$|\b(?:gelo|congel|codigo|erro|visor|display)\w*\b/.test(q)||code.test(q);
 if(step==="local")return /\b(?:dentro|fora|interna|externa|evaporadora|condensadora|tubulacao)\b/.test(q);
 if(step==="liga")return /\b(?:liga|desliga|funciona|apaga|nao da sinal|sem sinal)\w*\b/.test(q);
 if(step==="codigo")return statedCode(q)||/^\d{1,3}[.! ]*$/.test(q)||/\b(?:sem codigo|nao aparece|nenhum|nao mostra|sem erro)\b/.test(q)||/^(?:nao)[.! ]*$/.test(q);
 return /\b(?:gree|midea|springer|elgin|tcl|carrier|samsung|lg|daikin|fujitsu|consul|agratto|philco|electrolux|inverter|modelo|btu)\b/.test(q)||modelToken(text)!=="";
}
const canonical=(v:string)=>v.normalize("NFD").replace(/\p{Diacritic}/gu,"").toUpperCase().trim();
const wordMatch=(text:string,value:string)=>new RegExp("(?:^|[^A-Z0-9])"+canonical(value).replace(/[.*+?^$(){}|[\]\\]/g,"\\$&")+"(?:$|[^A-Z0-9])").test(canonical(text));
function modelToken(text:string){
 const q=canonical(text).replace(/[.!?]+$/,"");
 return /^(?=[A-Z0-9/._-]{5,60}$)(?=.*[A-Z])(?=.*\d)[A-Z0-9/._-]+$/.test(q)?q:"";
}
type EvidenceTurn={text:string;step?:Step};
/** Derive the documentary lookup only from the current verified sequence.
 * Conflicting codes, brands or models are unresolved, not guessed. */
export function technicalDialogueCodeEvidence(turns:readonly EvidenceTurn[]){
 const brands=new Set<string>(),codes=new Set<string>(),models=new Set<string>();
 for(const turn of turns){
  if(turn.step==="cidade"||turn.step==="bairro")continue;
  const value=canonical(turn.text);
  for(const brand of technicalLookupBrands)if(wordMatch(value,brand))brands.add(brand);
  const extracted=codeQuestion(turn.text);
  if(extracted.code)codes.add(canonical(extracted.code).replace(/\s/g,""));
  if(turn.step==="codigo"||turn.step==="gelo_codigo"){
   const bare=value.replace(/[.!?]+$/,"");
   if(/^(?:[A-Z]{1,3}\d{1,4}[A-Z]?|\d{1,3})$/.test(bare))codes.add(bare);
  }
  // Multiple independent codes in an explicit code message are ambiguous.
  if(extracted.code||turn.step==="codigo"||turn.step==="gelo_codigo"){
   for(const token of value.match(/\b[A-Z]{1,3}\d{1,3}[A-Z]?\b/g)||[])codes.add(token);
  }
  if(extracted.model)models.add(canonical(extracted.model));
  if((turn.step==="modelo"||turn.step==="modelo_exato")&&modelToken(turn.text))models.add(modelToken(turn.text));
 }
 if(brands.size===1&&codes.size===1){
  const brand=[...brands][0],code=[...codes][0];
  for(const turn of turns){
   if(turn.step!=="modelo"&&turn.step!=="modelo_exato")continue;
   const parts=codeQuestion("Erro "+code+" "+brand+" "+turn.text);
   if(parts.model)models.add(canonical(parts.model));
  }
 }
 const brand=brands.size===1?[...brands][0]:"",code= codes.size===1?[...codes][0]:"",model=models.size===1?[...models][0]:"";
 const ambiguous=brands.size>1||codes.size>1||models.size>1;
 return {brand,code,model,ambiguous,lookup:!ambiguous&&brand&&code&&model?catalogCodeLookup({brand,code,model}):null};
}
/** Treat short, consecutive technical fragments as one observed message for
 * planning only. Original messages stay intact, and the reply ID remains the
 * newest incoming event. Never merge separate intents, corrections or accounts. */
const fragmentBlocked=(text:string)=>/\b(?:boleto|pix|nota fiscal|cobranca|preco|quanto|orcamento|garantia|contrato|licitacao|agendar|cancelar|atendente|humano|falar com|sair|parar|na verdade|corrigindo|retificando|queimad[oa]|fumaca|faisca|disjuntor|choque eletrico)\b/.test(normalizeAttendanceIntent(text))||isNewTechnicalCase(text);
function technicalFragment(text:string,step?:Step){
 if(!text.trim()||fragmentBlocked(text)||classify(text)||text.length>160||/\?$/.test(text.trim()))return false;
 const q=fold(text),location=locationFields(text,step);
 return Boolean(answers("modelo",text)||technicalLookupBrands.some(brand=>wordMatch(text,brand))||modelToken(text)||/\b(?:modelo|(?:\d{1,6}|\d{1,3}[.,]\d{3})\s*(?:btus?|kbtus?))\b/.test(q)||location.city||location.district||location.address||/^(?:hoje|ontem|anteontem|\d+\s*(?:dias?|horas?|semanas?|mes(?:es)?))[.! ]*$/.test(q)||step==="codigo"&&statedCode(q));
}
export function mergeVerifiedTechnicalBursts(messages:ChatMessage[],eventId:string):ChatMessage[]{
 const stop=messages.findIndex(m=>m.direction==="in"&&m.id===eventId);
 if(stop<0)return messages;
 const out:ChatMessage[]=[];
 for(let i=0;i<=stop;){
  const current=messages[i];
  if(current.direction!=="in"||current.hiddenLocally||current.editedAt||current.mediaKind||current.replyToId||fragmentBlocked(current.text)||!current.text.trim()||current.text.length>160||!Number.isFinite(Date.parse(current.at))||current.origin?.channel!=="principal"||!current.origin.accountNumber||!current.origin.instance){out.push(current);i++;continue;}
  const question=out.findLast(m=>m.direction==="in"||m.direction==="out"),parsed=parseKey(question?.assistantReplyKey);
  const step=question&&parsed&&acceptedQuestion(question)&&sameOrigin(current,question)&&Date.parse(current.at)>=Date.parse(question.at)&&Date.parse(current.at)-Date.parse(question.at)<=20*60_000?parsed.step:undefined;
  // A symptom followed by explicit metadata, or an answer to a verified
  // equipment/location/code question followed by complementary metadata.
  const eligible=Boolean(classify(current.text)||step&&["modelo","modelo_exato","cidade","bairro","codigo","inicio"].includes(step)&&answers(step,current.text));
  if(!eligible){out.push(current);i++;continue;}
  const group=[current];
  while(i+group.length<=stop&&group.length<4){
   const next=messages[i+group.length],delta=Date.parse(next.at)-Date.parse(current.at),fromPrevious=Date.parse(next.at)-Date.parse(group.at(-1)!.at);
   if(next.direction!=="in"||next.hiddenLocally||next.editedAt||next.mediaKind||next.replyToId||!sameOrigin(current,next)||!Number.isFinite(delta)||delta<0||delta>45_000||fromPrevious<0||!technicalFragment(next.text,step))break;
   // Do not combine contradictory bare answers to the same question.
   if(/^(?:sim|nao|nao sei)[.! ]*$/.test(fold(next.text)))break;
   group.push(next);
  }
  const newest=group.at(-1)!;
  out.push(group.length===1?current:{...newest,text:group.map(m=>m.text.trim()).join(", ")});
  i+=group.length;
 }
 return [...out,...messages.slice(stop+1)];
}
function recentQuestion(messages:ChatMessage[],event:ChatMessage){
 const index=messages.findIndex(m=>m.id===event.id&&m.direction==="in");
 if(index<0)return null;
 const q=messages.slice(0,index).findLast(m=>m.direction==="in"||m.direction==="out");
 if(!q||!acceptedQuestion(q)||!sameOrigin(event,q)||!parseKey(q.assistantReplyKey)||!Number.isFinite(Date.parse(q.at))||Date.parse(event.at)-Date.parse(q.at)<0||Date.parse(event.at)-Date.parse(q.at)>20*60_000||event.replyToId&&event.replyToId!==q.id&&event.replyToId!==q.providerMessageId)return null;
 return q;
}
/** Only the matching verified location question can turn a bare reply into a field. */
export function technicalLocationAnswer(messages:ChatMessage[],event:ChatMessage):LocationFields{
 messages=mergeVerifiedTechnicalBursts(messages,event.id);event=messages.find(m=>m.id===event.id&&m.direction==="in")??event;
 const question=recentQuestion(messages,event),parsed=parseKey(question?.assistantReplyKey);
 return parsed&&!isNewTechnicalCase(event.text)&&(parsed.step==="cidade"||parsed.step==="bairro")&&!event.hiddenLocally&&!event.editedAt&&!event.mediaKind?locationFields(event.text,parsed.step):{};
}
/** Only customer-observed information, never inferred diagnostic conclusions. */
export function technicalAnswerRecord(messages:ChatMessage[],event:ChatMessage){
 messages=mergeVerifiedTechnicalBursts(messages,event.id);event=messages.find(m=>m.id===event.id&&m.direction==="in")??event;
 const question=recentQuestion(messages,event),parsed=parseKey(question?.assistantReplyKey);
 if(!question||!parsed||isNewTechnicalCase(event.text)||event.hiddenLocally||event.editedAt||!answers(parsed.step,event.text,event.mediaKind))return null;
 // Photos are deliberately not described or transcribed here.
 const text=event.mediaKind?"Foto recebida; conferir visualmente.":event.text.trim().slice(0,200);
 return {key:question.assistantReplyKey!,label:labels[parsed.step],text,at:event.at};
}
export function technicalDialoguePlan(messages:ChatMessage[],eventId:string,now:number,first:boolean,_intake?:ServiceIntake){
 messages=mergeVerifiedTechnicalBursts(messages,eventId);
 const event=messages.find(m=>m.id===eventId&&m.direction==="in");
 if(!event||event.hiddenLocally||event.editedAt||!event.origin?.accountNumber||event.origin.channel!=="principal"||!event.origin.instance||now-Date.parse(event.at)>15*60_000||Date.parse(event.at)>now+60_000)return null;
 const q=normalizeAttendanceIntent(event.text);
 if(/\b(?:fumaca|faisca|queimad[oa]|choque eletrico|disjuntor.*(?:desarm|cai)|fio.*derret)\w*\b/.test(q))return null;
 if(/\b(?:boleto|pix|nota fiscal|cobranca|quanto|preco|orcamento|garantia|licitacao|contrato|agendar|cancelar|atendente|humano|falar com)\b/.test(q))return null;
 const led=event.mediaKind?null:technicalLedPattern(event.text);
 if(led&&(led.kind==="complex"||led.kind==="unspecified")){
  if(recentQuestion(messages,event)?.assistantReplyKey===keyPrefix+"erro:codigo")return {key:keyPrefix+"erro:equipe",reply:"Entendi. A sequência dessas luzes precisa ser conferida no manual exato do aparelho. Vou deixar seu atendimento com a equipe técnica.",first,handoff:true};
  const guidance=naturalTechnicalLookup(event.text);
  return {key:keyPrefix+"erro:codigo",reply:guidance?.question||"Quais luzes piscam e quantas vezes antes da pausa?",first,handoff:false};
 }
 const freshCase=isNewTechnicalCase(event.text);
 const previous=freshCase?null:recentQuestion(messages,event),prior=parseKey(previous?.assistantReplyKey);
 const direct=event.mediaKind?null:classify(event.text);
 const answer=freshCase?null:technicalAnswerRecord(messages,event);
 if(freshCase&&!direct&&!event.mediaKind)return {key:"tecnico:novo-caso",reply:"Entendi, vamos separar esse aparelho do atendimento anterior. O que está acontecendo com ele?",first,handoff:false};
 if(!direct&&!answer)return null;
 const kind=prior&&answer?prior.kind:direct;
 if(!kind)return null;
 const done=new Set<Step>();
 let anchor=direct?event.text:"";
 const evidence:EvidenceTurn[]=[];
 if(!event.mediaKind)evidence.push({text:event.text,step:prior&&answer?prior.step:undefined});
 // Sequence is limited to the immediately preceding accepted dialogue turns.
 if(prior&&answer){
  const history=messages.slice(0,messages.indexOf(event)).filter(m=>m.direction==="in"||m.direction==="out").slice(-16);
  for(let i=history.length-1;i>=0;i-=2){
   const sent=history[i],inbound=history[i-1],response=i===history.length-1?event:history[i+1],parsed=parseKey(sent?.assistantReplyKey);
   if(!inbound||!response||!parsed||parsed.kind!==kind||!acceptedQuestion(sent)||!sameOrigin(event,sent)||!sameOrigin(event,inbound)||!sameOrigin(event,response)||now-Date.parse(sent.at)>20*60_000||sent.id!=="local:"+inbound.id||!answers(parsed.step,response.text,response.mediaKind))break;
   done.add(parsed.step);
   if(!inbound.mediaKind){const priorQuestion=history[i-2];const previousStep=parseKey(priorQuestion?.assistantReplyKey);evidence.unshift({text:inbound.text,step:previousStep?.kind===kind&&priorQuestion&&acceptedQuestion(priorQuestion)&&sameOrigin(event,priorQuestion)?previousStep.step:undefined});}
   if(classify(inbound.text)===kind)anchor=inbound.text;
   if(isNewTechnicalCase(inbound.text))break;
  }
  done.add(prior.step);
 }
 // Do not reuse a previous case location just because it exists on the intake.
 // The current sequence must contain an explicit report or a matching answer.
 for(const turn of evidence){const location=locationFields(turn.text,turn.step);if(location.city)done.add("cidade");if(location.district||location.address)done.add("bairro");}
 // Infer completed fields only from the verified current dialogue, never a
 // stale intake from a previous equipment/visit.
 for(const turn of evidence){
  if(turn.step==="cidade"||turn.step==="bairro")continue;
  const text=normalizeAttendanceIntent(turn.text);
  if(classify(turn.text)===kind&&/\b(?:desde|hoje|ontem|anteontem|(?:faz|ha)\s+(?:\d+|um|uma|dois|duas|tres)\s+(?:dias?|horas?|semanas?|mes(?:es)?|anos?))\b/.test(text))done.add("inicio");
  if(kind==="cheiro"&&/\b(?:cheiro de (?:mofo|umidade|esgoto|bolor)|cheirando mofo)\b/.test(text))done.add("tipo_cheiro");
  if(kind==="cheiro"&&classify(turn.text)===kind&&answers("momento_cheiro",turn.text))done.add("momento_cheiro");
  if(/\bmodelo\s+[a-z0-9][a-z0-9/._-]{4,}/i.test(turn.text)&&technicalLookupBrands.some(brand=>wordMatch(turn.text,brand)))done.add("modelo");
 }
 if(kind==="erro"&&statedCode(fold(anchor)))done.add("codigo");
 const codeContext=technicalDialogueCodeEvidence(evidence);
 if(kind==="erro"&&codeContext.code)done.add("codigo");
 if(kind==="erro"&&codeContext.brand&&codeContext.model)done.add("modelo");
 const newCaseBoundary=messages.slice(0,messages.indexOf(event)+1).findLastIndex(m=>m.direction==="in"&&isNewTechnicalCase(m.text)&&sameOrigin(event,m));
 const referenceAlreadySent=!freshCase&&messages.slice(Math.max(0,newCaseBoundary),messages.indexOf(event)).slice(-16).some(m=>acceptedQuestion(m)&&sameOrigin(event,m)&&m.assistantReplyKey?.startsWith(keyPrefix+kind+":")&&m.text.includes("Pelo acervo técnico")&&now-Date.parse(m.at)<20*60_000);
 const document=codeContext.lookup?.status==="matched"&&!referenceAlreadySent
  ?"Pelo acervo técnico, o código "+codeContext.code+" nesse modelo indica: "+codeContext.lookup.answer+" Isso não confirma a causa do problema. Fonte: "+(codeContext.lookup.references[0]?.title||"manual do fabricante")+". ":"";
 if(kind==="frio"&&/\b(?:so ventila|ventila mas nao gela|nao sai ar)\b/.test(normalizeAttendanceIntent(anchor)))done.add("fluxo");
 // Ask at most one question, then let staff evaluate; no repeated demands,
 // no speculative technical diagnosis, no unsafe customer tests.
 let next=steps[kind].find(step=>!done.has(step));
 if(kind==="erro"&&!codeContext.ambiguous&&codeContext.brand&&codeContext.code&&!codeContext.model&&prior?.step==="modelo"&&answer&&!event.mediaKind&&!unknown.test(q)&&!done.has("modelo_exato"))next="modelo_exato";
 if(next){
  const lead=prior&&answer?(unknown.test(q)?"Tudo bem. ":"Certo. "):"";
  const question=next==="modelo"&&codeContext.brand&&!codeContext.model?questions.modelo_exato:questions[next];
  return {key:keyPrefix+kind+":"+next,reply:document+lead+question,first,handoff:false};
 }
 const explanation:Record<Kind,string>={frio:"A falta de refrigeração pode ter causas diferentes. A equipe vai avaliar o fluxo de ar e o funcionamento do equipamento.",gelo:"Gelo pode ter mais de uma causa. Evite continuar usando o aparelho até a avaliação.",liga:"O funcionamento precisa ser avaliado no local. Não insista em religar se houver falha repetida.",ruido:"O ruído pode vir de diferentes componentes. A equipe precisa conferir o aparelho.",erro:"O significado do código depende da marca e do modelo. A equipe vai conferir o manual correto.",cheiro:"O odor pode estar relacionado a sujeira, umidade ou outras condições. A equipe precisa avaliar o equipamento. Não use produtos químicos improvisados nem desmonte o aparelho."};
 const detail=kind==="erro"&&codeContext.lookup&&codeContext.lookup.status!=="matched"?"Não encontrei uma interpretação documental compatível com o modelo informado. Não seria seguro atribuir uma causa. ":explanation[kind]+" ";
 return {key:keyPrefix+kind+":equipe",reply:document+"Obrigado pelas informações. "+detail+"Vou deixar seu atendimento com nosso time técnico.",first,handoff:true};
}
