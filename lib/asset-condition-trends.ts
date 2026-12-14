/**
 * V80 — parâmetros técnicos e tendência das medições por equipamento.
 * Limites vêm da placa cadastrada do equipamento (tensão e corrente nominais):
 *  - tensão: faixa de ±10% da nominal (tolerância usual de fabricantes de climatização);
 *  - corrente: acima de 90% da nominal pede atenção, acima de 100% é alerta.
 * Pressão e temperatura não têm referência cadastral: só a tendência é avaliada.
 * A tendência é regressão linear dos pontos registrados (mín. 3, em ≥ 7 dias). É apoio
 * à decisão do técnico responsável, não previsão validada de falha.
 */
type Point={at:string;value:number};
type Series={key:string;label:string;unit:string;points:Point[]};
type Asset=Record<string,unknown>;
export type TrendLevel="ok"|"attention"|"alert"|"insufficient";
export type ConditionTrend={key:string;label:string;unit:string;samples:number;latest:number|null;slopePer30Days:number|null;changePercent:number|null;limits:{min:number|null;max:number|null;attention:number|null;source:string}|null;daysToLimit:number|null;level:TrendLevel;reasons:string[]};

/** Reads the first number of a nameplate field such as "220V", "220/380 V", "7,5 A". */
export function nameplateNumber(raw:unknown){
 if(typeof raw==="number")return Number.isFinite(raw)&&raw>0?raw:null;
 if(typeof raw!=="string")return null;
 const m=raw.replace(",",".").match(/\d+(?:\.\d+)?/);const n=m?Number(m[0]):NaN;
 return Number.isFinite(n)&&n>0?n:null;
}
export function nameplateLimits(asset:Asset,key:string){
 if(key==="voltage"){const v=nameplateNumber(asset.voltage);return v&&v>=90&&v<=600?{min:Math.round(v*0.9*10)/10,max:Math.round(v*1.1*10)/10,attention:null,source:`Placa ${v} V ±10%`}:null;}
 if(key==="current"){const a=nameplateNumber(asset.current);return a&&a<=500?{min:null,max:a,attention:Math.round(a*0.9*100)/100,source:`Placa ${a} A`}:null;}
 return null;
}
const day=86400000;
function regression(points:Point[]){
 const xs=points.map(p=>Date.parse(p.at)/day),ys=points.map(p=>p.value),n=xs.length;
 const mx=xs.reduce((a,b)=>a+b,0)/n,my=ys.reduce((a,b)=>a+b,0)/n;
 const sxx=xs.reduce((s,x)=>s+(x-mx)**2,0);if(sxx===0)return null;
 const slope=xs.reduce((s,x,i)=>s+(x-mx)*(ys[i]-my),0)/sxx;
 return {slope,intercept:my-slope*mx};
}
export function conditionTrend(series:Series,asset:Asset,now:string):ConditionTrend{
 const points=[...series.points].filter(p=>Number.isFinite(Date.parse(p.at))&&Number.isFinite(p.value)).sort((a,b)=>a.at.localeCompare(b.at));
 const latest=points.length?points[points.length-1].value:null,limits=nameplateLimits(asset,series.key),reasons:string[]=[];
 let level:TrendLevel="ok",slopePer30Days:number|null=null,changePercent:number|null=null,daysToLimit:number|null=null;
 if(latest!==null&&limits){
  if(limits.max!==null&&latest>limits.max){level="alert";reasons.push(`Última medição acima de ${limits.max} ${series.unit}`);}
  else if(limits.min!==null&&latest<limits.min){level="alert";reasons.push(`Última medição abaixo de ${limits.min} ${series.unit}`);}
  else if(limits.attention!==null&&latest>limits.attention){level="attention";reasons.push(`Última medição acima de 90% da nominal (${limits.attention} ${series.unit})`);}
 }
 const span=points.length>1?(Date.parse(points[points.length-1].at)-Date.parse(points[0].at))/day:0;
 if(points.length>=3&&span>=7){
  const r=regression(points);
  if(r){
   slopePer30Days=Math.round(r.slope*30*1000)/1000;
   const first=points[0].value;
   changePercent=first!==0?Math.round((latest!-first)/Math.abs(first)*1000)/10:null;
   const nowDay=Date.parse(now)/day,projected=r.intercept+r.slope*nowDay;
   const bound=r.slope>0?limits?.max??null:r.slope<0?limits?.min??null:null;
   if(bound!==null&&level!=="alert"&&r.slope!==0){const days=(bound-projected)/r.slope;if(days>0&&days<=180){daysToLimit=Math.round(days);reasons.push(`Tendência atinge ${bound} ${series.unit} em cerca de ${daysToLimit} dias`);if(level==="ok")level="attention";}}
   if(changePercent!==null&&Math.abs(changePercent)>=15){reasons.push(`Variação de ${changePercent}% desde o primeiro registro`);if(level==="ok")level="attention";}
  }
 }else if(level==="ok"){level="insufficient";reasons.push("Menos de 3 medições em 7 dias ou mais");}
 return {key:series.key,label:series.label,unit:series.unit,samples:points.length,latest,slopePer30Days,changePercent,limits,daysToLimit,level,reasons};
}
export function assetConditionTrends(rows:readonly Series[],asset:Asset,now:string){
 const trends=rows.map(s=>conditionTrend(s,asset,now));
 const level:TrendLevel=trends.some(t=>t.level==="alert")?"alert":trends.some(t=>t.level==="attention")?"attention":trends.every(t=>t.level==="insufficient")?"insufficient":"ok";
 return {level,trends,technicalReviewRequired:true as const};
}
