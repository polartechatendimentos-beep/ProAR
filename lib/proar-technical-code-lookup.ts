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
/** Recognize only an explicit repeating count. Do not equate separate LEDs,
 * color, timer/operation/defrost combinations or a lone number with a code. */
export function technicalLedPattern(text:string){
 const v=canon(text);
 // Fujitsu's documented three-lamp sequence is not interchangeable with
 // a single blink count. Require all lamps and the exact fast ECONOMY mode.
 const named=v.match(/^(?:FUJITSU\s+(?:MODELO\s*[:=]?\s*)?[A-Z0-9/._-]+\s*[:;,]?\s*)?(?:LEDS?\s*[:=]?\s*)?(?:OPERATION|OPERACAO)\s+(?:PISCA(?:NDO)?\s+)?(\d{1,2})\s*(?:X|VEZES?)\s*[,;]?\s*TIMER\s+(?:PISCA(?:NDO)?\s+)?(\d{1,2})\s*(?:X|VEZES?)\s*[,;]?\s*ECONOMY\s+(?:PISCA(?:NDO)?\s+)?RAPID[AO]$/);
 if(named&&Number(named[1])>=1&&Number(named[1])<=30&&Number(named[2])>=1&&Number(named[2])<=30)
  return {kind:"count" as const,code:"OPERATION "+Number(named[1])+"X TIMER "+Number(named[2])+"X ECONOMY RAPIDO"};
 if(/\b(?:OPERATION|OPERACAO)\b/.test(v)&&/\bTIMER\b/.test(v)&&/\d/.test(v))return {kind:"complex" as const};
 if(!/\b(?:PISCA\w*|PISCAD\w*)\b/.test(v)&&! /\b(?:LED|LUZ)\s+(?:\d{1,2}\s*(?:X|VEZES?)|TIMER|OPERATION|DEFROST|OPERACAO|DEGELO|POWER|ECONOMY)\b/.test(v))return null;
 const hits=[...v.matchAll(/\b(?:PISCA(?:NDO|M)?\s*(?:POR\s*)?|PISCAD(?:AS?|OS?)\s*[:=]?\s*)(\d{1,2})\s*(?:X|VEZES?)\b/g)];
 const counts=[...new Set(hits.map(m=>Number(m[1])))];
 if(/\b(?:TIMER|OPERATION|DEFROST|OPERACAO|DEGELO|POWER|ECONOMY)\b/.test(v)||/\b(?:VERDE|VERMELH[AO]|AMAREL[AO]|AZUL)\b/.test(v)||counts.length>1||hits.length>1)return {kind:"complex" as const};
 if(counts.length===1&&counts[0]>=1&&counts[0]<=30)return {kind:"count" as const,code:"PISCA "+counts[0]+"X"};
 return {kind:"unspecified" as const};
}
/** Explicit longest literal model. Never truncate an INV suffix to the
 * conventional model or strip punctuation on the equipment label. */
function exactNaturalModel(normalized:string,brand:string){
 const known=brand?technicalCodes.filter(r=>canon(r.brand)===canon(brand)&&"models" in r).flatMap(r=>"models" in r?r.models??[]:[]):[];
 const explicit=normalized.match(/\bMODELO\s*[:#=-]?\s*([A-Z0-9][A-Z0-9/._-]{2,59}(?:\s+(?:INV(?:ERTER)?|PRO|PLUS|MAX|ECO|SMART)[A-Z0-9/._-]*)?)(?![A-Z0-9/._-])/)?.[1]||"";
 if(explicit)return explicit;
 const matches=[...new Set(known)].sort((a,b)=>b.length-a.length).flatMap(model=>{
  const value=canon(model),escaped=value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  return [...normalized.matchAll(new RegExp("(?:^|[^A-Z0-9/._-])("+escaped+")(?![A-Z0-9/._-]|\\s+(?:INV(?:ERTER)?|PRO|PLUS|MAX|ECO|SMART)(?:[-/._A-Z0-9]|\\b))","g"))].map(m=>({value,start:m.index!+m[0].indexOf(m[1]),end:m.index!+m[0].length}));
 });
 const maximal=matches.filter(m=>!matches.some(x=>x!==m&&x.start===m.start&&x.end>m.end));
 const unique=[...new Set(maximal.map(m=>m.value))];return unique.length===1?unique[0]:"";
}
export function codeQuestion(text:string){
 const value=text.trim();if(!value)return {brand:"",model:"",code:""};
 const normalized=canon(value),led=technicalLedPattern(value);
 const brands=technicalLookupBrands.filter(brand=>new RegExp("(?:^|[^A-Z0-9])"+canon(brand).replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?:$|[^A-Z0-9])").test(normalized));
 const brand=brands.length===1?brands[0]:"",model=exactNaturalModel(normalized,brand);
 if(led)return {brand,model,code:led.kind==="count"?led.code:""};
 const explicit=[...normalized.matchAll(/\b(?:ERRO|CODIGO|FALHA|DISPLAY)\s*[:#-]?\s*([A-Z]{1,3}\s*\d{1,4}[A-Z]?|[A-Z]{2,4})\b/g)].map(m=>m[1]);
 const candidates=brand?technicalCodes.filter(r=>canon(r.brand)===canon(brand)&&!/PISCA/.test(r.code)).map(r=>codeKey(r.code)):[];
 // Bare alphanumeric code requires a known matching brand and a standalone
 // token. Never match inside the exact model, serial or a longer number.
 let remaining=normalized;if(model)remaining=remaining.replace(model," ");
 const bare=[...new Set(candidates)].filter(code=>/^[A-Z]{1,3}\d{1,4}[A-Z]?$/.test(code)&&new RegExp("(?:^|[^A-Z0-9/._-])"+code+"(?:$|[^A-Z0-9/._-])").test(remaining));
 const codes=[...new Set([...explicit,...bare].map(codeKey))];
 return {brand,code:codes.length===1?codes[0]:"",model};
}
export function isTechnicalCodeQuestion(text:string){
 const q=codeQuestion(text),led=technicalLedPattern(text);
 // More than one literal code makes codeQuestion intentionally return an empty
 // code. Preserve technical intent so the customer is asked which code appears.
 const normalized=canon(text),remaining=q.model?normalized.replace(q.model," "):normalized;
 const hasLiteralCode=Boolean(q.brand&&technicalCodes.some(r=>{
  const code=codeKey(r.code);
  return canon(r.brand)===canon(q.brand)&&/^[A-Z]{1,3}\d{1,4}[A-Z]?$/.test(code)&&new RegExp("(?:^|[^A-Z0-9/._-])"+code+"(?:$|[^A-Z0-9/._-])").test(remaining);
 }));
 return Boolean(led||(/\b(?:erro|c[oó]digo|falha|display)\b/i.test(text)&&Boolean(q.code||q.brand))||q.brand&&q.code||hasLiteralCode);
}
export function naturalTechnicalLookup(text:string):TechnicalCodeAnswer|null{
 if(!isTechnicalCodeQuestion(text))return null;
 const led=technicalLedPattern(text),query=codeQuestion(text);
 if(led?.kind==="complex"||led?.kind==="unspecified")return {status:"incomplete",answer:"Os indicadores luminosos podem ter sequências diferentes. Não é seguro interpretar uma combinação sem o manual do modelo.",references:[],notice,question:"Qual é a marca, o modelo exato, o nome ou cor de cada luz e quantas vezes pisca antes da pausa?"};
 return catalogCodeLookup(query);
}
