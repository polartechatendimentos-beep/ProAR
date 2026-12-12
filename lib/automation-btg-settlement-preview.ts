import {applyOperationalCommand,OperationError,type ErpState,type ErpRecord,type Actor} from "./operational-ledger.ts";
import {validPdvDate} from "./pdv-receivables.ts";
export type SandboxReceipt={id:string;titleId:string;amountCents:number;status:string;endToEnd:string;bankCompany:string;environment:"sandbox"};
const rows=(state:ErpState,module:string):ErpRecord[]=>Array.isArray(state.moduleRecords?.[module])?state.moduleRecords![module]:[];
const cents=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)&&Math.abs(value*100-Math.round(value*100))<0.001?Math.round(value*100):NaN;
export function previewBtgSandboxSettlement(state:ErpState,company:string,receipt:SandboxReceipt,accountId:string,actor:Actor,now=new Date().toISOString()){
 if(!actor.can("financeiro.baixar")||!actor.can("financeiro.conciliar")||!actor.can("financeiro.visualizar"))throw new OperationError("Perfil sem permissão para simular baixa e conciliação.",403);
 if(state._companyId!==company||receipt.environment!=="sandbox"||receipt.bankCompany!=="30306294000145"||receipt.status!=="paid"||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(receipt.id)||!/^[A-Za-z0-9_-]{8,100}$/.test(receipt.endToEnd)||!Number.isSafeInteger(receipt.amountCents)||receipt.amountCents<1||receipt.amountCents>100000000)throw new OperationError("Confirmação simulada indisponível.",409);
 const titles=rows(state,"Financeiro").filter(t=>t.id===receipt.titleId),accounts=rows(state,"Contas financeiras").filter(a=>a.id===accountId&&a.status==="Ativo"&&a.type==="Banco");
 const title=titles[0];
 const nominal=cents(title?.value),settled=cents(title?.settledValue??0);
 if(titles.length!==1||!title||title.transactionType!=="Receber"||!["Em aberto","Recebida parcialmente","Vencida"].includes(title.status)||!Number.isSafeInteger(nominal)||!Number.isSafeInteger(settled)||nominal<=0||settled<0||settled>=nominal||nominal-settled!==receipt.amountCents)throw new OperationError("O título ou saldo atual diverge da cobrança simulada.",409);
 if(accounts.length!==1||rows(state,"Contas financeiras").filter(a=>a.id===accountId).length!==1)throw new OperationError("Selecione uma conta bancária ativa e única.",409);
 const date=now.slice(0,10);
 if(!validPdvDate(date))throw new OperationError("Data de simulação inválida.");
 // The generated commands and resulting snapshot never leave this function.
 // No persistence, network access, or real operation endpoint is used.
 const key="SIM-BTG-"+receipt.id,settleKey=key+"-BAIXA",reconcileKey=key+"-CONC";
 const reference="SIMULACAO-BTG-"+receipt.endToEnd;
 const movementId="SET-"+title.id+"-OP-"+settleKey;
 if(state._operations?.[settleKey]||state._operations?.[reconcileKey]||rows(state,"Razão financeiro").some(m=>m.id===movementId)||rows(state,"Conciliações").some(r=>String(r.reference??"").trim().toLowerCase()===receipt.endToEnd.toLowerCase()||String(r.reference??"").trim().toLowerCase()===reference.toLowerCase()))throw new OperationError("Referência ou operação já identificada no financeiro. Revise antes de prosseguir.",409);
 const copy=structuredClone(state);
 const paid=applyOperationalCommand(copy,{action:"settle",recordId:title.id,expectedRecord:structuredClone(title),idempotencyKey:settleKey,data:{principal:receipt.amountCents/100,interest:0,discount:0,accountId,method:"Pix",paymentDate:date}},actor,now);
 const movement=rows(paid.state,"Razão financeiro").find(m=>m.id===movementId);
 const after=rows(paid.state,"Financeiro").find(t=>t.id===title.id);
 if(!movement||movement.kind!=="Baixa"||movement.accountId!==accountId||cents(movement.signedValue)!==receipt.amountCents||!after||after.status!=="Recebida"||cents(after.settledValue)!==cents(after.value))throw new OperationError("Resultado da simulação financeira divergente.",409);
 const reconciled=applyOperationalCommand(paid.state,{action:"reconcile",idempotencyKey:reconcileKey,data:{movementId,accountId,reference,date,bankEvidence:{date,amount:receipt.amountCents/100}}},actor,now);
 const matches=rows(reconciled.state,"Conciliações").filter(r=>r.movementId===movementId&&r.accountId===accountId&&r.reference===reference);
 if(matches.length!==1)throw new OperationError("Conciliação simulada não confirmada.",409);
 return {simulation:true as const,persisted:false as const,titleId:title.id,amountCents:receipt.amountCents,balanceBeforeCents:receipt.amountCents,balanceAfterCents:0,simulatedStatus:"Recebida",reconciliationValidated:true,accountName:String(accounts[0].name||"Conta selecionada"),simulatedAt:now};
}


export const BTG_BATCH_LIMIT=5;
/** Each item is checked independently against the same snapshot, not applied as a batch. */
export function previewBtgSettlementBatch(state:ErpState,company:string,receipts:readonly SandboxReceipt[],accountId:string,actor:Actor,now=new Date().toISOString()){
 if(!actor.can("financeiro.baixar")||!actor.can("financeiro.conciliar")||!actor.can("financeiro.visualizar"))throw new OperationError("Perfil sem permissão para simular baixa e conciliação.",403);
 if(state._companyId!==company||receipts.length<1||receipts.length>BTG_BATCH_LIMIT)throw new OperationError("Seleção de simulação inválida.",409);
 const duplicate=(keys:string[])=>new Set(keys).size!==keys.length;
 if(duplicate(receipts.map(r=>r.id.toLowerCase()))||duplicate(receipts.map(r=>r.titleId))||duplicate(receipts.map(r=>r.endToEnd.trim().toLowerCase())))throw new OperationError("Cobrança, título ou referência repetida no lote.",409);
 const results=receipts.map(r=>{
  try{return {id:r.id,titleId:r.titleId,status:"validated" as const,preview:previewBtgSandboxSettlement(state,company,r,accountId,actor,now)};}
  catch(e){if(e instanceof OperationError&&e.status!==403)return {id:r.id,titleId:r.titleId,status:"review" as const,reason:e.message};throw e;}
 });
 return {simulation:true as const,persisted:false as const,independent:true as const,validated:results.filter(r=>r.status==="validated").length,review:results.filter(r=>r.status==="review").length,results,simulatedAt:now};
}
