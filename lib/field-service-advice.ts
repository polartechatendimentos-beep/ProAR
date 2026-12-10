export const FIELD_ADVICE_KEYS=["activeStaff","documentReviews","missingNrReferences","routeMissing","resourceReviews","completedOrders","incompleteCosts","plannedOrders","missingDuration","plannedMinutes"] as const;
export type FieldAdviceMetrics=Record<typeof FIELD_ADVICE_KEYS[number],number>;
export function parseFieldAdviceMetrics(value:unknown):FieldAdviceMetrics{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Indicadores inválidos.");
 const row=value as Record<string,unknown>;
 if(Object.keys(row).length!==FIELD_ADVICE_KEYS.length||Object.keys(row).some(k=>!(FIELD_ADVICE_KEYS as readonly string[]).includes(k)))throw Error("Indicadores inválidos.");
 for(const k of FIELD_ADVICE_KEYS)if(typeof row[k]!=="number"||!Number.isSafeInteger(row[k])||Number(row[k])<0||Number(row[k])>100000000)throw Error("Indicadores inválidos.");
 return Object.fromEntries(FIELD_ADVICE_KEYS.map(k=>[k,row[k]])) as FieldAdviceMetrics;
}
