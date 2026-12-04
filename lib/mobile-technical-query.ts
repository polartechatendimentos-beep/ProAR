import {technicalCodes} from './mobile-technical-library.ts';

export type TechnicalCodeRecord=(typeof technicalCodes)[number];
const knownBrands=[...new Set(technicalCodes.map(row=>row.brand))];
const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
const words=(value:string)=>normalize(value).replace(/[^A-Z0-9]+/g,' ').trim();
const contains=(haystack:string,needle:string)=>(' '+haystack+' ').includes(' '+needle+' ');
const normalizeCode=(value:string)=>normalize(value).replace(/[\s-]/g,'');
const nonCodes=new Set(['BTU','R22','R32','R134A','R290','R404A','R407C','R410A','R600A','V110','V220']);
// Preserve the separators and suffixes printed on the label. Case, outer
// whitespace and typographic variants of a hyphen are not model revisions.
const modelKey=(value:string)=>normalize(value).trim().replace(/[‐‑‒–—]/g,'-').replace(/\s*([/-])\s*/g,'$1');
export function coveredTechnicalModels(row:TechnicalCodeRecord){
 return ('models' in row&&row.coverage==='model-list'&&row.models)||[];
}
export function technicalModelCoverage(row:TechnicalCodeRecord,model:string){
 if(!model.trim())return 'not-provided';
 const listed=coveredTechnicalModels(row);
 if(!listed.length)return 'not-specific';
 return listed.some(value=>modelKey(value)===modelKey(model))?'listed':'not-listed';
}
const modelCatalog=new Set(technicalCodes.flatMap(row=>coveredTechnicalModels(row).map(modelKey)));
const modelAliases:Record<string,string[]>={
 greeGTop:['G TOP'],greeDiamondTop:['G DIAMOND TOP'],greePisoTeto:['PISO TETO INVERTER'],
};

export function lookupTechnicalQuestion(question:string){
 const text=words(question);
 const tokens=modelKey(question).match(/[A-Z0-9]+(?:[/-][A-Z0-9]+)*/g)??[];
 const input=modelKey(question);
 const explicitModel=/\bMODELO(?:\s+EXATO|\s+DA\s+ETIQUETA)?\s*[:=]\s*["']?([A-Z0-9][A-Z0-9/-]*)/.exec(input)?.[1]??/\bMODELO\s+([A-Z]{1,5}\d+[A-Z0-9/-]*)\b/.exec(input)?.[1];
 const detectedModels=[...new Set([...tokens.filter(token=>modelCatalog.has(token)||
  (token.length>=6&&/[A-Z]/.test(token)&&/\d/.test(token)&&!nonCodes.has(token)&&!/^\d+(?:BTUS?|H|HZ|V|KW|K)$/.test(token))),
  ...(explicitModel?[explicitModel]:[])])];
 const brands=knownBrands.filter(brand=>contains(text,words(brand))||detectedModels.some(model=>technicalCodes.some(row=>row.brand===brand&&technicalModelCoverage(row,model)==='listed')));
 const scoped=brands.length===1?technicalCodes.filter(row=>row.brand===brands[0]):[];
 const codeText=words(input.replace(/[A-Z0-9]+(?:[/-][A-Z0-9]+)*/g,token=>detectedModels.includes(token)?' ':token));
 const codes=new Set<string>();
 for(const row of technicalCodes){
  const key=normalizeCode(row.code);
  if(contains(codeText,words(row.code))||(/[0-9]/.test(key)&&contains(codeText,key))||
     (/^[A-Z]+\d+[A-Z]?$/.test(key)&&contains(codeText,key.replace(/(\D)(\d)/,'$1 $2')))) codes.add(key);
 }
 // Preserve explicitly unknown codes, but don't mistake words, refrigerants or model identifiers for codes.
 for(const match of codeText.matchAll(/\b(?:ERRO|CODIGO|ALARME)\s+([A-Z]{1,3}\d{1,3}[A-Z]?|[A-Z]{1,3}\s+\d{1,3}[A-Z]?)\b/g)){
  const key=normalizeCode(match[1]);
  if(!nonCodes.has(key))codes.add(key);
 }
 const code=codes.size===1?[...codes][0]:'';
 const allRows=code?scoped.filter(row=>normalizeCode(row.code)===code):[];
 const model=detectedModels.length===1?detectedModels[0]:'';
 const modelRows=model?allRows.filter(row=>technicalModelCoverage(row,model)==='listed'):[];
 const familyRows=allRows.filter(row=>(modelAliases[row.source]??[words(row.family.split(' — ')[0])]).some(alias=>contains(text,alias)));
 const namedFamily=scoped.some(row=>(modelAliases[row.source]??[words(row.family.split(' — ')[0])]).some(alias=>contains(text,alias)));
 const matches=detectedModels.length?modelRows:familyRows;
 // A named family is not proof that an exact model/market is applicable.
 const specificity=matches.length?(modelRows.length?'model':'family'):'reference';
 const rows=detectedModels.length||namedFamily?matches:allRows;
 return {brand:brands[0]??'',code,rows,model,unverifiedModel:Boolean(model&&!modelRows.length),ambiguous:brands.length>1||codes.size>1||detectedModels.length>1,specificity};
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
