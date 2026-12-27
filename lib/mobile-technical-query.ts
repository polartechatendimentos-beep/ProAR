import {technicalCodes} from './mobile-technical-library.ts';
import {technicalLedPattern} from './proar-technical-code-lookup.ts';

export type TechnicalCodeRecord=(typeof technicalCodes)[number];
const knownBrands=[...new Set(technicalCodes.map(row=>row.brand))];
const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
const words=(value:string)=>normalize(value).replace(/[^A-Z0-9]+/g,' ').trim();
const contains=(haystack:string,needle:string)=>(' '+haystack+' ').includes(' '+needle+' ');
const normalizeCode=(value:string)=>normalize(value).replace(/[\s-]/g,'');
const nonCodes=new Set(['BTU','R22','R32','R134A','R290','R404A','R407C','R410A','R600A','V110','V220']);
const modelCatalog=technicalCodes.flatMap(row=>'models' in row&&row.models?row.models.map(model=>({row,model:normalize(model).trim()})):[]);
const modelAliases:Record<string,string[]>={
 greeGTop:['G TOP'],greeDiamondTop:['G DIAMOND TOP'],greePisoTeto:['PISO TETO INVERTER'],
};

export function lookupTechnicalQuestion(question:string){
 const text=words(question);
 const literal=normalize(question);
 const escaped=(v:string)=>v.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\ const detectedModels=modelCatalog.filter(({model})=>contains(text,model));');
 const exactMatches=modelCatalog.flatMap(entry=>{
  const expression=new RegExp('(?:^|[^A-Z0-9/._-])('+escaped(entry.model)+')(?![A-Z0-9/._-]|\\s+(?:INV(?:ERTER)?|PRO|PLUS|MAX|ECO|SMART)(?:[-/._A-Z0-9]|\\b))','g');
  return [...literal.matchAll(expression)].map(m=>({entry,start:m.index!+m[0].indexOf(m[1]),end:m.index!+m[0].length}));
 });
 const detectedModels=exactMatches.filter(m=>!exactMatches.some(x=>x.start===m.start&&x.end>m.end)).map(m=>m.entry);
 const explicitModel=/\bMODELO\s*[:#=-]?\s*([A-Z0-9][A-Z0-9/._-]{2,59}(?:\s+(?:INV(?:ERTER)?|PRO|PLUS|MAX|ECO|SMART)[A-Z0-9/._-]*)?)/.exec(literal)?.[1];
 const unverifiedModel=Boolean(explicitModel&&!detectedModels.some(({model})=>model===explicitModel));

 const brands=knownBrands.filter(brand=>contains(text,words(brand))||detectedModels.some(({row})=>row.brand===brand));
 const scoped=brands.length===1?technicalCodes.filter(row=>row.brand===brands[0]):[];
 const codes=new Set<string>(),led=technicalLedPattern(question);
 if(led?.kind==='count')codes.add(normalizeCode(led.code));
 if(led?.kind==='complex'||led?.kind==='unspecified')return {brand:brands[0]??'',code:'',rows:[],ambiguous:true,specificity:'reference'};
 for(const row of led?[]:technicalCodes){
  const key=normalizeCode(row.code);
  if(contains(text,words(row.code))||(/[0-9]/.test(key)&&contains(text,key))||
     (/^[A-Z]+\d+[A-Z]?$/.test(key)&&contains(text,key.replace(/(\D)(\d)/,'$1 $2')))) codes.add(key);
 }
 // Preserve explicitly unknown codes, but don't mistake words, refrigerants or model identifiers for codes.
 for(const match of text.matchAll(/\b(?:ERRO|CODIGO|ALARME)\s+([A-Z]{1,3}\d{1,3}[A-Z]?|[A-Z]{1,3}\s+\d{1,3}[A-Z]?)\b/g)){
  const key=normalizeCode(match[1]);
  if(!nonCodes.has(key))codes.add(key);
 }
 const code=codes.size===1?[...codes][0]:'';
 const allRows=code?scoped.filter(row=>normalizeCode(row.code)===code):[];
 const modelRows=allRows.filter(row=>detectedModels.some(model=>model.row.id===row.id));
 const familyRows=allRows.filter(row=>(modelAliases[row.source]??[words(row.family.split(' — ')[0])]).some(alias=>contains(text,alias)));
 const namedFamily=scoped.some(row=>(modelAliases[row.source]??[words(row.family.split(' — ')[0])]).some(alias=>contains(text,alias)));
 const matches=detectedModels.length?modelRows:familyRows;
 // A named family is not proof that an exact model/market is applicable.
 const specificity=matches.length?(modelRows.length?'model':'family'):'reference';
 const rows=unverifiedModel?[]:detectedModels.length||namedFamily?matches:allRows;
 return {brand:brands[0]??'',code,rows,ambiguous:brands.length>1||codes.size>1,specificity};
}

export function technicalCodeGuidance(row:TechnicalCodeRecord){
 if(row.brand==='Gree'&&row.code==='E4'&&'kind' in row&&row.kind==='protection')return {
  limit:'O código não confirma falta de gás nem defeito no compressor.',
  next:'Se o E4 voltar a aparecer, desligue o aparelho e solicite uma avaliação técnica.',
 };
 if('kind' in row&&row.kind==='status')return {
  limit:'Esse aviso não confirma um defeito.',
  next:'Confira no manual se o aviso é esperado no modo atual.',
 };
 return {
  limit:'O código indica uma condição a investigar, não a causa nem a peça a trocar.',
  next:'Confira a etiqueta e o procedimento do fabricante. Se persistir, solicite avaliação técnica.',
 };
}
