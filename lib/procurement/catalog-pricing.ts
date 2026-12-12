export type CatalogRecord={id:string;name:string;kind:"Produto"|"Serviço";status?:string;description?:string;unitOfMeasure?:string;value?:number;cost?:number};
export type CatalogCandidate={key:string;name:string;kind:CatalogRecord["kind"];unit:string;price:number|null;cost:number|null;relevance:number};
const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const ignored=new Set(["de","da","do","das","dos","para","com","em","e","a","o","um","uma"]);
const tokens=(value:string)=>[...new Set(normalize(value).split(" ").filter(word=>word.length>=2&&!ignored.has(word)))];
const amount=(n:unknown)=>typeof n==="number"&&Number.isFinite(n)&&n>0&&n<=1e9?Math.round(n*100)/100:null;
export function catalogCandidates(records:CatalogRecord[],description:string,query=""):CatalogCandidate[]{
 const target=tokens(description),search=tokens(query);
 return records.filter(r=>r.id&&r.name.trim()&&!["inativo","cancelado","bloqueado","excluido"].includes(normalize(r.status||""))).map(r=>{
  const name=tokens(r.name),all=new Set(tokens(r.name+" "+(r.description||"")));
  const relevance=target.reduce((sum,token)=>sum+(name.includes(token)?3:all.has(token)?1:0),0);
  return {key:r.kind+":"+r.id,name:r.name,kind:r.kind,unit:r.unitOfMeasure?.trim()||"",price:amount(r.value),cost:amount(r.cost),relevance,matches:search.every(t=>all.has(t)||[...all].some(word=>word.startsWith(t)))};
 }).filter(r=>r.matches&&(search.length>0||r.relevance>0)).sort((a,b)=>b.relevance-a.relevance||a.name.localeCompare(b.name,"pt-BR")).slice(0,30).map(({matches:_,...r})=>r);
}
export function catalogUnitMatches(catalogUnit:string,tenderUnit:string){
 const unit=(value:string)=>{const n=normalize(value);return ["un","und","unidade","unidades"].includes(n)?"un":n;};
 return Boolean(unit(catalogUnit)&&unit(tenderUnit)&&unit(catalogUnit)===unit(tenderUnit));
}
