import type {ActionState,ActionRow} from "./chatdesk-actions.ts";
import {isDeepStrictEqual} from "node:util";
export const validTrackingId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,120}$/.test(v);
export const validTrackingToken=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{20,120}$/.test(v);
export const serviceTrackingId=(company:string,order:string)=>"osmap-"+company+"-"+order;
const text=(value:unknown,max:number)=>typeof value==="string"?value.slice(0,max):"";
/** Rebuild the public projection from the saved operational state only.
 * No internal notes, payment, address, phone, personal signature or costs. */
export function publicServiceProjection(state:ActionState&{_companyId?:string},company:string,orderId:string,token:string){
 if(state._companyId!==company||!validTrackingId(company)||!validTrackingId(orderId)||!validTrackingToken(token))return null;
 const rows=state.serviceOrders.filter(o=>o.id===orderId),o=rows[0];
 if(rows.length!==1||!o||o.trackingToken!==token||state.serviceOrders.filter(o=>o.trackingToken===token).length!==1)return null;
 const events=Array.isArray(o.timeline)?o.timeline:[],visible=events.filter(e=>e&&typeof e==="object"&&e.customerVisible===true);
 const timeline=visible.map(e=>({id:text(e.id,180),createdAt:text(e.createdAt,64),status:text(e.status,120),...(typeof e.customerNote==="string"?{customerNote:e.customerNote.slice(0,3000)}:{}),...(Array.isArray(e.photos)?{photos:e.photos.filter((p:unknown)=>typeof p==="string").slice(0,20)}:{}),customerVisible:true}));
 if(timeline.some(e=>!e.id||!Number.isFinite(Date.parse(e.createdAt)))||new Set(timeline.map(e=>e.id)).size!==timeline.length)return null;
 return {token,companyId:company,orderId,client:text(o.client,160),service:text(o.service,250),date:text(o.date,15),time:text(o.time,10),status:text(o.status,120),npsEnabled:o.npsEnabled===true,timeline};
}
export type ServiceTrackingProjection=NonNullable<ReturnType<typeof publicServiceProjection>>;
export function matchesServiceProjection(snapshot:ActionRow,projection:ServiceTrackingProjection){
 if(snapshot.token!==projection.token||snapshot.companyId!==projection.companyId||snapshot.orderId!==projection.orderId)return false;
 const {token,companyId,orderId,client,service,date,time,status,npsEnabled,timeline}=snapshot;
 // JSON normalization removes undefined optional fields, as persisted by the DB.
 const normalized=(value:unknown)=>JSON.parse(JSON.stringify(value));
 return isDeepStrictEqual(normalized({token,companyId,orderId,client,service,date,time,status,npsEnabled,timeline}),normalized(projection));
}
