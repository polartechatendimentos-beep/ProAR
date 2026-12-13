export const journeyPriority=["recovery","postSale","maintenance","reactivation","loyalty"] as const;
export type JourneyKind=typeof journeyPriority[number];
type Candidate={phone:string};
export function journeyPreview(groups:Record<JourneyKind,readonly Candidate[]>,selected:JourneyKind|"all"){
 const seen=new Set<string>();
 const counts=journeyPriority.map(kind=>{
  const phones=new Set(groups[kind].map(row=>row.phone).filter(phone=>/^\d{10,15}$/.test(phone)));
  let unique=0,overlap=0;
  if(selected==="all"||selected===kind)for(const phone of phones){if(seen.has(phone))overlap++;else{seen.add(phone);unique++;}}
  return {kind,candidates:phones.size,unique,overlap};
 });
 return {counts,total:seen.size,overlap:counts.reduce((sum,row)=>sum+row.overlap,0)};
}
