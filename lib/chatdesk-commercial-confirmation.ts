export function confirmedPriceCents(value:string):number|null{
  const raw=value.trim();
  // Decimal pt-BR with optional thousands. No negative, NaN, inference or ambiguous dots.
  if(!/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/.test(raw))return null;
  const [whole,fraction=""]=raw.replace(/\./g,"").split(",");
  const cents=Number(whole)*100+Number(fraction.padEnd(2,"0"));
  return Number.isSafeInteger(cents)&&cents>0&&cents<=100_000_000?cents:null;
}
export function confirmedLineCents(unit:number|null,quantity:number):number|null{
  if(unit===null||!Number.isSafeInteger(unit)||unit<=0||!Number.isFinite(quantity)||quantity<=0||quantity>10_000)return null;
  const cents=Math.round(unit*quantity);
  return Number.isSafeInteger(cents)&&cents>0?cents:null;
}
export function installmentAmounts(total:number,count:number):number[]|null{
  if(!Number.isSafeInteger(total)||total<=0||!Number.isInteger(count)||count<1||count>12||total<count)return null;
  const base=Math.floor(total/count),remainder=total%count;
  return Array.from({length:count},(_,i)=>base+(i<remainder?1:0));
}
