"use client";
import {useMemo,useState} from "react";
import {triageRequirements,technicalCapacityReview,type ExtractedRequirement} from "@/lib/procurement/qualification-triage";
import {type ProcurementRecord} from "@/lib/procurement-readiness";
import {csvCell} from "@/lib/procurement/item-pricing";
export function TenderQualificationReview({requirements,documents,onManageDocuments}:{requirements:ExtractedRequirement[];documents:ProcurementRecord[];onManageDocuments?:()=>void}){
 const rows=useMemo(()=>triageRequirements(requirements,documents),[requirements,documents]);
 const [equipment,setEquipment]=useState(""),[capacity,setCapacity]=useState(""),[sum,setSum]=useState(false),[sumReviewed,setSumReviewed]=useState(false);
 const types=[...new Set(documents.filter(d=>d.procurement?.type==="attestation"&&!["Inativo","Cancelado"].includes(d.status||"")).map(d=>d.procurement?.equipmentType?.trim()||"").filter(Boolean))].sort();
 const btu=Number(capacity);
 const result=equipment&&capacity.trim()&&Number.isFinite(btu)&&btu>0?technicalCapacityReview(documents,btu,equipment,sum&&sumReviewed):null;
 const located=rows.filter(row=>row.state==="Certidão cadastrada regular"||row.state==="Candidatos localizados").length;
 const exportReview=()=>{
  const data=[["TRIAGEM INTERNA — NÃO COMPROVA HABILITAÇÃO"],["Exigência extraída","Categoria","Página","Trecho","Situação cadastral","Documentos candidatos","Conferência humana"],...rows.map(row=>[row.requirement.requirement,row.kind,row.requirement.page??"",row.requirement.excerpt,row.state,row.candidates.join(" | "),"Obrigatória"])];
  const url=URL.createObjectURL(new Blob(["\ufeff"+data.map(line=>line.map(csvCell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="triagem-habilitacao-revisao.csv";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 return <section className="panel" style={{padding:12,display:"grid",gap:12,minWidth:0}}>
 <h3>Triagem de habilitação</h3><p>Comparação dos requisitos extraídos deste PDF com os registros estruturados da empresa ativa. Não verifica automaticamente autenticidade, conteúdo integral ou habilitação jurídica. Todos os resultados precisam de conferência no edital.</p>
 <b>{located} de {rows.length} categorias de exigência com registro candidato</b>
 <small>Indicador de cobertura cadastral, não percentual de habilitação. Requisitos não extraídos não estão contabilizados.</small>
 {!rows.length&&<p>Nenhuma exigência extraída para comparar.</p>}
 {rows.map(row=><article key={row.id} style={{border:"1px solid var(--border,#405565)",borderRadius:10,padding:10,display:"grid",gap:5,overflowWrap:"anywhere"}}><b>{row.kind} — {row.state}</b><p>{row.requirement.requirement}</p><small>{row.requirement.page?"Página "+row.requirement.page:"Página a conferir"}{row.requirement.excerpt?" • "+row.requirement.excerpt:""}</small>{row.candidates.length>0&&<small>Registros candidatos: {row.candidates.join(" • ")}</small>}<small>Revisão humana obrigatória.</small></article>)}
 {!!rows.length&&<button type="button" className="outline-btn" onClick={exportReview}>Exportar checklist de triagem (CSV)</button>}
 <details><summary>Comparação de capacidade técnica (BTU)</summary><p>Informe o requisito conferido no edital. A comparação usa somente atestados ativos com tipo de equipamento correspondente e documento de responsabilidade cadastrado.</p>
 <label>Tipo de equipamento<select value={equipment} onChange={e=>setEquipment(e.target.value)}><option value="">Selecione um tipo cadastrado</option>{types.map(type=><option key={type} value={type}>{type}</option>)}</select></label>
 <label>Capacidade exigida (BTU)<input type="number" min="1" value={capacity} onChange={e=>setCapacity(e.target.value)}/></label>
 <label><input type="checkbox" checked={sum} onChange={e=>{setSum(e.target.checked);setSumReviewed(false);}}/> Considerar somatório de atestados</label>
 {sum&&<label><input type="checkbox" checked={sumReviewed} onChange={e=>setSumReviewed(e.target.checked)}/> Conferi no edital que o somatório é permitido</label>}
 {result&&<div role="status"><b>{result.capacityBtu.toLocaleString("pt-BR")} BTU em registros candidatos</b><p>{result.meets?"Capacidade numérica alcançada nos registros; compatibilidade e evidências ainda precisam ser verificadas.":"Capacidade numérica não alcançada com os registros e critérios informados."}</p>{result.selected.map(record=><p key={record.id}>{record.name} • {record.procurement?.capacityBtu?.toLocaleString("pt-BR")} BTU</p>)}</div>}
 </details>
 {onManageDocuments&&<button className="outline-btn" type="button" onClick={onManageDocuments}>Gerenciar documentação da empresa</button>}
 </section>;
}
