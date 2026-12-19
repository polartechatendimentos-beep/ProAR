type Direction = "kg-to-m" | "m-to-kg";
const decimal=(raw:unknown)=>{
  if(typeof raw==="number")return Number.isFinite(raw)?raw:NaN;
  if(typeof raw!=="string"||!/^\d+(?:[.,]\d+)?$/.test(raw.trim()))return NaN;
  return Number(raw.trim().replace(",","."));
};
export function convertStockMassLength(direction:Direction,quantity:unknown,kgPerMeter:unknown){
  const q=decimal(quantity),factor=decimal(kgPerMeter);
  if(!Number.isFinite(q)||q<=0)return {ok:false as const,error:"Informe uma quantidade maior que zero."};
  if(!Number.isFinite(factor)||factor<=0)return {ok:false as const,error:"Informe o peso por metro (kg/m) deste material."};
  if(direction!=="kg-to-m"&&direction!=="m-to-kg")return {ok:false as const,error:"Selecione uma conversão válida."};
  const raw=direction==="kg-to-m"?q/factor:q*factor;
  if(!Number.isFinite(raw)||!Number.isSafeInteger(Math.round(raw*1000)))return {ok:false as const,error:"Resultado fora do intervalo suportado."};
  const value=Math.round(raw*1000)/1000;
  if(value===0)return {ok:false as const,error:"Resultado menor que a precisão de três casas do estoque."};
  return {ok:true as const,value,unit:direction==="kg-to-m"?"m":"kg"};
}
