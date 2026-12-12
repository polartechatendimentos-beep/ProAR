import {municipalityDistances} from "../municipality-distances.ts";
const ufByPrefix:Record<string,string>={"31":"MG","35":"SP","41":"PR","50":"MS","52":"GO"};
export const REGIONAL_BATCH_SIZE=3;
export function regionalScanBatch(radius:number,offset:number){
 const eligible=Object.entries(municipalityDistances).filter(([code,distance])=>ufByPrefix[code.slice(0,2)]&&Number.isFinite(distance)&&distance<=radius).sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0]));
 const cities=eligible.slice(offset,offset+REGIONAL_BATCH_SIZE).map(([ibge,distance])=>({ibge,distance,uf:ufByPrefix[ibge.slice(0,2)]}));
 return {cities,total:eligible.length,nextOffset:offset+cities.length<eligible.length?offset+cities.length:null};
}
