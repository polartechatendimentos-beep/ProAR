"use client";
import {useState} from "react";
import {convertStockMassLength} from "@/lib/inventory-unit-conversion";

export default function StockUnitConverter(){
  const [direction,setDirection]=useState<"kg-to-m"|"m-to-kg">("kg-to-m");
  const [quantity,setQuantity]=useState(""),[factor,setFactor]=useState("");
  const [show,setShow]=useState(false);
  const result=show?convertStockMassLength(direction,quantity,factor):null;
  return <details><summary><b>Converter kg e metros</b></summary>
    <p>Confirme o peso por metro do material na ficha do fornecedor. O cálculo não altera estoque nem cadastro.</p>
    <form className="settlement-form" onSubmit={event=>{event.preventDefault();setShow(true);}}>
      <label>Conversão<select value={direction} onChange={event=>{setDirection(event.target.value==="m-to-kg"?"m-to-kg":"kg-to-m");setQuantity("");setShow(false);}}><option value="kg-to-m">Quilos para metros</option><option value="m-to-kg">Metros para quilos</option></select></label>
      <label>Quantidade ({direction==="kg-to-m"?"kg":"m"})<input inputMode="decimal" value={quantity} onChange={event=>{setQuantity(event.target.value);setShow(false);}}/></label>
      <label>Peso por metro (kg/m)<input inputMode="decimal" value={factor} onChange={event=>{setFactor(event.target.value);setShow(false);}}/></label>
      <button type="submit" className="outline-btn">Calcular</button>
      {result&&(result.ok?<output aria-live="polite">Resultado: {result.value.toLocaleString("pt-BR",{maximumFractionDigits:3})} {result.unit}</output>:<p role="alert">{result.error}</p>)}
    </form>
  </details>;
}
