"use client";
import {useState} from "react";
import {compareSavedCampaigns,type CampaignComparisonSide} from "@/lib/chatdesk-campaign-comparison";
import type {Campaign} from "@/lib/chatdesk-campaign-library";
import styles from "./workspace.module.css";
const labels={draft:"Rascunho",review:"Em revisão",approved:"Aprovada editorialmente",archived:"Arquivada"};
function Side({row}:{row:CampaignComparisonSide}){
 return <article className={styles.campaignRecord}><b>{row.name}</b><small>{labels[row.editorialStatus]} · {row.sector} / {row.stage}</small><strong>{row.eligible===null?"Não disponível":row.eligible.toLocaleString("pt-BR")+" elegíveis na conferência"}</strong><small>{row.checkedAt?new Date(row.checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):row.availability==="unavailable"?"Conferência indisponível ou sem comprovação":"Conferência válida ainda pendente"}</small></article>;
}
export function CampaignComparison({campaigns,now}:{campaigns:Campaign[];now:number}){
 const [left,setLeft]=useState(""),[right,setRight]=useState("");
 const result=compareSavedCampaigns(campaigns,left,right,now);
 const options=campaigns.filter(c=>c.status!=="archived");
 return <details className={styles.campaignLibrary}><summary><b>Comparar campanhas e segmentos</b></summary><p>Planejamento somente leitura: escolha dois registros salvos. O público é a contagem histórica de cada conferência, nunca um resultado de envio ou experimento executado.</p><div className={styles.broadcastGrid}><label>Campanha A<select value={left} onChange={e=>setLeft(e.target.value)}><option value="">Selecione</option>{options.map(c=><option key={c.id} value={c.id} disabled={c.id===right}>{c.name}</option>)}</select></label><label>Campanha B<select value={right} onChange={e=>setRight(e.target.value)}><option value="">Selecione</option>{options.map(c=><option key={c.id} value={c.id} disabled={c.id===left}>{c.name}</option>)}</select></label></div>
 {result&&<><div className={styles.broadcastGrid}><Side row={result.a}/><Side row={result.b}/></div><p>{result.sameSegment?"Mesmo segmento selecionado.":"Segmentos diferentes."} {result.sameText?"Textos idênticos.":"Textos diferentes."}</p>{result.delta!==null?<p>Diferença das contagens registradas (B − A): <b>{result.delta.toLocaleString("pt-BR")}</b>. {result.countsAtSameTime?"Horários iguais registrados.":"Consultas em horários diferentes."} A diferença pode refletir alterações na base, não eficácia da mensagem.</p>:<p>Diferença indisponível até haver duas conferências comprovadas.</p>}</>}
 {!result&&<small>Selecione duas campanhas distintas para conferência lado a lado.</small>}<p>Sobreposição de contatos, taxa de resposta, conversão e causalidade: não medidas. Nenhuma campanha é ativada, nenhum contato é alterado e nenhuma mensagem é gerada ou enviada.</p></details>;
}
