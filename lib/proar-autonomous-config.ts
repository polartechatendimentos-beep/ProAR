import {BUDGET_PRICE_TABLES,type BudgetPriceTable} from "./pdv-price-tables.ts";
import {FIELD_SERVICE_TYPES,type FieldServiceType} from "./field-service-competencies.ts";
export type AutonomousServiceQualification={serviceId:string;serviceType:FieldServiceType};
export type AutonomousConfig={enabled:boolean;bookingEnabled:boolean;table:BudgetPriceTable;serviceIds:string[];serviceQualifications?:AutonomousServiceQualification[];rescheduleEnabled?:boolean;waitlistEnabled?:boolean;waitlistNotifyEnabled?:boolean;quoteConversionEnabled?:boolean;serviceStatusNotifyEnabled?:boolean;relationshipNotifyEnabled?:boolean;selfServiceEnabled?:boolean;appointmentReminderPilotEnabled?:boolean};
export const defaultAutonomousConfig:AutonomousConfig={enabled:false,bookingEnabled:false,table:"Padrão",serviceIds:[]};
export function validateAutonomousConfig(raw:unknown):AutonomousConfig{
 if(raw===undefined)return defaultAutonomousConfig;
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Configuração da ProAR IA inválida.");
 const r=raw as Record<string,unknown>;
 if(!BUDGET_PRICE_TABLES.includes(r.table as BudgetPriceTable)||!Array.isArray(r.serviceIds)||r.serviceIds.length>100||r.serviceIds.some(id=>typeof id!=="string"||!id.trim()||id.length>100||/[\r\n|]/.test(id)))throw Error("Informe tabela e códigos de serviços autorizados.");
 const serviceIds=[...new Set((r.serviceIds as string[]).map(id=>id.trim()))];
 if(r.enabled===true&&!serviceIds.length)throw Error("Selecione serviços autorizados antes de ativar a IA comercial.");
 let serviceQualifications:AutonomousServiceQualification[]|undefined;
 if(r.serviceQualifications!==undefined){
  if(!Array.isArray(r.serviceQualifications)||r.serviceQualifications.length>100)throw Error("Informe os tipos de atendimento dos serviços autorizados.");
  serviceQualifications=r.serviceQualifications.map(row=>{
   if(!row||typeof row!=="object"||Array.isArray(row)||typeof row.serviceId!=="string"||!serviceIds.includes(row.serviceId)||!FIELD_SERVICE_TYPES.includes(row.serviceType))throw Error("Tipo de atendimento inválido ou serviço não autorizado.");
   return {serviceId:row.serviceId,serviceType:row.serviceType};
  });
  if(new Set(serviceQualifications.map(row=>row.serviceId)).size!==serviceQualifications.length)throw Error("Há serviços com competências duplicadas.");
 }
 if(r.rescheduleEnabled!==undefined&&typeof r.rescheduleEnabled!=="boolean")throw Error("Configuração de reagendamento inválida.");
 if(r.appointmentReminderPilotEnabled!==undefined&&typeof r.appointmentReminderPilotEnabled!=="boolean")throw Error("Configuração de lembrete de agenda inválida.");
 if(r.selfServiceEnabled!==undefined&&typeof r.selfServiceEnabled!=="boolean")throw Error("Configuração de autoatendimento inválida.");
 if(r.relationshipNotifyEnabled!==undefined&&typeof r.relationshipNotifyEnabled!=="boolean")throw Error("Configuração de pós-venda inválida.");
 if(r.serviceStatusNotifyEnabled!==undefined&&typeof r.serviceStatusNotifyEnabled!=="boolean")throw Error("Configuração de avisos da OS inválida.");
 if(r.quoteConversionEnabled!==undefined&&typeof r.quoteConversionEnabled!=="boolean")throw Error("Configuração de conversão automática inválida.");
 if(r.waitlistNotifyEnabled!==undefined&&typeof r.waitlistNotifyEnabled!=="boolean")throw Error("Configuração de aviso de vaga inválida.");
 if(r.waitlistEnabled!==undefined&&typeof r.waitlistEnabled!=="boolean")throw Error("Configuração de lista de espera inválida.");
 return {...(r.enabled===true&&r.appointmentReminderPilotEnabled===true?{appointmentReminderPilotEnabled:true}:{}),...(r.enabled===true&&r.selfServiceEnabled===true?{selfServiceEnabled:true}:{}),...(r.enabled===true&&r.relationshipNotifyEnabled===true?{relationshipNotifyEnabled:true}:{}),...(r.enabled===true&&r.serviceStatusNotifyEnabled===true?{serviceStatusNotifyEnabled:true}:{}),...(r.enabled===true&&r.bookingEnabled===true&&r.waitlistEnabled===true&&r.waitlistNotifyEnabled===true?{waitlistNotifyEnabled:true}:{}),...(r.enabled===true&&r.quoteConversionEnabled===true?{quoteConversionEnabled:true}:{}),...(r.enabled===true&&r.bookingEnabled===true&&r.waitlistEnabled===true?{waitlistEnabled:true}:{}),...(r.enabled===true&&r.bookingEnabled===true&&r.rescheduleEnabled===true?{rescheduleEnabled:true}:{}),...(serviceQualifications!==undefined?{serviceQualifications}:{}),enabled:r.enabled===true,bookingEnabled:r.enabled===true&&r.bookingEnabled===true,table:r.table as BudgetPriceTable,serviceIds};
}

/** Only an explicit administrator mapping authorizes automated technician selection. */
export function autonomousServiceType(config:AutonomousConfig,serviceId:string):FieldServiceType|null{
 if(!config.serviceIds.includes(serviceId))return null;
 if(!Array.isArray(config.serviceQualifications))return null;
 const matches=config.serviceQualifications.filter(row=>row.serviceId===serviceId&&FIELD_SERVICE_TYPES.includes(row.serviceType));
 return matches.length===1?matches[0].serviceType:null;
}
