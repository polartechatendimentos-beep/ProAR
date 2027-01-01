/** The field report records a commercial value and intended payment method,
 * not a settlement, payment link, invoice, or confirmation of funds. */
type Row=Record<string,unknown>;
export const fieldPaymentMethods=["Pix","Cartão","Dinheiro","Boleto","A prazo","A definir"] as const;
export type FieldBillingInput={mode:"confirmed";amount:number;method:typeof fieldPaymentMethods[number]}|{mode:"review"}|{mode:"not-applicable"};
export type FieldBillingDraft={mode:"review"|"confirmed";amount:string;method:string};
export function fieldBillingAmount(amount:unknown):number|null{
 return typeof amount==="number"&&Number.isFinite(amount)&&amount>0&&amount<=1e7&&Math.abs(amount*100-Math.round(amount*100))<1e-6?amount:null;
}
export function fieldBillingScope(order:Row){return order.noCharge===true?"no-charge":typeof order.certameId==="string"&&order.certameId.trim()?"contract":"direct";}
export function fieldBillingInput(raw:unknown,order:Row):FieldBillingInput {
 const scope=fieldBillingScope(order);
 if(scope!=="direct"){
  if(raw&&typeof raw==="object"&&(raw as Row).mode!=="not-applicable")throw Error("Esta OS segue condição de contrato ou sem cobrança; não informe recebimento direto.");
  return {mode:"not-applicable"};
 }
 if(raw===undefined)return {mode:"review"};
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Conferência financeira inválida.");
 const row=raw as Row;
 if(row.mode==="review"){if(row.amount!==undefined||row.method!==undefined)throw Error("Não informe valores como confirmados em uma revisão pendente.");return {mode:"review"};}
 if(row.mode!=="confirmed"||fieldBillingAmount(row.amount)===null||!fieldPaymentMethods.includes(row.method as typeof fieldPaymentMethods[number]))throw Error("Informe o valor confirmado e a forma prevista de pagamento.");
 return {mode:"confirmed",amount:row.amount as number,method:row.method as typeof fieldPaymentMethods[number]};
}
export function fieldBillingDraftInput(draft:FieldBillingDraft,scope:string):FieldBillingInput{
 if(scope!=="direct")return {mode:"not-applicable"};
 if(draft.mode==="review")return {mode:"review"};
 const raw=draft.amount.trim().replace(",",".");
 if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw))throw Error("Informe um valor positivo, com até duas casas decimais.");
 return fieldBillingInput({mode:"confirmed",amount:Number(raw),method:draft.method},{});
}
