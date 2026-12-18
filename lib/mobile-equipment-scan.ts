import {isEquipmentLabelCode,normalizeEquipmentLabelCode} from "./equipment-label-associations.ts";
const signed=/^[A-Za-z0-9_-]{10,430}\.[a-f0-9]{64}$/;
const technicalLabel=(value:string)=>{
 const code=normalizeEquipmentLabelCode(value);
 return isEquipmentLabelCode(code)?code:signed.test(value)?value:null;
};
/** Never follow a scanned URL. Extract only the identifier from a known ProAR label path. */
export function readTechnicalEquipmentScan(input:string,origin:string){
 const raw=input.trim();
 if(!raw||raw.length>2048)return null;
 const direct=technicalLabel(raw);if(direct)return direct;
 try{
  const url=new URL(raw,origin),same=url.origin===new URL(origin).origin;
  if(url.protocol!=="https:"||url.username||url.password||(!same&&url.origin!=="https://polartech.proar.online"))return null;
  const path=/^\/(?:equipamento|etiqueta)\/([A-Za-z0-9_.-]+)\/?$/.exec(url.pathname);
  return path?technicalLabel(path[1]):null;
 }catch{return null;}
}
