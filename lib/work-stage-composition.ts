type Row=Record<string,unknown>;
export const COMPOSITION_STAGES=[["frigorigena","Rede frigorígena"],["acabamento","Acabamento da infraestrutura"],["tubulacao","Tubulação de exaustão forçada"],["acabamentoExaustao","Acabamento da exaustão"],["exaustor","Instalação do exaustor"],["tampa","Tampa frigorígena"]] as const;
export type CompositionUnit="kg"|"m"|"un."|"l"|"kit"|"cx"|"rolo"|"par";
export type WorkCompositionItem={id:string;productId:string;unit:CompositionUnit;quantityPerHouse:number;customerSupplied:boolean;optional:boolean;overrides?:Record<string,number>};
export type WorkStageComposition={stageId:string;items:WorkCompositionItem[]};
const norm=(v:unknown)=>String(v??"").trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\./g,"");
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
export function stageCompositionUnit(value:unknown):CompositionUnit|null{
 const n=norm(value);
 if(["kg","quilo","quilograma"].includes(n))return "kg";
 if(["m","mt","metro","metros"].includes(n))return "m";
 if(["un","und","unidade","pc","peca","pca"].includes(n))return "un.";
 if(["l","lt","litro","litros"].includes(n))return "l";
 if(["kit","cx","rolo","par"].includes(n))return n as CompositionUnit;
 return null;
}
export const discreteCompositionUnit=(unit:unknown)=>["un.","kit","cx","rolo","par"].includes(String(unit));
const quantity=(v:unknown,unit:unknown,zero=false):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=(zero?0:0.001)&&v<=1e8&&Math.abs(v*1000-Math.round(v*1000))<1e-5&&(!discreteCompositionUnit(unit)||Number.isInteger(v));
const id=(v:unknown)=>typeof v==="string"&&!!str(v)&&v.length<=100&&!/[\x00-\x1f\x7f]/.test(v);
export function compositionProducts(products:Row[]){
 return products.filter(p=>id(p.id)&&products.filter(x=>x.id===p.id).length===1&&norm(p.kind)!=="servico"&&!/inativ|cancelad|excluid/.test(norm(p.status))&&stageCompositionUnit(p.unitOfMeasure)!==null);
}
export function workCompositionErrors(value:unknown,unitIds?:string[]):string[]{
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>COMPOSITION_STAGES.length)return ["Fichas por etapa inválidas."];
 const stages=new Set<string>();
 for(const stage of value){
  if(!stage||!COMPOSITION_STAGES.some(([key])=>key===stage.stageId)||stages.has(stage.stageId)||!Array.isArray(stage.items)||!stage.items.length||stage.items.length>40)return ["Revise as fichas por etapa e seus itens."];
  stages.add(stage.stageId);
  const ids=new Set<string>(),products=new Set<string>();
  for(const item of stage.items){
   if(!item||!id(item.id)||!id(item.productId)||ids.has(item.id)||products.has(item.productId)||(!stageCompositionUnit(item.unit)||stageCompositionUnit(item.unit)!==item.unit)||!quantity(item.quantityPerHouse,item.unit)||typeof item.optional!=="boolean"||typeof item.customerSupplied!=="boolean")return ["Ficha exige produtos únicos, unidade e quantidade válidas."];
   ids.add(item.id);products.add(item.productId);
   if(item.overrides!==undefined&&(!item.overrides||typeof item.overrides!=="object"||Array.isArray(item.overrides)||Object.keys(item.overrides).length>2000||Object.entries(item.overrides).some(([key,v])=>!id(key)||unitIds&&!unitIds.includes(key)||!quantity(v,item.unit,true))))return ["Exceção por casa inválida ou fora da obra."];
  }
 }
 return [];
}
export function compositionUnitQuantity(item:WorkCompositionItem,unitId:string):number|null{
 const override=item.overrides?.[unitId];
 if(override!==undefined)return quantity(override,item.unit,true)?override:null;
 return item.optional?null:item.quantityPerHouse;
}
export function workCompositionHouseIds(blocks:unknown):string[]{
 if(!Array.isArray(blocks))return [];
 return blocks.flatMap(b=>b&&typeof b.block==="string"&&Number.isSafeInteger(b.houses)&&b.houses>=0&&b.houses<=2000?Array.from({length:b.houses},(_,i)=>b.block+"-"+String(i+1).padStart(2,"0")):[]);
}

const LEGACY_MATERIAL_STAGE:Record<string,string>={copperQuarter:"frigorigena",copperThreeEighth:"frigorigena",insulationQuarter:"frigorigena",insulationThreeEighth:"frigorigena",pp:"frigorigena",exhaustPipe:"tubulacao",exhaust:"exaustor",finish:"acabamentoExaustao"};
export function legacyMaterialStage(key:string){return LEGACY_MATERIAL_STAGE[key]??"";}
export function legacyMaterialReplaced(stages:WorkStageComposition[]|undefined,key:string){return Boolean(stages?.some(s=>s.stageId===legacyMaterialStage(key)));}
