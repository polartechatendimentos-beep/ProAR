import {validAgendaDate} from "./agenda-calendar.ts";
type R=Record<string,unknown>;
const cents=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&Number.isSafeInteger(Math.round(v*100))&&Math.abs(v*100-Math.round(v*100))<1e-6?Math.round(v*100):null;
const rows=(v:unknown):R[]=>Array.isArray(v)?v.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[];
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const canceled=(r:R)=>/cancelad|estornad|inativ/i.test(str(r.status));
/** Full, linked principal and unreversed financial movements are required.
 * A status string or a partial receipt cannot release a commission. */
export function confirmedCommissionPayment(record:R,kind:"order"|"sale",base:number,financial:R[],ledger:R[],today:string){
 const id=str(record.id),amount=cents(base);
 if(!id||amount===null||amount<=0||!validAgendaDate(today))return null;
 const titles=financial.filter(t=>t[kind==="order"?"serviceOrderId":"saleId"]===id&&t.transactionType==="Receber"&&!canceled(t));
 if(!titles.length||new Set(titles.map(t=>t.id)).size!==titles.length)return null;
 let nominal=0,actualReceipts=0,latest="";
 for(const title of titles){
  const titleId=str(title.id),total=cents(title.value),settled=cents(title.settledValue);
  const entries=rows(title.settlementHistory),reversals=rows(title.reversalHistory);
  if(record.customerId&&title.customerId&&record.customerId!==title.customerId)return null;
  if(!titleId||total===null||total<=0||settled!==total||str(title.status)!=="Recebida"||!entries.length||title._settlementOpening!==undefined&&cents(title._settlementOpening)!==0)return null;
  if(!Array.isArray(title.settlementHistory)||entries.length!==title.settlementHistory.length||title.reversalHistory!==undefined&&(!Array.isArray(title.reversalHistory)||reversals.length!==title.reversalHistory.length))return null;
  if(entries.some(e=>!str(e.id))||new Set(entries.map(e=>e.id)).size!==entries.length||reversals.some(r=>!str(r.id)||!entries.some(e=>e.id===r.settlementId))||new Set(reversals.map(r=>r.settlementId)).size!==reversals.length)return null;
  let paid=0;
  for(const entry of entries){
   const value=cents(entry.value),principal=cents(entry.principal??entry.value),interest=cents(entry.interest??0),discount=cents(entry.discount??0),day=str(entry.paymentDate);
   if(value===null||principal===null||principal<=0||interest===null||discount===null||principal+interest-discount!==value||!str(entry.accountId)||!validAgendaDate(day)||day>today)return null;
   const movementId="SET-"+titleId+"-"+entry.id;
   const movement=ledger.filter(m=>m.id===movementId);
   if(movement.length!==1||movement[0].titleId!==titleId||movement[0].settlementId!==entry.id||movement[0].accountId!==entry.accountId||movement[0].kind!=="Baixa"||cents(movement[0].signedValue)!==value)return null;
   const reversal=reversals.find(r=>r.settlementId===entry.id);
   if(!reversal&&ledger.some(m=>m.reversesMovementId===movementId))return null;
   if(reversal){
    const reverse=ledger.filter(m=>m.id==="REV-"+titleId+"-"+reversal.id);
    if(reverse.length!==1||reverse[0].titleId!==titleId||reverse[0].reversesMovementId!==movementId||reverse[0].accountId!==entry.accountId||typeof reverse[0].signedValue!=="number"||cents(-reverse[0].signedValue)!==value)return null;
    continue;
   }
   paid+=principal;actualReceipts+=value;if(day>latest)latest=day;
  }
  if(paid!==total)return null;
  nominal+=total;
 }
 return nominal===amount&&actualReceipts>0&&latest?{paidAt:latest,principalCents:nominal}:null;
}
