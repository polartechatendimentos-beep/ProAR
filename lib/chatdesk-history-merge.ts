import type {ChatMessage} from "./chatdesk-local.ts";

export function mergeWhatsAppHistory(local:readonly ChatMessage[],provider:readonly ChatMessage[]) {
 const result=[...local];
 const seen=new Map<string,number>();
 const index=(row:ChatMessage,offset:number)=>{
   if(row.direction!=="in"&&row.direction!=="out")return;
   seen.set(row.direction+":"+row.id,offset);
   if(row.providerMessageId)seen.set(row.direction+":"+row.providerMessageId,offset);
 };
 local.forEach(index);
 for(const row of provider){
  const key=row.direction+":"+(row.providerMessageId||row.id);
  const old=seen.get(key);
  if(old!==undefined){
   const saved=result[old];
   if(row.mediaKind&&(!saved.mediaKind||!saved.mediaFileName)){
     result[old]={...saved,mediaKind:saved.mediaKind||row.mediaKind,...(!saved.mediaFileName&&row.mediaFileName?{mediaFileName:row.mediaFileName}:{}),
       ...(!saved.providerMessageId&&row.providerMessageId?{providerMessageId:row.providerMessageId}:{})};
     index(result[old],old);
   }
   continue;
  }
  index(row,result.length);result.push(row);
 }
 return result.sort((a,b)=>a.at.localeCompare(b.at));
}
