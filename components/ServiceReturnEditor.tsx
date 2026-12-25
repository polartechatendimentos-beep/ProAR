"use client";
import {eligibleReturnOrigins,returnKinds,validReturnLink,type ServiceReturnLink} from "@/lib/service-return-links";
type Row=Record<string,unknown>;
export function ServiceReturnEditor({order,orders,onChange}:{order:Row;orders:Row[];onChange:(link:ServiceReturnLink|undefined)=>void}){
 const origins=eligibleReturnOrigins(order,orders);
 const current=validReturnLink(order.returnLink)?order.returnLink:null;
 const draft=order.returnLink as Partial<ServiceReturnLink>|undefined;
 const ref=draft?.originalOrderId??"";
 return <section className="panel erp-card"><h3>Retorno, garantia e retrabalho</h3><p>Vínculo interno. Garantia em análise não confirma cobertura. Não altera cobrança, prazo, faturamento ou estoque. Salve a OS para confirmar.</p>
 {!order.customerId&&<p role="status">Esta OS precisa de vínculo confirmado de cliente antes de classificar um retorno.</p>}
 <div className="catalog-simulator-fields"><label>OS anterior concluída<select value={ref} onChange={e=>{if(e.target.value)onChange({originalOrderId:e.target.value,kind:draft?.kind??"Retorno técnico",reason:draft?.reason??""});else onChange(undefined);}}><option value="">Selecionar OS original</option>{ref&&!origins.some(o=>o.id===ref)&&<option value={ref} disabled>Referência não disponível: {ref}</option>}{origins.map(o=><option key={String(o.id)} value={String(o.id)}>{String(o.id)} · {String(o.service||"Serviço")} · {String(o.date||"Sem data")}</option>)}</select></label>
 {ref&&<><label>Classificação<select value={draft?.kind??"Retorno técnico"} onChange={e=>onChange({originalOrderId:ref,kind:e.target.value as ServiceReturnLink["kind"],reason:draft?.reason??""})}>{returnKinds.map(k=><option key={k}>{k}</option>)}</select></label><label>Justificativa registrada<textarea maxLength={500} minLength={5} value={draft?.reason??""} onChange={e=>onChange({originalOrderId:ref,kind:draft?.kind??"Retorno técnico",reason:e.target.value})} placeholder="Motivo do retorno e evidência disponível"/></label></>}</div>
 {ref&&!current&&<p role="status">Preencha a justificativa com pelo menos 5 caracteres antes de salvar.</p>}{!origins.length&&<p>Não há OS anterior elegível vinculada ao cliente nesta base.</p>}<small>Um vínculo já salvo não pode ser apagado; se necessário, corrija a referência e a justificativa.</small></section>;
}
