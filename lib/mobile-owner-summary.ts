import {budgetVersion} from "./budget-link.ts";
import {financeCents,financeDay} from "./automation-finance-overview.ts";
import {isOpenMobileOrder,canSeeAllMobileOrders,type MobileFieldSession} from "./mobile-field.ts";
type Row=Record<string,unknown>;
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const rows=(v:unknown):Row[]=>Array.isArray(v)?v.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[];
const norm=(v:unknown)=>str(v).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
const canceled=(r:Row)=>/cancelad|estornad|anulad|inativ/.test(norm(r.status));
const idCounts=(rs:Row[])=>{const map=new Map<string,number>();for(const r of rs){const id=str(r.id);if(id)map.set(id,(map.get(id)||0)+1);}return map;};
const localDay=(v:unknown)=>financeDay(v)?v:typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"}):"";
const validRows=(v:unknown):v is Row[]=>Array.isArray(v)&&rows(v).length===v.length;
const positive=(v:unknown)=>{const c=financeCents(v);return c!==null&&c>0?c:null;};
const origin=(r:Row)=>r.serviceOrderId?"os:"+r.serviceOrderId:r.saleId?(r.sourceType==="PDV à vista"?"cash:":"sale:")+r.saleId:r.empenhoId?"empenho:"+r.empenhoId:r.contractId?"contract:"+r.contractId:r.sourceId?"source:"+r.sourceType+":"+r.sourceId:"manual:"+str(r.id);
export function ownerSummaryAllowed(session:MobileFieldSession,financePermission:boolean){return financePermission&&canSeeAllMobileOrders(session);}
export function paymentProof(t:Row,ledger:Map<string,Row[]>,today:string){
 const ss=rows(t.settlementHistory),rr=rows(t.reversalHistory),total=positive(t.value),id=str(t.id);
 if(total===null||t._settlementOpening!==undefined&&financeCents(t._settlementOpening)!==0||t.settlementHistory!==undefined&&!validRows(t.settlementHistory)||t.reversalHistory!==undefined&&!validRows(t.reversalHistory))return null;
 const sc=idCounts(ss),rc=idCounts(rr);if(ss.some(s=>sc.get(str(s.id))!==1)||rr.some(r=>rc.get(str(r.id))!==1||!ss.some(s=>s.id===r.settlementId))||new Set(rr.map(r=>r.settlementId)).size!==rr.length)return null;
 let principal=0,net=0,events=0;
 const expectedMovements=new Set<string>();
 for(const s of ss){
  const v=financeCents(s.value),p=positive(s.principal??s.value),interest=financeCents(s.interest??0),discount=financeCents(s.discount??0),day=localDay(s.paymentDate),mid="SET-"+id+"-"+s.id,m=ledger.get(mid)||[];
  if(v===null||p===null||interest===null||discount===null||v!==p+interest-discount||!day||day>today||!str(s.accountId)||m.length!==1||m[0].kind!=="Baixa"||m[0].titleId!==id||m[0].settlementId!==s.id||m[0].accountId!==s.accountId||financeCents(m[0].signedValue)!==v||localDay(m[0].paymentDate)!==day)return null;
  expectedMovements.add(mid);
  if(day.slice(0,7)===today.slice(0,7)){net+=v;events++;}
  const reversal=rr.find(r=>r.settlementId===s.id);
  const reverseMovements=ledger.get("reverse:"+mid)||[];
  if(reversal){const rm=ledger.get("REV-"+id+"-"+reversal.id)||[],rd=localDay(reversal.createdAt);if(rm.length!==1||reverseMovements.length!==1||rm[0]!==reverseMovements[0]||rm[0].kind!=="Estorno"||rm[0].titleId!==id||rm[0].accountId!==s.accountId||typeof rm[0].signedValue!=="number"||financeCents(-rm[0].signedValue)!==v||!rd||rd<day||rd>today||localDay(rm[0].createdAt)!==rd)return null;
   expectedMovements.add("REV-"+id+"-"+reversal.id);
   if(rd.slice(0,7)===today.slice(0,7)){net-=v;events++;}
  }else{if(reverseMovements.length)return null;principal+=p;}
 }
 if((ledger.get("title:"+id)||[]).some(m=>!expectedMovements.has(str(m.id))))return null;
 const settled=financeCents(t.settledValue??0);
 if(settled!==principal||principal>total)return null;
 const status=norm(t.status);
 if(canceled(t)?principal!==0:principal===total?status!=="recebida":principal>0?status!=="recebida parcialmente":!["em aberto","vencida"].includes(status))return null;
 return {principal,net,events};
}
export function ownerLedgerIndex(value:unknown){
 const ledger=new Map<string,Row[]>();
 for(const m of rows(value)){for(const k of [str(m.id),m.reversesMovementId?"reverse:"+m.reversesMovementId:"",m.titleId?"title:"+m.titleId:""].filter(Boolean))ledger.set(k,[...(ledger.get(k)||[]),m]);}
 return ledger;
}
/** Aggregate, read-only and tenant scoped. Receipts are not inferred from a paid status.
 * Missing or inconsistent evidence remains visible as a review count. */
