import {technicalCodes} from './mobile-technical-library.ts';

const plain=(term:string)=>term.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();

export const symptomRoutes=[
 {id:'risk',title:'Possível risco',pattern:/\b(fumaca|faisca\w*|cheiro de queimad\w*|agua (?:perto|na) (?:da )?(?:tomada|fiacao)|disjuntor (?:desarma|cai) (?:direto|sempre|toda vez))/,
  detail:'Se for seguro, desligue o equipamento, mantenha distância e não insista em religá-lo. Solicite avaliação profissional.'},
 {id:'vazamento',title:'Água ou gelo na unidade',pattern:/\b(ping\w*|gotej\w*|vaza(?:mento|ndo) (?:de )?agua|saindo agua|escorr\w* agua|agua escorr\w*|gelo|congel\w*)\b/,
  detail:'Registre onde e quando ocorre. Dreno, nivelamento e formação de gelo são possibilidades; a origem deve ser avaliada, sem desmontar o aparelho.'},
 {id:'nao_gela',title:'Sem refrigeração ou aquecimento',pattern:/\b(nao (?:gela|esfria|refrigera|aquece)|ventila mas|sai ar quente|pouco frio|gelando pouco)\b/,
  detail:'Anote o modo, a temperatura ajustada e quando começou. Só o sintoma não confirma falta de fluido.'},
 {id:'outro',title:'Ventilação fraca ou parada',pattern:/\b(turbina|ventilador|ventilacao)\s+(?:intern[ao]\s+)?(?:(?:esta|ficou)\s+)?(?:parad\w*|trav\w*|fraca|nao (?:gira|roda))\b|\b(vento fraco|sem ventilacao)\b/,
  detail:'Registre se há fluxo de ar, ruído ou código no visor. A turbina parada não confirma falha do motor nem da placa.'},
 {id:'nao_liga',title:'Não liga ou desarma',pattern:/\b(nao liga|nao acende|desarma|nao da sinal)\b/,
  detail:'Registre se há luz no visor ou código e em que momento ocorre. Não insista em ligar se o disjuntor desarmar repetidamente.'},
 {id:'ruido',title:'Ruído ou vibração',pattern:/\b(barulho|ruido|vibra\w*|rang\w*)\b/,
  detail:'Anote em qual unidade e em que momento acontece. Se o ruído for severo, desligue o aparelho. Não remova a carenagem.'},
] as const;

export function findTechnicalSymptoms(question:string){
 const text=plain(question);
 return symptomRoutes.filter(row=>row.pattern.test(text));
}

const gClassicManual='https://gree.com.br/wp-content/uploads/2026/04/site-Manual-G-CLASSIC-INVERTER_REV003_FULL.pdf';
export const componentReferences=[
 {id:'gree-classic-room',brand:'Gree',family:'G-Classic Inverter — Rev. 003',component:'Sensor de temperatura ambiente',kind:'sensor',source:gClassicManual+'#page=46',page:46},
 {id:'gree-classic-coil',brand:'Gree',family:'G-Classic Inverter — Rev. 003',component:'Sensor de temperatura de imersão',kind:'sensor',source:gClassicManual+'#page=46',page:46},
 {id:'gree-classic-board',brand:'Gree',family:'G-Classic Inverter — Rev. 003',component:'Esquemas das unidades internas',kind:'diagram',source:gClassicManual+'#page=42',page:42},
] as const;

export const ledManual={
 brand:'Fujitsu',model:'ASEH09KNCA',market:'Referência do fabricante para mercado europeu',
 url:'https://webstore.uk.fujitsu-general.com/product/attachment/ASEH09KNCA/service%20manual%20.pdf#page=36',page:36,
} as const;
const ledRows=[
 [1,1,'E:11','Indicação de comunicação serial. O padrão pode aparecer em mais de um cenário; não identifica a origem sozinho.'],
 [1,8,'E:18','Indicação de comunicação. A tabela inclui cenários de comunicação externa e do adaptador sem fio.'],
 [4,1,'E:41','Indicação associada ao sensor de temperatura ambiente da unidade interna.'],
 [4,2,'E:42','Indicação associada ao sensor da serpentina da unidade interna.'],
 [5,1,'E:51','Indicação associada à ventilação da unidade interna.'],
 [7,1,'E:71','Indicação associada ao sensor de temperatura de descarga da unidade externa.'],
] as const;

export function decodeAcervoLeds(model:string,operation:string,timer:string,economy:string){
 if(model!==ledManual.model||economy!=='continuous')return null;
 const row=ledRows.find(([o,t])=>String(o)===operation&&String(t)===timer);
 return row?{code:row[2],meaning:row[3],manual:ledManual}:null;
}

type ModelEntry={id:string;brand:string;family:string;model:string;destination:'codes'|'leds'};
export const acervoModels=[...new Map<string,ModelEntry>(technicalCodes.flatMap(row=>
 'models' in row&&row.models?row.models.map(model=>{
  const id=[row.source,model].join(':');
  return [id,{id,brand:row.brand,family:row.family,model,destination:'codes'}] as const;
 }):[])).values(),
 {id:'fujitsu-knca',brand:ledManual.brand,family:'KNCA',model:ledManual.model,destination:'leds'},
] satisfies ModelEntry[];

export function parseFavoriteModels(raw:string|null){
 try{const parsed:unknown=JSON.parse(raw??'[]');return Array.isArray(parsed)?[...new Set(parsed.filter((id):id is string=>typeof id==='string'&&acervoModels.some(row=>row.id===id)))].slice(0,40):[];}
 catch{return [];}
}

export const acervoTypes=['Split hi-wall','Multi-split','Cassete','Piso-teto','Dutado','Portátil','VRF'] as const;
const splitSources=['greeGTop','greeDiamondTop','elginEcoPro','elginEcoInverter','mideaAirvolution','mideaAllEasy','tclTPG','tclCSA'];
export function acervoEquipmentType(row:{source:string;family:string}):string{
 if(splitSources.includes(row.source))return 'Split hi-wall';
 const family=plain(row.family);
 if(row.source==='daikin')return 'Dutado';
 if(/\bpiso teto\b/.test(family))return 'Piso-teto';
 if(/\bmulti (?:inverter|split)\b/.test(family))return 'Multi-split';
 if(/\b(?:cassette|cassete)\b/.test(family))return 'Cassete';
 return '';
}
