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
