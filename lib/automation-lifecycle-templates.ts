import type {Definition} from "./automation-production";
import type {Step} from "./automation-advanced";
const task=(title:string,detail:string,responsible:string,delayMinutes=0,slaMinutes=1440):Step=>({kind:"task",title,detail,responsible,delayMinutes,slaMinutes});
const approval=(title:string,detail:string,responsible:string):Step=>({...task(title,detail,responsible),kind:"approval"});
function model(name:string,trigger:Definition["trigger"],status:string,steps:Step[]):Definition{
 const first=steps[0];
 return {name,trigger,enabled:false,condition:{field:"always",equals:""},action:{kind:first.kind,title:first.title,detail:first.detail},advanced:{join:"all",rules:status?[{field:"status",operator:"eq",equals:status}]:[],onTrue:steps,onFalse:[]}};
}
export const customerLifecycleTemplates:Definition[]=[
 model("Pós-venda: OS concluída","os.status_alterado","Concluído",[
  task("Conferir conclusão da OS","Revisar checklist, fotos e garantia; verificar se a OS permanece concluída.","Técnico"),
  task("Preparar pesquisa de satisfação","Conferir vínculo do cliente e autorização de contato. Preparar pesquisa para revisão humana; não enviar automaticamente.","Comercial",1440)
 ]),
 model("Orçamento: retorno comercial","orcamento.status_alterado","Enviado",[
  task("Revisar orçamento enviado","Conferir validade, situação atual e retorno do cliente. Se houver resposta ou tarefa no CRM, não duplicar contato.","Comercial",2880)
 ]),
 model("Financeiro: revisão de lançamento","financeiro.criado","",[
  approval("Conferir lançamento financeiro","Conferir vencimento, titularidade, situação, valor e baixa antes de qualquer cobrança.","Financeiro"),
  task("Preparar comunicação financeira","Reconsultar a situação do título. Se quitado, cancelado ou contestado, encerrar sem cobrança; caso contrário, preparar comunicação pelo canal autorizado.","Financeiro")
 ]),
 model("Financeiro: mudança para vencido","financeiro.status_alterado","Vencido",[
  approval("Revisar título vencido","Revalidar saldo, baixa, acordo, contestação e titularidade na base atual; não emitir cobrança automaticamente.","Financeiro"),
  task("Preparar retorno financeiro","Somente após aprovação e nova consulta, preparar comunicação individual pelo canal autorizado.","Financeiro")
 ]),
 model("Pós-venda: orçamento aprovado","orcamento.status_alterado","Aprovado",[
  task("Conferir conversão comercial","Confirmar pedido vinculado, valores e condições; não duplicar OS ou reserva.","Comercial"),
  task("Conferir início do atendimento","Verificar planejamento e alinhamento com o cliente.","Comercial",1440)
 ]),
 model("PMOC: acompanhamento do contrato","pmoc.criado","",[
  task("Conferir plano e prazo de manutenção","Verificar periodicidade, próxima visita, responsáveis e situação contratual.","PMOC"),
  task("Revisar continuidade do contrato","Reconsultar o contrato e o cronograma. Preparar proposta de renovação somente se aplicável.","PMOC",43200)
 ]),
];
