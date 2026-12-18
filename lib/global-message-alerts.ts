import {observeInbox,type AlertCursor,type InboxSignal} from "./operational-alerts.ts";

export type MailNoticeBox={key:string;validity:string;uids:number[]};
export function observeMailNoticeBoxes(boxes:readonly MailNoticeBox[], existing:ReadonlyMap<string,AlertCursor>) {
 const cursors=new Map(existing);
 let added=0;
 for(const box of boxes){
  if(!box.key||!/^\d{1,30}$/.test(box.validity))continue;
  const scope=JSON.stringify([box.key,box.validity]);
  const signals:InboxSignal[]=[...new Set(box.uids.filter(uid=>Number.isSafeInteger(uid)&&uid>0&&uid<=4294967295))].map(uid=>({key:String(uid),target:"",value:uid}));
  const result=observeInbox(signals,cursors.get(scope));
  for(const prior of cursors.keys()) {
   if(prior!==scope&&JSON.parse(prior)[0]===box.key)cursors.delete(prior);
  }
  cursors.set(scope,result.cursor);
  added+=result.added.length;
 }
 return {cursors,added};
}
