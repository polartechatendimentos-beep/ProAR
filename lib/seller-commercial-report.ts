import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
import {orderCostEvidence} from "./order-cost-evidence.ts";
import {ORDER_COST_MODULE} from "./order-cost-entries.ts";
import type {ActionState,ActionRow as Row} from "./chatdesk-actions.ts";
const norm=(v:unknown)=>typeof v==="string"?v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase():"";
const name=(v:unknown)=>typeof v==="string"?v.trim():"";
const id=(v:unknown)=>typeof v==="string"&&/^[#a-z0-9][a-z0-9._-]{0,95}$/i.test(v)?v:"";
const cents=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e10?Math.round(v*100):null;
const index=(rows:Row[],field:string)=>{const m=new Map<string,Row[]>();for(const r of rows){const k=id(r[field]);if(k){const a=m.get(k)||[];a.push(r);m.set(k,a);}}return m;};
const cancelled=(r:Row)=>/^(cancelad|estornad|anulad|excluid)/.test(norm(r.status));
const activeSales=new Set(["pedido confirmado","faturada","faturado","entregue","concluida","concluido"]);
const activeOrders=new Set(["aberta","agendada","cliente confirmado","tecnico a caminho","tecnico no local","em atendimento","em andamento","em execucao","aguardando material","aguardando aprovacao","aguardando retorno","servico concluido","aguardando assinatura","concluida","finalizada","faturada","reagendada"]);
function civil(v:unknown){
 const s=name(v),br=s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:,? \d{2}:\d{2}(?::\d{2})?)?$/);
 if(br){const d=br[3]+"-"+br[2]+"-"+br[1];return validAgendaDate(d)?d:"";}
 if(validAgendaDate(s))return s;
 if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(s)&&validAgendaDate(s.slice(0,10))&&Number.isFinite(Date.parse(s)))return agendaToday(new Date(s));
 return "";
}
type Group={sellerId:string;sellerName:string;quotes:number;idLinks:number;nominalLinks:number;converted:number;ambiguous:number;unpriced:number;quotedCents:number;withSale:number;withOrder:number;billed:number;billedCents:number;pendingFiscal:number;completeCosts:number;costCoveredRevenueCents:number;costCents:number;costResultCents:number};
const group=(sellerId:string,sellerName:string):Group=>({sellerId,sellerName,quotes:0,idLinks:0,nominalLinks:0,converted:0,ambiguous:0,unpriced:0,quotedCents:0,withSale:0,withOrder:0,billed:0,billedCents:0,pendingFiscal:0,completeCosts:0,costCoveredRevenueCents:0,costCents:0,costResultCents:0});
export function sellerCommercialReport(state:ActionState,month:string,today:string){
 if(!/^\d{4}-\d{2}$/.test(month)||!validAgendaDate(month+"-01")||!validAgendaDate(today)||month>today.slice(0,7))throw Error("Mês inválido.");
 const quotes=state.moduleRecords["Orçamentos"]||[],sales=state.moduleRecords.Vendas||[],orders=state.serviceOrders,employees=state.moduleRecords.Funcionários||[],customers=state.customers,ledger=state.moduleRecords["Livro de estoque"]||[],costs=state.moduleRecords[ORDER_COST_MODULE]||[],catalog=[...(state.moduleRecords.Produtos||[]).map(p=>({...p,kind:"Produto"})),...(state.moduleRecords.Serviços||[]).map(p=>({...p,kind:"Serviço"}))];
 const qi=index(quotes,"id"),ci=index(customers,"id"),oi=index(orders,"id"),si=index(sales,"id"),ei=index(employees,"id"),ob=index(orders,"sourceBudgetId"),sb=index(sales,"sourceBudgetId"),li=index(ledger,"id");
 const fiscal=new Map<string,number>();
 for(const o of orders){const number=name(o.nfseNumber);if(number&&["autorizada","emitida"].includes(norm(o.nfseStatus)))fiscal.set(number,(fiscal.get(number)||0)+1);}
 const groups=new Map<string,Group>(),coverage={inPeriod:0,unknownDate:0,excludedLink:0,unassigned:0,conflictingSeller:0};
 for(const q of quotes){
  const date=civil(q.createdAt||q.date);
  if(!date){coverage.unknownDate++;continue;}if(date.slice(0,7)!==month||date>today)continue;
  if(norm(q.status)==="em elaboracao"||norm(q.status)==="rascunho")continue;
  coverage.inPeriod++;
  if(!id(q.id)||qi.get(String(q.id))?.length!==1||!id(q.customerId)||ci.get(String(q.customerId))?.length!==1||!name(q.status)){coverage.excludedLink++;continue;}
  const seller=name(q.seller),explicit=name(q.sellerId);
  if(!seller&&!explicit){coverage.unassigned++;continue;}
  // Existing seller is free text; restrict nominal link to exact unique registered name, and distinguish from explicit IDs.
  const matched=explicit?ei.get(explicit)||[]:employees.filter(e=>name(e.name)===seller||id(e.id)===seller);
  const employee=matched.length===1?matched[0]:null;
  if(!employee||!id(employee.id)||ei.get(String(employee.id))?.length!==1||!name(employee.name)||explicit&&seller&&seller!==employee.name&&seller!==employee.id){coverage.conflictingSeller++;continue;}
  const key=String(employee.id),g=groups.get(key)||group(key,String(employee.name));g.quotes++;if(explicit||seller===key)g.idLinks++;else g.nominalLinks++;
  const amount=cents(q.value);if(amount===null)g.unpriced++;else g.quotedCents+=amount;
  const rawOrders=ob.get(String(q.id))||[],rawSales=sb.get(String(q.id))||[];
  const linkedOrders=rawOrders.filter(r=>!cancelled(r)&&r.customerId===q.customerId&&oi.get(String(r.id))?.length===1&&activeOrders.has(norm(r.status)));
  const linkedSales=rawSales.filter(r=>!cancelled(r)&&r.customerId===q.customerId&&si.get(String(r.id))?.length===1&&activeSales.has(norm(r.status)));
  if(rawOrders.some(r=>r.customerId!==q.customerId||!cancelled(r)&&!linkedOrders.includes(r))||rawSales.some(r=>r.customerId!==q.customerId||!cancelled(r)&&!linkedSales.includes(r))||linkedOrders.length+linkedSales.length>1||linkedSales.some(r=>name(r.seller)&&name(r.seller)!==seller&&name(r.seller)!==key)||cancelled(q)&&linkedOrders.length+linkedSales.length>0){g.ambiguous++;groups.set(key,g);continue;}
  if(linkedOrders.length||linkedSales.length)g.converted++;
  if(linkedSales.length)g.withSale++;
  if(linkedOrders.length){
   g.withOrder++;
   const o=linkedOrders[0],number=name(o.nfseNumber),issued=civil(o.nfseIssuedAt),fiscalAmount=cents(o.nfseValue);
   if(!["autorizada","emitida"].includes(norm(o.nfseStatus))||!number||fiscal.get(number)!==1||!issued||issued<date||issued>today||fiscalAmount===null){g.pendingFiscal++;}
   else{
    g.billed++;g.billedCents+=fiscalAmount;
    const evidence=orderCostEvidence(o,catalog,ledger,costs);
    // Only complete, nonconflicting recorded OS costs. Fiscal value is independent of OS total.
    const repeatedLedger=ledger.some(l=>l.serviceOrderId===o.id&&(!id(l.id)||li.get(String(l.id))?.length!==1));
    const cost=cents(evidence.identified);
    if(evidence.complete&&!repeatedLedger&&cost!==null&&o.noCharge!==true&&["concluida","finalizada","faturada"].includes(norm(o.status))){g.completeCosts++;g.costCoveredRevenueCents+=fiscalAmount;g.costCents+=cost;g.costResultCents+=fiscalAmount-cost;}
   }
  }
  groups.set(key,g);
 }
 return {month,today,coverage,groups:[...groups.values()].map(g=>({...g,conversionRate:g.quotes?g.converted/g.quotes:null,margin:g.costCoveredRevenueCents>0?g.costResultCents/g.costCoveredRevenueCents:null})).sort((a,b)=>b.quotes-a.quotes||a.sellerName.localeCompare(b.sellerName,"pt-BR"))};
}
