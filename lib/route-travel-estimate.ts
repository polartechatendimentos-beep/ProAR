import {distanceMeters} from "./work-routes.ts";

/**
 * V80 — distâncias, tempos de deslocamento e sugestão de ordem das visitas.
 * Coordenadas vêm somente de check-ins GPS confiáveis já registrados em OS anteriores do
 * mesmo cliente e endereço (sem geocodificação externa). Distância = linha reta × fator
 * viário; tempo = velocidade média urbana. São estimativas sem trânsito: a agenda e o
 * cliente continuam definindo a ordem.
 */
type Row=Record<string,unknown>;
export type Point={latitude:number;longitude:number};
export const roadFactor=1.35;
export const urbanSpeedKmh=28;
const maxAccuracyMeters=150;
const norm=(v:unknown)=>typeof v==="string"?v.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/\s+/g," ").trim():"";
export const locationKey=(o:Row)=>{const c=typeof o.customerId==="string"&&o.customerId.trim()?"id:"+o.customerId.trim():"cli:"+norm(o.client);const a=norm(o.address);return a&&c.length>4?c+"|"+a:null;};
const gps=(v:unknown):Point|null=>{const p=v as {latitude?:unknown;longitude?:unknown;accuracy?:unknown}|undefined;
 return p&&typeof p.latitude==="number"&&typeof p.longitude==="number"&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&Math.abs(p.latitude)<=90&&Math.abs(p.longitude)<=180&&!(p.latitude===0&&p.longitude===0)&&typeof p.accuracy==="number"&&p.accuracy>=0&&p.accuracy<=maxAccuracyMeters?{latitude:p.latitude,longitude:p.longitude}:null;};
const median=(xs:number[])=>{const s=[...xs].sort((a,b)=>a-b),m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;};

/** Learned coordinates per customer+address, from up to the 10 latest reliable check-ins; spread over 300 m is discarded. */
export function learnedLocations(orders:readonly Row[]){
 const byKey=new Map<string,{at:string;point:Point}[]>();
 for(const o of orders){const key=o&&locationKey(o),p=o&&gps(o.checkInGps);if(!key||!p)continue;const list=byKey.get(key)??[];list.push({at:String((o.checkInGps as Row).capturedAt??""),point:p});byKey.set(key,list);}
 const result=new Map<string,Point&{samples:number}>();
 for(const [key,list] of byKey){
  const recent=list.sort((a,b)=>b.at.localeCompare(a.at)).slice(0,10).map(x=>x.point);
  const center={latitude:median(recent.map(p=>p.latitude)),longitude:median(recent.map(p=>p.longitude))};
  if(recent.some(p=>distanceMeters(p,center)>300))continue;
  result.set(key,{...center,samples:recent.length});
 }
 return result;
}
export function travelLeg(a:Point,b:Point){
 const km=distanceMeters(a,b)*roadFactor/1000;
 return {km:Math.round(km*10)/10,minutes:Math.max(1,Math.round(km/urbanSpeedKmh*60))};
}
const total=(points:Point[],order:number[])=>order.slice(1).reduce((sum,idx,i)=>sum+distanceMeters(points[order[i]],points[idx]),0);
/** Nearest neighbour from the first stop, refined with 2-opt; the first stop stays fixed. */
export function shortestOrder(points:Point[]){
 if(points.length<3)return points.map((_,i)=>i);
 const rest=new Set(points.map((_,i)=>i).slice(1)),order=[0];
 while(rest.size){const last=points[order[order.length-1]];let best=-1,dist=Infinity;for(const i of rest){const d=distanceMeters(last,points[i]);if(d<dist){dist=d;best=i;}}order.push(best);rest.delete(best);}
 for(let improved=true,guard=0;improved&&guard<50;guard++){improved=false;
  for(let i=1;i<order.length-1;i++)for(let k=i+1;k<order.length;k++){const next=[...order.slice(0,i),...order.slice(i,k+1).reverse(),...order.slice(k+1)];if(total(points,next)+1<total(points,order)){order.splice(0,order.length,...next);improved=true;}}}
 return order;
}

export type TravelStop={id:string;start:number|null;end:number|null;key:string|null};
export function routeTravel(stops:readonly TravelStop[],locations:Map<string,Point&{samples:number}>){
 const located=stops.map(s=>s.key?locations.get(s.key)??null:null);
 const legs=stops.slice(1).map((s,i)=>{const a=located[i],b=located[i+1];if(!a||!b)return {from:stops[i].id,to:s.id,km:null,minutes:null,gapMinutes:null,tight:false};
  const leg=travelLeg(a,b),gap=stops[i].end!==null&&s.start!==null?s.start-stops[i].end!:null;
  return {from:stops[i].id,to:s.id,...leg,gapMinutes:gap,tight:gap!==null&&gap<leg.minutes};});
 const complete=legs.every(l=>l.km!==null);
 const scheduledKm=complete?Math.round(legs.reduce((s,l)=>s+(l.km??0),0)*10)/10:null;
 let suggestion:{order:string[];km:number;savedKm:number}|null=null;
 if(complete&&stops.length>=3&&stops.length<=12){
  const points=located as Point[],order=shortestOrder(points);
  const km=Math.round(total(points,order)*roadFactor/100)/10;
  if(scheduledKm!==null&&scheduledKm-km>=1)suggestion={order:order.map(i=>stops[i].id),km,savedKm:Math.round((scheduledKm-km)*10)/10};
 }
 return {legs,locatedStops:located.filter(Boolean).length,scheduledKm,scheduledMinutes:complete?legs.reduce((s,l)=>s+(l.minutes??0),0):null,tightLegs:legs.filter(l=>l.tight).length,suggestion,estimate:"linha reta × fator viário, sem trânsito" as const};
}
