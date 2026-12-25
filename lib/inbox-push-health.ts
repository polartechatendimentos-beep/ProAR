export type PushChannel="whatsapp"|"email"|"agenda"|"test";
export type PushHealth={
 checkedAt?:number;check?:"ok"|"partial"|"failed";
 attemptAt?:number;result?:"pending"|"accepted"|"partial_or_failed"|"failed"|"expired";
 channels?:PushChannel[];
};
const channels=new Set<PushChannel>(["whatsapp","email","agenda","test"]);
/** Independent timestamps prevent a late network result from replacing a newer check or attempt. */
export function mergePushHealth(previous:PushHealth|undefined,patch:PushHealth):PushHealth{
 const result={...previous};
 if(Number.isFinite(patch.checkedAt)&&patch.checkedAt!>0&&patch.checkedAt!>=(previous?.checkedAt??0)&&["ok","partial","failed"].includes(patch.check||"")){
  result.checkedAt=patch.checkedAt;result.check=patch.check;
 }
 if(Number.isFinite(patch.attemptAt)&&patch.attemptAt!>0&&patch.attemptAt!>=(previous?.attemptAt??0)&&["pending","accepted","partial_or_failed","failed","expired"].includes(patch.result||"")){
  result.attemptAt=patch.attemptAt;result.result=patch.result;result.channels=[...new Set((Array.isArray(patch.channels)?patch.channels:[]).filter(channel=>channels.has(channel)))];
 }
 return result;
}
export function publicPushHealth(health:PushHealth|undefined):PushHealth{
 return mergePushHealth(undefined,health??{});
}
