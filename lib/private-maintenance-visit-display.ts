/** Presentation-only marker for an included visit already linked by annual activation.
 * The server's protected activation/receipt remains the source of authority. */
type Visit = {noCharge?:unknown;total?:unknown;privateMaintenanceActivationId?:unknown;privateMaintenancePlanId?:unknown;privateMaintenanceDraftId?:unknown;privateMaintenanceVisitKey?:unknown;privateMaintenanceTargetDate?:unknown};
export function annualMaintenanceVisit(row:Visit){
 const linked=[row.privateMaintenanceActivationId,row.privateMaintenancePlanId,row.privateMaintenanceDraftId,row.privateMaintenanceVisitKey].every(v=>typeof v==="string"&&v.trim().length>0);
 const date=String(row.privateMaintenanceTargetDate||"");
 if(!linked||row.noCharge!==true||row.total!==0||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
 const parsed=new Date(date+"T12:00:00Z");
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)return null;
 return {targetDate:date,targetLabel:date.split("-").reverse().join("/"),label:"Inclusa no plano anual"};
}
