import {MobileOwnerAttendance} from "./MobileOwnerAttendance";
import type {MobileOwnerSummary} from "@/lib/mobile-owner-summary";
import styles from "./ProARFieldMobile.module.css";
const money=(value:number|null)=>value===null?"Não comprovado":(value/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function MobileOwnerPanel({summary,online,scope}:{summary:MobileOwnerSummary;online:boolean;scope:string}){
 if(!online)return <section className={styles.detailCard} aria-label="Painel do gestor"><h2>Painel do gestor</h2><p>Conecte-se para consultar os indicadores atualizados. Os indicadores deste painel não são guardados offline.</p></section>;
 const {finance:f,quotes:q,os}=summary;
 const month=new Intl.DateTimeFormat("pt-BR",{month:"long",year:"numeric",timeZone:"America/Sao_Paulo"}).format(new Date(summary.today+"T12:00:00-03:00"));
 return <section className={styles.detailCard} aria-label="Painel do gestor"><h2>Painel do gestor</h2><p className={styles.subtitle}>{month} · Dados registrados da empresa.</p>
 <div className={styles.ownerMetrics}>
 {[
 ["Receita registrada no mês",money(f.revenueCents),f.revenueCount+(f.revenueCount===1?" título identificado":" títulos identificados")+" · sem emissão fiscal"],
 ["Recebido no mês (líquido de estornos)",money(f.receivedCents),f.ledgerAvailable?f.receiptEvents+(f.receiptEvents===1?" baixa ou estorno comprovado":" baixas ou estornos comprovados")+" · conciliação separada":"Razão financeiro indisponível"],
 ["A receber",money(f.receivableCents),f.receivableCount+(f.receivableCount===1?" título com saldo":" títulos com saldo")],
 ].map(([label,value,detail])=><article key={label}><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>)}
 </div>
 {!f.available&&<p role="status">Fonte financeira indisponível. Nenhum valor estimado.</p>}
 {(f.review>0||f.receiptReview>0)&&<p className={styles.warning}>Base parcial: {f.review} {f.review===1?"ocorrência":"ocorrências"} de saldo e {f.receiptReview} {f.receiptReview===1?"baixa":"baixas"} a conferir.</p>}
 <div className={styles.metrics} aria-label="Operação do dia">{[["OS abertas hoje",os.today],["Concluídas hoje",os.completedToday],["Sem técnico",os.unassigned]].map(([label,value])=><div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
 {os.completedUndated>0&&<p className={styles.subtitle}>{os.completedUndated} {os.completedUndated===1?"OS encerrada":"OS encerradas"} sem data de conclusão comprovada.</p>}
 <h3>Comercial</h3>{q.available?<><div className={styles.metrics}><div><strong>{q.won}</strong><span>Aceites datados no mês</span></div><div><strong>{q.lost}</strong><span>Recusas datadas no mês</span></div></div>{q.review>0&&<p>{q.review} {q.review===1?"orçamento":"orçamentos"} sem decisão datada.</p>}</>:<p>Indicadores de orçamentos indisponíveis para esta consulta.</p>}
 <MobileOwnerAttendance key={scope} scope={scope}/>
 </section>;
}
