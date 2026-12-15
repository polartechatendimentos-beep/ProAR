export type MailReadingPart={kind:"text"|"references";text:string;count?:number};

/**
 * Group runs of image references exported as plain text by some mail clients:
 * [image: logo] <https://...> [image: social] <https://...>
 * Keep single references, unrelated URLs, and all ordinary prose visible.
 * Nothing is removed: grouped strings remain readable in a native disclosure.
 */
export function mailReadingParts(text:string):MailReadingPart[]{
 const pattern=/\[image:[^\]\r\n]{1,240}\][ \t]*(?:\r?\n[ \t]*)?<https?:\/\/[^\s<>]{1,2048}>/gi;
 const parts:MailReadingPart[]=[];
 let from=0,runStart=-1,runEnd=-1,count=0;
 function flush(){
  if(count>=2){
   if(runStart>from)parts.push({kind:"text",text:text.slice(from,runStart)});
   parts.push({kind:"references",text:text.slice(runStart,runEnd),count});
   from=runEnd;
  }
  count=0;
 }
 for(const match of text.matchAll(pattern)){
  const start=match.index,end=start+match[0].length;
  if(count&&text.slice(runEnd,start).trim())flush();
  if(!count)runStart=start;
  runEnd=end;
  count++;
 }
 flush();
 if(from<text.length||!parts.length)parts.push({kind:"text",text:text.slice(from)});
 return parts;
}
