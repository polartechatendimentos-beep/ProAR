"use client";
import {useMemo,useState} from "react";
import {calculateCatalogPrice,catalogMarkupDetails,explainCatalogPrice,type CostLine,type PriceScenario} from "@/lib/catalog-cost-engine";
import styles from "./CatalogCostComposer.module.css";
const categories={material:"Materiais / mercadoria",labor:"Mão de obra",travel:"Deslocamento / frete",overhead:"Despesas fixas rateadas",other:"Outros custos"} as const;
function defaults(kind:"Produto"|"Serviço",baseCost:number):CostLine[]{
 if(baseCost>0&&Number.isFinite(baseCost))return [{id:"base",label:"Custo informado no cadastro",quantity:1,unitCost:baseCost,category:"other"}];
 return kind==="Produto"?[{id:"material",label:"Compra / mercadoria",quantity:1,unitCost:0,category:"material"},{id:"travel",label:"Frete e logística",quantity:1,unitCost:0,category:"travel"},{id:"overhead",label:"Despesas rateadas",quantity:1,unitCost:0,category:"overhead"}]:[{id:"material",label:"Materiais e insumos",quantity:1,unitCost:0,category:"material"},{id:"labor",label:"Horas de mão de obra",quantity:1,unitCost:0,category:"labor"},{id:"travel",label:"Deslocamento",quantity:1,unitCost:0,category:"travel"},{id:"overhead",label:"Despesas fixas rateadas",quantity:1,unitCost:0,category:"overhead"}];
}
export function CatalogCostComposer({onApply,initialLines,initialTax=0,initialMargin=0,initialFee=0,initialExpense=0,onCompositionChange,baseCost=0,currentPrice=0,kind="Serviço"}:{onApply:(cost:number,price:number)=>void;initialLines?:CostLine[];initialTax?:number;initialMargin?:number;initialFee?:number;initialExpense?:number;baseCost?:number;currentPrice?:number;kind?:"Produto"|"Serviço";onCompositionChange?:(lines:CostLine[],tax:number,margin:number,fee:number,expense:number)=>void}){
 const [lines,setLines]=useState<CostLine[]>(initialLines?.length?initialLines:defaults(kind,baseCost));
 const [tax,setTax]=useState(initialTax),[margin,setMargin]=useState(initialMargin),[fee,setFee]=useState(initialFee),[expense,setExpense]=useState(initialExpense);
 const [feedback,setFeedback]=useState("");
 const changeLines=(next:CostLine[])=>{setLines(next);setFeedback("");onCompositionChange?.(next,tax,margin,fee,expense);};
 const changeScenario=(t:number,m:number,f:number,e:number)=>{setTax(t);setMargin(m);setFee(f);setExpense(e);setFeedback("");onCompositionChange?.(lines,t,m,f,e);};
 const result=useMemo(()=>{try{const scenario:PriceScenario={taxPercent:tax,marginPercent:margin,cardFeePercent:fee,expensePercent:expense};const price=calculateCatalogPrice(lines,scenario);return {price,markup:catalogMarkupDetails(price,scenario,currentPrice)};}catch{return null;}},[lines,tax,margin,fee,expense,currentPrice]);
 const format=(n:number|null|undefined)=>n===null||n===undefined||!Number.isFinite(n)?"—":n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 const percent=(n:number|null)=>n===null?"—":n.toLocaleString("pt-BR",{maximumFractionDigits:2})+"%";
 const decimal=(n:number|null)=>n===null?"—":n.toLocaleString("pt-BR",{maximumFractionDigits:4});
 const apply=()=>{if(!result?.price.suggestedPrice||result.price.cost<=0)return;onCompositionChange?.(lines,tax,margin,fee,expense);onApply(result.price.cost,result.price.suggestedPrice);setFeedback("Custo e preço sugerido preenchidos no cadastro. Confira e salve para aplicar.");};
 return <details className={"wide catalog-pricing-tool "+styles.panel}>
  <summary><strong>Markup • Formação de preço</strong><small>{kind} · custo, margem e preço sugerido</small></summary>
  <p>Some custos diretos e rateios fixos. Informe os percentuais sobre o valor da venda. Não repita despesas já incluídas no custo.</p>
  {baseCost>0&&<button type="button" className="outline-btn" onClick={()=>{if(result?.price.cost&&result.price.cost!==baseCost&&!window.confirm("Substituir a composição atual pelo custo informado no cadastro?"))return;changeLines(defaults(kind,baseCost));}}>Usar custo do cadastro ({format(baseCost)})</button>}
  <div className={styles.lines}>{lines.map((line,index)=><div key={line.id} className={styles.line}>
   <label>Descrição<input value={line.label} maxLength={500} onChange={e=>changeLines(lines.map((v,i)=>i===index?{...v,label:e.target.value}:v))}/></label>
   <label>Categoria<select value={line.category} onChange={e=>changeLines(lines.map((v,i)=>i===index?{...v,category:e.target.value as CostLine["category"]}:v))}>{Object.entries(categories).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   <label>Qtd. / horas<input type="number" min="0" step=".001" value={line.quantity} onChange={e=>changeLines(lines.map((v,i)=>i===index?{...v,quantity:Number(e.target.value)}:v))}/></label>
   <label>Custo unitário (R$)<input type="number" min="0" step=".01" value={line.unitCost} onChange={e=>changeLines(lines.map((v,i)=>i===index?{...v,unitCost:Number(e.target.value)}:v))}/></label>
   <span className={styles.subtotal}>{format(line.quantity*line.unitCost)}</span><button type="button" aria-label={"Remover custo "+line.label} onClick={()=>changeLines(lines.filter((_,i)=>i!==index))}>×</button>
  </div>)}</div>
  <button type="button" className="outline-btn" disabled={lines.length>=500} onClick={()=>changeLines([...lines,{id:"extra-"+crypto.randomUUID(),label:"Novo custo",quantity:1,unitCost:0,category:"other"}])}>+ Adicionar custo</button>
  <div className={styles.fields}>
   <label>Impostos sobre venda %<input type="number" min="0" max="99.99" step=".01" value={tax} onChange={e=>changeScenario(Number(e.target.value),margin,fee,expense)}/></label>
   <label>Despesas variáveis %<input type="number" min="0" max="99.99" step=".01" value={expense} onChange={e=>changeScenario(tax,margin,fee,Number(e.target.value))}/></label>
   <label>Taxa cartão %<input type="number" min="0" max="99.99" step=".01" value={fee} onChange={e=>changeScenario(tax,margin,Number(e.target.value),expense)}/></label>
   <label>Margem desejada sobre venda %<input type="number" min="0" max="99.99" step=".01" value={margin} onChange={e=>changeScenario(tax,Number(e.target.value),fee,expense)}/></label>
  </div>
  {result?<><div className={styles.metrics} aria-live="polite"><article><small>Custo total</small><strong>{format(result.price.cost)}</strong></article><article data-tone="amber"><small>Preço mínimo sem lucro</small><strong>{format(result.markup.minimumPrice)}</strong></article><article data-tone="green"><small>Preço sugerido</small><strong>{result.price.suggestedPrice===null?"Inviável":format(result.price.suggestedPrice)}</strong></article><article data-tone="violet"><small>Markup multiplicador</small><strong>{decimal(result.markup.factor)}×</strong><small>{percent(result.markup.markupPercent)} sobre o custo</small></article><article data-tone="green"><small>Lucro estimado</small><strong>{format(result.price.estimatedProfit)}</strong><small>Margem efetiva {percent(result.price.effectiveMarginPercent)}</small></article></div>
  <p className={styles.formula}>Preço = custo ÷ [1 − (impostos + despesas variáveis + taxa + margem)/100]. Divisor: {decimal(result.markup.divisor)}. Markup sobre custo é diferente da margem sobre venda.</p>
  {currentPrice>0&&<div className={styles.compare}><b>Com o preço atual de {format(currentPrice)}:</b><span>Lucro estimado {format(result.markup.currentProfit)} · margem {percent(result.markup.currentMarginPercent)} · custo máximo para atingir a margem-alvo {format(result.markup.maximumCost)}.</span></div>}
  <small>{explainCatalogPrice(result.price)}</small>
  <button type="button" className="outline-btn" disabled={result.price.suggestedPrice===null||result.price.cost<=0} onClick={apply}>Aplicar custo e preço sugerido ao cadastro</button></>:<p role="alert">Revise os custos e percentuais informados.</p>}
  {feedback&&<p role="status" className={styles.feedback}>{feedback}</p>}
  <small>Simulação gerencial. Confirme tributos, regime e custos com os dados da empresa. Não altera estoque, fiscal, tabela de preços especiais ou venda já realizada.</small>
 </details>;
}
