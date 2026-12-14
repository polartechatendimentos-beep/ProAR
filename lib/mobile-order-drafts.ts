import type { PendingOrderSubmission } from "./mobile-order-submission";
import type { MobileFieldOrder } from "./mobile-field";
import type { EquipmentWorkDraft } from "./mobile-equipment-work";
export type OrderDraft={version:number;editToken?:string;observations?:string;measurements?:Record<string,string>;beforePhotos?:string[];afterPhotos?:string[];equipmentLabelPhotos?:string[];equipmentLabelAbsent?:boolean;equipmentLabelAbsentReason?:string;report:string;diagnosis:string;checklist:Record<string,boolean>;equipmentIds:string[];equipmentWork?:EquipmentWorkDraft;before:string;after:string;signature:string;signerName:string;savedAt:number;pendingSubmission?:PendingOrderSubmission;orderSnapshot?:MobileFieldOrder};
/** A snapshot made while viewing an OS is not an edit that needs conflict review. */
export function orderDraftHasEdits(draft:OrderDraft){
  const source=draft.orderSnapshot;
  if(draft.pendingSubmission||!source)return true;
  const equal=(a:Record<string,unknown>,b:Record<string,unknown>)=>Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>Object.hasOwn(b,k)&&v===b[k]);
  const ids=source.equipmentIds||[];
  return Object.keys(draft.equipmentWork||{}).length>0||draft.report!==(source.executedService||"")||draft.diagnosis!==(source.diagnosis||"")||
    (draft.observations||"")!==(source.observations||"")||
    !equal(draft.measurements||{},source.measurements||{})||!equal(draft.checklist||{},source.mobileChecklist||{})||
    draft.equipmentIds.length!==ids.length||draft.equipmentIds.some((id,i)=>id!==ids[i])||
    Boolean(draft.equipmentLabelAbsent)!==Boolean(source.equipmentLabelAbsent)||
    (draft.equipmentLabelAbsentReason||"")!==(source.equipmentLabelAbsentReason||"")||
    Boolean(draft.before||draft.after||draft.signature||draft.signerName||draft.beforePhotos?.length||draft.afterPhotos?.length||draft.equipmentLabelPhotos?.length);
}
type DraftRow={id:string;scope?:string;orderId?:string;iv:Uint8Array;cipher:ArrayBuffer};
const pending=new Map<string,Promise<unknown>>();
function open(){return new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open("proar-order-drafts-v1",1);r.onupgradeneeded=()=>{r.result.createObjectStore("drafts",{keyPath:"id"});r.result.createObjectStore("keys");};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function read<T>(db:IDBDatabase,store:string,id:string){return new Promise<T|undefined>((resolve,reject)=>{const r=db.transaction(store).objectStore(store).get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function write(db:IDBDatabase,store:string,value:unknown,id?:string){return new Promise<void>((resolve,reject)=>{const tx=db.transaction(store,"readwrite");if(id)tx.objectStore(store).put(value,id);else tx.objectStore(store).put(value);tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);});}
async function key(db:IDBDatabase,scope:string){let value=await read<CryptoKey>(db,"keys",scope);if(value)return value;value=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);return new Promise<CryptoKey>((resolve,reject)=>{const tx=db.transaction("keys","readwrite"),store=tx.objectStore("keys"),r=store.get(scope);let chosen=value!;r.onsuccess=()=>{if(r.result)chosen=r.result;else store.put(value,scope);};tx.oncomplete=()=>resolve(chosen);tx.onabort=()=>reject(tx.error);});}
function serial<T>(id:string,task:()=>Promise<T>):Promise<T>{const next=(pending.get(id)||Promise.resolve()).catch(()=>{}).then(task);pending.set(id,next);void next.finally(()=>{if(pending.get(id)===next)pending.delete(id);}).catch(()=>{});return next;}
export function saveOrderDraft(scope:string,orderId:string,draft:OrderDraft){const id=`${scope}:${orderId}`;return serial(id,async()=>{const db=await open();try{const iv=crypto.getRandomValues(new Uint8Array(12)),k=await key(db,scope),cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},k,new TextEncoder().encode(JSON.stringify(draft)));await write(db,"drafts",{id,scope,orderId,iv,cipher});}finally{db.close();}});}
export function loadOrderDraft(scope:string,orderId:string){const id=`${scope}:${orderId}`;return serial(id,async()=>{const db=await open();try{const row=await read<DraftRow>(db,"drafts",id);if(!row)return null;const k=await key(db,scope),bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(row.iv)},k,row.cipher);const value=JSON.parse(new TextDecoder().decode(bytes)) as OrderDraft;return (Boolean(value.pendingSubmission)||value.savedAt>Date.now()-30*86400000)?value:null;}finally{db.close();}});}
export function clearOrderDraft(scope:string,orderId:string){const id=`${scope}:${orderId}`;return serial(id,async()=>{const db=await open();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction("drafts","readwrite");tx.objectStore("drafts").delete(id);tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});}finally{db.close();}});}

/** Pending commands remain recoverable after a lost response or reload, scoped to company/user. */
export async function listOrderDrafts(scope:string) {
  const db=await open();
  let ids:string[];
  try {
    const keys=await new Promise<string[]>((resolve,reject)=>{const r=db.transaction("drafts").objectStore("drafts").getAllKeys();r.onsuccess=()=>resolve(r.result.filter((id):id is string=>typeof id==="string"&&id.startsWith(`${scope}:`)));r.onerror=()=>reject(r.error);});
    const rows=await Promise.all(keys.map(id=>read<DraftRow>(db,"drafts",id)));
    ids=rows.filter((row):row is DraftRow&{orderId:string}=>Boolean(row?.scope===scope&&typeof row.orderId==="string"&&row.id===`${scope}:${row.orderId}`)).map(row=>row.orderId);
  }
  finally { db.close(); }
  const rows=await Promise.all(ids.map(id=>loadOrderDraft(scope,id)));
  return rows.filter((row):row is OrderDraft=>Boolean(row));
}

export async function listPendingOrderDrafts(scope:string){return (await listOrderDrafts(scope)).filter(row=>Boolean(row.pendingSubmission&&row.orderSnapshot));}
