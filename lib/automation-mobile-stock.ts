type Product={id?:unknown;name?:unknown;unitOfMeasure?:unknown};
type Movement={id?:unknown;productId?:unknown;kind?:unknown;movementType?:unknown;quantity?:unknown;transferQuantity?:unknown;sourceType?:unknown;sourceId?:unknown;sourceName?:unknown;destinationType?:unknown;destinationId?:unknown;destinationName?:unknown};
const idOk=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v;
const text=(v:unknown)=>typeof v==="string"?v.trim().slice(0,200):"";
const milli=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e9&&Math.abs(v*1000-Math.round(v*1000))<0.001?Math.round(v*1000):null;
function counts<T extends {id?:unknown}>(rows:readonly T[]){const m=new Map<string,number>();for(const r of rows)if(r&&idOk(r.id))m.set(r.id,(m.get(r.id)??0)+1);return m;}
type Location={type:string;id:string;name:string;key:string};
function location(type:unknown,id:unknown,name:unknown):Location|null{
 if(!idOk(type))return null;
 const explicitId=idOk(id)?id:"",label=idOk(name)?name:"";
 if(id!==undefined&&id!==null&&id!==""&&!explicitId)return null;
 if(name!==undefined&&name!==null&&name!==""&&!label)return null;
 if(!explicitId&&!label)return null;
 return {type,id:explicitId,name:label,key:JSON.stringify([type,explicitId||label])};
}
const mobile=(l:Location|null)=>l&&(l.type==="Veículo"||l.type==="Técnico");
export function mobileStockInventory(products:readonly Product[],movements:readonly Movement[],filter:string,page:number){
 if(products.length>10000||movements.length>100000||typeof filter!=="string"||filter.length>150||!Number.isInteger(page)||page<1||page>4000)throw Error("Consulta inválida.");
 const pc=counts(products),mc=counts(movements),catalog=new Map(products.filter(p=>p&&idOk(p.id)&&pc.get(p.id)===1).map(p=>[p.id as string,p]));
 const rows=new Map<string,{location:Location;productId:string;quantityMilli:number;movements:number;nameConflict:boolean}>();
 let excluded=0,unlocated=0,nonMobile=0;
 function add(l:Location|null,p:string,q:number){
  if(!l||!mobile(l))return;
  const key=JSON.stringify([l.key,p]),r=rows.get(key)??{location:l,productId:p,quantityMilli:0,movements:0,nameConflict:false};
  if(r.location.name&&l.name&&r.location.name!==l.name)r.nameConflict=true;
  if(!r.location.name&&l.name)r.location={...r.location,name:l.name};
  r.quantityMilli+=q;r.movements++;if(!Number.isSafeInteger(r.quantityMilli))throw Error("Saldo fora do limite.");rows.set(key,r);
 }
 for(const m of movements){
  if(!m||!idOk(m.id)||mc.get(m.id)!==1||!idOk(m.productId)||!catalog.has(m.productId)){excluded++;continue;}
  const source=location(m.sourceType,m.sourceId,m.sourceName),destination=location(m.destinationType,m.destinationId,m.destinationName),kind=m.kind??m.movementType;
  if(kind==="Transferência"){
   const q=milli(m.transferQuantity??m.quantity);
   // Central ledger can use an unnamed principal location. It is never a mobile balance.
   const sourceKnown=source||m.sourceType==="Estoque central",destKnown=destination||m.destinationType==="Estoque central";
   if(q===null||q<=0||!sourceKnown||!destKnown||source&&destination&&source.key===destination.key){excluded++;continue;}
   if(!mobile(source)&&!mobile(destination)){nonMobile++;continue;}
   add(source,m.productId,-q);add(destination,m.productId,q);
  }else{
   const q=milli(m.quantity);
   if(!["Abertura","Ajuste","Entrada","Saída","Estorno"].includes(String(kind))||q===null||kind==="Saída"&&q>=0||kind==="Entrada"&&q<=0||kind==="Estorno"&&q<=0){excluded++;continue;}
   const l=m.sourceType?source:destination;
   if(!l){unlocated++;continue;}
   if(!mobile(l)){nonMobile++;continue;}
   add(l,m.productId,q);
  }
 }
 const all=[...rows.values()].map(r=>{const p=catalog.get(r.productId)!;return {...r,productName:text(p.name)||r.productId,unit:text(p.unitOfMeasure),quantity:r.quantityMilli/1000};}).sort((a,b)=>a.location.type.localeCompare(b.location.type,"pt-BR")||a.location.id.localeCompare(b.location.id)||a.productName.localeCompare(b.productName,"pt-BR")||a.productId.localeCompare(b.productId));
 const query=filter.trim().toLocaleLowerCase("pt-BR"),matching=all.filter(r=>!query||[r.location.type,r.location.id,r.location.name,r.productName,r.productId].some(x=>x.toLocaleLowerCase("pt-BR").includes(query)));
 return {rows:matching.slice((page-1)*50,page*50),page,pageSize:50,matching:matching.length,total:all.length,locations:new Set(all.map(r=>r.location.key)).size,negative:all.filter(r=>r.quantityMilli<0).length,identityReview:all.filter(r=>!r.location.id||r.nameConflict).length,excluded,unlocated,nonMobile,complete:excluded===0&&unlocated===0&&all.every(r=>!!r.location.id&&!r.nameConflict&&r.quantityMilli>=0),persisted:false as const,physicalStockConfirmed:false as const};
}
