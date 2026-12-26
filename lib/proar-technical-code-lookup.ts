import {technicalCodes,technicalSources} from "./mobile-technical-library.ts";
type CodeEntry=(typeof technicalCodes)[number];
export type TechnicalCodeInput={brand:string;model:string;code:string};
export type CodeReference={title:string;url:string;checkedAt:string;family:string};
export type TechnicalCodeAnswer={status:"matched"|"incomplete"|"unverified"|"ambiguous"|"not_found";answer:string;references:CodeReference[];kind?:string;models?:string[];question?:string;notice:string};
const canon=(s:unknown)=>String(s??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toUpperCase();
const codeKey=(v:unknown)=>canon(v).replace(/\s/g,"");
const notice="Interpretação documental, não diagnóstico confirmado. Não autoriza reparo, recarga de gás ou substituição de peças. O técnico deve conferir a etiqueta, revisão e manual do equipamento.";
const refs=(entries:CodeEntry[])=>{
 const result:CodeReference[]=[];
 for(const row of entries){const source=technicalSources[row.source as keyof typeof technicalSources];if(source&&!result.some(r=>r.url===source.url&&r.family===row.family))result.push({...source,family:row.family});}
 return result.slice(0,8);
};
export const technicalLookupBrands=[...new Set(technicalCodes.map(x=>x.brand))].sort();
export function catalogCodeLookup(input:TechnicalCodeInput):TechnicalCodeAnswer{
 const brand=canon(input.brand),model=canon(input.model),code=codeKey(input.code);
 const base={notice};
 if(!brand||!code)return {...base,status:"incomplete",answer:"Informe a marca e o código exatamente como aparecem no aparelho.",references:[],question:"Qual é a marca, o código e o modelo da etiqueta?"};
 const candidates=technicalCodes.filter(r=>canon(r.brand)===brand&&codeKey(r.code)===code);
 if(!candidates.length)return {...base,status:"not_found",answer:"Não encontrei esse código para a marca no catálogo de referência. Não vou atribuir um significado sem fonte compatível.",references:[],question:"Pode confirmar a marca, o código e o modelo exato na etiqueta?"};
 if(!model)return {...base,status:"incomplete",answer:"Localizei referências para esse código, mas a interpretação depende do modelo exato.",references:refs(candidates),question:"Qual é o modelo exato escrito na etiqueta do equipamento?"};
 // Match the literal full model (case-insensitive) only; do not remove model
 // suffixes, punctuation, or infer applicability from a family or support FAQ.
 const matches=candidates.filter(r=>"coverage" in r&&r.coverage==="model-list"&&r.models?.some(m=>canon(m)===model)&&Object.hasOwn(technicalSources,r.source));
 if(!matches.length)return {...base,status:"unverified",answer:"Há referências para essa marca e código, porém não há cobertura comprovada para o modelo informado. Não é seguro interpretar o erro por outra série.",references:refs(candidates),question:"Confirme o código completo do modelo e consulte o manual correspondente."};
 const meanings=new Set(matches.map(r=>JSON.stringify([r.meaning,"kind" in r?r.kind:"fault"])));
 if(meanings.size!==1)return {...base,status:"ambiguous",answer:"As fontes disponíveis divergem para esse modelo e código. A equipe técnica precisa confirmar a revisão correta.",references:refs(matches)};
 const match=matches[0],kind="kind" in match?match.kind:"fault",models="models" in match?match.models:undefined;
 const kindLabel=kind==="status"?"Indicação de estado":kind==="protection"?"Proteção acionada":"Indicação de falha";
 return {...base,status:"matched",answer:kindLabel+": "+match.meaning+" Confira o manual e a unidade correspondente.",kind,models:models??[],references:refs(matches)};
}
export function codeQuestion(text:string){
 const value=text.trim();
 if(!value)return {brand:"",model:"",code:""};
 const normalized=canon(value);
 const brands=technicalLookupBrands.filter(brand=>new RegExp("(?:^|[^A-Z0-9])"+canon(brand).replace(/[.*+?^$(){}|[\]\\]/g,"\\$&")+"(?:$|[^A-Z0-9])").test(normalized));
 const rawCode=normalized.match(/\b(?:ERRO|CODIGO|FALHA|DISPLAY)\s*[:#-]?\s*([A-Z]{1,3}\s*\d{1,4}[A-Z]?|[A-Z]{2,4}|PISCA\s+\d+\s*X)\b/)?.[1]||"";
 const code=rawCode&&(/^\w{2,5}$|^[A-Z]{1,3}\s*\d{1,4}[A-Z]?$|^PISCA\s+\d+\s*X$/.test(rawCode))?rawCode:"";
 const brand=brands.length===1?brands[0]:"";
 const explicit=normalized.match(/\bMODELO\s*[:#=-]?\s*([A-Z0-9][A-Z0-9/._-]{2,59})/)?.[1]||"";
 const known=brand?technicalCodes.filter(r=>canon(r.brand)===canon(brand)&&"models" in r).flatMap(r=>"models" in r?r.models??[]:[]).filter(m=>new RegExp("(?:^|[^A-Z0-9/._-])"+canon(m).replace(/[.*+?^$(){}|[\]\\]/g,"\\$&")+"(?:$|[^A-Z0-9/._-])").test(normalized)):[];
 const unique=[...new Set(known)];
 return {brand,code,model:explicit||(unique.length===1?unique[0]:"")};
}
export function isTechnicalCodeQuestion(text:string){return /\b(?:erro|c[oó]digo|falha|display)\b/i.test(text)&&Boolean(codeQuestion(text).code||codeQuestion(text).brand);}
