import { registrationNameKey } from "./registration-uppercase.ts";
export type CustomerStructureCustomer = {
  id: string;
  name: string;
  organizationType?: string;
};

export type CustomerStructureRecord = {
  id: string;
  name: string;
  client?: string;
  customerId?: string;
  category?: string;
  hierarchyLevel?: string;
  parentId?: string;
  parentUnit?: string;
  [key: string]: unknown;
};

const belongsToCustomer = (record: CustomerStructureRecord, customer: CustomerStructureCustomer) =>
  record.customerId ? record.customerId === customer.id : registrationNameKey(record.client) === registrationNameKey(customer.name);

const normalizeLevel = (value?: string) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-BR");
const isPublicCustomer = (customer: CustomerStructureCustomer) => /^(prefeitura|municipio)\b/.test(normalizeLevel(customer.name)) || /prefeitura|orgao publico|autarquia|fundacao|entidade publica/i.test(normalizeLevel(customer.organizationType));

const canonicalPublicLevel = (record: CustomerStructureRecord | undefined) => {
  const level=normalizeLevel(record?.hierarchyLevel || record?.category);
  if (["secretaria","diretoria","departamento","orgao"].includes(level)) return "Secretaria";
  if (["unidade","filial"].includes(level)) return "Unidade";
  if (level === "setor") return "Setor";
  if (["sala","ambiente"].includes(level)) return "Sala";
  return "";
};

const validatePublicHierarchy = (
  customer: CustomerStructureCustomer,
  draft: CustomerStructureRecord,
  parent: CustomerStructureRecord | undefined,
) => {
  if (!isPublicCustomer(customer)) return;
  const level=canonicalPublicLevel(draft);
  if (!level) throw new Error("Para Prefeitura, use Cliente principal → Setor → Unidade → Ambiente.");
  if (level === "Secretaria" && parent) throw new Error("Secretaria deve ficar vinculada diretamente à Prefeitura.");
  if (level === "Unidade" && parent && !["Secretaria","Setor"].includes(canonicalPublicLevel(parent))) throw new Error("Unidade deve ficar no cliente principal ou em um Setor/Secretaria.");
  if (level === "Setor" && parent && canonicalPublicLevel(parent) !== "Unidade") throw new Error("Setor deve ficar no cliente principal ou em uma Unidade legada.");
  if (level === "Sala" && !["Unidade","Setor"].includes(canonicalPublicLevel(parent))) throw new Error("Sala/Ambiente deve ser vinculada a uma Unidade ou Setor.");
};

const descendantsOf = (id: string, structures: CustomerStructureRecord[]) => {
  const descendants = new Set<string>();
  const visit = (parentId: string) => {
    structures.filter(item => item.parentId === parentId).forEach(item => {
      if (descendants.has(item.id)) return;
      descendants.add(item.id);
      visit(item.id);
    });
  };
  visit(id);
  return descendants;
};

export function prepareCustomerStructureSave(
  customer: CustomerStructureCustomer,
  draft: CustomerStructureRecord,
  structures: CustomerStructureRecord[],
  customers?: CustomerStructureCustomer[],
) {
  const name = String(draft.name || "").trim();
  if (!customer.id || !customer.name.trim()) throw new Error("Cliente principal inválido.");
  if (!name) throw new Error("Informe o nome da estrutura.");

  const existing = draft.id ? structures.find(item => item.id === draft.id) : undefined;
  const legacyOwnerConfirmed = existing && !existing.customerId && registrationNameKey(existing.client) === registrationNameKey(customer.name) && customers?.filter(item => normalizeLevel(item.name) === normalizeLevel(customer.name)).length === 1 && customers.some(item => item.id === customer.id);
  if (existing && existing.customerId !== customer.id && !legacyOwnerConfirmed) {
    throw new Error("A estrutura existente não possui vínculo confirmado com este cliente. Regularize o cadastro antes de editar.");
  }

  const parentId = String(draft.parentId || "").trim();
  const parent = parentId ? structures.find(item => item.id === parentId) : undefined;
  if (parentId && !parent) throw new Error("A estrutura superior selecionada não existe mais.");
  if (parent && !belongsToCustomer(parent, customer)) throw new Error("A estrutura superior pertence a outro cliente.");
  if (parent && !parent.customerId) throw new Error("A estrutura superior possui vínculo legado sem ID do cliente. Regularize o cadastro antes de criar novos vínculos.");
  if (parentId === draft.id) throw new Error("Uma estrutura não pode ser vinculada a ela mesma.");
  if (draft.id && descendantsOf(draft.id, structures).has(parentId)) throw new Error("Não é permitido criar um ciclo na hierarquia.");
  const unchangedHierarchy = existing && String(existing.parentId || existing.parentStructureId || "") === parentId && normalizeLevel(existing.hierarchyLevel || existing.category) === normalizeLevel(draft.hierarchyLevel || draft.category);
  if (!unchangedHierarchy) validatePublicHierarchy(customer, draft, parent);

  const record: CustomerStructureRecord = {
    ...existing,
    ...draft,
    name,
    client: customer.name,
    customerId: customer.id,
    parentId: parentId || undefined,
    parentUnit: parent?.name || undefined,
  };

  const exists = structures.some(item => item.id === record.id);
  const nextStructures = exists
    ? structures.map(item => item.id === record.id ? record : item)
    : [record, ...structures];

  const unitCount = nextStructures.filter(item => belongsToCustomer(item, customer)).length;
  return { record, nextStructures, unitCount };
}

/** Inactivation preserves legacy topology and requires an unambiguous owner. */
export function prepareCustomerStructureInactivation(
  customer: CustomerStructureCustomer,
  id: string,
  structures: CustomerStructureRecord[],
  customers: CustomerStructureCustomer[],
  reason: string,
) {
  const existing = structures.find(item => item.id === id);
  if (!existing) throw new Error("A estrutura não existe mais. Atualize o cadastro.");
  const uniqueOwner = customers.filter(item => normalizeLevel(item.name) === normalizeLevel(customer.name));
  if (existing.customerId ? existing.customerId !== customer.id : registrationNameKey(existing.client) !== registrationNameKey(customer.name) || uniqueOwner.length !== 1 || uniqueOwner[0].id !== customer.id) {
    throw new Error("Não foi possível confirmar o cliente desta estrutura.");
  }
  if (!reason.trim()) throw new Error("Informe o motivo da inativação.");
  const record = {...existing, customerId:customer.id, client:customer.name, status:"Inativo", changeReason:reason.trim()};
  const nextStructures = structures.map(item => item.id === id ? record : item);
  const unitCount = nextStructures.filter(item => belongsToCustomer(item, customer) && !/inativ|cancelad/i.test(String(item.status || ""))).length;
  return {record, nextStructures, unitCount};
}
