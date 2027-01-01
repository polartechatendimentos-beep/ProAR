import {fieldBillingAmount,fieldBillingScope,fieldBillingInput} from "./field-billing.ts";
import {financeDay} from "./automation-finance-overview.ts";
import {closedThrough,isLockedDate} from "./financial-lock.ts";
type Row=Record<string,unknown>;
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const norm=(v:unknown)=>str(v).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
const rows=(v:unknown):Row[]=>Array.isArray(v)?v.filter(r=>r&&typeof r==="object"&&!Array.isArray(r)):[];
export const managerBillingPermissions=["os.visualizar","os.editar","financeiro.visualizar","financeiro.editar","aprovacoes.aprovar"] as const;
/** Only a missing direct receivable is safe to create here. Existing or
 * ambiguous financial/fiscal links require their own reconciliation. */
export function managerBillingCandidate(orders:Row[],customers:Row[],modules:Record<string,Row[]>,orderId:string){
 const matches=orders.filter(o=>o.id===orderId),order=matches[0];
 const blocked=(reason:string)=>({eligible:false as const,reason});
 if(matches.length!==1||!order||!/^concluida$/.test(norm(order.status)))return blocked("Somente OS concluída e identificada de forma única.");
 const billing=order.fieldBilling as Row|undefined,customerId=str(order.customerId);
 if(fieldBillingScope(order)!=="direct"||order.contractId||order.empenhoId||order.pmocPlanId||order.recurringContractId||billing?.mode==="not-applicable")return blocked("OS de contrato, empenho ou sem cobrança: conferir origem separadamente.");
 if(billing?.mode==="confirmed")return blocked("Valor já confirmado. Confira o título existente pelo financeiro.");
 if(!customerId||customers.filter(c=>c.id===customerId).length!==1)return blocked("Confirme o cadastro vinculado à OS antes de lançar.");
 if(!Array.isArray(modules.Financeiro))return blocked("Financeiro ainda não carregado.");
 const explicit=fieldBillingAmount(order.total),fiscal=fieldBillingAmount(order.nfseValue);
 if(explicit!==null&&fiscal!==null&&explicit!==fiscal)return blocked("Total da OS e valor fiscal divergem.");
 const related=(r:Row)=>r.serviceOrderId===orderId||r.sourceId===orderId||r.orderId===orderId||r.id==="FIN-OS-"+orderId||r.id==="FISC-OS-"+orderId||str(r.originKey).startsWith("R:os:"+orderId+":")||str(r.name).split(/\s+•\s+/).includes(orderId);
 if(rows(modules.Financeiro).some(related))return blocked("Há título vinculado, inclusive legado ou cancelado. Confira o lançamento existente; não crie outro.");
 if(order.nfseNumber||order.nfseVerificationCode||order.nfseIssuedAt||str(order.nfseStatus)&&!["nao emitida","pendente"].includes(norm(order.nfseStatus))||["Central Fiscal","Notas Fiscais","Documentos Fiscais"].some(k=>rows(modules[k]).some(related)))return blocked("Há documento ou preparação fiscal anterior. Confira a origem, sem duplicar.");
 if(rows(modules.Vendas).some(r=>related(r)||order.sourceBudgetId&&r.sourceBudgetId===order.sourceBudgetId))return blocked("Há venda vinculada à OS ou ao orçamento de origem. Confira antes de lançar.");
 if(rows(modules.Empenhos).some(r=>rows(r.empenhoAllocations).some(related)))return blocked("Há alocação de empenho vinculada à OS.");
 // Snapshot only the relevant commercial fields, without copying photos, customer
 // documents or other private details into the command.
 const fingerprint=JSON.stringify([orderId,customerId,order.client??null,order.status,order.total??null,order.nfseValue??null,order.paymentMethod??null,billing?.mode??null,billing?.recordedAt??null,order.checkOutAt??null,order.date??null]);
 return {eligible:true as const,order,customerId,registered:explicit??fiscal,fingerprint};
}
export function validateManagerBilling(orders:Row[],customers:Row[],modules:Record<string,Row[]>,orderId:string,input:Row,today:string){
 const candidate=managerBillingCandidate(orders,customers,modules,orderId);
 if(!candidate.eligible)throw Error(candidate.reason);
 if(input.confirmed!==true||input.expected!==candidate.fingerprint||input.customerId!==candidate.customerId)throw Error("A confirmação ou os dados da OS mudaram. Atualize e confira novamente.");
 const amount=fieldBillingAmount(input.amount);
 if(amount===null)throw Error("Informe o valor efetivamente acordado com o cliente.");
 const fiscal=fieldBillingAmount(candidate.order.nfseValue);
 if(fiscal!==null&&fiscal!==amount)throw Error("Valor informado diverge do valor fiscal anterior.");
 // An orphaned receivable for the very same customer and amount may already
 // represent this service. Do not create a second receivable on a guess.
 if(rows(modules.Financeiro).some(t=>t.transactionType==="Receber"&&!t.serviceOrderId&&!t.saleId&&!t.contractId&&!t.empenhoId&&(t.customerId===candidate.customerId||norm(t.client)===norm(candidate.order.client))&&fieldBillingAmount(t.value)===amount))throw Error("Existe lançamento sem vínculo com mesmo cliente e valor. Confira o financeiro antes de continuar.");
 const reason=str(input.reason);
 if(reason.length<10||reason.length>240)throw Error("Registre a origem da conferência (10 a 240 caracteres).");
 if(!financeDay(today)||!financeDay(input.competenceDate)||!financeDay(input.dueDate)||input.competenceDate>today||input.dueDate<input.competenceDate)throw Error("Informe competência real até hoje e vencimento válido, a partir da competência.");
 if(isLockedDate(input.competenceDate,closedThrough(modules)))throw Error("Competência em período financeiro fechado. Confira com o responsável.");
 const billing=fieldBillingInput({mode:"confirmed",amount,method:input.method},candidate.order);
 if(billing.mode!=="confirmed")throw Error("Condição comercial inválida.");
 return {candidate,billing,reason,competenceDate:input.competenceDate,dueDate:input.dueDate};
}
