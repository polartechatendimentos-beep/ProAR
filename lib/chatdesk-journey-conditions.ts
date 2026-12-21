import {journeyPhoneKey,type JourneyKind} from "./chatdesk-journey-preview.ts";
type Row={phone:string;customerId?:string|null;source?:string;postSaleReviewAllowed?:boolean};
export type JourneyConditions={source:string;requireCustomer:boolean};
export function filterJourneyCandidates<T extends {phone:string}>(groups:Record<JourneyKind,readonly T[]>,rows:readonly Row[],conditions:JourneyConditions):Record<JourneyKind,T[]>{
 const byPhone=new Map<string,Row[]>();
 for(const row of rows){
  const key=journeyPhoneKey(row.phone);
  if(!key)continue;
  const group=byPhone.get(key)||[];group.push(row);byPhone.set(key,group);
 }
 const eligible=(phone:string)=>{
  const key=journeyPhoneKey(phone);
  const matches=key?byPhone.get(key):undefined;
  if(!matches?.length)return false;
  return matches.every(row=>row.postSaleReviewAllowed===true&&(!conditions.requireCustomer||Boolean(row.customerId))&&(!conditions.source||row.source===conditions.source));
 };
 return {recovery:groups.recovery.filter(row=>eligible(row.phone)),postSale:groups.postSale.filter(row=>eligible(row.phone)),maintenance:groups.maintenance.filter(row=>eligible(row.phone)),reactivation:groups.reactivation.filter(row=>eligible(row.phone)),loyalty:groups.loyalty.filter(row=>eligible(row.phone))};
}
