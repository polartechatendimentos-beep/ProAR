"use client";
import {useState} from "react";
import {RefreshCw,ShoppingCart} from "lucide-react";
import {workCompositionPurchaseForecast} from "@/lib/work-composition-purchase-forecast";
import {COMPOSITION_STAGES} from "@/lib/work-stage-composition";
type Row=Record<string,unknown>;
type Props={companyId:string;workId:string;project:Row;projectRevision:number;mapRevision:number;products:Row[];works:Row[];ledger:Row[];synced:boolean;canSeeCost:boolean};
const fmt=(n:number|null)=>n===null?"A conferir":n.toLocaleString("pt-BR",{maximumFractionDigits:3});
const money=(n:number|null)=>n===null?"A conferir":n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function WorkCompositionPurchasePanel({companyId,workId,project,projectRevision,mapRevision,products,works,ledger,synced,canSeeCost}:Props){
 const [snapshot,setSnapshot]=useState<{map:Row;revision:number;projectRevision:number;checkedAt:string}|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[filter,setFilter]=useState<"all"|"shortage"|"review">("all");
 const fresh=!!snapshot&&snapshot.projectRevision===projectRevision&&snapshot.revision===mapRevision&&synced;
 const forecast=fresh&&snapshot?workCompositionPurchaseForecast(project,snapshot.map,products,works,ledger,canSeeCost):null;
 const refresh=async()=>{if(busy||!synced)return;setBusy(true);setNotice("");
  try{const r=await fetch(`/api/public-work-map?company=${encodeURIComponent(companyId)}&work=${encodeURIComponent(workId)}&refresh=${Date.now()}`,{cache:"no-store"});const data=await r.json();
   if(!r.ok||data.map?.companyId!==companyId||data.map?.workId!==workId||!Array.isArray(data.map.houses)||!Number.isSafeInteger(data.map.revision))throw Error("Mapa online não confirmado.");
   if(data.map.revision!==mapRevision){setSnapshot(null);setNotice("O mapa mudou. Atualize a obra antes de calcular a previsão.");return;}
   const houses=data.map.houses.map((h:Row)=>({id:h.id,block:h.block,lot:h.lot,status:h.status,kind:h.kind}));
   setSnapshot({map:{houses},revision:data.map.revision,projectRevision,checkedAt:new Date().toISOString()});setNotice("Previsão atualizada.");
  }catch(e){setSnapshot(null);setNotice(e instanceof Error?e.message:"Não foi possível consultar o mapa.");}finally{setBusy(false);}
 };
 const visible=forecast?.rows.filter(row=>filter==="all"||filter==="shortage"&&row.shortage!==null&&row.shortage>0||filter==="review"&&row.issues.length>0)??[];
 return <section className="work-stage-schedule"><header><div><span><ShoppingCart size={17}/> Previsão consolidada por ficha</span><h3>Compras para concluir a obra</h3></div><button type="button" disabled={busy||!synced} onClick={()=>void refresh()}><RefreshCw size={14}/> {busy?"Consultando...":"Atualizar previsão"}</button></header>
 <p>Demanda das casas ainda pendentes por etapa, com exceções por casa. Fichas configuradas substituem as respectivas linhas padrão; produtos iguais são somados e o saldo localizado é descontado uma única vez. A previsão padrão de acabamento externo pertence à etapa de acabamento da exaustão.</p>
 <small>Chegadas e reservas informadas na previsão padrão aparecem como referência, mas não são novamente descontadas. Não representa estoque livre, pedido criado ou compra emitida. Confira entregas e baixas anteriores.</small>
 {notice&&<p role="status">{notice}</p>}{!fresh&&<p role="status">Atualize o mapa online e aguarde a base de estoque sincronizada para calcular.</p>}
 {forecast&&<><div className="work-schedule-fields"><label>Produtos para comprar<b>{forecast.rows.filter(row=>row.shortage!==null&&row.shortage>0).length}</b></label><label>Escolhas opcionais pendentes<b>{forecast.optionalPending}</b></label><label>Casas com status a conferir<b>{forecast.unknownHouses}</b></label><label>Itens fornecidos pelo cliente (ocorrências)<b>{forecast.suppliedOccurrences}</b></label></div>{canSeeCost&&<p><b>{forecast.complete?"Custo estimado antes das chegadas":"Previsão parcial"}</b>: {money(forecast.total)}</p>}
 {forecast.errors.map(e=><p role="status" key={e}>{e}</p>)}<div className="work-requisition-actions"><button type="button" aria-pressed={filter==="all"} onClick={()=>setFilter("all")}>Todos</button><button type="button" aria-pressed={filter==="shortage"} onClick={()=>setFilter("shortage")}>Falta comprar</button><button type="button" aria-pressed={filter==="review"} onClick={()=>setFilter("review")}>A conferir</button></div>
 <div className="work-requisition-list">{visible.map(row=><details key={row.key}><summary><b>{row.name}</b> · {row.issues.length?"CONFERIR":row.shortage!==null&&row.shortage>0?"COMPRAR":"COBERTO"}</summary><p>Necessidade pendente: {fmt(row.required)} {row.unit} · Saldo no livro: {fmt(row.balance)} · <b>Falta antes das chegadas: {fmt(row.shortage)} {row.unit}</b></p>{canSeeCost&&<small>Custo estimado: {money(row.cost)}</small>}{(row.legacyIncoming>0||row.legacyReserved>0)&&<p>Referências padrão: {fmt(row.legacyReserved)} reservado / {fmt(row.legacyIncoming)} a receber (sem novo abatimento).</p>}<ul>{Object.entries(row.stages).filter(([,q])=>q>0).map(([stage,qty])=><li key={stage}>{COMPOSITION_STAGES.find(x=>x[0]===stage)?.[1]??stage}: {fmt(qty)} {row.unit}</li>)}</ul>{row.issues.map(issue=><p role="alert" key={issue}>{issue}</p>)}{row.pastUnposted>0&&<small>{row.pastUnposted} etapa(s)/casa(s) sem baixa identificada para este produto.</small>}</details>)}</div>{!visible.length&&<p>Nenhum item neste filtro.</p>}</>}
 </section>;
}
