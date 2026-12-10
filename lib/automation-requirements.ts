// Triage only: identify textual references, never infer that a requirement is mandatory.
export const requirementRules=[
 ["federal","CND Federal",/tributos federais|divida ativa da uniao|certidao conjunta/],
 ["estadual","CND Estadual",/regularidade (?:fiscal |tributaria )?estadual|certidao.{0,80}(?:estadual|estado)/],
 ["municipal","CND Municipal",/regularidade (?:fiscal |tributaria )?municipal|certidao.{0,80}municipal/],
 ["fgts","FGTS",/\bfgts\b|certificado de regularidade do fundo/],
 ["cndt","Trabalhista",/\bcndt\b|debitos trabalhistas/],
 ["conselho","CREA / CFT",/\bcrea\b|\bcft\b|conselho (?:regional|federal) de/],
 ["art","ART",/\bart\b|\btrt\b|anotacao de responsabilidade tecnica/],
 ["atestado","Atestado técnico",/atestado.{0,80}(?:capacidade|tecnic)|acervo tecnico/],
 ["balanco","Balanço Patrimonial",/balanco patrimonial|demonstracoes contabeis/],
 ["dre","DRE",/\bdre\b|demonstracao do resultado/],
 ["indices","Índices econômico-financeiros",/liquidez (?:geral|corrente)|solvencia geral|indices economico/],
 ["prazo","Prazos",/prazo.{0,80}(?:proposta|recurso|entrega|execucao|habilitacao)|data.{0,60}(?:sessao|abertura)|\b\d+\s+dias\s+(?:uteis|corridos)\b/],
 ["garantia","Garantias",/garantia.{0,80}(?:contratual|proposta|execucao)|seguro garantia/],
 ["julgamento","Critério de julgamento",/menor preco|maior desconto|criterio de julgamento/],
 ["vistoria","Vistoria",/vistoria|visita tecnica/],
 ["qualificacao","Qualificação técnica",/qualificacao tecnica|responsavel tecnico|\bpmoc\b|\bnr[- ]?10\b|\bnr[- ]?35\b/]
] as const;
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export function extractRequirements(text:string){
 if(typeof text!=="string"||text.length>250000)throw Error("Texto inválido.");
 const pages=text.split(/\[Página (\d+)\]/g);
 const result:{key:string;category:string;page:number|null;excerpt:string}[]=[];
 const blocks=pages.length>1?Array.from({length:Math.floor(pages.length/2)},(_,i)=>({page:Number(pages[i*2+1]),text:pages[i*2+2]})):[{page:null,text}];
 for(const block of blocks){
  // Match on bounded adjacent fragments to avoid crossing whole pages.
  const lines=block.text.replace(/\s+/g," ").trim();
  for(let start=0;start<lines.length;start+=240){
   const excerpt=lines.slice(start,start+400).trim();
   if(excerpt.length<15)continue;
   const normalized=norm(excerpt);
   for(const [key,category,rule] of requirementRules){
    if(rule.test(normalized)&&!result.some(r=>r.key===key&&r.page===block.page)){
     result.push({key,category,page:block.page&&Number.isInteger(block.page)&&block.page<=100000?block.page:null,excerpt});
     if(result.length>=120)return {items:result,truncated:true};
    }
   }
  }
 }
 return {items:result,truncated:false};
}
