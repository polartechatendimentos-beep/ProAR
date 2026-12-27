import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
import type {AssistantOrder,AttendanceSystemContext} from "./proar-attendance-system-context.ts";
const exact=(v:unknown)=>typeof v==="string"?v.normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase():"";
const catalog:Record<string,{label:string;detail:string;waiting?:boolean;closed?:boolean}>={
 "aberta":{label:"Aberta",detail:"A solicitação consta aberta; a equipe ainda precisa conferir a programação."},
 "agendada":{label:"Agendada",detail:"O atendimento consta programado."},
 "cliente confirmado":{label:"Cliente confirmado",detail:"A confirmação consta registrada."},
 "reagendada":{label:"Reagendada",detail:"A programação consta alterada."},
 "tecnico a caminho":{label:"Técnico a caminho",detail:"O último status registrado é técnico a caminho. Não há previsão de chegada confirmada."},
 "tecnico no local":{label:"Técnico no local",detail:"O último status registrado indica técnico no local."},
 "em atendimento":{label:"Em atendimento",detail:"O atendimento consta em execução."},
 "aguardando material":{label:"Aguardando material",detail:"O atendimento aguarda material. A peça, prazo e eventual custo precisam de confirmação.",waiting:true},
 "aguardando peca":{label:"Aguardando peça",detail:"O atendimento aguarda peça. A disponibilidade e o prazo precisam de confirmação.",waiting:true},
 "aguardando aprovacao":{label:"Aguardando aprovação",detail:"O atendimento aguarda aprovação.",waiting:true},
 "aguardando retorno":{label:"Aguardando retorno",detail:"O atendimento aguarda retorno; a equipe pode conferir o próximo passo.",waiting:true},
 "aguardando assinatura":{label:"Aguardando assinatura",detail:"A assinatura consta pendente.",waiting:true},
 "servico concluido":{label:"Serviço concluído",detail:"A execução do serviço consta concluída; o encerramento administrativo pode ainda estar pendente.",closed:true},
 "concluida":{label:"Concluída",detail:"A ordem de serviço consta concluída. Isso não confirma pagamento nem garantia.",closed:true},
 "cancelada":{label:"Cancelada",detail:"A ordem de serviço consta cancelada. Podemos conferir uma nova solicitação.",closed:true}
};
export function executionStatus(order:AssistantOrder,now=new Date()){
 const definition=catalog[exact(order.status)];
 if(!definition||!Number.isFinite(now.getTime()))return null;
 const late=!definition.closed&&!definition.waiting&&order.late===true&&validAgendaDate(order.date)&&order.date<agendaToday(now);
 return {...definition,late,detail:definition.detail+(late?" A data programada já passou; motivo e novo horário ainda precisam ser confirmados.":"")};
}
/** Staff-reviewed external draft, limited to exact registered status and
 * proven overdue date. Never echo free-text status, technical notes, GPS,
 * costs, names or invented causes. Query expires after five minutes. */
export function executionDraft(context:AttendanceSystemContext,id:string,identityConfirmed:boolean,now=Date.now()){
 const checked=Date.parse(context.checkedAt);
 if(!identityConfirmed||context.status!=="found"||!Number.isFinite(checked)||now<checked||now-checked>300000)return null;
 const matches=context.orders.filter(r=>r.id===id);
 if(matches.length!==1||!/^[#a-zA-Z0-9][a-zA-Z0-9-]{0,95}$/.test(id))return null;
 const status=executionStatus(matches[0],new Date(now));
 return status?"Sobre a OS "+id+": "+status.detail:null;
}
