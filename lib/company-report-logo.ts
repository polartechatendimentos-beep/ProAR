const MAX_LOGO_BYTES=2_000_000;

export function companyReportLogoFilter(companyId:string,{primaryId="polartech-principal",primarySlug="polartech"}: {primaryId?:string; primarySlug?:string}={}) {
  const safe=(value:string)=>/^[A-Za-z0-9_-]{1,120}$/.test(value);
  if(!safe(companyId)) return null;
  if(companyId===primaryId) return safe(primarySlug)?`slug=eq.${encodeURIComponent(primarySlug)}`:null;
  return `id=eq.${encodeURIComponent(companyId)}`;
}

export function parseCompanyReportLogo(value:unknown) {
  if(value==="") return "";
  if(typeof value!=="string"||value.length>2_666_720) return null;
  const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if(!match||match[2].length%4!==0) return null;
  const bytes=Buffer.from(match[2],"base64");
  if(bytes.length<24||bytes.length>MAX_LOGO_BYTES) return null;
  const kind=match[1];
  const valid=kind==="png"?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString("ascii",12,16)==="IHDR":
    kind==="jpeg"?bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217:
    bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP";
  if(!valid) return null;
  if(kind==="png"&&(!bytes.readUInt32BE(16)||!bytes.readUInt32BE(20)||bytes.readUInt32BE(16)>4096||bytes.readUInt32BE(20)>4096)) return null;
  return `data:image/${kind};base64,${bytes.toString("base64")}`;
}

export const COMPANY_REPORT_LOGO_BODY_MAX=2_667_000;