export function mobileOwnerSummary(orders:Row[],modules:Record<string,unknown>,today:string,commercial:boolean){
 if(!financeDay(today))throw Error("Data de referência inválida.");
 const month=today.slice(0,7),orderCounts=idCounts(orders),byOrder=new Map(orders.map(o=>[o.id,o]));
 const os={today:0,overdue:0,completedToday:0,completedUndated:0,unassigned:0};
 for(const o of orders){if(orderCounts.get(str(o.id))!==1||canceled(o))continue;
  if(isOpenMobileOrder(o.status)){const d=localDay(o.date);if(d===today)os.today++;if(d&&d<today)os.overdue++;if(!str(o.employeeId||o.techId)&&!str(o.tech).replace(/^(a definir|sem técnico|não definido)$/i,""))os.unassigned++;}
  else{const d=localDay(o.checkOutAt);if(d===today)os.completedToday++;else if(!d)os.completedUndated++;}
 }
 const financeAvailable=validRows(modules.Financeiro),ledgerAvailable=validRows(modules["Razão financeiro"]);
 const titles=rows(modules.Financeiro).filter(t=>t.transactionType==="Receber"),ids=idCounts(rows(modules.Financeiro)),ledger=ownerLedgerIndex(modules["Razão financeiro"]),groups=new Map<string,Row[]>();
 for(const t of titles.filter(t=>!canceled(t))){const k=origin(t);groups.set(k,[...(groups.get(k)||[]),t]);}
 let revenue=0,revenueCount=0,received=0,receiptEvents=0,receivable=0,receivableCount=0,review=0,receiptReview=0;
 for(const t of titles){
  const amount=positive(t.value),key=str(t.id),duplicate=ids.get(key)!==1;
  const group=groups.get(origin(t))||[],parts=group.map(x=>x.installmentNumber??1),sameOrigin=group.length<=1||group.every(x=>Number.isInteger(x.installmentNumber)&&x.installmentCount===group.length)&&new Set(parts).size===group.length&&parts.every(x=>Number(x)>=1&&Number(x)<=group.length);
  const proof=ledgerAvailable&&!duplicate&&sameOrigin?paymentProof(t,ledger,today):null;
  if(proof){received+=proof.net;receiptEvents+=proof.events;}
  else if(rows(t.settlementHistory).length||rows(t.reversalHistory).length||Number(t.settledValue)>0||/recebida/.test(norm(t.status)))receiptReview++;
  if(canceled(t))continue;
  const order=byOrder.get(t.serviceOrderId),expected=order?positive(order.total)??positive(order.nfseValue):null;
  const orderSum=group.reduce((a,x)=>a+(positive(x.value)??0),0);
  const orderOk=!t.serviceOrderId||Boolean(order&&orderCounts.get(str(order.id))===1&&!canceled(order)&&!isOpenMobileOrder(order.status)&&!order.noCharge&&!order.certameId&&!order.contractId&&((order.fieldBilling as Row|undefined)?.mode!=="review")&&expected!==null&&expected===orderSum&&(!positive(order.total)||!positive(order.nfseValue)||positive(order.total)===positive(order.nfseValue))&&(!t.customerId||!order.customerId||t.customerId===order.customerId)&&group.every(x=>!norm(x.valueSyncSource).includes("catalogo")));
  const originOk=Boolean(t.serviceOrderId||t.saleId||t.contractId||t.empenhoId||t.sourceId||str(t.originKey).startsWith("manual:"));
  if(amount===null||duplicate||!sameOrigin||!orderOk||!originOk||norm(t.valueSyncSource).includes("catalogo")||!["em aberto","vencida","recebida parcialmente","recebida"].includes(norm(t.status))){review++;continue;}
  const competence=localDay(t.competenceDate??t.date);
  if(competence&&competence<=today&&competence.slice(0,7)===month){revenue+=amount;revenueCount++;}else if(!competence)review++;
  if(proof){const open=amount-proof.principal;if(open>0){receivable+=open;receivableCount++;}}
  else if(norm(t.status)==="em aberto"||norm(t.status)==="vencida"){if(financeCents(t.settledValue??0)===0&&!rows(t.settlementHistory).length&&!rows(t.reversalHistory).length&&!t._settlementOpening){receivable+=amount;receivableCount++;}else review++;}
  else review++;
 }
 const quoteAvailable=commercial&&validRows(modules["Orçamentos"]),quotes=rows(modules["Orçamentos"]),qc=idCounts(quotes);
 let won=0,lost=0,quoteReview=0;
 if(quoteAvailable)for(const q of quotes){const status=norm(q.status),a=q.clientApproval as Row|undefined;if(!/aprovad|convertid|perdid|recusad|rejeitad/.test(status))continue;
  const win=/aprovad|convertid/.test(status),d=localDay(win&&a?.decision==="Aprovado"?a.at:!win&&a?.decision==="Recusado"?a.at:undefined);
  if(qc.get(str(q.id))!==1||!a||a.version!==budgetVersion(q)||!d||d>today){quoteReview++;continue;}if(d.slice(0,7)===month){if(win)won++;else lost++;}
 }
 return {today,os,finance:{available:financeAvailable,ledgerAvailable,revenueCents:financeAvailable&&revenueCount?revenue:null,revenueCount,receivedCents:financeAvailable&&ledgerAvailable&&receiptEvents?received:null,receiptEvents,receivableCents:financeAvailable&&receivableCount?receivable:null,receivableCount,review,receiptReview},quotes:{available:quoteAvailable,won,lost,review:quoteReview}};
}
export type MobileOwnerSummary=ReturnType<typeof mobileOwnerSummary>;
