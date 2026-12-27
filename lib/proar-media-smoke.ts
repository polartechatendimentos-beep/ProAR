import {syntheticMedia} from "./proar-media-smoke-fixtures.ts";
import {transcribeTenantAudio} from "./proar-tenant-audio-transcription.ts";
import {readTenantLabelPhoto} from "./proar-tenant-label-vision.ts";
type Credential={apiKey:string;source:"company"|"environment"};
export const mediaSmokeKinds=["audio","label","display"] as const;
export type MediaSmokeKind=typeof mediaSmokeKinds[number];
export function mediaSmokeAllowed(input:{environment?:string;admin:boolean;canWrite:boolean;companyId:string;header:string|null;origin:string|null;expectedOrigin:string;fetchSite:string|null;confirmed:boolean;kind:unknown}){
 return input.environment==="preview"&&input.admin&&input.canWrite&&Boolean(input.companyId)&&input.header===input.companyId&&input.origin===input.expectedOrigin&&input.fetchSite==="same-origin"&&input.confirmed===true&&mediaSmokeKinds.includes(input.kind as MediaSmokeKind);
}
export async function runMediaSmoke(kind:MediaSmokeKind,credential:Credential,fetcher:typeof fetch=fetch){
 const {mime,base64,kind:mediaKind}=syntheticMedia[kind];
 const data={bytes:new Uint8Array(Buffer.from(base64,"base64")),mime,kind:mediaKind};
 if(kind==="audio"){
  const r=await transcribeTenantAudio(credential,data,fetcher);
  if(r.status!=="review_required")return {kind,status:r.status,passed:false};
  const normalized=r.text.toLowerCase().replace(/[^a-z ]/g," ").replace(/\s+/g," ");
  return {kind,status:r.status,passed:/\btest\b/.test(normalized)&&/\bair conditioner\b/.test(normalized)&&/\bnot cooling\b/.test(normalized),observed:r.text};
 }
 const r=await readTenantLabelPhoto(credential,data,fetcher);
 if(r.status!=="review_required")return {kind,status:r.status,passed:false};
 const reading=r.reading;
 const passed=kind==="label"?reading.kind==="label"&&reading.fields.model?.toUpperCase()==="PT-X123"&&reading.fields.capacityBtus==="12000":reading.kind==="display"&&reading.displayCode?.toUpperCase()==="E7";
 return {kind,status:r.status,passed:Boolean(passed),observed:reading};
}
