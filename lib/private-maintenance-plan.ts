import {previewRecurringBilling} from "./automation-recurring-billing-preview.ts";
type Row=Record<string,unknown>;
export const privateMaintenanceServices=["Higienização","Manutenção preventiva"] as const;
type Service=typeof privateMaintenanceServices[number];
export type PrivateMaintenanceDraft={contractId:string;customerId:string;service:Service;scope:string;equipmentCount:number;startDate:string;firstDue:string;firstVisit:string;monthlyCents:number;renewalAdjustmentBp:number|null};
const validDate=(date:unknown):date is string=>typeof date==="string"&&/^20\d{2}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date+"T00:00:00Z").toISOString().slice(0,10)===date;
function monthOffset(date:string,months:number){
 const start=new Date(date+"T00:00:00Z"),target=new Date(start);target.setUTCDate(1);target.setUTCMonth(target.getUTCMonth()+months);
 const last=new Date(target);last.setUTCMonth(last.getUTCMonth()+1,0);
 target.setUTCDate(Math.min(start.getUTCDate(),last.getUTCDate()));return target.toISOString().slice(0,10);
}
function dayBefore(date:string){const d=new Date(date+"T00:00:00Z");d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);}
const key=(value:unknown)=>typeof value==="string"?value.trim().toUpperCase():"";
const text=(value:unknown,min:number,max:number):value is string=>typeof value==="string"&&value===value.trim()&&value.length>=min&&value.length<=max&&!/[\u0000-\u001f]/.test(value);
export function previewPrivateMaintenancePlan(input:PrivateMaintenanceDraft,context:{customers:Row[];titles:Row[];orders:Row[];pmoc:Row[]}){
 const id=key(input.contractId);
 if(!/^[A-Z0-9][A-Z0-9._-]{2,79}$/.test(id)||!text(input.customerId,1,120)||!privateMaintenanceServices.includes(input.service)||!text(input.scope,8,240)||!Number.isSafeInteger(input.equipmentCount)||input.equipmentCount<1||input.equipmentCount>1000)throw Error("Confira contrato, cliente, serviço, quantidade e escopo.");
 const customers=context.customers.filter(row=>row.id===input.customerId);
 if(customers.length!==1||typeof customers[0].name!=="string"||!customers[0].name.trim())throw Error("Selecione um cliente cadastrado sem duplicidade.");
 if(!validDate(input.startDate)||!validDate(input.firstDue)||!validDate(input.firstVisit)||input.firstDue<input.startDate||input.firstVisit<input.startDate)throw Error("Informe datas válidas a partir do início da vigência.");
 const renewalDate=monthOffset(input.startDate,12),endDate=dayBefore(renewalDate),secondVisit=monthOffset(input.firstVisit,6);
 if(!validDate(endDate)||!validDate(renewalDate)||secondVisit>endDate||input.firstDue>=renewalDate)throw Error("As duas visitas semestrais devem caber na vigência de 12 meses.");
 const billing=previewRecurringBilling({reference:id,firstDue:input.firstDue,endDate,amountCents:input.monthlyCents,intervalMonths:1,count:12});
 if(billing.rows.length!==12||billing.truncated)throw Error("As 12 mensalidades devem caber na vigência; confira o primeiro vencimento.");
 const adjustment=input.renewalAdjustmentBp;
 if(adjustment!==null&&(!Number.isSafeInteger(adjustment)||adjustment<0||adjustment>10000))throw Error("Informe reajuste estimado entre 0% e 100% ou deixe em branco.");
 const conflicts=context.titles.filter(row=>key(row.contractId)===id||key(row.id).startsWith("FIN-CTR-"+id+"-")).length+
  context.orders.filter(row=>[row.contractId,row.privateMaintenancePlanId,row.maintenancePlanId].some(v=>key(v)===id)).length+
  context.pmoc.filter(row=>[row.id,row.contractId].some(v=>key(v)===id)).length;
 const otherPlans=context.pmoc.filter(row=>row.customerId===input.customerId&&!/inativ|cancelad/i.test(String(row.status||""))).length;
 const visits=[input.firstVisit,secondVisit].map((plannedDate,index)=>({number:index+1,plannedDate,weekend:[0,6].includes(new Date(plannedDate+"T00:00:00Z").getUTCDay()),service:input.service,equipmentCount:input.equipmentCount}));
 return {simulation:true as const,persisted:false as const,contractId:id,customerId:input.customerId,customerName:customers[0].name,startDate:input.startDate,endDate,renewalDate,visits,billing:billing.rows,totalCents:billing.totalCents,renewalMonthlyCents:adjustment===null?null:Math.round(input.monthlyCents*(10000+adjustment)/10000),conflicts,otherPlans};
}
