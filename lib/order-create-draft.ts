import type {InlineOrderCustomerDraft} from "./order-inline-customer";
import type { HierarchySelection } from "./customer-hierarchy";

export type OrderCreateFields = {
  pendingCustomer?: InlineOrderCustomerDraft;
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

// Keep the primary shared draft authoritative. A quota failure may use a tab-local
// copy, bound to the exact primary version observed before the failed write.
type TemporaryDraft = { base: string | null; value: string };
const isQuotaError = (e: unknown) => e instanceof Error && (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED");
export function orderCreateDraftStorage(primary: () => Store, temporary: () => Store) {
  const fallbackKey = (key: string) => key + ":temporary-v1";
  let tabLocal = false;
  function readFallback(key: string): TemporaryDraft | null {
    let raw: string | null;
    try { raw = temporary().getItem(fallbackKey(key)); } catch { return null; }
    if (raw === null) return null;
    const entry: unknown = JSON.parse(raw);
    if (!object(entry) || !(entry.base === null || typeof entry.base === "string") || typeof entry.value !== "string") throw new Error("Rascunho temporário incompatível.");
    return {base:entry.base,value:entry.value};
  }
  function inspect(key: string) {
    const shared = primary().getItem(key), fallback = readFallback(key);
    if (fallback && fallback.base !== shared && fallback.value !== shared) throw new Error("O rascunho mudou em outra aba. Confira a versão antes de enviar.");
    tabLocal = Boolean(fallback);
    return {shared,fallback};
  }
  return {
    getItem(key: string) { const {shared,fallback}=inspect(key); return fallback?.value ?? shared; },
    setItem(key: string,value: string) {
      const {shared,fallback}=inspect(key);
      if (!fallback) {
        try { primary().setItem(key,value); tabLocal=false; return; }
        catch (error) { if (!isQuotaError(error)) throw error; }
      }
      if (primary().getItem(key)!==shared) throw new Error("O rascunho mudou em outra aba. Confira a versão antes de enviar.");
      try { temporary().setItem(fallbackKey(key),JSON.stringify({base:shared,value})); }
      catch { throw new Error("O armazenamento do navegador está cheio ou indisponível, inclusive nesta aba."); }
      tabLocal=true;
    },
    removeItem(key: string) {
      const {shared,fallback}=inspect(key);
      // Never erase a different tab's newer primary copy.
      if (fallback) {
        if (shared!==null) primary().removeItem(key);
        temporary().removeItem(fallbackKey(key));
      } else primary().removeItem(key);
      tabLocal=false;
    },
    isTemporary() { return tabLocal; }
  };
}

export function orderDraftFailureMessage(error: unknown) {
  if (isQuotaError(error)) return "Armazenamento do navegador cheio. Libere espaço sem apagar rascunhos pendentes.";
  if (error instanceof Error && error.name==="SecurityError") return "O navegador bloqueou o armazenamento local. Confira as permissões deste site.";
  const message=error instanceof Error?error.message:"";
  if (/^O rascunho mudou em outra aba|^Rascunho (temporário incompatível|incompatível|muito grande)|^O armazenamento do navegador/.test(message)) return message;
  return "Não foi possível guardar o rascunho neste aparelho. Os campos preenchidos foram mantidos.";
}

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
  const pending=v.pendingCustomer;
  if(pending!==undefined&&(!object(pending)||!["name","legalName","tradeName","doc","phone","email","address","city","state"].every(k=>typeof pending[k]==="string"&&(pending[k] as string).length<=1000)||!["street","addressNumber","zipCode","neighborhood","complement","organizationType"].every(k=>pending[k]===undefined||typeof pending[k]==="string"&&(pending[k] as string).length<=1000)))return false;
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
