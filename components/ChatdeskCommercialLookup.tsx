"use client";
import {useEffect,useRef,useState} from "react";
import {Calculator,Copy,CopyPlus,Package,Search,Trash2} from "lucide-react";
import styles from "../app/atendimento/workspace.module.css";
import {commercialDraftGroups,commercialDraftText,commercialLine,duplicateCommercialService,editCommercialLine,type CommercialCatalogRow,type CommercialCostKind,type CommercialDraftLine,type CommercialGroupKind} from "../lib/chatdesk-commercial-draft";
type CatalogRow = CommercialCatalogRow & { contractStatus?: "covered" | "outside" | "invalid" };
type Option = { id: string; name: string };
const money=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function ChatdeskCommercialLookup({companyId,phone,disabled=false,onService}:{companyId:string;phone?:string;disabled?:boolean;onService:(text:string)=>void}){
 const [query,setQuery]=useState(""),[quantity,setQuantity]=useState("1"),[rows,setRows]=useState<CatalogRow[]>([]),[lines,setLines]=useState<CommercialDraftLine[]>([]),[checkedAt,setCheckedAt]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const [units, setUnits] = useState<Option[] | null>(null);
 const [contracts, setContracts] = useState<Option[]>([]);
 const [unitId, setUnitId] = useState("");
 const [contractId, setContractId] = useState("");
 const [table, setTable] = useState("Padrão");
 const sequence=useRef(0),controller=useRef<AbortController|null>(null);
 useEffect(()=>()=>{sequence.current++;controller.current?.abort();},[]);
 function invalidate(){sequence.current++;controller.current?.abort();setBusy(false);setRows([]);setCheckedAt("");setNotice("");}
 async function selectUnit(selection = "") {
  invalidate();
  const current = ++sequence.current, abort = new AbortController();
  controller.current = abort;
  setBusy(true);
  setUnitId(selection);
  setContractId("");
  setContracts([]);
  setTable("Padrão");
  if (!selection && units) {
   setBusy(false);
   return;
  }
  try {
   const params = new URLSearchParams({ catalogUnits: "1", catalogPhone: phone || "", catalogUnit: selection });
   const response = await fetch("/api/atendimento/acoes?" + params, {
    headers: { "X-Proar-Company-ID": companyId }, cache: "no-store", signal: abort.signal,
   });
   const data = await response.json();
   if (!response.ok) throw Error(data.error || "Não foi possível consultar as unidades.");
   if (current !== sequence.current) return;
   setUnits(data.units);
   setContracts(data.contracts);
   if (data.contracts.length === 1) setContractId(data.contracts[0].id);
   if (selection && !data.contracts.length) setNotice("Nenhum contrato vigente foi localizado para esta unidade.");
   if (!selection && !data.units.length) setNotice("O cliente da conversa não tem unidade ativa com vínculo confirmado.");
  } catch (error) {
   if (current === sequence.current && !abort.signal.aborted) setNotice(error instanceof Error ? error.message : "Consulta indisponível.");
  } finally {
   if (current === sequence.current) setBusy(false);
  }
 }

 async function search(){
  invalidate();const current=++sequence.current,abort=new AbortController();controller.current=abort;setBusy(true);
  try{
   const r=await fetch("/api/atendimento/acoes?"+new URLSearchParams({catalogQuery:query,quantity,...(unitId ? { catalogPhone: phone || "", catalogUnit: unitId, catalogContract: contractId } : {})}),{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:abort.signal});
   const d=await r.json();if(!r.ok)throw Error(d.error||"Consulta indisponível.");
   if(current!==sequence.current)return;setRows(d.catalog||[]);setCheckedAt(d.checkedAt||"");setTable(d.priceTable || "Padrão");setNotice(d.catalog?.length ? "" : "Nenhum item disponível para esta busca.");
  }catch(e){if(current===sequence.current&&!abort.signal.aborted)setNotice(e instanceof Error?e.message:"Consulta indisponível.");}finally{if(current===sequence.current)setBusy(false);}
 }
 const total=lines.reduce((sum,row)=>sum+(row.total??0),0),groups=commercialDraftGroups(lines),draft=commercialDraftText(lines);
 const add=(row:CatalogRow)=>setLines(previous=>[...previous,commercialLine(row,crypto.randomUUID(), units?.find(unit => unit.id === unitId)?.name)]);
 const edit=(lineId:string,patch:Partial<Pick<CommercialDraftLine,"quantity"|"costKind"|"groupKind"|"groupLabel">>)=>setLines(previous=>previous.map(line=>line.lineId===lineId?editCommercialLine(line,patch):line));
 return <section className={styles.voiceCapture} aria-label="Consulta comercial e cotação">
  <span className={styles.badge}><Package size={14}/> CATÁLOGO • {unitId ? "CONTRATO" : "TABELA PADRÃO"}</span><h3>Consulta comercial</h3><p>Consulte produtos e serviços do cadastro autorizado. A prévia pode separar unidade, sala ou equipamento e combinar mão de obra, material e deslocamento. Não inclui desconto ou condição especial.</p>
  {phone && !units && <button type="button" disabled={disabled || busy || lines.length > 0} onClick={() => void selectUnit()}>Consultar tabelas por unidade</button>}
  {units && units.length > 0 && <label>Unidade atendida<select value={unitId} disabled={disabled || busy || lines.length > 0} onChange={event => void selectUnit(event.target.value)}>
   <option value="">Tabela padrão</option>{units.map(unit => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
  </select></label>}
  {unitId && contracts.length > 0 && <label>Contrato vigente<select value={contractId} disabled={disabled || busy || lines.length > 0} onChange={event => { invalidate(); setContractId(event.target.value); setTable("Padrão"); }}>
   <option value="">Selecione o contrato</option>{contracts.map(contract => <option key={contract.id} value={contract.id}>{contract.name}</option>)}
  </select></label>}
  {units && lines.length > 0 && <small>Limpe a prévia para trocar de tabela.</small>}
  <form className={styles.actions} onSubmit={e=>{e.preventDefault();if (!busy && (!unitId || contractId)) void search();}}><label>Produto ou serviço<input value={query} minLength={2} maxLength={100} required disabled={busy} placeholder="Nome, código, marca ou categoria" onChange={e=>{invalidate();setQuery(e.target.value);}}/></label><label>Quantidade<input type="number" min="0.001" max="10000" step="0.001" required disabled={busy} value={quantity} onChange={e=>{invalidate();setQuantity(e.target.value);}}/></label><button disabled={disabled||busy||(Boolean(unitId) && !contractId)}><Search size={15}/> {busy?"Consultando…":"Consultar catálogo"}</button></form>
  {checkedAt&&<small>Consultado em {new Date(checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} • {table} • até 30 resultados</small>}
  {rows.length>0&&<div className={styles.tableWrap}><table><thead><tr><th>Item</th><th>Preço unitário</th><th>Estoque</th><th>Subtotal</th><th>Ação</th></tr></thead><tbody>{rows.map(row=><tr key={row.kind+row.id}><td><b>{row.name}</b><br/><small>{row.kind} • {row.id} • {row.priceRule}</small></td><td>{row.contractStatus === "outside" ? <strong>Item fora do contrato</strong> : row.contractStatus === "invalid" ? "Confira preço e unidade no contrato" : row.unitPrice === null ? "A confirmar" : money(row.unitPrice)} / {row.unit}</td><td>{row.kind==="Serviço"?"Não se aplica":row.stock===null?"Não informado":row.stock+" "+row.unit}{row.stock!==null&&row.stock<row.quantity&&<small> • quantidade insuficiente</small>}</td><td>{row.total===null?"A confirmar":money(row.total)}</td><td><button type="button" disabled={disabled||row.total===null||(row.stock!==null&&row.stock<row.quantity)} onClick={()=>add(row)}>Incluir na prévia</button>{row.kind==="Serviço"&&<button type="button" disabled={disabled} onClick={()=>onService(row.name)}>Usar no agendamento</button>}</td></tr>)}</tbody></table></div>}
  {lines.length>0&&<section className={styles.actionReview}><h3><Calculator size={17}/> Prévia de cotação por local e aparelho</h3><p>Rascunho local para revisão. Não grava orçamento, não reserva estoque e não envia mensagem. Consulte novamente se houver alteração de preço.</p>{groups.map(group=><fieldset key={group.key}><legend>{group.kind} • {group.label} • {money(group.total)}</legend>{group.lines.map(row=><div key={row.lineId} className={styles.commercialDraftLine}><span><b>{row.name}</b><small>{row.id} • {row.priceRule} • {money(row.total||0)}</small></span><label>Tipo<select value={row.costKind} onChange={event=>edit(row.lineId,{costKind:event.target.value as CommercialCostKind})}><option>Mão de obra</option><option>Material</option><option>Deslocamento</option></select></label><label>Agrupar por<select value={row.groupKind} onChange={event=>edit(row.lineId,{groupKind:event.target.value as CommercialGroupKind})}><option>Unidade</option><option>Sala</option><option>Equipamento</option></select></label><label>Local ou aparelho<input defaultValue={row.groupLabel} maxLength={120} onBlur={event=>edit(row.lineId,{groupLabel:event.target.value})}/></label><label>Quantidade ({row.unit})<input type="number" min="0.001" max="10000" step="0.001" defaultValue={row.quantity} onBlur={event=>{const input=event.currentTarget;if(input.value && input.validity.valid)edit(row.lineId,{quantity:Number(input.value)});else input.value=String(row.quantity);}}/></label>{row.kind==="Serviço"&&<button type="button" disabled={disabled} onClick={()=>setLines(previous=>[...previous,duplicateCommercialService(row,crypto.randomUUID())])}><CopyPlus size={14}/> Duplicar para outro aparelho</button>}<button type="button" aria-label={"Remover "+row.name} onClick={()=>setLines(previous=>previous.filter(item=>item.lineId!==row.lineId))}><Trash2 size={14}/></button></div>)}</fieldset>)}<p><b>Total estimado: {money(total)}</b></p><label>Texto para conferir e enviar<textarea readOnly rows={Math.min(18,Math.max(7,lines.length*3+4))} value={draft}/></label><button type="button" onClick={()=>void navigator.clipboard.writeText(draft).then(()=>setNotice("Prévia copiada. Revise antes de enviar.")).catch(()=>setNotice("Selecione e copie o texto da prévia manualmente."))}><Copy size={15}/> Copiar prévia</button><button type="button" onClick={()=>setLines([])}>Limpar prévia</button></section>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
