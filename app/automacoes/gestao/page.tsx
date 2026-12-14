"use client";
import {ProarModuleTitle} from "@/components/ProarModuleTitle";
import {ReceiptText} from "lucide-react";
import BtgPixSandbox from "./BtgPixSandbox";
import RecurringBillingPreview from "./RecurringBillingPreview";
import FinancialOverview from "./FinancialOverview";
import CreditReview from "./CreditReview";
import CompetenceResult from "./CompetenceResult";
import LinkedOperationalResult from "./LinkedOperationalResult";
import MaterialCostPreview from "./MaterialCostPreview";
import MobileStockInventory from "./MobileStockInventory";
import FieldCostScenario from "./FieldCostScenario";
import TechnicianProductivity from "./TechnicianProductivity";
import OverheadAllocation from "./OverheadAllocation";
import OrderMarginScenario from "./OrderMarginScenario";
import PortfolioMargin from "./PortfolioMargin";
import ExecutiveDashboard from "./ExecutiveDashboard";
import BusinessReview from "./BusinessReview";
import OperationalIntelligence from "./OperationalIntelligence";
import AssetInventory from "./AssetInventory";
import ChecklistReviewCenter from "./ChecklistReviewCenter";
import FieldOperations from "./FieldOperations";
import IncidentHistory from "./IncidentHistory";
import BreakEvenPlanner from "./BreakEvenPlanner";
import ProfitabilityProjection from "./ProfitabilityProjection";
import FinancePeriodComparison from "./FinancePeriodComparison";
import BudgetPlanEditor from "./BudgetPlanEditor";
import MerchantReceipts from "./MerchantReceipts";
import BankBatchPreview from "./BankBatchPreview";
import ReconciliationReview from "./ReconciliationReview";
import TechnicalDraftAssistant from "./TechnicalDraftAssistant";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import styles from "../automation.module.css";
type Data={fiscal:{id:string;title:string;category:string;status:string}[];accounts:{id:string;name:string}[];outbox:{id:string;payload:unknown;status:string;httpStatus?:number;actor:string;createdAt:string}[];finance:boolean;outboundEnabled:boolean};
type Candidate={id:string;title:string;date:string;amount:string};
export default function Backoffice(){
 const [data,setData]=useState<Data|null>(null),[account,setAccount]=useState(""),[date,setDate]=useState(""),[amount,setAmount]=useState(""),[candidates,setCandidates]=useState<Candidate[]|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const load=useCallback(async()=>{const r=await fetch("/api/automation/backoffice",{cache:"no-store"});const b=await r.json();if(!r.ok)throw Error(b.error);setData(b);},[]);
 useEffect(()=>{void load().catch(e=>setMessage(e.message));},[load]);
 async function mutate(body:Record<string,unknown>){setBusy(true);setMessage("");try{const r=await fetch("/api/automation/backoffice",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const b=await r.json();if(!r.ok)throw Error(b.error);if(body.operation==="match"){setCandidates(b.candidates);setMessage("Consulta concluída. Nenhuma conciliação efetuada.");}else{await load();setMessage(body.operation==="send"?"Resultado do envio: "+b.status:"Evento preparado para conferência.");}}catch(e){setMessage(e instanceof Error?e.message:"Operação não confirmada.");}finally{setBusy(false);}}
 return <main className={styles.shell}><Link className={styles.back} href="/automacoes">Voltar à Automação 360</Link><header className={styles.hero}><div><small>AUTOMAÇÃO 360</small><ProarModuleTitle icon={ReceiptText} moduleName="Fiscal">Fiscal, conciliação e integrações</ProarModuleTitle><p>Pendências existentes, sugestões de correspondência e saída controlada de eventos.</p></div><button disabled={busy} onClick={()=>void load().catch(e=>setMessage(e.message))}>Atualizar</button></header>{message&&<p role="status">{message}</p>}
 <section className={styles.panel}><h2>Pendências fiscais internas</h2><p>Origem: Central Fiscal do ERP. Não confirma autorização de NF-e, NFC-e ou NFS-e. Consulte a distribuição DF-e pela Central Fiscal existente, com o provedor configurado.</p><p><a href="https://www.gov.br/pt-br/servicos/consultar-nota-fiscal-de-servico-eletronica" target="_blank" rel="noopener noreferrer">Consulta pública NFS-e nacional</a></p><p><a href="https://www.nfe.fazenda.gov.br/PORTAl/consultaRecaptcha.aspx?AspxAutoDetectCookieSupport=1&amp;tipoConsulta=resumo&amp;tipoConteudo=7PhJ+gAVw2g%3D" target="_blank" rel="noopener noreferrer">Consulta pública NF-e</a></p>{data?.fiscal.map(f=><article className={styles.run} key={f.id}><div><b>{f.title}</b><p>{f.category} • {f.status}</p></div></article>)}{data&&!data.fiscal.length&&<p>Sem pendências na fonte consultada.</p>}</section>
 {data?.finance&&<section className={styles.panel}><h2>Pré-conciliação bancária</h2><p>Informe um lançamento do extrato. A busca considera conta, valor com sinal e data do lançamento contábil com tolerância de dois dias. Correspondências não comprovam pagamento.</p><form onSubmit={e=>{e.preventDefault();setCandidates(null);void mutate({operation:"match",account,date,amount:Number(amount)});}}><label>Conta<select required value={account} onChange={e=>{setAccount(e.target.value);setCandidates(null);}}><option value="">Selecione</option>{data.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Data<input required type="date" value={date} onChange={e=>{setDate(e.target.value);setCandidates(null);}}/></label><label>Valor com sinal (entrada positiva, saída negativa)<input required type="number" step="0.01" value={amount} onChange={e=>{setAmount(e.target.value);setCandidates(null);}}/></label><button disabled={busy} type="submit">Buscar correspondências</button></form>{candidates?.map(c=><article className={styles.run} key={c.id}><div><b>{c.title}</b><p>{c.date} • {Number(c.amount).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p><small>{c.id}</small></div></article>)}{candidates&&<p>{candidates.length} candidato(s). Confira o extrato e conclua pelo Financeiro existente.</p>}</section>}
 {data?.finance&&<BankBatchPreview accounts={data.accounts}/>}
 {data?.finance&&<ReconciliationReview accounts={data.accounts}/>}
 {data?.finance&&<MerchantReceipts/>}
 {data?.finance&&<BtgPixSandbox/>}
 {data?.finance&&<RecurringBillingPreview/>}
 {data?.finance&&<OperationalIntelligence/>}
 {data?.finance&&<BusinessReview/>}
 {data?.finance&&<AssetInventory/>}
 {data?.finance&&<ChecklistReviewCenter/>}
 {data?.finance&&<FieldOperations/>}
 {data?.finance&&<IncidentHistory/>}
 {data?.finance&&<TechnicalDraftAssistant/>}
 {data?.finance&&<ExecutiveDashboard/>}
 {data?.finance&&<BreakEvenPlanner/>}
 {data?.finance&&<ProfitabilityProjection/>}
 {data?.finance&&<FinancePeriodComparison/>}
 {data?.finance&&<BudgetPlanEditor/>}
 {data?.finance&&<FinancialOverview/>}
 {data?.finance&&<CreditReview/>}
 {data?.finance&&<CompetenceResult/>}
 {data?.finance&&<LinkedOperationalResult/>}
 {data?.finance&&<MaterialCostPreview/>}
 {data?.finance&&<MobileStockInventory/>}
 {data?.finance&&<FieldCostScenario/>}
 {data?.finance&&<TechnicianProductivity/>}
 {data?.finance&&<OverheadAllocation/>}
 {data?.finance&&<OrderMarginScenario/>}
 {data?.finance&&<PortfolioMargin/>}
 <section className={styles.panel}><h2>Integrações de saída</h2><p>Relatório de contagens operacionais agregadas, sem valores financeiros, nomes ou textos de clientes. O destino HTTPS e o segredo são definidos no servidor; nenhum endereço é aceito na tela.</p><p>{data?.outboundEnabled?"Destino configurado.":"Destino não configurado."}</p><button disabled={busy||!data} onClick={()=>void mutate({operation:"prepare",requestId:crypto.randomUUID()})}>Preparar evento</button>{data?.outbox.map(o=><article className={styles.run} key={o.id}><div><b>{o.status} • {o.id}</b><p>{new Date(o.createdAt).toLocaleString("pt-BR")} • {o.actor} {o.httpStatus?" • HTTP "+o.httpStatus:""}</p><details><summary>Conferir conteúdo do evento</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(o.payload,null,2)}</pre></details></div>{o.status==="pending"&&<button disabled={busy||!data.outboundEnabled} onClick={()=>{if(window.confirm("Autorizar envio deste resumo ao destino configurado?"))void mutate({operation:"send",id:o.id,confirm:true});}}>Autorizar envio</button>}</article>)}<small>Não há retentativa automática de envio incerto. Confirme o recebimento com o destino antes de preparar outro evento.</small></section></main>;
}
