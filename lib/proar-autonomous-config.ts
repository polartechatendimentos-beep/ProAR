import {BUDGET_PRICE_TABLES,type BudgetPriceTable} from "./pdv-price-tables.ts";
export type AutonomousConfig={enabled:boolean;bookingEnabled:boolean;table:BudgetPriceTable;serviceIds:string[]};
export const defaultAutonomousConfig:AutonomousConfig={enabled:false,bookingEnabled:false,table:"Padrão",serviceIds:[]};
export function validateAutonomousConfig(raw:unknown):AutonomousConfig{
 if(raw===undefined)return defaultAutonomousConfig;
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Configuração da ProAR IA inválida.");
 const r=raw as Record<string,unknown>;
 if(!BUDGET_PRICE_TABLES.includes(r.table as BudgetPriceTable)||!Array.isArray(r.serviceIds)||r.serviceIds.length>100||r.serviceIds.some(id=>typeof id!=="string"||!id.trim()||id.length>100||/[\r\n|]/.test(id)))throw Error("Informe tabela e códigos de serviços autorizados.");
 const serviceIds=[...new Set((r.serviceIds as string[]).map(id=>id.trim()))];
 if(r.enabled===true&&!serviceIds.length)throw Error("Selecione serviços autorizados antes de ativar a IA comercial.");
 return {enabled:r.enabled===true,bookingEnabled:r.enabled===true&&r.bookingEnabled===true,table:r.table as BudgetPriceTable,serviceIds};
}
