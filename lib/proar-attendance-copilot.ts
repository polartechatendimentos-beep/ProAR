import {codeQuestion,type TechnicalCodeInput} from "./proar-technical-code-lookup.ts";
import {complaintReply} from "./proar-attendance-complaint.ts";
import {localTriage,updateServiceIntake,type ChatConversation,type ChatMessage,type ServiceIntake} from "./chatdesk-local.ts";
type CopilotResult={state:"ready"|"blocked"|"none";reply?:string;summary?:string;reason:string;used:number;technicalLookup?:boolean;technicalFields?:TechnicalCodeInput;eventId?:string};
const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
const blocked=(reason:string):CopilotResult=>({state:"blocked",used:0,reason});
export function attendanceCopilot(chat:ChatConversation,companyId:string,channel:string,accountNumber:string|undefined):CopilotResult{
 if(chat.companyId!==companyId||(chat.channelId??"principal")!==channel||!accountNumber||!/^[1-9]\d{9,14}$/.test(accountNumber))return blocked("A origem do número não foi confirmada.");
 if(chat.optOut)return blocked("O contato solicitou interrupção das mensagens.");
 if(chat.stage==="Concluído")return blocked("Atendimento concluído; revise a conversa antes de retomar.");
 const turns=chat.messages.filter(m=>m.direction==="in"||m.direction==="out");
 // A latest message without proven provenance cannot safely be replaced by an older message.
 const latest=turns.at(-1);
 if(!latest||latest.direction!=="in")return {state:"none",used:0,reason:"Não há uma nova mensagem recebida aguardando análise no histórico carregado."};
 const matches=(m:ChatMessage)=>m.origin?.channel===channel&&m.origin.accountNumber===accountNumber&&!m.hiddenLocally;
 if(!matches(latest))return blocked("A última mensagem tem origem não confirmada ou foi ocultada. Confira o histórico antes de responder.");
 const at=Date.parse(latest.at);
 if(!Number.isFinite(at))return blocked("Data da mensagem não confirmada.");
 // Do not use previous/mixed-account facts or hidden records. Limit context to the recent turn.
 const verified=turns.filter(m=>matches(m)&&m.origin?.instance===latest.origin?.instance&&Number.isFinite(Date.parse(m.at))&&Date.parse(m.at)<=at&&Date.parse(m.at)>=at-24*60*60_000).slice(-40);
 if(!verified.length||verified.at(-1)?.id!==latest.id)return blocked("Histórico não confirmado.");
 const triage=localTriage(latest.text||"");
 if(triage.optOut)return blocked("Possível pedido de interrupção. Revise o consentimento.");
 let intake:ServiceIntake|undefined;
 for(const m of verified)if(m.direction==="in")intake=updateServiceIntake(intake,verified,m.id);
 const summary=[intake?.service,intake?.symptom,intake?.city,intake?.district,intake?.site,intake?.appliance,intake?.capacity].filter(Boolean).join(" • ").slice(0,600);
 const base={used:verified.length,summary:summary||"Não há dados suficientes para uma ficha técnica.",eventId:latest.id};
 const val=norm(latest.text);
 const ready=(reply:string,reason:string,technicalLookup=false):CopilotResult=>({...base,state:"ready",reply,reason,technicalLookup,...(technicalLookup?{technicalFields:codeQuestion(latest.text)}:{})});
 if(triage.urgent||intake?.urgent)return ready("Por segurança, interrompa o uso do aparelho. Desligue-o no disjuntor apenas se isso puder ser feito sem contato com água ou partes elétricas. Não toque no equipamento. Precisamos de uma avaliação técnica.","Possível risco técnico; prioridade humana.");
 if(triage.complaint)return ready(complaintReply,"Reclamação explícita; priorize um responsável.");
 if(latest.mediaKind&&(!val||val.startsWith("mensagem sem texto.")))return ready(latest.mediaKind==="áudio"?"Recebi seu áudio. Pode me resumir por texto o que está acontecendo?":latest.mediaKind==="foto"?"Recebi a foto. Ela mostra a etiqueta do aparelho ou o problema que você observou?":"Recebi o anexo. Pode me indicar o que precisamos conferir nele?","Anexo recebido; conteúdo não analisado.");
 if(/^(?:eu que agradeco|(?:muito )?obrigad[oa]|valeu)[\s.!😊👍]*$/u.test(val))return ready("Por nada! Ficamos à disposição se precisar de algo mais.","Agradecimento, sem iniciar novas perguntas.");
 if(triage.mixed)return ready("Entendi que há mais de um assunto. Qual deles você prefere que a gente verifique primeiro?","Mais de um assunto; revisão humana.");
 if(/\b(?:falar com|atendente|uma pessoa|um humano)\b/.test(val))return ready("Claro. A equipe pode continuar seu atendimento por aqui.","Pedido de atendimento humano.");
 if(triage.sector==="Financeiro")return ready(chat.orderId?"Entendi. Precisamos conferir essa solicitação com o financeiro antes de confirmar qualquer informação.":"Pode informar a referência da OS ou documento que deseja consultar?","Financeiro: verificar identidade e registro autorizado.");
 if(/\b(?:agendar|marcar|horario|quando (?:podem|conseguem) vir|amanha as)\b/.test(val))return ready("Vamos conferir a disponibilidade da equipe antes de confirmar o agendamento. "+(!intake?.city?"Em qual cidade será o atendimento?":!intake?.address?"Qual é o endereço ou unidade?":"Qual período é melhor para você?"),"Agenda deve ser consultada antes de confirmar.");
 if(/\b(?:preco|valor|quanto custa|quanto fica|garantia|prazo)\b/.test(val))return ready("Para informar corretamente, precisamos conferir a tabela e as condições desse serviço. "+(!intake?.service?"Qual serviço você precisa?":!intake?.capacity?"Qual a capacidade do aparelho, se souber?":!intake?.city?"Em qual cidade será o atendimento?":""),"Preço, garantia e prazo exigem confirmação.");
 if(/\b(?:erro|codigo)\s*[a-z]?\d{1,3}\b/.test(val)||/\berro\b/.test(val))return ready(!intake?.appliance?"Qual é a marca e o modelo do aparelho? Se puder, envie uma foto da etiqueta e do código no visor.":"Os códigos podem variar entre modelos. Pode enviar uma foto da etiqueta com o modelo exato e do visor?","Consultar fonte técnica homologada pelo modelo antes de interpretar.",true);
 const question=(pending:string)=>({"serviço ou problema":"Como podemos ajudar hoje?","quando começou":"Desde quando isso está acontecendo?","município":"Em qual cidade será o atendimento?","bairro":"Em qual bairro fica o aparelho?","endereço ou nome da unidade":"Qual é o endereço ou nome da unidade?","sala ou setor":"Em qual sala ou setor está o equipamento?","capacidade em BTUs":"Qual é a capacidade do aparelho em BTUs, se souber?","tubulação de cobre":"O local já possui tubulação de cobre instalada?","marca/modelo ou etiqueta (se disponível)":"Você sabe a marca ou modelo do aparelho? Se preferir, envie uma foto da etiqueta."} as Record<string,string>)[pending];
 const first=intake?.pending.find(x=>question(x));
 if(first&&intake?.lastQuestion&&norm(question(first))===norm(intake.lastQuestion)&&/^(?:sim|nao|nao sei|ok|certo|[.!?]+)$/.test(val))return ready("Entendi. Para não repetir informações, a equipe pode conferir os dados que você já enviou e dar continuidade.","Resposta curta: revisar o contexto antes de perguntar novamente.");
 if(first)return ready((intake?.symptom&&/vaz|ping|gotej/.test(norm(intake.symptom))?"Entendo o incômodo. O vazamento pode ter várias causas e precisa de avaliação. ":"")+question(first),"Próxima informação ainda não identificada na conversa.");
 return ready("Obrigado pelas informações. A equipe pode conferir os dados e avaliar o próximo passo com você.","Ficha com os dados disponíveis; nenhuma OS ou transferência realizada.");
}
