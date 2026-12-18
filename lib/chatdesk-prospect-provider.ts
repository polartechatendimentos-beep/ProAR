import {normalizeProspect,validCoordinates} from "./chatdesk-prospect.ts";

// Servidores públicos cuja política proíbe uso em aplicativos comerciais.
// O principal (overpass-api.de, FOSSGIS) diz que uso comercial vai contra a política "em quase todos os casos",
// e o Nominatim público não deve ser embutido como busca genérica de lugares.
const forbiddenHosts=["overpass-api.de","nominatim.openstreetmap.org","overpass.kumi.systems"];
const forbiddenSuffixes=[".openstreetmap.org",".openstreetmap.fr",".overpass-api.de"];

export function prospectProviderUrl(value:string|undefined){
  if(!value)return null;
  try{
    const url=new URL(value);
    const host=url.hostname.toLowerCase();
    if(url.protocol!=="https:"||url.username||url.password)return null;
    if(forbiddenHosts.includes(host)||forbiddenSuffixes.some(s=>host.endsWith(s)))return null;
    return url;
  }catch{return null;}
}

// Contato exigido pelos provedores para identificar o aplicativo: URL https ou e-mail.
export function prospectContact(value:string|undefined){
  const v=(value||"").trim();
  if(!v||v.length>200||/[\s()<>"\\]/.test(v))return null;
  if(/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(v))return v;
  try{const url=new URL(v);return url.protocol==="https:"&&!url.username&&!url.password?url.toString():null;}catch{return null;}
}

export function prospectUserAgent(contact:string){return "ProAR-Prospect/1.1 (+"+contact+")";}

const accentClasses:Record<string,string>={a:"aáàâãAÁÀÂÃ",e:"eéêEÉÊ",i:"iíIÍ",o:"oóôõOÓÔÕ",u:"uúüUÚÜ",c:"cçCÇ"};

// Expressão que aceita o nome com ou sem acento ("Sao Jose" encontra "São José").
export function cityNamePattern(city:string){
  const base=normalizeProspect(city);
  let out="";
  for(const ch of base){
    if(accentClasses[ch])out+="["+accentClasses[ch]+"]";
    else if(ch===" ")out+=" ";
    else if(/[a-z0-9]/.test(ch))out+="["+ch+ch.toUpperCase()+"]";
    else if(ch==="-"||ch==="'"||ch===".")out+="\\\\"+ch;
    else return null;
  }
  return out?"^"+out+"$":null;
}

// Localiza o município pelo próprio Overpass, sem depender do Nominatim público.
export function buildCityQuery(city:string,uf:string){
  const pattern=cityNamePattern(city);
  if(!pattern||!/^[A-Z]{2}$/.test(uf))return null;
  return '[out:json][timeout:20];area["ISO3166-2"="BR-'+uf+'"]["admin_level"="4"]->.uf;relation["boundary"="administrative"]["admin_level"="8"]["name"~"'+pattern+'"](area.uf);out tags center;';
}

type CityElement={type?:string;id?:number;center?:{lat:number;lon:number};tags?:Record<string,string>};
export function parseCityCenter(elements:CityElement[],city:string){
  const wanted=normalizeProspect(city);
  const matches=elements.filter(e=>e.type==="relation"&&normalizeProspect(e.tags?.name||"")===wanted&&e.center&&validCoordinates(e.center.lat,e.center.lon));
  if(matches.length!==1)return null;
  return {lat:matches[0].center!.lat,lon:matches[0].center!.lon};
}

// Cache curto em memória: a mesma consulta repetida não volta ao servidor público.
const cache=new Map<string,{at:number;value:unknown}>();
export const prospectCacheMs=6*60*60*1000;
export function cachedProspect<T>(key:string,now=Date.now()):T|undefined{
  const hit=cache.get(key);
  if(!hit)return undefined;
  if(now-hit.at>prospectCacheMs){cache.delete(key);return undefined;}
  return hit.value as T;
}
export function storeProspect(key:string,value:unknown,now=Date.now()){
  if(cache.size>=200){const oldest=cache.keys().next().value;if(oldest!==undefined)cache.delete(oldest);}
  cache.set(key,{at:now,value});
}
