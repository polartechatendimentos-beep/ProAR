export type ReviewPriceRow={quantity:string;cost:string;price:string;ceiling:string;confirmed:boolean};
export function reviewNumber(raw:string):number|null{
 const value=raw.trim().replace(/\s/g,"");
 if(!/^(?:\d+(?:[.,]\d+)?|\d{1,3}(?:\.\d{3})+,\d+)$/.test(value))return null;
 const number=Number(value.includes(",")?value.replaceAll(".","").replace(",","."):value);
 return Number.isFinite(number)&&number>=0&&number<=1e9?number:null;
}
export function reviewPrice(row:ReviewPriceRow){
 const quantity=reviewNumber(row.quantity),cost=reviewNumber(row.cost),price=reviewNumber(row.price),ceiling=reviewNumber(row.ceiling);
 if(!row.confirmed||quantity===null||quantity<=0||cost===null||price===null||price<=0)return null;
 const totalCost=Math.round(quantity*cost*100)/100,totalPrice=Math.round(quantity*price*100)/100;
 return {totalCost,totalPrice,margin:totalPrice>0?(totalPrice-totalCost)/totalPrice*100:0,aboveCeiling:ceiling===null?null:price>ceiling,negativeMargin:totalPrice<totalCost};
}
export function csvCell(value:unknown){
 let text=String(value??"");
 if(/^\s*[=+\-@\t\r]/.test(text))text="'"+text;
 return '"'+text.replaceAll('"','""')+'"';
}

/** A percentage discount is rounded down at unit-price precision, never up. */
export function proportionalUnitPrice(rawPrice:string,rawDiscount:string){
 const price=reviewNumber(rawPrice),discount=reviewNumber(rawDiscount);
 if(price===null||price<=0||discount===null||discount>=100)return null;
 const cents=Math.round(price*100),basisPoints=Math.round(discount*10000);
 if(Math.abs(cents-price*100)>1e-5||Math.abs(basisPoints-discount*10000)>1e-5)return null;
 const adjusted=Number(BigInt(cents)*BigInt(1000000-basisPoints)/BigInt(1000000));
 return adjusted>0?adjusted/100:null;
}
export type ProposalItem={lot:string;code:string;description:string;unit:string;quantity:number;unitPrice:number;total:number};
export function buildProposalItems(items:Array<{lot:string;code:string;description:string;unit:string}>,rows:ReviewPriceRow[],lot:string,discount:string){
 if(items.length!==rows.length)throw new Error("Itens e preços não correspondem.");
 const selected=items.map((item,i)=>({item,row:rows[i]})).filter(({item})=>lot==="__all__"||item.lot===lot);
 if(!selected.length)throw new Error("Selecione um lote com itens.");
 const keys=selected.map(({item})=>JSON.stringify([item.lot.trim(),item.code.trim()]));
 if(new Set(keys).size!==keys.length)throw new Error("Há identificadores de itens duplicados no lote. Confira o documento original.");
 return selected.map(({item,row})=>{
  const reviewed=reviewPrice(row),unitPrice=proportionalUnitPrice(row.price,discount),quantity=reviewNumber(row.quantity);
  if(!reviewed||unitPrice===null||quantity===null||!item.description.trim()||!item.unit.trim()||!item.code.trim())throw new Error("Confira todos os itens selecionados, identificadores, unidades, quantidades e preços.");
  const adjusted=reviewPrice({...row,price:unitPrice.toFixed(2)});
  if(!adjusted||!Number.isSafeInteger(Math.round(adjusted.totalPrice*100))||!Number.isSafeInteger(Math.round(adjusted.totalCost*100))||adjusted.negativeMargin||adjusted.aboveCeiling===true)throw new Error("Há item abaixo do custo ou acima do teto informado. Revise o desconto.");
  return {...item,quantity,unitPrice,total:adjusted.totalPrice,cost:adjusted.totalCost,ceilingKnown:adjusted.aboveCeiling!==null};
 });
}
