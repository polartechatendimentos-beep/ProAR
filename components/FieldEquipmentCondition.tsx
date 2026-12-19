import type {equipmentConditionEvidence} from "@/lib/mobile-equipment-condition";
import styles from "./ProARFieldMobile.module.css";

const formatDate=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short"});
const formatValue=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:3});

export default function FieldEquipmentCondition({condition}:{condition:ReturnType<typeof equipmentConditionEvidence>}){
 return <details className={styles.journeyPanel}>
  <summary>Medições para revisão técnica</summary>
  <p><strong>{condition.reviewAvailable?"Histórico disponível para revisão":"Dados insuficientes para comparação"}</strong></p>
  <p>Usa medições dos últimos 90 dias em OS concluídas, vinculadas somente a este aparelho. São necessárias três datas distintas com pelo menos sete dias entre a primeira e a última.</p>
  <p>Variações não confirmam defeito nem preveem falha. Confira as condições de medição e as referências do fabricante antes de decidir qualquer intervenção.</p>
  {condition.series.filter(metric=>metric.points.length).map(metric=><article className={styles.detailCard} key={metric.key}>
   <h4>{metric.label} ({metric.unit})</h4>
   {metric.variation!==null&&<p>Diferença entre a primeira e a última medição da série: {metric.variation>0?"+":""}{formatValue.format(metric.variation)} {metric.unit}.</p>}
   <ul>{metric.points.map(point=><li key={point.orderId}>{formatDate.format(new Date(point.at))} • OS {point.orderId} • {formatValue.format(point.value)} {metric.unit}</li>)}</ul>
  </article>)}
 </details>;
}
