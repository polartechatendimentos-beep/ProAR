type Row=Record<string,unknown>;
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const norm=(v:unknown)=>str(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const amount=(v:unknown):number|null=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e9?Math.round(v*100):null;
const positive=(v:unknown)=>{const n=amount(v);return n!==null&&n>0?n:null;};
const list=(v:unknown):Row[]=>Array.isArray(v)?v.filter((r):r is Row=>Boolean(r&&typeof r==="object"&&!Array.isArray(r))):[];
const cancelled=(r:Row)=>/^(cancelad[ao]|estornad[ao]|anulad[ao])$/.test(norm(r.status));
const confirmed=(v:unknown)=>/^(autorizad[ao]|emitid[ao])$/.test(norm(v));
const terminalOrder=(r:Row)=>/^(?:os )?(?:concluid[ao]|finalizad[ao]|encerrad[ao]|faturad[ao])$/.test(norm(r.status));
const fiscalInProgress=(v:unknown)=>/^(validando|transmitindo|processando|contingencia)$/.test(norm(v));
const fiscalReview=(v:unknown)=>/^(cancelad[ao]|rejeitad[ao]|erro|estornad[ao])$/.test(norm(v));
const idCounts=(rows:Row[])=>{const m=new Map<string,number>();for(const r of rows)if(str(r.id))m.set(str(r.id),(m.get(str(r.id))||0)+1);return m;};
const byOrder=(rows:Row[])=>{const m=new Map<string,Row[]>();for(const r of rows){const id=str(r.serviceOrderId);if(id)m.set(id,[...(m.get(id)||[]),r]);}return m;};
const identifier=(r:Row)=>str(r.nfseNumber)||str(r.invoiceNumber)||str(r.nfseVerificationCode)||str(r.verificationCode)||str(r.accessKey);
export type BillingState="review"|"finance"|"fiscal"|"processing"|"contract"|"no-charge"|"linked";
export const billingLabels:Record<BillingState,string>={review:"Conferência necessária",finance:"Revisar Financeiro",fiscal:"Revisar fiscal",processing:"Aguardar processamento",contract:"Contrato / empenho", "no-charge":"Sem cobrança","linked":"Vínculos registrados"};
function exactInstallments(rows:Row[]){
 if(rows.length<=1)return true;
 const count=rows[0].installmentCount;
 return typeof count==="number"&&Number.isInteger(count)&&count===rows.length&&rows.every(r=>r.installmentCount===count&&typeof r.installmentNumber==="number"&&Number.isInteger(r.installmentNumber)&&r.installmentNumber>=1&&r.installmentNumber<=count)&&new Set(rows.map(r=>r.installmentNumber)).size===count;
}
/** Reconciliation only. Neither a linked fiscal record nor a paid label confirms cash or externally validates the note. */
export function orderBillingReconciliation(orders:Row[],modules:Record<string,Row[]>){
 const finance=modules.Financeiro||[],fiscal=[...(modules["Documentos Fiscais"]||[]),...(modules["Notas Fiscais"]||[])],queue=modules["Central Fiscal"]||[],commitments=modules.Empenhos||[];
 const finBy=byOrder(finance),docBy=byOrder(fiscal),queueBy=byOrder(queue),orderIds=idCounts(orders),finIds=idCounts(finance),empIds=idCounts(commitments),rows=[];
 const allocations=new Map<string,{commitment:Row;line:Row}[]>();
 for(const c of commitments){if(cancelled(c))continue;for(const a of list(c.empenhoAllocations)){const id=str(a.serviceOrderId);if(id)allocations.set(id,[...(allocations.get(id)||[]),{commitment:c,line:a}]);}}
 let invalidOrders=0;
 for(const order of orders){
  if(!terminalOrder(order))continue;const id=str(order.id);
  if(!id||orderIds.get(id)!==1){invalidOrders++;continue;}
  const titles=(finBy.get(id)||[]).filter(r=>!cancelled(r)&&norm(r.transactionType)!=="pagar");
  const docs=docBy.get(id)||[],pendingFiscal=(queueBy.get(id)||[]).filter(r=>!cancelled(r));
  const receivables=titles.filter(r=>norm(r.transactionType)==="receber");
  const finValid=receivables.length===titles.length&&receivables.every(r=>str(r.id)&&finIds.get(str(r.id))===1&&amount(r.value)!==null);
  const finValue=finValid?receivables.reduce((sum,r)=>sum+(amount(r.value)??0),0):null;
  const candidates=[{status:order.nfseStatus,id:identifier(order)},...docs.map(r=>({status:r.status,id:identifier(r)}))];
  const authorized=candidates.filter(r=>confirmed(r.status));
  const documentIds=[...new Set(authorized.map(r=>r.id).filter(Boolean))];
  const documented=authorized.length>0&&authorized.every(r=>r.id)&&documentIds.length===1;
  const processing=candidates.some(r=>fiscalInProgress(r.status));
  const previousFiscal=candidates.some(r=>fiscalReview(r.status)||Boolean(r.id&&!confirmed(r.status)&&!fiscalInProgress(r.status)))||/^faturad[ao]$/.test(norm(order.status))&&!documented;
  const fiscalConflict=authorized.length>0&&(!documented||previousFiscal||processing);
  const explicit=positive(order.total),nfse=positive(order.nfseValue);
  const fieldReview=Boolean(order.fieldBilling&&typeof order.fieldBilling==="object"&&(order.fieldBilling as Row).mode==="review");
  const expected=fieldReview?null:explicit??nfse;
  const priceConflict=explicit!==null&&nfse!==null&&explicit!==nfse;
  const valueMissing=expected===null||priceConflict;
  const reasons:string[]=[];
  let state:BillingState="linked",empValue:number|null=null;
  const certame=str(order.certameId);
  if(order.noCharge===true){
   if(!str(order.noChargeReason))reasons.push("Motivo da OS sem cobrança não registrado.");
   if(titles.length||authorized.length||pendingFiscal.length||processing||previousFiscal)reasons.push("Há vínculo financeiro/fiscal anterior. Conferir; não cancelar, estornar ou emitir automaticamente.");
   state=reasons.length?"review":"no-charge";
  }else if(certame){
   const matches=allocations.get(id)||[];
   const unique=idCounts(matches.map(x=>x.line));
   const valid=matches.every(({commitment,line})=>str(commitment.id)&&empIds.get(str(commitment.id))===1&&str(commitment.certameId)===certame&&str(line.empenhoId)===str(commitment.id)&&str(line.id)&&unique.get(str(line.id))===1&&positive(line.amount)!==null);
   empValue=valid?matches.reduce((sum,x)=>sum+(positive(x.line.amount)??0),0):null;
   if(!valid)reasons.push("Alocação de empenho inconsistente.");
   if(titles.length||documented)reasons.push("Existe título ou documento fiscal direto; confira eventual relação com o empenho antes de faturar.");
   state=reasons.length?"review":"contract";
   if(!reasons.length)reasons.push(matches.length?"Conferir execução e etapa do empenho no módulo Licitações.":"Conferir saldo e vínculo do empenho no módulo Licitações.");
  }else{
   if(valueMissing)reasons.push(fieldReview?"Equipe de campo encaminhou o valor para conferência financeira.":priceConflict?"Total da OS diverge do valor fiscal registrado.":"Valor aprovado não informado na OS.");
   if(!finValid)reasons.push("Título financeiro inválido, duplicado ou com tipo divergente.");
   if(finValid&&!exactInstallments(receivables))reasons.push("Mais de um título direto sem parcelas identificadas; confira a origem.");
   if(finValue!==null&&receivables.length&&expected!==null&&finValue!==expected)reasons.push("Valor dos títulos difere do valor informado na OS.");
   if(receivables.some(r=>norm(r.valueSyncSource).includes("catalogo")))reasons.push("Valor do título veio do catálogo; confirme o preço aprovado.");
   if(fiscalConflict||previousFiscal)reasons.push("Documento fiscal anterior ou conflitante; confira antes de emitir novamente.");
   if(reasons.length)state="review";
   else if(processing){state="processing";reasons.push("Há processamento em andamento; não repetir emissão.");}
   else if(!receivables.length){state="finance";reasons.push(documented?"Documento registrado sem título a receber vinculado.":"Título a receber direto não localizado. Confira antes de lançar.");}
   else if(!documented){state="fiscal";reasons.push("Título vinculado; conferir documento fiscal antes de faturar.");}
  }
  rows.push({id,client:str(order.client)||"Cliente não informado",date:str(order.date).slice(0,10),service:str(order.service),state,reasons,value:priceConflict?null:expected,finValue,financeIds:receivables.map(r=>str(r.id)).filter(Boolean),fiscalNumber:documented?documentIds[0]:"",empValue,queueCount:pendingFiscal.length});
 }
 const priority:Record<BillingState,number>={review:0,finance:1,fiscal:2,processing:3,contract:4,"no-charge":5,linked:6};
 return {rows:rows.sort((a,b)=>priority[a.state]-priority[b.state]||(a.date||"9999").localeCompare(b.date||"9999")||a.id.localeCompare(b.id)),invalidOrders};
}
