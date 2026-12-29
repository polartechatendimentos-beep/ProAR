export const searchText=(value:unknown)=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
export function hvacRelevant(value:string){
 const text=searchText(value);
 // Explicit climatization terms take precedence, including mixed procurement lots.
 if(/\b(?:ar condicionado[s]?|ares condicionados?)\b|\bcondicionadores? de ar\b|climatiz|\bpmoc\b|\bhvac\b|\bsplit\b|piso teto|evaporador|condensador|chiller|\bvrf\b|fan coil|fluido refrigerante|gas refrigerante|compressor frigorifico|ventilacao mecanica|exaustao/.test(text))return true;
 // "Refrigerantes" (beverages), refrigerated food and medical processing cassettes
 // do not constitute evidence of an HVAC contract.
 if(/\b(?:restaurante[s]?|refeicoes|bebidas|leite|alimento[s]?|pasteurizado|processamento de tecidos|histologia)\b/.test(text))return false;
 return /\brefrigeracao\b|\bcamaras? frigorificas?\b|\b(?:manutencao|instalacao|reparo)\b.{0,80}\b(?:refrigerador|freezer|frigorifico)\b|\bcassete\b.{0,60}\b(?:btu|btus|climatizacao)\b|\b(?:btu|btus)\b.{0,60}\bcassete\b/.test(text);
}
export function tenderSearchMatches(object:string,searchable:string,query=""){
 if(!hvacRelevant(object))return false;
 const q=searchText(query);if(!q)return true;
 if(/^(ar condicionado|ar condicionados|climatizacao|climatizadores|refrigeracao|hvac|manutencao de ar condicionado|servicos de climatizacao)$/.test(q))return true;
 const text=searchText(searchable);
 return q.split(" ").every(term=>text.includes(term));
}
export function pncpProposalQuery(end:string,uf:string,modality:number,page:number,municipality?:string){
 const query=new URLSearchParams({dataFinal:end,codigoModalidadeContratacao:String(modality),uf,pagina:String(page),tamanhoPagina:"50"});
 if(municipality)query.set("codigoMunicipioIbge",municipality);return query;
}
export function withinTenderWindow(closing:string|undefined,published:string|undefined,start:number,end:number,municipal=false){
 const deadline=Date.parse(procurementDateIso(closing)??"");if(Number.isFinite(deadline))return deadline>=start&&deadline<=end;
 const publication=Date.parse(procurementDateIso(published)??"");return municipal||(Number.isFinite(publication)&&publication>=start-366*86400000);
}

/** PNCP civil timestamps without an offset refer to Brazilian local procurement time. */
export function procurementDateIso(value:string|undefined){
 if(!value)return undefined;
 const input=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value)?value+"-03:00":value;
 const millis=Date.parse(input);return Number.isFinite(millis)?new Date(millis).toISOString():undefined;
}

export type HvacCategory="servicos"|"equipamentos"|"revisao";
export function hvacCategory(value:string):HvacCategory{
 const text=searchText(value);
 if(!hvacRelevant(value))return "revisao";
 // Contratos de frotas e objetos amplos são mantidos para revisão, não classificados como serviços HVAC.
 if(/\b(?:gestao|gerenciamento|administracao)\b.{0,100}\bfrota\b|\b(?:automoveis|motocicletas|caminhoes)\b/.test(text))return "revisao";
 const service=/\b(?:instalacao|desinstalacao|manutencao|higienizacao|limpeza|recarga|pmoc|assistencia tecnica|reparo|conserto)\b/.test(text);
 const purchase=/\b(?:aquisicao|fornecimento|compra|equipamentos|pecas|materiais|acessorios)\b/.test(text);
 if(service&&(!/^(?:aquisicao|compra) de\b/.test(text)||/\b(?:prestacao|contratacao) de servicos\b/.test(text)))return "servicos";
 if(purchase)return "equipamentos";
 return "revisao";
}
