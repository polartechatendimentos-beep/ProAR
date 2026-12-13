import type { HierarchySelection } from "./customer-hierarchy";

export type OrderCreateFields = {
  selectedClient: string; selectedClientId: string; unit: string; sector: string; room: string; orderObservations?: string;
  hierarchyLocation: HierarchySelection | null; orderAddressOverride: string | null;
  tech: string; date: string; time: string; description: string;
  orderPriority: "Baixa" | "Normal" | "Alta" | "Urgente"; orderServiceType: string;
  orderChecklist: string; orderTag: string; orderExternalCode: string; orderCheckInRequirement: string;
  orderEstimatedDuration: string; orderPmocRepeat: boolean; orderNpsEnabled: boolean;
  orderWhatsappEnabled: boolean; orderWhatsappReminderEnabled: boolean; orderWhatsappStatusEnabled: boolean;
  orderReminderHours: number; orderDiscount: number;
  selectedEquipmentIds: string[]; selectedCatalogIds: string[]; catalogQuantities: Record<string, number>;
};

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Draft = { version: 1; id: string; fields: OrderCreateFields };
export const orderCreateDraftKey = (scope: string) => scope ? `os-create-form:${scope}` : "";
export const validOrderCreationToken = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9-]{12,100}$/.test(value);

const object = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === "string");
const nonNegative = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const textFields = "selectedClient selectedClientId unit sector room tech date time description orderServiceType orderChecklist orderTag orderExternalCode orderCheckInRequirement orderEstimatedDuration".split(" ");
const flagFields = "orderPmocRepeat orderNpsEnabled orderWhatsappEnabled orderWhatsappReminderEnabled orderWhatsappStatusEnabled".split(" ");
const maxLength = 80_000;

function validFields(v: unknown): v is OrderCreateFields {
  if (!object(v) || !textFields.every(k => typeof v[k] === "string") || (v.orderObservations !== undefined && typeof v.orderObservations !== "string") || !flagFields.every(k => typeof v[k] === "boolean") ||
    !["Baixa","Normal","Alta","Urgente"].includes(String(v.orderPriority)) ||
    !nonNegative(v.orderDiscount) || !nonNegative(v.orderReminderHours) ||
    !strings(v.selectedEquipmentIds) || !strings(v.selectedCatalogIds) || !object(v.catalogQuantities) ||
    !Object.values(v.catalogQuantities).every(nonNegative) ||
    !(v.orderAddressOverride === null || typeof v.orderAddressOverride === "string")) return false;
  const location = v.hierarchyLocation;
  return location === null || (object(location) && strings(location.path) &&
    ["customerId","client","unit","sector","room"].every(k => typeof location[k] === "string") &&
    ["unitId","sectorId","roomId","structureId","address"].every(k => location[k] === undefined || typeof location[k] === "string"));
}

export function parseOrderCreateDraft(raw: string): Draft {
  if (raw.length > maxLength) throw new Error("Rascunho muito grande.");
  const draft: unknown = JSON.parse(raw);
  if (!object(draft) || draft.version !== 1 || !validOrderCreationToken(draft.id) || !validFields(draft.fields)) throw new Error("Rascunho incompatível.");
  return {version:1,id:draft.id,fields:draft.fields};
}

export function writeOrderCreateDraft(store: Store, key: string, expected: string | null, id: string, fields: OrderCreateFields) {
  const next = JSON.stringify({version:1,id,fields});
  parseOrderCreateDraft(next);
  if (!key || store.getItem(key) !== expected) throw new Error("O rascunho mudou em outra aba. Feche e reabra a Nova OS para conferir.");
  if (next !== expected) store.setItem(key,next);
  return next;
}

export function clearOrderCreateDraft(store: Store, key: string, expected: string) {
  if (!key || store.getItem(key) !== expected) return false;
  store.removeItem(key);
  return true;
}

/** Historical orders without a token are allowed. A token already recorded cannot be moved to a different OS. */
export function orderCreationIdentityProblem(before: readonly Record<string,unknown>[], next: readonly Record<string,unknown>[]) {
  const previousById = new Map(before.map(row => [row.id,row.creationRequestId]));
  const ownerByToken = new Map(before.filter(row => validOrderCreationToken(row.creationRequestId)).map(row => [row.creationRequestId,row.id]));
  for (const row of next) {
    const token = row.creationRequestId, previous = previousById.get(row.id);
    if (token === previous && previousById.has(row.id)) continue;
    if (validOrderCreationToken(previous)) return "O identificador de criação de uma OS existente não pode ser alterado.";
    if (token === undefined || token === null || token === "") continue;
    if (!validOrderCreationToken(token)) return "O identificador de criação da OS é inválido.";
    if (ownerByToken.has(token) && ownerByToken.get(token) !== row.id) return "Este envio já pertence a outra OS. Atualize a lista antes de tentar de novo.";
    ownerByToken.set(token,row.id);
  }
  return null;
}
