'use client';
import {ArrowLeft, BookOpen, Calculator, CircuitBoard, Droplets, FileText, Lightbulb, Search, Star, Stethoscope, Tags} from 'lucide-react';
import {ProarModuleTitle} from './ProarModuleTitle';
import {AcervoComponentReferences,AcervoLedDecoder} from './MobileAcervoFieldTools';
import {acervoEquipmentType,acervoModels,acervoTypes,findTechnicalSymptoms,parseFavoriteModels} from '@/lib/mobile-acervo-field';
import {MobileAcervoQueryAssistant} from './MobileAcervoQueryAssistant';
import {MobileErrorAssistant} from './MobileErrorAssistant';
import {coveredTechnicalModels,lookupTechnicalQuestion,technicalCodeGuidance,technicalModelCoverage,type TechnicalCodeRecord} from '@/lib/mobile-technical-query';
import {useEffect,useState} from 'react';
import {convertTechnicalUnit,technicalDifference,technicalSources,technicalCodes,refrigerants,refrigerantKeys,ptReference,referenceTemperature,searchTechnicalCodes,type RefrigerantKey} from '@/lib/mobile-technical-library';
import styles from './ProARFieldMobile.module.css';
const toolSections=[
 {id:'codes',label:'Códigos de erro',hint:'Marca, linha e código do visor',terms:'falha e1 u4 pisca marca modelo',icon:Tags,tone:'amber'},
 {id:'manuals',label:'Manuais e fontes',hint:'Documentação por fabricante',terms:'marca fabricante pdf manual documentacao modelo',icon:FileText,tone:'cyan'},
 {id:'diagnostic',label:'Diagnóstico guiado',hint:'Sintomas, evidências e medições',terms:'sintoma aparelho nao gela vazamento',icon:Stethoscope,tone:'violet'},
 {id:'fluids',label:'Fluidos e tabela P–T',hint:'Pressão e temperatura',terms:'gas refrigerante regua pt pressao saturacao r410a r32',icon:Droplets,tone:'emerald'},
 {id:'tools',label:'Calculadoras',hint:'Conversão e diferença térmica',terms:'conversao psi bar btu temperatura superaquecimento sub-resfriamento',icon:Calculator,tone:'cyan'},
 {id:'leds',label:'Leitura de LEDs',hint:'Piscadas por modelo e por luz',terms:'led led piscadas luz painel piscando fujitsu',icon:Lightbulb,tone:'amber'},
 {id:'components',label:'Referências de componentes',hint:'Sensores e documentação técnica',terms:'componentes sensor ntc resistencia placa pinagem',icon:CircuitBoard,tone:'violet'},
 {id:'favorites',label:'Favoritos',hint:'Suas consultas salvas',terms:'favorito favoritos salvos',icon:Star,tone:'amber'},
] as const;
const searchKey=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
type SourceId=keyof typeof technicalSources;
const sourceRows=Object.entries(technicalSources) as [SourceId,(typeof technicalSources)[SourceId]][];
const codeBrands=[...new Set(technicalCodes.map(row=>row.brand))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
export function MobileTechnicalLibrary({scope,compact=false,initialTab,canViewComponents=false,onResult}:{scope:string;compact?:boolean;initialTab?:string;canViewComponents?:boolean;onResult?:(value:string)=>void}){
 const [tab,setTab]=useState(initialTab??(compact?'fluids':'home')),[query,setQuery]=useState(''),[submittedQuery,setSubmittedQuery]=useState(''),[sourceBrand,setSourceBrand]=useState(''),[sourceQuery,setSourceQuery]=useState(''),[fluid,setFluid]=useState('R-410A'),[brand,setBrand]=useState('Daikin'),[family,setFamily]=useState(''),[code,setCode]=useState(''),[pressure,setPressure]=useState(''),[unit,setUnit]=useState<'psi'|'bar'>('psi');
 const [equipmentType,setEquipmentType]=useState(''),[codeModel,setCodeModel]=useState(''),[initialLedModel,setInitialLedModel]=useState('');
 const [modelFavorites,setModelFavorites]=useState<{scope:string;ids:string[]}>({scope:'',ids:[]});
 const [conversion,setConversion]=useState<'psi-bar'|'bar-psi'|'f-c'|'c-f'|'btu-kw'|'kw-btu'>('psi-bar'),[value,setValue]=useState(''),[mode,setMode]=useState<'superheat'|'subcool'>('superheat'),[line,setLine]=useState(''),[saturation,setSaturation]=useState(''),[result,setResult]=useState('');
 const [calcMethod,setCalcMethod]=useState<"pt"|"manual">("pt"),[calcFluid,setCalcFluid]=useState("R-410A"),[calcPressure,setCalcPressure]=useState(""),[calcUnit,setCalcUnit]=useState<"psi"|"bar">("psi");
 const [favorites,setFavorites]=useState<{scope:string;ids:string[]}>({scope:'',ids:[]}),[notice,setNotice]=useState('');
 const [diagBrand,setDiagBrand]=useState(''),[diagModel,setDiagModel]=useState(''),[diagFamily,setDiagFamily]=useState(''),[diagCode,setDiagCode]=useState(''),[diagSymptom,setDiagSymptom]=useState(''),[diagChecks,setDiagChecks]=useState<string[]>([]),[diagReturn,setDiagReturn]=useState(''),[diagSupply,setDiagSupply]=useState(''),[diagPressure,setDiagPressure]=useState(''),[diagPressureUnit,setDiagPressureUnit]=useState<'psi'|'bar'>('psi'),[diagCurrent,setDiagCurrent]=useState(''),[diagVoltage,setDiagVoltage]=useState(''),[diagNotes,setDiagNotes]=useState(''),[diagReport,setDiagReport]=useState('');
 const key=`proar-technical-favorites-v1:${encodeURIComponent(scope)}`;
 useEffect(()=>{try{const ids=JSON.parse(localStorage.getItem(key)||'[]');setFavorites({scope,ids:Array.isArray(ids)?ids.filter((id:unknown)=>typeof id==='string'&&(Object.hasOwn(technicalSources,id)||technicalCodes.some(c=>c.id===id))).slice(0,50):[]});}catch{setNotice('Favoritos disponíveis apenas nesta sessão.')}},[key,scope]);
 const ids=favorites.scope===scope?favorites.ids:[];
 const modelKey=`proar-technical-models-v1:${encodeURIComponent(scope)}`;
 useEffect(()=>{try{setModelFavorites({scope,ids:parseFavoriteModels(localStorage.getItem(modelKey))});}catch{setModelFavorites({scope,ids:[]});}},[scope,modelKey]);
 const modelIds=modelFavorites.scope===scope?modelFavorites.ids:[];
 function toggleModel(id:string){
  const updated=modelIds.includes(id)?modelIds.filter(item=>item!==id):[...modelIds,id].slice(-40);
  setModelFavorites({scope,ids:updated});
  try{localStorage.setItem(modelKey,JSON.stringify(updated));}catch{setNotice('Não foi possível salvar o modelo neste aparelho.');}
 }

 function favorite(id:string){const next=ids.includes(id)?ids.filter(x=>x!==id):[...ids,id].slice(-50);setFavorites({scope,ids:next});try{localStorage.setItem(key,JSON.stringify(next));}catch{setNotice('Não foi possível salvar favoritos neste navegador.')}}
 const keys=refrigerantKeys[fluid]||[],matches=searchTechnicalCodes(brand,family,code);
 const diagMatches=diagBrand&&diagFamily&&diagCode?searchTechnicalCodes(diagBrand,diagFamily,diagCode).filter(row=>technicalModelCoverage(row,diagModel)==='listed'):[];

 const number=(s:string)=>s.trim()?Number(s.replace(',','.')):NaN;
 const pressurePsi=unit==='bar'?number(pressure)/0.0689475729:number(pressure);
 const calcPressurePsi=calcUnit==="bar"?number(calcPressure)/0.0689475729:number(calcPressure);
 const calcKey=(calcFluid==="R-407C"?(mode==="superheat"?"r407cVapor":"r407cLiquid"):(refrigerantKeys[calcFluid]||[])[0]) as RefrigerantKey|undefined;
 const ptSaturation=calcKey&&Number.isFinite(calcPressurePsi)?referenceTemperature(calcPressurePsi,calcKey):null;
 const effectiveSaturation=calcMethod==="pt"?ptSaturation:number(saturation);
 const q=searchKey(query);
 const answer=submittedQuery?lookupTechnicalQuestion(submittedQuery):null;
 const matchingTools=toolSections.filter(section=>(section.id!=='components'||canViewComponents)&&(!q||searchKey(section.label+' '+section.hint+' '+section.terms).includes(q)));
 const symptoms=findTechnicalSymptoms(submittedQuery);
 const ledQuestion=/\b(?:leds?|piscad\w*|pisc\w*\s+\d+|luz\s+(?:fica\s+)?pisc\w*)\b/.test(searchKey(submittedQuery));
 const codeRows=technicalCodes.filter(row=>row.brand===brand&&(!equipmentType||acervoEquipmentType(row)===equipmentType));
 const scopedModels=acervoModels.filter(model=>model.brand===brand&&model.family===family&&model.destination==='codes');
 const exactModel=scopedModels.find(model=>model.model.toUpperCase()===codeModel.trim().toUpperCase())?.id;


 const getSourceBrands=(id:SourceId)=>codeBrands.filter(brand=>technicalCodes.some(c=>c.source===id&&c.brand===brand));
 const sourceMatches=(id:SourceId,text:string)=>{
   const models=technicalCodes.filter(c=>c.source===id).flatMap(c=>[c.brand,c.family,...('models' in c&&c.models ? c.models:[])]);
   const haystack=searchKey([technicalSources[id].title,...models].join(' '));
   return searchKey(text).split(/\s+/).every(word=>haystack.includes(word));
 };
 const matchingSources=q?sourceRows.filter(([id])=>sourceMatches(id,q)):[];
 const matchingCodes=q?technicalCodes.filter(c=>q.split(/\s+/).every(word=>searchKey([c.brand,c.family,c.code,...('models' in c&&c.models ? c.models:[])].join(' ')).includes(word))):[];
 const visibleSources=sourceRows.filter(([id])=>(!sourceBrand||getSourceBrands(id).includes(sourceBrand))&&sourceMatches(id,sourceQuery));
 function openSection(section:string){setTab(section);setResult('');requestAnimationFrame(()=>document.getElementById('field-acervo-title')?.scrollIntoView({block:'start'}));}
 function openReference(row:TechnicalCodeRecord,model=''){setBrand(row.brand);setEquipmentType('');setFamily(row.family);setCodeModel(model);setCode(row.code);openSection('codes');}
 function openModel(model:(typeof acervoModels)[number]){
  if(model.destination==='leds'){setInitialLedModel(model.model);openSection('leds');return;}
  setBrand(model.brand);setEquipmentType('');setFamily(model.family);setCodeModel(model.model);setCode('');openSection('codes');
 }
 function openSymptom(symptom:(typeof symptoms)[number]){
  setDiagReport('');setDiagSymptom(symptom.id==='risk'?'outro':symptom.id);setDiagNotes(submittedQuery);openSection('diagnostic');
 }

 function source(id:keyof typeof technicalSources){const s=technicalSources[id];return <div className={styles.librarySource}><a href={s.url} target="_blank" rel="noopener noreferrer">Abrir fonte: {s.title} ↗</a><button type="button" aria-pressed={ids.includes(id)} onClick={()=>favorite(id)}>{ids.includes(id)?'★ Favorito':'☆ Favoritar'}</button><small>Conferido em {s.checkedAt}. Documento externo exige conexão.</small></div>}
 function coverageNote(row:TechnicalCodeRecord){
  const models=coveredTechnicalModels(row);
  return <p>{models.length?<><strong>Modelos listados na fonte:</strong> {models.join(', ')}</>:<>Fonte por linha ou guia geral: cobertura do modelo exato não cadastrada.</>}</p>;
 }
 function meaning(row:TechnicalCodeRecord,confirmed=true){
  if(!confirmed)return <p><strong>Exemplo da referência:</strong> {row.meaning}</p>;
  const guidance=technicalCodeGuidance(row);
  return <><p><strong>O que significa:</strong> {row.meaning}</p><p>{guidance.limit}</p><p><strong>Próximo passo:</strong> {guidance.next}</p></>;
 }
 function answerCard(){
  if(!answer)return null;
  const {brand:foundBrand,code:foundCode,rows,ambiguous,specificity,model,unverifiedModel}=answer;
  const selected=rows[0];
  const highlighted=selected?.source==='greeGTop'&&specificity==='reference'&&rows[1]?.source==='greeDiamondTop';
  const summary=highlighted?rows.slice(0,2):specificity==='reference'&&rows.length>1?[]:rows.slice(0,1);
  return <article className={styles.libraryAnswer} aria-label="Resposta do Acervo">
    <h2>{!ambiguous&&foundCode&&foundBrand?`${foundBrand} · ${foundCode}`:'Resposta do Acervo'}</h2>
    {symptoms.length>0&&<section aria-label="Sintomas na mensagem">{symptoms.map(symptom=><div key={symptom.id} className={symptom.id==='risk'?styles.warning:undefined}><p><strong>{symptom.title}:</strong> {symptom.detail}</p>{symptom.id!=='risk'&&<button type="button" className={styles.secondaryAction} onClick={()=>openSymptom(symptom)}>Abrir roteiro: {symptom.title}</button>}</div>)}</section>}
    {ledQuestion&&<p><button type="button" className={styles.secondaryAction} onClick={()=>openSection('leds')}>Abrir decodificador de piscadas</button></p>}
    {ambiguous?<p>A pergunta tem mais de uma marca, modelo ou código. Consulte um equipamento por vez.</p>:
    (!foundCode&&(symptoms.length>0||ledQuestion))?null:
    unverifiedModel&&foundCode?<p className={styles.warning}>Compatibilidade não verificada para o modelo <strong>{model}</strong>. Confira a etiqueta e consulte o manual específico.</p>:
    !foundBrand?<p>Qual é a marca do aparelho? Inclua a marca ou o modelo da etiqueta na pergunta.</p>:
    !foundCode?<p>Não identifiquei o código do visor. Digite a marca e o código como aparecem no equipamento.</p>:
    !selected?<p>Não encontrei uma referência para essa combinação na base atual. Confira o código e o modelo na etiqueta e consulte o manual específico.</p>:<>
      {summary.length>0&&<><p><strong>{highlighted?'Exemplos documentados':'Referência documentada'}:</strong> {summary.map(row=>row.family.split(' — ')[0]).join(' e ')}.</p>{meaning(selected,specificity==='model')}{specificity==='model'&&<p><strong>Modelo listado:</strong> {model}</p>}{summary.map(row=><div key={row.id}>{coverageNote(row)}</div>)}
      <ul className={styles.libraryAnswerSources}>{summary.map(row=>{const s=technicalSources[row.source as SourceId];return <li key={row.id}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title} ↗</a> <small>Conferido em {s.checkedAt}.</small></li>})}</ul></>}
      {!summary.length&&<p>O significado depende da linha. Compare as referências abaixo antes de aplicar qualquer orientação.</p>}
      <p><strong>{specificity==='model'?'Confira se o manual cobre a versão e o mercado do equipamento.':'Qual é o modelo exato na etiqueta? Assim você confirma se a referência serve para esse aparelho.'}</strong></p>
      <div className={styles.libraryAnswerActions}>{rows.map(row=><button type="button" key={row.id} className={styles.secondaryAction} onClick={()=>openReference(row,model)}>Ver {row.family}</button>)}</div>
    </>}
    {!ambiguous&&!selected&&!foundCode&&!symptoms.length&&!ledQuestion&&<MobileAcervoQueryAssistant key={submittedQuery} question={submittedQuery} onOpen={openSection}/>}
  </article>;
 }
 return <section className={compact?styles.detailCard:styles.screen}>{compact?<><h3>Calculadora de campo</h3><p>Registre os dados medidos e, se desejar, anexe o cálculo ao diagnóstico da OS.</p></>:<>
 <header id="field-acervo-title" className={styles.libraryHeader}>
   {tab!=='home'&&<button type="button" className={styles.back} onClick={()=>openSection('home')}><ArrowLeft size={18} aria-hidden="true"/> Voltar ao acervo</button>}
   <ProarModuleTitle icon={BookOpen} moduleName="Base Técnica" className={styles.title}>Acervo técnico</ProarModuleTitle>
   {tab==='home'&&<p className={styles.subtitle}>Escolha uma ferramenta ou busque pelo equipamento.</p>}
 </header>
 {tab==='home'&&<>
   <form className={styles.libraryQuestion} onSubmit={e=>{e.preventDefault();setSubmittedQuery(query.trim());}}>
     <label className={styles.librarySearch}><Search size={19} aria-hidden="true"/><input type="search" aria-label="Buscar no Acervo Técnico" value={query} maxLength={240} placeholder="Ex.: o que significa E4 no ar Gree?" onChange={e=>{setQuery(e.target.value);setSubmittedQuery('')}}/></label>
     <button type="submit" className={styles.primaryAction} disabled={!q}>Consultar</button>
   </form>
   <div aria-live="polite">{answerCard()}</div>
   <div className={styles.libraryTiles} role="group" aria-label="Ferramentas do acervo">{matchingTools.map(({id,label,hint,icon:Icon,tone})=>
    <button key={id} data-proar-tone={tone} type="button" onClick={()=>openSection(id)}><Icon size={22} aria-hidden="true"/><strong>{label}</strong><small>{hint}</small></button>)}</div>
   {q&&!answer&&<div className={styles.libraryResults} aria-label="Resultados da busca">
    {!matchingTools.length&&!matchingSources.length&&!matchingCodes.length&&<p role="status">Sem resultado na base atual. Tente pela marca, pelo código ou por outro termo.</p>}
    {matchingCodes.length>0&&<><h2>Códigos e linhas documentadas</h2><p>Confira se a linha corresponde à etiqueta do equipamento antes de usar a referência.</p>
      {matchingCodes.slice(0,6).map(row=><button type="button" className={styles.secondaryAction} key={row.id} onClick={()=>openReference(row)}>{row.code} • {row.brand} • {row.family}</button>)}
      {matchingCodes.length>6&&<button type="button" className={styles.secondaryAction} onClick={()=>openSection('codes')}>Refinar por marca e linha</button>}</>}
    {matchingSources.length>0&&<><h2>Manuais e fontes</h2><button type="button" className={styles.secondaryAction} onClick={()=>{setSourceQuery(query);setSourceBrand('');openSection('manuals')}}>Ver {matchingSources.length} fonte(s)</button></>}
   </div>}
 </>}
 {notice&&<p role="status">{notice}</p>}</>}
 {tab==='leds'&&<AcervoLedDecoder initialModel={initialLedModel} saved={modelIds.includes('fujitsu-knca')} onFavorite={()=>toggleModel('fujitsu-knca')}/>}
 {tab==='components'&&canViewComponents&&<AcervoComponentReferences/>}
 {tab==='diagnostic'&&<article className={styles.detailCard}><h2>Diagnóstico guiado do aparelho</h2><p>Registre o sintoma, confira o modelo, organize evidências e anexe um resumo à O.S. O roteiro apoia a análise; não confirma sozinho a causa nem indica troca de peça.</p>
 <label className={styles.formLabel}>Sintoma principal<select value={diagSymptom} onChange={e=>{setDiagSymptom(e.target.value);setDiagReport('')}}><option value="">Selecione o sintoma</option><option value="nao_gela">Não refrigera ou não aquece</option><option value="nao_liga">Não liga / desarma</option><option value="vazamento">Água ou gelo na unidade</option><option value="ruido">Ruído ou vibração</option><option value="codigo">Código ou luz piscando</option><option value="outro">Outro comportamento</option></select></label>
 {diagSymptom&&<div className={styles.warning}><strong>Roteiro de verificação</strong><p>{diagSymptom==='nao_gela'?'Confirme modo e setpoint, fluxo de ar e condição dos filtros; registre as temperaturas de retorno e insuflamento e compare as condições com o manual do modelo.':diagSymptom==='nao_liga'?'Registre o display, LEDs e qualquer código. Confirme as condições de alimentação somente conforme procedimento seguro e qualificação aplicável.':diagSymptom==='vazamento'?'Registre onde aparece água ou gelo e quando ocorre. Verifique visualmente bandeja, drenagem, isolamento e condições de instalação.':diagSymptom==='ruido'?'Identifique a unidade e a condição em que o ruído ocorre; registre áudio/vídeo e verifique visualmente fixações, contato e vibração.':diagSymptom==='codigo'?'Fotografe o display/LED e identifique as etiquetas das unidades interna e externa; selecione abaixo a linha correta antes de interpretar o código.':'Descreva quando o comportamento ocorre e quais condições foram observadas; compare com o manual específico do equipamento.'}</p></div>}
 <label className={styles.formLabel}>Marca<select value={diagBrand} onChange={e=>{setDiagBrand(e.target.value);setDiagFamily('');setDiagCode('');setDiagReport('')}}><option value="">Selecione</option>{['Daikin','LG','Samsung','Midea','Carrier','Elgin','TCL','Gree'].map(b=><option key={b}>{b}</option>)}</select></label>
 <label className={styles.formLabel}>Modelo exato da etiqueta<input maxLength={120} value={diagModel} onChange={e=>{setDiagModel(e.target.value);setDiagReport('')}} placeholder="Ex.: código completo do modelo"/></label>
 <label className={styles.formLabel}>Modelo / linha confirmada<select value={diagFamily} onChange={e=>{setDiagFamily(e.target.value);setDiagReport('')}}><option value="">Selecione a família documentada</option>{[...new Set(technicalCodes.filter(c=>c.brand===diagBrand).map(c=>c.family))].map(f=><option key={f}>{f}</option>)}</select></label>
 <label className={styles.formLabel}>Código mostrado (opcional)<input value={diagCode} maxLength={20} placeholder="Ex.: E1, U4 ou PISCA 1X" onChange={e=>{setDiagCode(e.target.value);setDiagReport('')}}/></label>
 <p className={styles.subtitle}>Verificações observadas</p>{['Etiqueta/modelo fotografados','Filtros e fluxo de ar verificados','Drenagem e bandeja observadas','Unidades interna e externa identificadas','Condição de instalação registrada'].map(item=><label key={item} className={styles.checkLabel}><input type="checkbox" style={{width:18,margin:0}} checked={diagChecks.includes(item)} onChange={e=>setDiagChecks(old=>e.target.checked?[...old,item]:old.filter(x=>x!==item))}/> {item}</label>)}
 <h3>Medições (opcionais)</h3><div className={styles.measurementGrid}><label className={styles.formLabel}>Ar de retorno (°C)<input inputMode="decimal" value={diagReturn} onChange={e=>setDiagReturn(e.target.value)}/></label><label className={styles.formLabel}>Ar de insuflamento (°C)<input inputMode="decimal" value={diagSupply} onChange={e=>setDiagSupply(e.target.value)}/></label><label className={styles.formLabel}>Pressão medida<input inputMode="decimal" value={diagPressure} onChange={e=>setDiagPressure(e.target.value)}/></label><label className={styles.formLabel}>Unidade de pressão<select value={diagPressureUnit} onChange={e=>setDiagPressureUnit(e.target.value as typeof diagPressureUnit)}><option value="psi">psig</option><option value="bar">bar(g)</option></select></label><label className={styles.formLabel}>Corrente (A)<input inputMode="decimal" value={diagCurrent} onChange={e=>setDiagCurrent(e.target.value)}/></label><label className={styles.formLabel}>Tensão (V)<input inputMode="decimal" value={diagVoltage} onChange={e=>setDiagVoltage(e.target.value)}/></label></div>
 <label className={styles.formLabel}>Observações do técnico<textarea maxLength={1200} rows={4} value={diagNotes} onChange={e=>setDiagNotes(e.target.value)} placeholder="Descreva o que observou e em quais condições."/></label>
 <p className={styles.warning}>Medições elétricas e intervenções devem seguir os procedimentos de segurança e a qualificação aplicável. Não use valores genéricos de pressão como alvo; consulte o manual da linha e as condições de operação.</p>
 <button type="button" className={styles.secondaryAction} disabled={!diagSymptom} onClick={()=>{const matched=diagMatches;const lines=['ANÁLISE TÉCNICA — REGISTRO DA O.S.','Sintoma: '+(diagSymptom==='nao_gela'?'Não refrigera ou não aquece':diagSymptom==='nao_liga'?'Não liga / desarma':diagSymptom==='vazamento'?'Água ou gelo na unidade':diagSymptom==='ruido'?'Ruído ou vibração':diagSymptom==='codigo'?'Código ou luz piscando':'Outro comportamento'),diagBrand?'Marca/linha: '+diagBrand+(diagFamily?' — '+diagFamily:''):'Marca/linha: não informada',diagModel?'Modelo da etiqueta: '+diagModel:'Modelo da etiqueta: não informado',diagCode?'Código mostrado: '+diagCode:'Código: não informado',diagChecks.length?'Verificações: '+diagChecks.join('; '):'Verificações: não registradas',diagReturn?'Retorno: '+diagReturn+' °C':'',diagSupply?'Insuflamento: '+diagSupply+' °C':'',diagPressure?'Pressão: '+diagPressure+' '+(diagPressureUnit==='psi'?'psig':'bar(g)'):'',diagCurrent?'Corrente: '+diagCurrent+' A':'',diagVoltage?'Tensão: '+diagVoltage+' V':'',diagNotes?'Observações: '+diagNotes:'',matched.length?'Referência do código: '+matched.map(m=>m.meaning+' — '+technicalSources[m.source as keyof typeof technicalSources]?.title).join(' | '):diagCode?'Compatibilidade do código com o modelo não verificada; consultar o manual específico.':'','Conclusão: hipótese de análise; confirmar causa com inspeções e medições compatíveis com o manual do equipamento.'].filter(Boolean);setDiagReport(lines.join('\n'))}}>Gerar resumo da análise</button>
 {diagReport&&<div className={styles.syncBanner}><pre style={{whiteSpace:'pre-wrap',fontFamily:'inherit'}}>{diagReport}</pre>{onResult&&<button type="button" className={styles.secondaryAction} onClick={()=>{onResult(diagReport);setNotice('Resumo aplicado na O.S. em edição.')}}>Aplicar resumo à O.S.</button>}{diagMatches.map(m=><div key={m.id}>{source(m.source as keyof typeof technicalSources)}</div>)}</div>}
 </article>}
 {tab==='fluids'&&<article className={styles.detailCard}><h2>Fluidos refrigerantes</h2><label className={styles.formLabel}>Fluido<select value={fluid} onChange={e=>setFluid(e.target.value)}>{refrigerants.map(r=><option key={r.id}>{r.id}</option>)}</select></label><p>Classificação informada nesta base: {refrigerants.find(r=>r.id===fluid)?.classification}. Confira a FDS e a identificação do equipamento. A tabela de saturação não define pressão de trabalho nem quantidade de carga.</p><label className={styles.formLabel}>Unidade de pressão manométrica<select value={unit} onChange={e=>setUnit(e.target.value as typeof unit)}><option value="psi">psig</option><option value="bar">bar(g)</option></select></label>
 <div className={styles.libraryTable}><table><caption>Trecho de referência — pressão de saturação</caption><thead><tr><th>°C</th>{keys.map(k=><th key={k}>{k==='r407cLiquid'?'Líquido / bolha':k==='r407cVapor'?'Vapor / orvalho':fluid==='R-410A'?'Líquido':'Saturação'} ({unit==='psi'?'psig':'bar(g)'})</th>)}</tr></thead><tbody>{ptReference.map(row=><tr key={row.f}><td>{((row.f-32)*5/9).toFixed(1)}</td>{keys.map(k=><td key={k}>{(unit==='bar'?row[k]*0.0689475729:row[k]).toFixed(2)}</td>)}</tr>)}</tbody></table></div>
 <label className={styles.formLabel}>Pressão medida ({unit==='psi'?'psig':'bar(g)'}) • estimativa limitada ao trecho<input inputMode="decimal" value={pressure} onChange={e=>setPressure(e.target.value)}/></label>{pressure&&keys.map(k=>{const t=referenceTemperature(pressurePsi,k);return <p key={k}>{k==='r407cVapor'?'Orvalho':k==='r407cLiquid'?'Bolha':'Saturação'}: {t===null?'fora da faixa disponível; consulte a fonte completa':`${t.toFixed(2)} °C — interpolação linear aproximada`}</p>})}<p>Superaquecimento usa referência de vapor/orvalho; sub-resfriamento usa líquido/bolha. Não extrapolamos fora do trecho.</p>{source('pt')}{source('safety')}</article>}
 {tab==='codes'&&<article className={styles.detailCard}><h2>Consultar código por marca e modelo/linha</h2><label className={styles.formLabel}>Marca<select value={brand} onChange={e=>{setBrand(e.target.value);setEquipmentType('');setFamily('');setCodeModel('')}}>{codeBrands.map(b=><option key={b}>{b}</option>)}</select></label>
 <label className={styles.formLabel}>Tipo de equipamento<select value={equipmentType} onChange={e=>{setEquipmentType(e.target.value);setFamily('');setCodeModel('')}}><option value="">Todos os tipos</option>{acervoTypes.map(type=><option key={type}>{type}</option>)}</select></label>
 <label className={styles.formLabel}>Modelo / linha confirmada<select value={family} onChange={e=>{setFamily(e.target.value);setCodeModel('')}}><option value="">Selecione a linha do manual</option>{[...new Set(codeRows.map(c=>c.family))].map(f=><option key={f}>{f}</option>)}</select></label>
 {equipmentType&&!codeRows.length&&<p>Nenhuma linha catalogada para este tipo. Selecione Todos os tipos ou consulte o manual específico.</p>}
 {family&&<label className={styles.formLabel}>Modelo exato da etiqueta<input value={codeModel} maxLength={120} onChange={e=>setCodeModel(e.target.value)} autoCapitalize="characters" placeholder="Digite o modelo completo, com sufixo"/></label>}
 {scopedModels.length>0&&<label className={styles.formLabel}>Modelos documentados nesta linha<select value={exactModel??''} onChange={e=>setCodeModel(scopedModels.find(row=>row.id===e.target.value)?.model??'')}><option value="">Selecione um modelo da lista</option>{scopedModels.map(row=><option value={row.id} key={row.id}>{row.model}</option>)}</select></label>}
 {exactModel&&<button type="button" className={styles.secondaryAction} aria-pressed={modelIds.includes(exactModel)} onClick={()=>toggleModel(exactModel)}>{modelIds.includes(exactModel)?'★ Modelo favorito':'☆ Favoritar modelo'}</button>}
 <button type="button" className={styles.secondaryAction} onClick={()=>openSection('leds')}>Só aparecem luzes? Consultar piscadas</button><label className={styles.formLabel}>Código exibido<input value={code} maxLength={20} placeholder="Ex.: U4, E1 ou PISCA 1X" autoCapitalize="characters" onChange={e=>setCode(e.target.value)}/></label>
 <p>{technicalCodes.length} registros em {[...new Set(technicalCodes.map(c=>c.brand))].length} marcas. A cobertura é limitada às linhas e fontes selecionáveis. Artigos gerais não confirmam compatibilidade de modelo.</p>{!family?<p className={styles.warning}>Selecione uma linha com manual validado. Não aplicamos um código de outra marca ou modelo.</p>:!matches.length?<p>Nenhum código validado encontrado nessa linha. Consulte o manual específico.</p>:matches.map(c=>{
  const status=technicalModelCoverage(c,codeModel);
  return <div className={styles.supportItem} key={c.id}><strong>{c.brand} • {c.family} • {c.code}</strong>
   {status==='listed'?<><p><strong>Modelo listado:</strong> {codeModel.trim()}</p>{meaning(c)}{"kind" in c&&<small>{c.kind==="status"?"Aviso / funcionamento — não é defeito confirmado":c.kind==="protection"?"Proteção — requer investigação":"Indicação de falha — causa não confirmada"}</small>}</>:status==='not-provided'?<><p>Referência geral. Informe o modelo exato para conferir a compatibilidade.</p>{meaning(c,false)}</>:<p className={styles.warning}>Compatibilidade não verificada para este modelo. O significado não será apresentado como resultado deste equipamento.</p>}
   {coverageNote(c)}{source(c.source as SourceId)}<button type="button" className={styles.secondaryAction} aria-pressed={ids.includes(c.id)} onClick={()=>favorite(c.id)}>{ids.includes(c.id)?'★ Salvo':'☆ Favoritar código'}</button></div>;
 })}{family&&code.trim()&&<MobileErrorAssistant key={JSON.stringify([brand,family,code,codeModel])} brand={brand} family={family} code={code} model={codeModel}/>}<p>Código indica uma condição a investigar; não comprova sozinho defeito de uma peça.</p></article>}
 {tab==='manuals'&&<article className={styles.detailCard}><h2>Manuais e fontes</h2>
   <p>Arquivos externos exigem internet. Confira a marca e a linha no próprio manual.</p>
   <label className={styles.formLabel}>Fabricante<select value={sourceBrand} onChange={e=>setSourceBrand(e.target.value)}><option value="">Todos</option>{codeBrands.map(brand=><option key={brand}>{brand}</option>)}</select></label>
   <label className={styles.formLabel}>Buscar na documentação<input type="search" maxLength={100} value={sourceQuery} onChange={e=>setSourceQuery(e.target.value)}/></label>
   {visibleSources.map(([id])=><div key={id}>{source(id)}</div>)}
   {!visibleSources.length&&<p role="status">Nenhum manual encontrado para os filtros usados.</p>}
 </article>}
 {tab==='favorites'&&<article className={styles.detailCard}><h2>Favoritos</h2>
   <p>Salvos para este usuário neste aparelho. Abrir um documento externo requer conexão.</p>
   {sourceRows.filter(([id])=>ids.includes(id)).map(([id])=><div key={id}>{source(id)}</div>)}
   {technicalCodes.filter(c=>ids.includes(c.id)).map(c=><button type="button" className={styles.secondaryAction} key={c.id} onClick={()=>openReference(c)}>{c.code} • {c.brand} • {c.family}</button>)}
   {modelIds.length>0&&<h3>Meus modelos</h3>}
   {acervoModels.filter(row=>modelIds.includes(row.id)).map(row=><div className={styles.libraryFavoriteModel} key={row.id}><button type="button" className={styles.secondaryAction} onClick={()=>openModel(row)}>{row.brand} · {row.model}</button><button type="button" className={styles.secondaryAction} aria-label={`Remover ${row.model} dos favoritos`} onClick={()=>toggleModel(row.id)}>Remover</button></div>)}
   {!ids.length&&!modelIds.length&&<p>Nenhuma referência favorita. Toque em Favoritar ao consultar um código ou manual.</p>}
 </article>}
 {tab==='tools'&&<article className={styles.detailCard}><h2>Conversões técnicas</h2><label className={styles.formLabel}>Conversão<select value={conversion} onChange={e=>{setConversion(e.target.value as typeof conversion);setResult('')}}>{[['psi-bar','psi → bar'],['bar-psi','bar → psi'],['f-c','°F → °C'],['c-f','°C → °F'],['btu-kw','BTU/h → kW térmico'],['kw-btu','kW térmico → BTU/h']].map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><label className={styles.formLabel}>Valor<input inputMode="decimal" value={value} onChange={e=>setValue(e.target.value)}/></label><button type="button" className={styles.secondaryAction} onClick={()=>{try{setResult(`Conversão: ${convertTechnicalUnit(number(value),conversion).toFixed(4)} ${({'psi-bar':'bar','bar-psi':'psi','f-c':'°C','c-f':'°F','btu-kw':'kW térmico','kw-btu':'BTU/h'})[conversion]}`)}catch(e){setResult((e as Error).message)}}}>Converter</button>
 <h3>Superaquecimento / sub-resfriamento</h3><label className={styles.formLabel}>Cálculo<select value={mode} onChange={e=>{setMode(e.target.value as typeof mode);setResult("")}}><option value="superheat">Superaquecimento — sucção menos saturação de vapor</option><option value="subcool">Sub-resfriamento — saturação de líquido menos linha líquida</option></select></label><label className={styles.formLabel}>Fonte da saturação<select value={calcMethod} onChange={e=>{setCalcMethod(e.target.value as typeof calcMethod);setResult("")}}><option value="pt">Tabela P–T verificada</option><option value="manual">Informar saturação manualmente</option></select></label>{calcMethod==="pt"&&<><label className={styles.formLabel}>Refrigerante<select value={calcFluid} onChange={e=>{setCalcFluid(e.target.value);setResult("")}}>{refrigerants.map(r=><option key={r.id}>{r.id}</option>)}</select></label><label className={styles.formLabel}>Unidade de pressão<select value={calcUnit} onChange={e=>setCalcUnit(e.target.value as typeof calcUnit)}><option value="psi">psig</option><option value="bar">bar(g)</option></select></label><label className={styles.formLabel}>{mode==="superheat"?"Pressão de sucção":"Pressão da linha líquida"} ({calcUnit==="psi"?"psig":"bar(g)"})<input inputMode="decimal" value={calcPressure} onChange={e=>setCalcPressure(e.target.value)}/></label></>}<label className={styles.formLabel}>Temperatura da linha correspondente (°C)<input inputMode="decimal" value={line} onChange={e=>setLine(e.target.value)}/></label>{calcMethod==="manual"&&<label className={styles.formLabel}>Temperatura de saturação correspondente (°C)<input inputMode="decimal" value={saturation} onChange={e=>setSaturation(e.target.value)}/></label>}{calcMethod==="pt"&&calcPressure.trim()&&<p>{ptSaturation===null?"Pressão fora da faixa publicada; não extrapolamos.":"Saturação interpolada: "+ptSaturation.toFixed(2)+" °C."}</p>}<button type="button" className={styles.secondaryAction} onClick={()=>{try{if(!line.trim()||effectiveSaturation===null||!Number.isFinite(effectiveSaturation))throw new Error("Informe pressão e temperatura dentro da faixa publicada.");const output=(mode==="superheat"?"Superaquecimento":"Sub-resfriamento")+": "+technicalDifference(mode,number(line),effectiveSaturation).toFixed(2)+" K de diferença. Compare com o procedimento e a meta do fabricante.";const details=calcMethod==="pt"?calcFluid+" • "+(mode==="superheat"?"sucção":"linha líquida")+" "+calcPressure+" "+(calcUnit==="psi"?"psig":"bar(g)")+" • linha "+line+" °C • saturação "+effectiveSaturation.toFixed(2)+" °C":(mode==="superheat"?"Superaquecimento":"Sub-resfriamento")+" • linha "+line+" °C • saturação informada "+effectiveSaturation.toFixed(2)+" °C";setResult(output);onResult?.(details+" — "+output)}catch(e){setResult((e as Error).message)}}}>Calcular diferença</button>{result&&<p role="status" className={styles.syncBanner}>{result}</p>}<p>Capacidade térmica em kW não é consumo elétrico. Conversões de pressão preservam a referência informada: não convertem pressão absoluta em manométrica.</p></article>}
 </section>;
}
