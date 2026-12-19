import {distanceMeters} from "./work-routes.ts";

/**
 * V80 — distâncias e tempos de deslocamento na ordem das visitas marcadas.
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
/** Treat invalid placeholders as missing; a textual address is not geocoding. */
export function plausibleRouteAddress(value:unknown):string|null{
 if(typeof value!=="string")return null;
 const address=value.trim(),label=norm(address);
 if(!address||address.length>220||!/[\p{L}]/u.test(address)||/[|\p{Cc}]/u.test(value)||
  /^(n[.\/ ]?a[.]?|s[.\/ ]?n[.]?|local cadastrado|endereco (nao informado|pendente|a confirmar)|sem endereco|nao informado|a combinar|a definir|a confirmar|pendente|undefined|null|teste)$/.test(label))return null;
 return address;
}
export const locationKey=(o:Row)=>{
 const customer=typeof o.customerId==="string"?o.customerId.trim():"";
 const address=plausibleRouteAddress(o.address);
 return customer&&address?JSON.stringify([customer,norm(address)]):null;
};
const gps=(v:unknown):Point|null=>{const p=v as {latitude?:unknown;longitude?:unknown;accuracy?:unknown}|undefined;
 return p&&typeof p.latitude==="number"&&typeof p.longitude==="number"&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&Math.abs(p.latitude)<=90&&Math.abs(p.longitude)<=180&&!(p.latitude===0&&p.longitude===0)&&typeof p.accuracy==="number"&&p.accuracy>=0&&p.accuracy<=maxAccuracyMeters?{latitude:p.latitude,longitude:p.longitude}:null;};
const median=(xs:number[])=>{const s=[...xs].sort((a,b)=>a-b),m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;};

/** Learned coordinates per customer+address, from up to the 10 latest reliable check-ins; spread over 300 m is discarded. */
export function learnedLocations(orders:readonly Row[]){
 const byKey=new Map<string,{at:string;point:Point}[]>();
 for(const o of orders){const key=o&&locationKey(o),p=o&&o.status==="Concluída"&&gps(o.checkInGps);if(!key||!p)continue;const at=(o.checkInGps as Row).capturedAt;
  if(typeof at!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at)||
   !Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at)continue;
  const list=byKey.get(key)??[];list.push({at,point:p});byKey.set(key,list);}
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
export type TravelStop={id:string;start:number|null;end:number|null;key:string|null};
export function routeTravel(stops:readonly TravelStop[],locations:Map<string,Point&{samples:number}>){
 const located=stops.map(s=>s.key?locations.get(s.key)??null:null);
 const legs=stops.slice(1).map((s,i)=>{const a=located[i],b=located[i+1];if(!a||!b)return {from:stops[i].id,to:s.id,km:null,minutes:null,gapMinutes:null,tight:false};
  const leg=travelLeg(a,b),gap=stops[i].end!==null&&s.start!==null?s.start-stops[i].end!:null;
  return {from:stops[i].id,to:s.id,...leg,gapMinutes:gap,tight:gap!==null&&gap<leg.minutes};});
 const complete=stops.length>0&&located.every(Boolean);
 const scheduledKm=complete?Math.round(legs.reduce((s,l)=>s+(l.km??0),0)*10)/10:null;
 return {legs,locatedStops:located.filter(Boolean).length,scheduledKm,scheduledMinutes:complete?legs.reduce((s,l)=>s+(l.minutes??0),0):null,tightLegs:legs.filter(l=>l.tight).length,unmeasuredLegs:legs.filter(l=>l.minutes===null||l.gapMinutes===null).length,estimate:"linha reta × fator viário, sem trânsito" as const};
}
