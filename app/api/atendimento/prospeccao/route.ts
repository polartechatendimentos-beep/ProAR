import { NextRequest, NextResponse } from "next/server";
import { chatAccess } from "@/lib/chatdesk-store";
import { sessionFromRequest } from "@/lib/permissions";
import { prospectSegments, normalizeProspect, validCoordinates, buildProspectQuery, parseProspectResults } from "@/lib/chatdesk-prospect";
export const runtime="nodejs";
export const maxDuration=45;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const states=new Set("AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" "));
const stateNames:Record<string,string>={AC:"Acre",AL:"Alagoas",AP:"Amapá",AM:"Amazonas",BA:"Bahia",CE:"Ceará",DF:"Distrito Federal",ES:"Espírito Santo",GO:"Goiás",MA:"Maranhão",MT:"Mato Grosso",MS:"Mato Grosso do Sul",MG:"Minas Gerais",PA:"Pará",PB:"Paraíba",PR:"Paraná",PE:"Pernambuco",PI:"Piauí",RJ:"Rio de Janeiro",RN:"Rio Grande do Norte",RS:"Rio Grande do Sul",RO:"Rondônia",RR:"Roraima",SC:"Santa Catarina",SP:"São Paulo",SE:"Sergipe",TO:"Tocantins"};
function configuredUrl(value:string|undefined){
  if(!value)return null;
  try{const url=new URL(value);if(url.protocol!=="https:"||url.username||url.password||url.hostname==="nominatim.openstreetmap.org"||url.hostname==="overpass-api.de"||url.hostname.endsWith(".openstreetmap.org")||url.hostname.endsWith(".openstreetmap.fr")||url.hostname==="overpass.kumi.systems")return null;return url;}catch{return null;}
}
type Place={lat?:string;lon?:string;address?:{city?:string;town?:string;municipality?:string;village?:string;state?:string;country_code?:string;"ISO3166-2-lvl4"?:string};addresstype?:string;name?:string};
export async function GET(request:NextRequest){
  const access=chatAccess(request);
  if(!access?.actor.admin)return reply({error:"Somente administradores da empresa podem consultar o radar."},sessionFromRequest(request)?403:401);
  const q=request.nextUrl.searchParams;
  const segment=prospectSegments.find(s=>s.label===q.get("segment"));
  const match=(q.get("city")||"").trim().match(/^([\p{L}\p{M} .'-]{2,90})\s*[-,/]\s*([A-Za-z]{2})$/u);
  const radius=Number(q.get("radius")),limit=Number(q.get("limit"));
  if(!segment||!match||!states.has(match[2].toUpperCase())||!Number.isInteger(radius)||radius<10||radius>250||![25,50,100,250,500].includes(limit))return reply({error:"Selecione um segmento do radar, informe cidade - UF, raio de 10 a 250 km e limite válido."},400);
  const geocoder=configuredUrl(process.env.PROSPECT_GEOCODER_URL),overpass=configuredUrl(process.env.PROSPECT_OVERPASS_URL);
  if(!geocoder||!overpass)return reply({error:"Radar ainda não configurado. É necessário contratar ou hospedar provedores geográficos autorizados."},503);
  const city=match[1].trim(),uf=match[2].toUpperCase();
  try{
    geocoder.searchParams.set("city",city);geocoder.searchParams.set("state",stateNames[uf]);geocoder.searchParams.set("country","Brasil");geocoder.searchParams.set("countrycodes","br");geocoder.searchParams.set("format","jsonv2");geocoder.searchParams.set("addressdetails","1");geocoder.searchParams.set("limit","5");
    const headers={"Accept":"application/json","User-Agent":"ProAR-Prospect/1.0"};
    const geo=await fetch(geocoder,{headers,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
    if(!geo.ok)throw Error("geocoder");
    const places=await geo.json() as Place[];
    if(!Array.isArray(places))throw Error("geocoder schema");
    const place=places.find(p=>p.address?.country_code==="br"&&["city","town","municipality","village","administrative"].includes(p.addresstype||"")&&(p.address?.["ISO3166-2-lvl4"]==="BR-"+uf||normalizeProspect(p.address?.state||"")===normalizeProspect(stateNames[uf]))&&[p.name,p.address?.city,p.address?.town,p.address?.municipality,p.address?.village].some(v=>v&&normalizeProspect(v)===normalizeProspect(city)));
    if(!place)return reply({error:"Município não identificado com segurança. Confira a cidade e a UF."},422);
    const lat=Number(place.lat),lon=Number(place.lon);
    if(!place.lat||!place.lon||!validCoordinates(lat,lon))throw Error("coordinates");
    const query=buildProspectQuery(segment.tags,lat,lon,radius);
    const response=await fetch(overpass,{method:"POST",headers:{...headers,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({data:query}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(25000)});
    if(!response.ok)throw Error("overpass");
    const data=await response.json();
    if(!Array.isArray(data.elements)||data.remark)throw Error("incomplete");
    const items=parseProspectResults(data.elements,lat,lon,radius,limit);
    return reply({items,source:"OpenStreetMap · ODbL",center:{lat,lon,city:city+" - "+uf},radiusKm:radius,coverage:"partial",note:"Resultados de uma base colaborativa; não constituem um censo. Distâncias em linha reta. Município pode precisar de conferência."});
  }catch{return reply({error:"A consulta ao provedor geográfico falhou ou ficou incompleta. Nenhum resultado simulado foi retornado."},502);}
}
