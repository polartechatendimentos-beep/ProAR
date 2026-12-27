import {businessWebsite,emptyProspectContact,parseProspectContact,type ProspectContact} from "./chatdesk-prospect-contact.ts";
export const prospectSegments = [
  {label:"Clínicas odontológicas", tags:['["amenity"="dentist"]','["healthcare"="dentist"]']},
  {label:"Clínicas médicas", tags:['["amenity"="clinic"]','["healthcare"="clinic"]','["healthcare"="doctor"]']},
  {label:"Hospitais", tags:['["amenity"="hospital"]','["healthcare"="hospital"]']},
  {label:"Drogarias", tags:['["amenity"="pharmacy"]']},
  {label:"Supermercados", tags:['["shop"="supermarket"]']},
  {label:"Academias", tags:['["leisure"="fitness_centre"]']},
  {label:"Restaurantes", tags:['["amenity"="restaurant"]']},
  {label:"Hotéis", tags:['["tourism"="hotel"]']},
  {label:"Escolas", tags:['["amenity"="school"]']},
  {label:"Concessionárias", tags:['["shop"="car"]']},
] as const;
export type ProspectResult = { id:string; name:string; city:string; distance:number; source:string; status:"revisar"; contact?:ProspectContact };
export function distanceKm(aLat:number,aLon:number,bLat:number,bLon:number) {
  const rad=Math.PI/180;
  const h=Math.sin((bLat-aLat)*rad/2)**2+Math.cos(aLat*rad)*Math.cos(bLat*rad)*Math.sin((bLon-aLon)*rad/2)**2;
  return 6371.0088*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}
export const normalizeProspect = (v:string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase().replace(/\s+/g," ");
export function validCoordinates(lat:number,lon:number) {return Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;}
export function buildProspectQuery(tags:readonly string[],lat:number,lon:number,radius:number) {
  return "[out:json][timeout:20];("+tags.map(t=>"nwr(around:"+radius*1000+","+lat+","+lon+")"+t+'["name"];').join("")+");out center;";
}
/** Dados comerciais públicos do elemento cartográfico. Nunca são validados como WhatsApp ou autorizados para contato. */
export function prospectPublicContact(tags:Record<string,string>|undefined,source:string):ProspectContact|undefined {
 const website=businessWebsite(tags?.["contact:website"]||tags?.website);
 // Valida cada campo independentemente; um telefone inválido não descarta site/e-mail.
 const draft={...emptyProspectContact,source};
 const valid=(field:"phone"|"email",value:unknown)=>{try{return parseProspectContact({...draft,[field]:typeof value==="string"?value:""})[field];}catch{return "";}};
 const phone=valid("phone",tags?.["contact:phone"]||tags?.phone),email=valid("email",tags?.["contact:email"]||tags?.email);
 return website||phone||email?{...draft,website,phone,email}:undefined;
}
type OsmElement = {type?:string;id?:number;lat?:number;lon?:number;center?:{lat:number;lon:number};tags?:Record<string,string>};
export function parseProspectResults(elements:OsmElement[],lat:number,lon:number,radius:number,limit:number,includeContacts=false):ProspectResult[] {
  const candidates:ProspectResult[]=[];
  for(const item of elements){
    const name=item.tags?.name?.trim();
    const y=item.lat??item.center?.lat,x=item.lon??item.center?.lon;
    if(!name||!["node","way","relation"].includes(item.type||"")||!Number.isSafeInteger(item.id)||typeof y!=="number"||typeof x!=="number"||!validCoordinates(y,x))continue;
    const distance=distanceKm(lat,lon,y,x);
    if(distance>radius)continue;
    const source="https://www.openstreetmap.org/"+item.type+"/"+item.id;
    const website=businessWebsite(item.tags?.["contact:website"]||item.tags?.website);
    const contact=includeContacts?prospectPublicContact(item.tags,source):website?{...emptyProspectContact,website,source}:undefined;
    candidates.push({id:"osm:"+item.type+":"+item.id,name:name.slice(0,160),city:(item.tags?.["addr:city"]||item.tags?.["addr:municipality"]||"Município a conferir").slice(0,120),distance:Math.floor(distance*100)/100,source,status:"revisar",...(contact?{contact}:{})});
  }
  const ids=new Set<string>();
  return candidates.sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id)).filter(l=>{if(ids.has(l.id))return false;ids.add(l.id);return true;}).slice(0,limit);
}
