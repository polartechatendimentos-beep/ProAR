import {broadcastAudiencePreview,type BroadcastAudienceRecord,type BroadcastAudiencePreview,type BroadcastSegment} from "./chatdesk-broadcast-draft.ts";

type ScanOptions={
  companyId:string;prefix:string;segment:BroadcastSegment;checkedAt:Date;pageSize:number;maxPages:number;
  readPage:(after:string,limit:number)=>Promise<unknown>;
};
type AudienceRow={id:string;payload:BroadcastAudienceRecord};
const incomplete={eligible:null,complete:false} as const;
const isRecord=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);

/** Verify the extra row as well as the next page boundary. This is not a database snapshot. */
export async function scanBroadcastAudiencePages(options:ScanOptions):Promise<BroadcastAudiencePreview&{checkedAt?:string}>{
  const {companyId,prefix,segment,checkedAt,pageSize,maxPages,readPage}=options;
  const now=checkedAt.getTime();
  if(!companyId||!prefix||!Number.isFinite(now)||!Number.isSafeInteger(pageSize)||pageSize<1||!Number.isSafeInteger(maxPages)||maxPages<1)return incomplete;
  const audience:BroadcastAudienceRecord[]=[];
  let after="",expectedFirst="";
  for(let page=0;page<maxPages;page++){
    const rows=await readPage(after,pageSize+1);
    if(!Array.isArray(rows)||rows.length>pageSize+1)return incomplete;
    const validated:AudienceRow[]=[];
    let previous=after;
    for(const row of rows){
      if(!isRecord(row)||typeof row.id!=="string"||!row.id.startsWith(prefix)||row.id<=previous||!isRecord(row.payload))return incomplete;
      const phoneKey=row.id.slice(prefix.length);
      const {companyId:owner,phone,optOut,marketingConsent,sector,stage}=row.payload;
      if(!/^[1-9]\d{9,14}$/.test(phoneKey)||owner!==companyId||typeof phone!=="string"||phone.replace(/\D/g,"")!==phoneKey)return incomplete;
      validated.push({id:row.id,payload:{companyId,phone,optOut,marketingConsent,sector,stage}});
      previous=row.id;
    }
    if(expectedFirst&&validated[0]?.id!==expectedFirst)return incomplete;
    const data=validated.slice(0,pageSize);
    audience.push(...data.map(row=>row.payload));
    const extra=validated[pageSize];
    if(!extra)return {...broadcastAudiencePreview(companyId,audience,now,true,segment),checkedAt:checkedAt.toISOString()};
    after=data[data.length-1].id;
    expectedFirst=extra.id;
  }
  return incomplete;
}
