import { NextRequest, NextResponse } from "next/server";
import { chatAccess } from "@/lib/chatdesk-store";
import { sessionFromRequest } from "@/lib/permissions";
import { prospectSegments, normalizeProspect, validCoordinates, buildProspectQuery, parseProspectResults } from "@/lib/chatdesk-prospect";
import { prospectProviderUrl, prospectContact, prospectUserAgent, buildCityQuery, parseCityCenter, cachedProspect, storeProspect } from "@/lib/chatdesk-prospect-provider";
export const runtime="nodejs";
export const maxDuration=45;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const states=new Set("AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" "));
const stateNames:Record<string,string>={AC:"Acre",AL:"Alagoas",AP:"Amapá",AM:"Amazonas",BA:"Bahia",CE:"Ceará",DF:"Distrito Federal",ES:"Espírito Santo",GO:"Goiás",MA:"Maranhão",MT:"Mato Grosso",MS:"Mato Grosso do Sul",MG:"Minas Gerais",PA:"Pará",PB:"Paraíba",PR:"Paraná",PE:"Pernambuco",PI:"Piauí",RJ:"Rio de Janeiro",RN:"Rio Grande do Norte",RS:"Rio Grande do Sul",RO:"Rondônia",RR:"Roraima",SC:"Santa Catarina",SP:"São Paulo",SE:"Sergipe",TO:"Tocantins"};
let inFlight=0;
type Place={lat?:string;lon?:string;address?:{city?:string;town?:string;municipality?:string;village?:string;state?:string;country_code?:string;"ISO3166-2-lvl4"?:string};addresstype?:string;name?:string};
export async function GET(request:NextRequest){
  const access=chatAccess(request);
  if(!access?.actor.admin)return reply({error:"Somente administradores da empresa podem consultar o radar."},sessionFromRequest(request)?403:401);
  const q=request.nextUrl.searchParams;
  const segment=prospectSegments.find(s=>s.label===q.get("segment"));
  const match=(q.get("city")||"").trim().match(/^([\p{L}\p{M} .'-]{2,90})\s*[-,/]\s*([A-Za-z]{2})$/u);
  const radius=Number(q.get("radius")),limit=Number(q.get("limit"));
  const includeContacts=q.get("includeContacts")==="true";
  if(!segment||!match||!states.has(match[2].toUpperCase())||!Number.isInteger(radius)||radius<10||radius>250||![25,50,100,250,500].includes(limit))return reply({error:"Selecione um segmento do radar, informe cidade - UF, raio de 10 a 250 km e limite válido."},400);
  // O Overpass precisa permitir uso comercial (ex.: Private.coffee). O geocodificador é opcional:
  // sem ele, o município é localizado pelo próprio Overpass, sem usar o Nominatim público.
  const overpass=prospectProviderUrl(process.env.PROSPECT_OVERPASS_URL),contact=prospectContact(process.env.PROSPECT_CONTACT);
  const geocoder=process.env.PROSPECT_GEOCODER_URL?prospectProviderUrl(process.env.PROSPECT_GEOCODER_URL):null;
  if(!overpass||!contact||(process.env.PROSPECT_GEOCODER_URL&&!geocoder))return reply({error:"Radar ainda não configurado. Informe um servidor de mapas que autorize uso comercial e o contato de identificação do aplicativo."},503);
  const city=match[1].trim(),uf=match[2].toUpperCase();
  const key=[segment.label,normalizeProspect(city),uf,radius,limit,includeContacts?"contact-review":"website-only"].join("|");
  const cached=cachedProspect<Record<string,unknown>>(key);
  if(cached)return reply({...cached,cached:true});
  if(inFlight>=2)return reply({error:"Já há buscas em andamento. Aguarde alguns segundos e tente de novo."},429);
  inFlight++;
  try{
    const headers={"Accept":"application/json","User-Agent":prospectUserAgent(contact)};
    const cityKey="city|"+normalizeProspect(city)+"|"+uf;
    let center=cachedProspect<{lat:number;lon:number}>(cityKey)||null;
    if(!center&&geocoder){
      geocoder.searchParams.set("city",city);geocoder.searchParams.set("state",stateNames[uf]);geocoder.searchParams.set("country","Brasil");geocoder.searchParams.set("countrycodes","br");geocoder.searchParams.set("format","jsonv2");geocoder.searchParams.set("addressdetails","1");geocoder.searchParams.set("limit","5");
      const geo=await fetch(geocoder,{headers,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
      if(!geo.ok)throw Error("geocoder");
      const places=await geo.json() as Place[];
      if(!Array.isArray(places))throw Error("geocoder schema");
      const place=places.find(p=>p.address?.country_code==="br"&&["city","town","municipality","village","administrative"].includes(p.addresstype||"")&&(p.address?.["ISO3166-2-lvl4"]==="BR-"+uf||normalizeProspect(p.address?.state||"")===normalizeProspect(stateNames[uf]))&&[p.name,p.address?.city,p.address?.town,p.address?.municipality,p.address?.village].some(v=>v&&normalizeProspect(v)===normalizeProspect(city)));
      if(!place)return reply({error:"Município não identificado com segurança. Confira a cidade e a UF."},422);
      const lat=Number(place.lat),lon=Number(place.lon);
      if(!place.lat||!place.lon||!validCoordinates(lat,lon))throw Error("coordinates");
      center={lat,lon};
    }else if(!center){
      const cityQuery=buildCityQuery(city,uf);
      if(!cityQuery)return reply({error:"Município não identificado com segurança. Confira a cidade e a UF."},422);
      const found=await fetch(overpass,{method:"POST",headers:{...headers,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({data:cityQuery}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
      if(!found.ok)throw Error("overpass city");
      const cityData=await found.json();
      if(!Array.isArray(cityData.elements)||cityData.remark)throw Error("incomplete city");
      center=parseCityCenter(cityData.elements,city);
      if(!center)return reply({error:"Município não identificado com segurança. Confira a cidade e a UF."},422);
    }
    if(!center)throw Error("center");
    storeProspect(cityKey,center);
    const {lat,lon}=center;
    const query=buildProspectQuery(segment.tags,lat,lon,radius);
    const response=await fetch(overpass,{method:"POST",headers:{...headers,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({data:query}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(25000)});
    if(!response.ok)throw Error("overpass");
    const data=await response.json();
    if(!Array.isArray(data.elements)||data.remark)throw Error("incomplete");
    const items=parseProspectResults(data.elements,lat,lon,radius,limit,includeContacts);
    const body={items,source:"OpenStreetMap · ODbL",center:{lat,lon,city:city+" - "+uf},radiusKm:radius,coverage:"partial",note:"Resultados de uma base colaborativa; não constituem um censo. Distâncias em linha reta. Município e dados comerciais públicos precisam de conferência. Telefone informado não comprova WhatsApp nem autorização de contato."};
    storeProspect(key,body);
    return reply(body);
  }catch{return reply({error:"A consulta ao provedor geográfico falhou ou ficou incompleta. Nenhum resultado simulado foi retornado."},502);}
  finally{inFlight--;}
}
