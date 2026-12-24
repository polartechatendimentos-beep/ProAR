export type WarrantyState="within"|"expired"|"pending-date"|"future"|"not-recorded";
export type EquipmentWarranty={months?:number;installationDate?:string;estimatedUntil?:string;nextMaintenanceDate?:string;state:WarrantyState};
function dateOnly(value:unknown):string|undefined{
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return undefined;
 if(Number(value.slice(0,4))<1900||Number(value.slice(0,4))>2200)return undefined;
 const date=new Date(value+"T12:00:00Z");return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?value:undefined;
}
function addMonths(date:string,months:number){
 const [year,month,day]=date.split("-").map(Number);const first=new Date(Date.UTC(year,month-1+months,1,12));const last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0,12)).getUTCDate();
 return new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),Math.min(day,last),12)).toISOString().slice(0,10);
}
export function equipmentWarranty(row:{warrantyMonths?:unknown;installationDate?:unknown;nextMaintenanceDate?:unknown},today:string):EquipmentWarranty{
 const installationDate=dateOnly(row.installationDate),nextMaintenanceDate=dateOnly(row.nextMaintenanceDate),asOf=dateOnly(today);
 const numeric=typeof row.warrantyMonths==="number"?row.warrantyMonths:typeof row.warrantyMonths==="string"&&/^\d{1,4}$/.test(row.warrantyMonths.trim())?Number(row.warrantyMonths.trim()):0;
 const months=Number.isInteger(numeric)&&numeric>0&&numeric<=1200?numeric:undefined;
 const base={months,installationDate,nextMaintenanceDate};
 if(!months)return {...base,state:"not-recorded"};
 if(!installationDate||!asOf)return {...base,state:"pending-date"};
 const estimatedUntil=addMonths(installationDate,months);
 return {...base,estimatedUntil,state:installationDate>asOf?"future":estimatedUntil<asOf?"expired":"within"};
}
