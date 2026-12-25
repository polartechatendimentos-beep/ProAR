import type {OrderAlertCategory} from "./agenda-order-notices.ts";
export const PUSH_AGENDA_CATEGORIES=["today","upcoming","overdue"] as const;
export type PushPreferences={includeWhatsApp:boolean;agendaCategories:OrderAlertCategory[]};
/** Old leases opted into all WhatsApp alerts and either every agenda category or none. */
export function pushPreferences(input:{includeWhatsApp?:unknown;includeAgenda?:unknown;agendaCategories?:unknown}):PushPreferences{
 const {includeWhatsApp,includeAgenda,agendaCategories}=input;
 if(includeWhatsApp!==undefined&&typeof includeWhatsApp!=="boolean")throw Error("Canal WhatsApp inválido.");
 if(includeAgenda!==undefined&&typeof includeAgenda!=="boolean")throw Error("Canal agenda inválido.");
 if(agendaCategories!==undefined&&(!Array.isArray(agendaCategories)||agendaCategories.length>3||new Set(agendaCategories).size!==agendaCategories.length||agendaCategories.some(value=>!(PUSH_AGENDA_CATEGORIES as readonly unknown[]).includes(value))))throw Error("Categorias de agenda inválidas.");
 const selected=agendaCategories===undefined?(includeAgenda===true?[...PUSH_AGENDA_CATEGORIES]:[]):PUSH_AGENDA_CATEGORIES.filter(category=>(agendaCategories as unknown[]).includes(category));
 if(Boolean(selected.length)!==(includeAgenda===true))throw Error("Selecione ao menos uma categoria ao habilitar a agenda.");
 return {includeWhatsApp:includeWhatsApp!==false,agendaCategories:selected};
}
export function hasPushChannels(preferences:PushPreferences,includeMail:boolean){
 return preferences.includeWhatsApp||includeMail||preferences.agendaCategories.length>0;
}
export function samePushPreferences(a:PushPreferences,b:PushPreferences){
 return a.includeWhatsApp===b.includeWhatsApp&&a.agendaCategories.join(",")===b.agendaCategories.join(",");
}
export function filterAgendaSignals<T extends {category:OrderAlertCategory}>(signals:readonly T[],preferences:PushPreferences):T[]{
 return signals.filter(signal=>preferences.agendaCategories.includes(signal.category));
}
