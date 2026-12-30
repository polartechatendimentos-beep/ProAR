"use client";

import {BrazilianScheduleInput} from "@/components/BrazilianScheduleInput";
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {createPortal} from "react-dom";
import {orderWorkspaceTabs,orderSectionTone,orderMobileStatusTone} from "@/lib/os-detail-layout";
import { Camera, Check, ChevronRight, Clock3, FileText, History, ImagePlus, MapPin, Plus, Save, Sparkles, Wrench, X } from "lucide-react";
import {compressFieldPhoto} from "../lib/field-media";
import { improveTechnicalText } from "@/lib/text-assist";
import { mobileChecklist, checklistProgress } from "@/lib/mobile-service-checklists";
import { isMunicipalCustomer } from "@/lib/customer-hierarchy";
import { CustomerSearchSelect } from "@/components/CustomerSearchSelect";
import { HvacDiagnosticWorkspace } from "@/components/HvacDiagnosticWorkspace";
import { EquipmentLabelControl } from "@/components/EquipmentLabelControl";
import { isEquipmentLabelCode, normalizeEquipmentLabelCode } from "@/lib/equipment-label-associations";
import {orderStatusOptions,orderStatusTone,orderReadiness,orderRevenueChanged,preserveWorkspaceAmounts,workspaceDraftKey,makeWorkspaceDraft,restoreWorkspaceDraft} from "../lib/order-workspace-state";
import {applyEquipmentLabelPhoto,equipmentLabelProgress,type MissingEquipmentLabels} from "@/lib/order-equipment-label-evidence";
import {equipmentCompletionRequired,equipmentWorkRows,updateEquipmentWork,usesEquipmentWork,type EquipmentWorkKey} from "@/lib/order-equipment-checklist";
import {orderLocation,orderCustomerPatch,resolveOrderCustomer} from "../lib/order-location";
import "./service-order-workspace.css";

export type WorkspaceOrder = {
  id: string;
  equipmentLabelMissing?:MissingEquipmentLabels;
  client: string;
  unit: string;
  service: string;
  tech: string;
  date: string;
  time: string;
  address: string;
  status: string;
  tone?: string;
  catalogItems?: { id: string; name: string; kind: "Serviço" | "Produto"; quantity?: number; price?: number; materialsConfirmed?: boolean; technicalSheetSnapshot?: {productId:string;quantityPerUnit:number}[]; actualMaterials?: {productId:string;quantity:number}[] }[];
  [key: string]: unknown;
};
type WorkspaceCatalogItem = NonNullable<WorkspaceOrder["catalogItems"]>[number];

type RecordItem = Record<string, unknown>;

type Props = {
  mobileSaveSlot?: HTMLDivElement|null;
  focusAddress?: boolean;
  order: WorkspaceOrder;
  companyId: string;
  baseOrder: WorkspaceOrder;
  dirty: boolean;
  onChange: Dispatch<SetStateAction<WorkspaceOrder>>;
  hideBody?: boolean;
  onViewReport?:()=>void;
  onShowEditor?:()=>void;
  customers?: RecordItem[];
  employees?: RecordItem[];
  structures?: RecordItem[];
  equipment?: RecordItem[];
  serviceOrders?: RecordItem[];
  errorCodes?: RecordItem[];
  manuals?: RecordItem[];
  catalogSource?: RecordItem[];
  canEdit: boolean;
  onSave: (order: WorkspaceOrder) => Promise<unknown>;
  onSyncEquipmentDiagnostic?: (equipmentId:string, entry:RecordItem) => Promise<unknown>;
  onToggleEquipmentLabel?: (equipmentId: string, enabled: boolean) => Promise<boolean>;
  onLinkHistoricalOrder?: (equipmentId: string, orderId: string, linked: boolean) => Promise<boolean>;
  onAssignEquipmentLabel?: (equipmentId: string, code: string, customerId: string) => Promise<boolean>;
  canManageLabels?: boolean;
  onClose?: () => void;
};

const tabs = orderWorkspaceTabs;
type Tab = typeof tabs[number];

function text(record: RecordItem | undefined, ...keys: string[]) {
  for (const key of keys) {
    const value = record?.[key];
    if ((typeof value === "string" || typeof value === "number") && String(value).trim()) return String(value).trim();
  }
  return "";
}

function normalizeCustomerKey(value: unknown) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-BR");
}

function money(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function ServiceOrderWorkspace({ order, mobileSaveSlot, focusAddress=false, companyId, baseOrder, dirty, onChange, hideBody=false, onViewReport, onShowEditor, customers = [], employees = [], structures = [], equipment = [], serviceOrders = [], errorCodes = [], manuals = [], catalogSource = [], canEdit, onSave, onSyncEquipmentDiagnostic, onToggleEquipmentLabel, onLinkHistoricalOrder, onAssignEquipmentLabel, canManageLabels = false, onClose }: Props) {
  const [locationExpanded,setLocationExpanded]=useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("Resumo");
  const draft=order;
  const setDraft=onChange;
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const photos=(draft.photos as Record<string,string[]>) || {};
  const setPhotos: Dispatch<SetStateAction<Record<string,string[]>>> = change=>setDraft(current=>({...current,photos:typeof change==="function"?change((current.photos as Record<string,string[]>)||{}):change}));
  const [labelCode, setLabelCode] = useState(String(order.equipmentLabelCode || ""));
  const [labelBusy, setLabelBusy] = useState(false);
  const [labelNotice, setLabelNotice] = useState("");
  const [labelNotFound, setLabelNotFound] = useState(false);
  const [labelPhotoPending,setLabelPhotoPending]=useState(0);
  const [scheduleFieldErrors,setScheduleFieldErrors]=useState({date:false,time:false});
  const scheduleInvalid=scheduleFieldErrors.date||scheduleFieldErrors.time;
  const [newService, setNewService] = useState("");
  const [servicePrice, setServicePrice] = useState("0");
  const [draftReady, setDraftReady] = useState(false);
  const [online,setOnline]=useState(true);
  const [deferred,setDeferred]=useState(false);
  const [persistedDraft,setPersistedDraft]=useState<WorkspaceOrder|null>(null);
  const [focusedEquipment,setFocusedEquipment]=useState("");
  useEffect(()=>{
    const check=()=>setOnline(navigator.onLine);
    check();window.addEventListener("online",check);window.addEventListener("offline",check);
    return()=>{window.removeEventListener("online",check);window.removeEventListener("offline",check);};
  },[]);
  useEffect(()=>{
    if(activeTab!=="Fotos"||!focusedEquipment)return;
    const card=document.getElementById("os-work-"+focusedEquipment);
    if(card instanceof HTMLDetailsElement){card.open=true;card.querySelector("summary")?.focus();}
    setFocusedEquipment("");
  },[activeTab,focusedEquipment]);
  const autosaveKey = workspaceDraftKey(companyId,order.id);
  useEffect(()=>{if(!canEdit)return;let cancelled=false;void(async()=>{try{const raw=localStorage.getItem(autosaveKey);if(raw){const recovered=await restoreWorkspaceDraft(companyId,baseOrder,JSON.parse(raw));if(recovered&&!cancelled){onChange(recovered as WorkspaceOrder);setPersistedDraft(recovered as WorkspaceOrder);setDeferred(true);setNotice("Rascunho recuperado. Revise e salve para sincronizar.");}}}catch{}finally{if(!cancelled)setDraftReady(true);}})();return()=>{cancelled=true;};},[autosaveKey,companyId,baseOrder,onChange,canEdit]);
  useEffect(()=>{if(!draftReady||!canEdit||!dirty)return;let cancelled=false;const timer=window.setTimeout(()=>{void makeWorkspaceDraft(companyId,baseOrder,draft).then(value=>{if(!cancelled){localStorage.setItem(autosaveKey,JSON.stringify(value));setPersistedDraft(draft);}}).catch(()=>{if(!cancelled)setNotice("Rascunho local indisponível. Salve a OS no sistema para confirmar suas alterações.");});},800);return()=>{cancelled=true;window.clearTimeout(timer);};},[autosaveKey,baseOrder,companyId,canEdit,draft,draftReady,dirty]);

  const customerOptions = customers.map(item => ({
    id: text(item, "id", "customerId", "uuid", "name"),
    name: text(item, "name", "legalName", "tradeName", "client"),
    legalName: text(item, "legalName", "razaoSocial"),
    tradeName: text(item, "tradeName", "nomeFantasia"),
    doc: text(item, "doc", "cnpj", "cpf"),
    phone: text(item, "phone", "whatsapp"),
    address: text(item,"address"),
    contact: text(item, "contact", "responsible"),
    organizationType:text(item,"organizationType"),
  })).filter(item => item.id && item.name);
  const customer = resolveOrderCustomer(draft, customers);
  const selectedCustomerId = text(customer, "id", "customerId", "uuid") || String(draft.customerId || "");
  const municipal=isMunicipalCustomer({id:selectedCustomerId,name:draft.client,organizationType:String(customer?.organizationType||"")});
  const selectedCustomerName = text(customer, "name", "legalName", "tradeName", "client") || draft.client;
  const isDefaultLocation=(value:unknown)=>/^(unidade principal|cliente principal|endereço principal|local não informado|local de atendimento não selecionado|sala\s*\/\s*ambiente não informado|sala ou ambiente)$/i.test(String(value||"").trim());
  const selectedUnitName=isDefaultLocation(draft.unit)?"":String(draft.unit||"").trim();
  const customerStructures = structures.filter(item => {
    const structureCustomerId = text(item, "customerId", "clientId");
    if (selectedCustomerId && structureCustomerId) return structureCustomerId === selectedCustomerId;
    const structureCustomerName = text(item, "client", "customer", "customerName");
    return normalizeCustomerKey(structureCustomerName) === normalizeCustomerKey(selectedCustomerName);
  });
  const {structure:selectedStructure,roomValue,roomLabel:selectedRoom}=orderLocation({...draft,customerId:selectedCustomerId||draft.customerId},structures);
  const selectedLocationLabel=selectedUnitName||(!isDefaultLocation(selectedRoom)?selectedRoom:"Local de atendimento não selecionado");
  const selectedEquipmentIds = Array.isArray(draft.equipmentIds) ? draft.equipmentIds as string[] : typeof draft.equipmentId === "string" ? [draft.equipmentId] : [];
  const availableEquipment = equipment.filter(item => {
    const sameCustomer = draft.customerId && item.customerId ? item.customerId === draft.customerId : text(item, "client", "customer", "customerName") === draft.client;
    const linkedLocation = text(item, "roomId", "sectorId", "unitId", "structureId");
    return sameCustomer && (!linkedLocation || [draft.roomId, draft.sectorId, draft.unitId, draft.structureId].includes(linkedLocation));
  });
  const linkedEquipment = equipment.filter(item => selectedEquipmentIds.includes(String(item.id)));
  const labelEvidence=equipmentLabelProgress(selectedEquipmentIds,photos,draft.equipmentLabelMissing,Boolean(draft.equipmentLabelAbsent));
  const suggestedEquipment = availableEquipment.filter(item => {
    const sameClient = text(item, "client", "customer", "customerName") === draft.client;
    const sameRoom = text(item, "room", "environment", "ambiente", "installationLocation") === selectedRoom;
    const sameUnit = text(item, "unit", "location", "equipmentUnit", "parentUnit") === draft.unit;
    const sameSector = !draft.sector || text(item, "sector", "setor", "secretary", "area") === draft.sector;
    return (sameClient || sameUnit) && (sameRoom || sameUnit) && sameSector;
  }).slice(0, 8);
  const catalog = draft.catalogItems || [];
  const definitionFor = (item: WorkspaceCatalogItem) => catalogSource.find(row=>String(row.id)===item.id);
  const storedItemAmount = (item: WorkspaceCatalogItem) => {
    const price=(item as unknown as RecordItem).price;
    if(typeof price === "number" && Number.isFinite(price)) return price;
    const definition=definitionFor(item);
    const unitPrice=Number(definition?.value ?? definition?.price ?? definition?.salePrice);
    return Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice * Number(item.quantity || 1) : undefined;
  };
  const resolvedCatalogAmount = (kind: "Serviço" | "Produto", items=catalog) => {
    const entries=items.filter(item=>item.kind===kind);
    const amounts=entries.map(storedItemAmount);
    if(amounts.some(amount=>amount===undefined)) return undefined;
    return amounts.reduce<number>((sum,amount)=>sum+Number(amount),0);
  };
  // Some older OS records saved item IDs and the category total, but omitted
  // each item's price. Reuse today's catalog price only when it reconciles
  // exactly with the amount already saved on the OS.
  const servicesFallback=resolvedCatalogAmount("Serviço");
  const productsFallback=resolvedCatalogAmount("Produto");
  const canRecoverServices=servicesFallback!==undefined && draft.servicesTotal!==undefined && Math.abs(servicesFallback-Number(draft.servicesTotal))<0.01;
  const canRecoverProducts=productsFallback!==undefined && draft.productsTotal!==undefined && Math.abs(productsFallback-Number(draft.productsTotal))<0.01;
  const itemAmount = (item: WorkspaceCatalogItem) => {
    const price=(item as unknown as RecordItem).price;
    if(typeof price === "number" && Number.isFinite(price)) return price;
    const recovered=storedItemAmount(item);
    return (item.kind==="Serviço"?canRecoverServices:canRecoverProducts) ? recovered : undefined;
  };
  const servicesTotal = Number(draft.servicesTotal ?? servicesFallback ?? 0);
  const productsTotal = Number(draft.productsTotal ?? productsFallback ?? 0);
  const discount = Number(draft.discount || 0);
  const revenueChanged=orderRevenueChanged(baseOrder,draft);
  const total = !revenueChanged&&typeof draft.total==="number"?draft.total:Math.max(0, servicesTotal + productsTotal - discount);
  const materialCost = catalog.filter(item => item.kind === "Produto").reduce((sum,item) => sum + Number((item as unknown as RecordItem).cost || 0) * Number(item.quantity || 1), 0);
  const laborCost = Number(draft.laborCost || 0);
  const travelCost = Number(draft.travelCost || 0);
  const outsourcedCost = Number(draft.outsourcedCost || 0);
  const taxCost = Number(draft.taxCost || 0);
  const commissionCost = Number(draft.commissionCost || 0);
  const totalCost = materialCost + laborCost + travelCost + outsourcedCost + taxCost + commissionCost;
  const grossMargin = total - totalCost;
  const marginPercent = total > 0 ? (grossMargin / total) * 100 : 0;
  const perEquipment=usesEquipmentWork(draft);
  const workRows=perEquipment?equipmentWorkRows(draft):[];
  const equipmentTitle=(id:string,index:number)=>{
    const asset=linkedEquipment.find(row=>String(row.id)===id);
    return [`Equipamento ${index+1}`,text(asset,"room","environment","ambiente","installationLocation")||text(asset,"name","model","brand")||id].join(" · ").slice(0,150);
  };
  const goToEquipment=(id:string)=>{setFocusedEquipment(id);setActiveTab("Fotos");onShowEditor?.();};
  const firstMissing=workRows.find(row=>!row.complete);
  const guidedChecklist = mobileChecklist(String(draft.service || "")).filter(step=>!perEquipment||["checkin","executedService","signature"].includes(step.key));
  const guidedDone:Record<string,boolean> = {...((draft.mobileChecklist as Record<string,boolean>) || {}), equipmentLabel:labelEvidence.ready};
  const guidedProgress = checklistProgress(guidedChecklist,guidedDone);
  const materialsPending = catalog.filter(item => {
    const definition = catalogSource.find(row=>String(row.id)===item.id);
    return (item.technicalSheetSnapshot ?? (Array.isArray(definition?.technicalSheet)?definition.technicalSheet:[])).length > 0 && !item.materialsConfirmed;
  });
  const closeChecks = [
    {key:"materials",label:"Consumo de materiais confirmado",ok:materialsPending.length===0},
    { key:"diagnosis", label:"Diagnóstico técnico", ok:Boolean(String(draft.diagnosis || "").trim()) },
    { key:"executedService", label:"Serviço executado", ok:Boolean(String(draft.executedService || "").trim()) },
    { key:"photos", label:"Evidência fotográfica", ok:Boolean(draft.photoBefore||draft.photoAfter)||Object.values(photos).some(list => list.length > 0) },
    { key:"equipmentLabel", label:labelEvidence.total>1?`Etiquetas: ${labelEvidence.count} de ${labelEvidence.total} conferidas`:"Foto da etiqueta ou marcar ausente", ok:labelEvidence.ready },
    { key:"values", label:"Valores revisados", ok:Number.isFinite(total) && total >= 0 },
  ];
  const closeReady = closeChecks.every(item => item.ok);
  const correctiveContext = /corretiv|diagn[oó]st|defeito|falha|n[aã]o gela|n[aã]o liga|vazamento|pingando|parou/i.test([draft.service,draft.request,draft.customerRequest,draft.diagnosis].filter(Boolean).join(" "));
  const linkedEquipmentIds = new Set(selectedEquipmentIds.map(String));
  const priorOrderDate = (item: RecordItem) => text(item, "checkOutAt", "completedAt", "finishedAt", "dataConclusao", "date", "createdAt", "created_at");
  const recentPriorOrder = correctiveContext && linkedEquipmentIds.size ? serviceOrders
    .filter(item => {
      const previousId = text(item, "id", "orderId");
      if (!previousId || previousId === String(draft.id)) return false;
      if (item.companyId && String(item.companyId) !== String(companyId)) return false;
      const previousEquipmentIds = Array.isArray(item.equipmentIds)
        ? item.equipmentIds.map(String)
        : typeof item.equipmentId === "string" ? [item.equipmentId] : [];
      if (!previousEquipmentIds.some(id => linkedEquipmentIds.has(id))) return false;
      if (!/conclu[ií]d|finalizad/i.test(text(item, "status"))) return false;
      const timestamp = Date.parse(priorOrderDate(item));
      if (!Number.isFinite(timestamp)) return false;
      const ageDays = (Date.now() - timestamp) / 86400000;
      return ageDays >= 0 && ageDays <= 30;
    })
    .sort((a, b) => Date.parse(priorOrderDate(b)) - Date.parse(priorOrderDate(a)))[0]
    : undefined;
  const recentPriorDate = recentPriorOrder ? new Date(priorOrderDate(recentPriorOrder)).toLocaleDateString("pt-BR") : "";
  const recentPriorSummary = recentPriorOrder ? text(recentPriorOrder, "diagnosis", "relatoExecucao", "executedService", "service", "request", "customerRequest") : "";


  const setField = (key: string, value: unknown) => setDraft(current => ({ ...current, [key]: value }));
  const changeItemQuantity=(itemId:string,quantity:number)=>setDraft(current=>{
    const currentItems=current.catalogItems||[];
    const target=currentItems.find(item=>item.id===itemId);
    if(!target)return current;
    const definition=catalogSource.find(row=>String(row.id)===target.id);
    const catalogUnitPrice=Number(definition?.value ?? definition?.price ?? definition?.salePrice);
    const oldQuantity=Number(target.quantity||1);
    const storedPrice=(target as unknown as RecordItem).price;
    const unitPrice=typeof storedPrice==="number" ? storedPrice/oldQuantity : Number.isFinite(catalogUnitPrice)&&catalogUnitPrice>=0 ? catalogUnitPrice : undefined;
    const nextItems=currentItems.map(item=>item.id===itemId?{...item,quantity,materialsConfirmed:false,actualMaterials:undefined, ...(unitPrice!==undefined?{price:unitPrice*quantity}:{})}:item);
    const kind=target.kind;
    const nextAmounts=nextItems.filter(item=>item.kind===kind).map(item=>{
      if(item.id===itemId && unitPrice!==undefined)return unitPrice*quantity;
      const existing=(item as unknown as RecordItem).price;
      if(typeof existing==="number"&&Number.isFinite(existing))return existing;
      const definition=catalogSource.find(row=>String(row.id)===item.id);
      const unit=Number(definition?.value ?? definition?.price ?? definition?.salePrice);
      return Number.isFinite(unit)&&unit>=0?unit*Number(item.quantity||1):undefined;
    });
    const nextTotal=nextAmounts.every(value=>value!==undefined)?nextAmounts.reduce((sum,value)=>sum+Number(value),0):undefined;
    return {...current,catalogItems:nextItems,...(nextTotal!==undefined?kind==="Serviço"?{servicesTotal:nextTotal}:{productsTotal:nextTotal}:{})};
  });
  const lookupLabel = async () => {
    const code = normalizeEquipmentLabelCode(labelCode);
    const customerId = String(draft.customerId || "").trim();
    setLabelNotice(""); setLabelNotFound(false);
    if (!isEquipmentLabelCode(code)) { setLabelNotice("Informe o número completo da etiqueta (ex.: PT-000001)."); return; }
    if (!customerId) { setLabelNotice("Selecione um cliente com cadastro válido antes de vincular a etiqueta."); return; }
    setLabelBusy(true);
    try {
      const response = await fetch(`/api/equipment-maintenance-label?code=${encodeURIComponent(code)}&customerId=${encodeURIComponent(customerId)}`, { cache:"no-store" });
      const result = await response.json() as { equipmentId?: string; error?: string };
      if (response.status === 404) {
        setLabelNotFound(true);
        setLabelNotice("Etiqueta ainda não cadastrada. Para registrar este número, vincule primeiro o equipamento físico à OS.");
        return;
      }
      if (!response.ok || !result.equipmentId) throw new Error(result.error || "Não foi possível consultar esta etiqueta.");
      const target = equipment.find(item => String(item.id) === result.equipmentId);
      if (!target || String(target.customerId || "") !== customerId) throw new Error("O equipamento da etiqueta não está disponível para este cliente nesta OS.");
      setDraft(current => {
        const existing = Array.isArray(current.equipmentIds) ? current.equipmentIds.map(String) : typeof current.equipmentId === "string" ? [current.equipmentId] : [];
        return { ...current, equipmentIds: [...new Set([...existing, String(result.equipmentId)])], equipmentLabelCode: code };
      });
      setLabelNotice(`Etiqueta ${code} localizada e vinculada à OS. Clique em Salvar para confirmar o vínculo.`);
    } catch (reason) {
      setLabelNotice(reason instanceof Error ? reason.message : "Falha ao localizar etiqueta.");
    } finally { setLabelBusy(false); }
  };
  const registerLabel = async () => {
    const code = normalizeEquipmentLabelCode(labelCode);
    const customerId = String(draft.customerId || "").trim();
    if (!labelNotFound || !isEquipmentLabelCode(code) || !canManageLabels || !onAssignEquipmentLabel || linkedEquipment.length !== 1 || !customerId) return;
    const target = linkedEquipment[0];
    if (String(target.customerId || "") !== customerId) { setLabelNotice("O equipamento precisa pertencer ao cliente desta OS."); return; }
    if (!window.confirm(`Confirma que a etiqueta física ${code} está colada neste equipamento? O número ficará permanente e será usado no QR Code e nas próximas OS.`)) return;
    setLabelBusy(true);
    try {
      const ok = await onAssignEquipmentLabel(String(target.id), code, customerId);
      if (!ok) throw new Error("Não foi possível registrar: etiqueta já utilizada, cadastro incompatível ou banco indisponível.");
      setLabelNotFound(false);
      setField("equipmentLabelCode", code);
      setLabelNotice(`Etiqueta ${code} registrada no equipamento. Clique em Salvar para confirmar o número na OS.`);
    } catch (reason) {
      setLabelNotice(reason instanceof Error ? reason.message : "Falha ao registrar etiqueta.");
    } finally { setLabelBusy(false); }
  };
  const assist = (key: string, kind: "observacao" | "cliente" = "observacao") => {
    const value = String(draft[key] || "").trim();
    if (!value) return;
    setField(key, improveTechnicalText(value, kind));
    setNotice("Texto melhorado com IA local — revise antes de salvar.");
  };
  const save = async () => {
    if (!canEdit || saving || labelPhotoPending || !dirty) return;
    if(scheduleInvalid){setNotice("Revise a data e o horário na aba Resumo antes de salvar.");return;}
    if (!navigator.onLine) {
      try {
        localStorage.setItem(autosaveKey,JSON.stringify(await makeWorkspaceDraft(companyId,baseOrder,draft)));
        setPersistedDraft(draft);setDeferred(true);setNotice("Aguardando sincronização. As alterações ficaram neste aparelho. Quando voltar a conexão, toque em Salvar OS.");
      } catch {setNotice("Não foi possível guardar o rascunho neste aparelho. Mantenha a OS aberta e salve quando a conexão voltar.");}
      return;
    }
    if(equipmentCompletionRequired(baseOrder,draft)&&firstMissing){
      setNotice("Para concluir, revise o checklist de cada equipamento.");
      goToEquipment(firstMissing.id);return;
    }
    if (/conclu[ií]da/i.test(draft.status) && !/conclu[ií]d|faturad|finalizad/i.test(baseOrder.status) && (!closeReady || !guidedProgress.ready)) {
      const missingLabel=!labelEvidence.ready;
      setNotice(missingLabel?"Para concluir, confira as etiquetas pendentes na aba Fotos. Se uma estiver ausente ou ilegível, informe o motivo na ficha do aparelho.":"Para concluir, revise diagnóstico, serviço executado, evidências e checklist de execução.");
      setActiveTab(missingLabel?"Fotos":"Diagnóstico");onShowEditor?.();
      return;
    }
    if (/cancelad/i.test(draft.status)&&!String(draft.changeReason||draft.cancellationReason||"").trim()){setNotice("Informe o motivo do cancelamento antes de salvar.");return;}
    setSaving(true);
    try {
      const savedCode = normalizeEquipmentLabelCode(draft.equipmentLabelCode);
      if (savedCode) {
        if (!isEquipmentLabelCode(savedCode) || !draft.customerId) throw new Error("Etiqueta inválida ou cliente não selecionado.");
        const lookup = await fetch(`/api/equipment-maintenance-label?code=${encodeURIComponent(savedCode)}&customerId=${encodeURIComponent(String(draft.customerId))}`, { cache:"no-store" });
        const resolved = await lookup.json() as { equipmentId?: string; error?: string };
        if (!lookup.ok || !resolved.equipmentId || !selectedEquipmentIds.includes(resolved.equipmentId)) {
          throw new Error(resolved.error || "A etiqueta informada não está vinculada a um equipamento desta OS.");
        }
      }
      const result = await onSave({ ...preserveWorkspaceAmounts(baseOrder,draft,{servicesTotal,productsTotal,discount,total,materialCost,laborCost,travelCost,outsourcedCost,taxCost,commissionCost,totalCost,grossMargin,marginPercent}), photos, closeChecklist:closeChecks });
      if (!result) throw new Error("Gravação não confirmada");
      const diagnosticHistory = Array.isArray(draft.diagnosticHistory) ? draft.diagnosticHistory as RecordItem[] : [];
      const latestDiagnostic = diagnosticHistory[0];
      const targetEquipmentId = linkedEquipment[0]?.id;
      let diagnosticPending=false;
      if (latestDiagnostic && !(Array.isArray(baseOrder.diagnosticHistory)?baseOrder.diagnosticHistory as RecordItem[]:[]).some(item=>latestDiagnostic.id?item.id===latestDiagnostic.id:JSON.stringify(item)===JSON.stringify(latestDiagnostic)) && typeof targetEquipmentId === "string" && onSyncEquipmentDiagnostic) {try{await onSyncEquipmentDiagnostic(targetEquipmentId,latestDiagnostic);}catch{diagnosticPending=true;}}
      setDeferred(false);
      try { localStorage.removeItem(autosaveKey); } catch {}
      setNotice(diagnosticPending?"OS salva. O diagnóstico no equipamento ainda precisa ser sincronizado.":"");
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Não foi possível salvar. Verifique a conexão e tente novamente.");if(reason instanceof Error&&/valores sem detalhamento/.test(reason.message)){setActiveTab("Financeiro");onShowEditor?.();}
    } finally {
      setSaving(false);

    }
  };
  const addPhoto = async (category: string, file?: File) => {
    if (!file||!canEdit) return;
    try{const value=await compressFieldPhoto(file);setPhotos(current=>({...current,[category]:[...(current[category]||[]),value]}));if(category==="Etiqueta"){setField("equipmentLabelAbsent",false);setField("equipmentLabelAbsentReason","");}}catch(error){setNotice(error instanceof Error?error.message:"Não foi possível preparar a foto.");}
  };
  const saveEquipmentLabelPhoto=async(id:string,file?:File)=>{
    if(!file||!canEdit||saving)return;
    setLabelPhotoPending(count=>count+1);
    try{
      const photo=await compressFieldPhoto(file,240000);
      setDraft(current=>applyEquipmentLabelPhoto(current as WorkspaceOrder & {equipmentIds?:string[];equipmentId?:string;photos?:Record<string,string[]>},id,photo));
    }catch(error){setNotice(error instanceof Error?error.message:"Não foi possível preparar a foto da etiqueta.");}
    finally{setLabelPhotoPending(count=>count-1);}
  };
  const setEquipmentLabelReason=(id:string,reason:string)=>setDraft(current=>{
    const next={...current.equipmentLabelMissing,[id]:reason.slice(0,300)};
    if(!reason.trim())delete next[id];
    return {...current,equipmentLabelMissing:next};
  });
  const [showMissingLabel,setShowMissingLabel]=useState<string[]>([]);
  function individualEquipmentLabels(){
    if(!labelEvidence.total)return null;
    return <section className="os-label-evidence" aria-label="Etiquetas por equipamento">
      <div className="os-card-heading"><div><h3>Etiquetas por equipamento</h3><p>Fotografe a placa de identificação do aparelho certo. O QR de manutenção continua na aba Equipamentos.</p></div><span className="os-label-count">{labelEvidence.count} de {labelEvidence.total}</span></div>
      {labelEvidence.legacy&&<p>O registro anterior sem vínculo foi mantido. Ele não identifica os aparelhos individualmente.</p>}
      {labelEvidence.entries.map(({id,photo,reason},index)=>{
        const linked=linkedEquipment.find(row=>String(row.id)===id);
        const name=linked?text(linked,"name","model","brand"):id;
        const title=[`Equipamento ${index+1}`,name].filter(Boolean).join(" · ");
        return <article className="os-label-asset" key={id} aria-label={title}>
          <header><strong>{title}</strong><small>{photo?"Foto anexada":reason?"Ausência registrada":"Pendente"}</small></header>
          {linked&&<p>{[text(linked,"model"),text(linked,"serialNumber","serial"),text(linked,"room","environment")].filter(Boolean).join(" · ")||id}</p>}
          {photo&&<img src={photo} alt={`Etiqueta de ${title}`}/>}
          <label className="outline-btn os-label-camera"><Camera size={16} aria-hidden="true"/>{photo?"Substituir foto":"Adicionar foto da etiqueta"}<input aria-label={`Foto da etiqueta: ${title}`} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={!canEdit||saving} onChange={event=>{void saveEquipmentLabelPhoto(id,event.target.files?.[0]);event.target.value="";}}/></label>
          {!photo&&<>{!(showMissingLabel.includes(id)||reason)&&<button disabled={!canEdit||saving} type="button" className="os-link-button" onClick={()=>setShowMissingLabel(old=>[...old,id])}>Etiqueta ausente ou ilegível</button>}
            {(showMissingLabel.includes(id)||reason)&&<label>Motivo da ausência<input disabled={!canEdit||saving} maxLength={300} value={draft.equipmentLabelMissing?.[id]??""} placeholder="Ex.: placa ilegível" onChange={event=>setEquipmentLabelReason(id,event.target.value)}/></label>}</>}
        </article>;
      })}
    </section>;
  }
  const saveWorkPhoto=async(id:string,title:string,key:EquipmentWorkKey,file?:File)=>{
    if(!file||!canEdit||saving)return;
    setLabelPhotoPending(count=>count+1);
    try{const photo=await compressFieldPhoto(file,135000);setDraft(current=>updateEquipmentWork(current,id,title,key,photo));}
    catch{setNotice("Não foi possível preparar a foto. Tente outra imagem em JPEG, PNG ou WebP.");}
    finally{setLabelPhotoPending(count=>count-1);}
  };
  function equipmentInstallation(){
    return <section className="os-label-evidence os-equipment-work" aria-label="Checklist por equipamento">
      <div className="os-card-heading"><div><h3>Checklist por equipamento</h3><p>As etapas já vêm prontas. Cada aparelho tem fotos e registros próprios.</p></div><span className="os-label-count">{workRows.filter(row=>row.complete).length} de {workRows.length} concluídos</span></div>
      {workRows.map((row,index)=>{
        const title=equipmentTitle(row.id,index);
        return <details className="os-label-asset" id={"os-work-"+row.id} key={row.id}>
          <summary><strong>{title}</strong><span className="os-work-state" data-complete={row.complete}>{row.complete?"Concluído":`Falta: ${row.missing.join(", ")}`}</span></summary>
          <p>{row.label.photo?"Etiqueta com foto":row.label.reason?`Etiqueta ausente ou ilegível: ${row.label.reason}`:"Etiqueta pendente: registre no cartão acima."}</p>
          <div className="os-work-steps">{row.steps.map(step=><fieldset key={step.key} disabled={!canEdit||saving}>
            <legend>{step.label} <small>{step.waived?"Não se aplica":step.done?"Conferido":"Pendente"}</small></legend>
            {!step.needsPhoto&&<><label>Situação de {step.label.toLocaleLowerCase("pt-BR")}<select value={step.state} onChange={event=>{const state=event.target.value==="na"?"na":"feito";setDraft(current=>updateEquipmentWork(current,row.id,title,step.key,{state,note:""}));}}><option value="feito">Registrar resultado</option><option value="na">Não se aplica</option></select></label>
              <label>{step.waived||step.state==="na"?"Motivo":"Resultado"} · {step.label.toLocaleLowerCase("pt-BR")}<input maxLength={300} value={step.note} placeholder={step.state==="na"?"Informe o motivo":("placeholder" in step?step.placeholder:"")} onChange={event=>{const note=event.target.value;setDraft(current=>updateEquipmentWork(current,row.id,title,step.key,{state:step.state as "na"|"feito",note}));}}/></label></>}
            {step.photo&&<img src={step.photo} alt={`${step.label} · ${title}`}/>}
            <label className="outline-btn os-label-camera"><Camera size={15} aria-hidden="true"/>{step.photo?"Substituir foto":step.needsPhoto?"Tirar ou escolher foto":"Foto da evidência (opcional)"}<input aria-label={`${step.label} · ${title}`} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={event=>{void saveWorkPhoto(row.id,title,step.key,event.target.files?.[0]);event.target.value="";}}/></label>
          </fieldset>)}</div>
        </details>;
      })}
    </section>;
  }
  const addService = () => {
    if (!newService.trim()) return;
    const item = { id: `svc-${Date.now()}`, name: newService.trim(), kind: "Serviço" as const, price: Number(servicePrice.replace(",", ".")) || 0 };
    setDraft(current => ({ ...current, catalogItems: [...(current.catalogItems || []), item] }));
    setNewService("");
    setServicePrice("0");
  };
  const history = Array.isArray(draft.timeline) ? draft.timeline as RecordItem[] : [];
  const equipmentHistory = linkedEquipment.flatMap(item=>Array.isArray(item.diagnosticHistory)?item.diagnosticHistory as RecordItem[]:[]).slice(0,5);
  const confirmMaterialUse=(itemId:string)=>setDraft(current=>({...current,catalogItems:(current.catalogItems||[]).map(item=>{
    if(item.id!==itemId)return item;
    const definition=catalogSource.find(row=>String(row.id)===item.id);
    const sheet=item.technicalSheetSnapshot ?? (Array.isArray(definition?.technicalSheet)?definition.technicalSheet as RecordItem[]:[]);
    const actualMaterials=item.actualMaterials||sheet.map(line=>({productId:String(line.productId||""),quantity:Number(line.quantityPerUnit||0)*Number(item.quantity||1)})).filter(line=>line.productId&&line.quantity>0);
    return {...item,materialsConfirmed:true,actualMaterials};
  })}));
  const updateMaterialUse=(itemId:string,productId:string,quantity:number)=>setDraft(current=>({...current,catalogItems:(current.catalogItems||[]).map(item=>{if(item.id!==itemId)return item;const definition=catalogSource.find(row=>String(row.id)===item.id);const sheet=item.technicalSheetSnapshot ?? (Array.isArray(definition?.technicalSheet)?definition.technicalSheet as RecordItem[]:[]);const initial=item.actualMaterials||sheet.map(line=>({productId:String(line.productId||""),quantity:Number(line.quantityPerUnit||0)*Number(item.quantity||1)})).filter(line=>line.productId);return {...item,materialsConfirmed:false,actualMaterials:[...initial.filter(line=>line.productId!==productId),{productId,quantity}]};})}));

  const tabsRef=useRef<HTMLElement|null>(null);
  const previousActiveTab=useRef(activeTab);
  useEffect(()=>{const changed=previousActiveTab.current!==activeTab;previousActiveTab.current=activeTab;if(!window.matchMedia("(max-width:700px)").matches||hideBody)return;const nav=tabsRef.current,selected=nav?.querySelector<HTMLElement>('[aria-current="page"]');if(!nav||!selected)return;if(changed){const scroll=nav.closest<HTMLElement>(".os-detail-scroll");if(scroll)scroll.scrollTop=0;}const bounds=nav.getBoundingClientRect(),item=selected.getBoundingClientRect();if(item.left<bounds.left)nav.scrollLeft+=item.left-bounds.left-6;else if(item.right>bounds.right)nav.scrollLeft+=item.right-bounds.right+6;},[activeTab,hideBody]);
  const saveControls=<div className="os-header-actions"><small className="os-shared-save-state" data-pending={dirty||saving} role="status">{scheduleInvalid?"Revise data/hora":saving?"Salvando…":dirty?((!online||deferred)&&persistedDraft===draft?"Aguardando sincronização":"Alterações não salvas"):""}</small><span className={`os-status ${orderStatusTone(draft.status)}`} data-os-accent={orderMobileStatusTone(draft.status)}><i/> {draft.status}</span><button type="button" className="os-primary-button" disabled={!canEdit || saving || labelPhotoPending>0 || !dirty || scheduleInvalid} onClick={() => void save()}><Save size={15}/> {saving ? "Salvando..." : labelPhotoPending ? "Preparando foto…" : online ? "Salvar OS" : "Guardar neste aparelho"}</button></div>;
  const readiness=orderReadiness(draft,customer);
  const pendingChecks=closeChecks.filter(item=>!item.ok);
  const readyChecks=closeChecks.filter(item=>item.ok);
  const pendingCount=pendingChecks.length+Number(Boolean(firstMissing));
  const renderCloseCheck=(item:typeof closeChecks[number])=><button type="button" key={item.key} className={item.ok?"ok":"pending"} onClick={()=>setActiveTab(item.key==="materials"?"Serviços":item.key==="equipmentLabel"||item.key==="photos"?"Fotos":item.key==="values"?"Financeiro":"Diagnóstico")}><span className="os-close-mark" aria-hidden="true">{item.ok?"✓":"!"}</span><b>{item.label}</b><small>{item.ok?"OK":"Pendente"}</small></button>;
  return <section className={`os-workspace os-embedded ${hideBody?"os-body-hidden":""}`} aria-busy={saving} inert={saving} aria-label={`Área de trabalho da ${draft.id}`}>
    <header className="os-workspace-header">
      <div className="os-title-block"><button className="os-icon-button" onClick={() => onClose?.()} aria-label="Voltar"><X size={17}/></button><div><span className="os-kicker">ORDEM DE SERVIÇO</span><h2>{draft.id}</h2><p>{selectedCustomerName || "Cliente não informado"}</p></div></div>
      {saveControls}
    </header>
    {mobileSaveSlot&&createPortal(saveControls,mobileSaveSlot)}

    <div className={`os-location-section ${locationExpanded?"expanded":""}`}><button type="button" className="os-location-toggle" aria-expanded={locationExpanded} aria-controls="os-location-fields" onClick={()=>setLocationExpanded(value=>!value)}>Cliente e local <span>{locationExpanded?"Recolher":"Alterar"}</span></button>
    <div className="os-location-bar" id="os-location-fields">
      <label>Cliente<CustomerSearchSelect customers={customerOptions} value={selectedCustomerId} valueMode="id" disabled={!canEdit} locationId={String(draft.structureId || draft.roomId || draft.sectorId || draft.unitId || "")} onLocationChange={selection=>setDraft(current=>({...current,...selection,environment:undefined,equipmentIds:[],equipmentId:undefined,equipmentLabelCode:undefined}))} onChange={(value,selected)=>setDraft(current=>({...current,...orderCustomerPatch(current,value,selected as unknown as RecordItem)}))} /></label>
      <ChevronRight size={15}/><label className={municipal?"municipal-legacy-location":""}>Unidade / setor<select disabled={!canEdit || saving} value={selectedUnitName} onChange={event => setField("unit", event.target.value)}><option value="">{selectedUnitName || "Selecione a unidade de execução"}</option>{customerStructures.map(item => <option key={text(item, "id", "name")} value={text(item, "name", "unit")}>{text(item, "name", "unit")}</option>)}</select></label>
      <ChevronRight size={15}/><label className={municipal?"municipal-legacy-location":""}>Sala / ambiente<input disabled={!canEdit || saving} value={roomValue} onChange={event => setField("environment", event.target.value)} placeholder="Sala ou ambiente"/></label>
      <div className="os-location-summary"><MapPin size={15}/><span>{selectedLocationLabel} <b>›</b> {isDefaultLocation(selectedRoom)?"Sala/ambiente não selecionado":selectedRoom}</span></div>
    </div>

    </div>
    <nav ref={tabsRef} className="os-tabs" aria-label="Abas da ordem de serviço">{tabs.map(tab => <button type="button" key={tab} data-os-accent={orderSectionTone(tab)} className={activeTab === tab ? "active" : ""} aria-current={activeTab === tab ? "page" : undefined} onClick={() => setActiveTab(tab)}>{tab}</button>)}</nav>
    {notice && <div className={`os-notice ${/^(Não|Informe|Conflito|Para concluir|Esta OS|Gravação)/.test(notice)?"os-notice-error":""}`} role={/^(Não|Informe|Conflito|Para concluir|Esta OS|Gravação)/.test(notice)?"alert":"status"}>{notice.startsWith("✓")&&<Check size={15}/>} {notice}</div>}

    {activeTab === "Resumo" && <div className="os-summary-grid">
      <div className="os-main-column">
        <article className="os-card os-operation-card" data-os-accent="cyan"><div className="os-card-heading"><div><span className="os-section-label">DADOS DO ATENDIMENTO</span><h3>Informações operacionais</h3></div><Wrench size={18}/></div><div className="os-form-grid"><label className="os-field-wide">Tipo<select aria-label="Tipo" disabled={!canEdit || saving} value={String(draft.serviceType || "Manutenção corretiva")} onChange={event => setField("serviceType", event.target.value)}><option>Manutenção corretiva</option><option>Manutenção preventiva</option><option>Higienização</option><option>Instalação</option><option>Vistoria técnica</option></select></label><label>Situação<select disabled={!canEdit || saving} value={draft.status} onChange={event => setField("status", event.target.value)}>{orderStatusOptions(draft.status).map(status=><option key={status}>{status}</option>)}</select></label><label>Prioridade<select disabled={!canEdit || saving} value={String(draft.priority || "Normal")} onChange={event => setField("priority", event.target.value)}><option>Baixa</option><option>Normal</option><option>Alta</option><option>Urgente</option></select></label><label className="os-field-wide">Técnico<select disabled={!canEdit||saving} aria-label="Selecionar técnico responsável" value={draft.tech || ""} onChange={event => setField("tech", event.target.value)}><option value="">Selecionar técnico</option>{draft.tech && !employees.some(employee => text(employee,"name") === draft.tech) && <option value={draft.tech}>{draft.tech} (atual)</option>}{employees.filter(employee => text(employee,"name") && !/inativ|desligad/i.test(text(employee,"status"))).sort((a,b)=>text(a,"name").localeCompare(text(b,"name"),"pt-BR")).map(employee => <option key={text(employee,"id") || text(employee,"name")} value={text(employee,"name")}>{text(employee,"name")}{text(employee,"employeeRole") ? ` • ${text(employee,"employeeRole")}` : ""}</option>)}</select></label><label data-os-accent="violet">Data<BrazilianScheduleInput disabled={!canEdit || saving} kind="date" value={draft.date||""} onValueChange={value=>setField("date",value)} onInvalidChange={invalid=>setScheduleFieldErrors(previous=>({...previous,date:invalid}))}/></label><label data-os-accent="violet">Hora<BrazilianScheduleInput disabled={!canEdit || saving} kind="time" value={draft.time||""} onValueChange={value=>setField("time",value)} onInvalidChange={invalid=>setScheduleFieldErrors(previous=>({...previous,time:invalid}))}/></label><label>Duração estimada (min)<input disabled={!canEdit||saving} type="number" min="15" max="480" step="15" value={String(draft.estimatedDurationMinutes||draft.durationMinutes||"")} onChange={event=>setField("estimatedDurationMinutes",Number(event.target.value)||undefined)}/></label><label className="os-field-wide">Veículo / placa da equipe<input disabled={!canEdit||saving} value={String(draft.vehicleId||"")} onChange={event=>setField("vehicleId",event.target.value.trim())} placeholder="Use a mesma placa cadastrada no estoque móvel"/><small>O consumo da OS será baixado do veículo informado.</small></label><label className="os-field-wide os-address-field">Endereço do atendimento<textarea aria-label="Endereço do atendimento" rows={2} autoFocus={focusAddress&&canEdit} disabled={!canEdit||saving} value={draft.address} onChange={event=>setField("address",event.target.value)}/></label><label className="os-field-wide">WhatsApp do atendimento<input disabled={!canEdit||saving} type="tel" value={String(draft.whatsappPhone||"")} placeholder={text(customer,"whatsapp","phone")||"(DDD) número"} onChange={event=>setField("whatsappPhone",event.target.value)}/></label></div></article>
        {/cancelad/i.test(draft.status)&&<article className="os-card"><label>Motivo do cancelamento<textarea disabled={!canEdit || saving} value={String(draft.changeReason||draft.cancellationReason||"")} onChange={event=>setField("changeReason",event.target.value)} required/></label></article>}
        <article className="os-card os-request-card" data-os-accent="violet"><div className="os-card-heading"><div><span className="os-section-label">SOLICITAÇÃO DO CLIENTE</span><h3>Problema relatado</h3></div><button className="os-ai-button" onClick={() => assist("request", "cliente")}><Sparkles size={14}/> Melhorar com IA</button></div><textarea disabled={!canEdit || saving} value={String(draft.request || draft.customerRequest || draft.service || "")} onChange={event => setField("request", event.target.value)} placeholder="Descreva o que o cliente solicitou..."/></article>

      </div>
      <aside className="os-side-column"><article className="os-card os-readiness" data-os-accent={readiness.length?"amber":"emerald"}><h3><span aria-hidden="true">{readiness.length?"!":"✓"}</span> Conferência do atendimento</h3><p>{readiness.length?`A conferir: ${readiness.join(", ")}.`:"Dados essenciais de programação preenchidos."}</p>{readiness.length>0&&<p>Confira as pendências antes de confirmar a visita com o cliente.</p>}</article><article className="os-card os-close-check" data-os-accent={pendingCount?"amber":"emerald"}><span className="os-section-label">FECHAMENTO INTELIGENTE</span><div className="os-check-heading"><h3>Conferência antes de concluir</h3><span data-os-accent={pendingCount?"amber":"emerald"}>{pendingCount?`${pendingCount} pendência(s)`:"Conferido"}</span></div><dl><div><dt>Itens de serviços e materiais</dt><dd>{catalog.length}</dd></div><div><dt>Origem dos materiais</dt><dd>{String(draft.vehicleId || "Estoque central")}</dd></div><div><dt>Valor do atendimento</dt><dd>{money(total)}</dd></div></dl><button type="button" className="os-link-button" onClick={()=>setActiveTab("Serviços")}>Conferir serviços e consumo</button><div className="os-close-list">{perEquipment&&<button type="button" className={firstMissing?"pending":"ok"} onClick={()=>goToEquipment(firstMissing?.id||workRows[0].id)}><span className="os-close-mark" aria-hidden="true">{firstMissing?"!":"✓"}</span><b>{workRows.filter(row=>row.complete).length} de {workRows.length} equipamentos concluídos{firstMissing?` • ${equipmentTitle(firstMissing.id,workRows.indexOf(firstMissing))}: ${firstMissing.missing[0]}`:""}</b><small>{firstMissing?"Pendente":"OK"}</small></button>}{pendingChecks.map(renderCloseCheck)}{readyChecks.length>0&&<details className="os-conferred-checks"><summary><Check size={16} aria-hidden="true"/> {readyChecks.length} item(ns) conferido(s)<ChevronRight size={15}/></summary><div className="os-close-list">{readyChecks.map(renderCloseCheck)}</div></details>}</div><p className="os-helper-text">{closeReady&&!firstMissing?"Conferência concluída.":`${closeChecks.filter(item=>!item.ok).length+Number(Boolean(firstMissing))} pendência(s). Toque em um item para revisar.`}</p></article><article className="os-card os-room-card" data-os-accent="blue"><span className="os-section-label">AMBIENTE SELECIONADO</span><h3>{selectedRoom}</h3><p><MapPin size={14}/> {text(selectedStructure, "address", "location") || draft.address || "Endereço não informado"}</p><dl><div><dt>Código</dt><dd>{text(selectedStructure, "code", "codigo") || "Não informado"}</dd></div><div><dt>Responsável local</dt><dd>{text(selectedStructure, "responsible", "contact") || "Não informado"}</dd></div><div><dt>Equipamentos</dt><dd>{linkedEquipment.length || Number(selectedStructure?.equipmentCount || 0)} cadastrados</dd></div></dl><button className="os-link-button" onClick={() => setActiveTab("Equipamentos")}>Ver equipamentos <ChevronRight size={14}/></button></article><article className="os-card"><span className="os-section-label">REGISTROS COMPLEMENTARES</span><div className="os-quick-links"><button onClick={() => setActiveTab("Serviços")}><Wrench size={15}/> Serviços e materiais</button><button onClick={() => setActiveTab("Fotos")}><Camera size={15}/> Evidências fotográficas</button><button onClick={() => setActiveTab("Histórico")}><History size={15}/> Histórico da OS</button><button onClick={() => setActiveTab("Financeiro")}><FileText size={15}/> Resumo financeiro</button></div></article></aside>
    </div>}

    {activeTab === "Serviços" && <div className="os-tab-content"><article className="os-card"><h3>Quantidade de produtos aplicados</h3>{catalog.filter(item => item.kind === "Produto").map(item => <label className="erp-equipment-option" key={item.id}>{item.name}<input type="number" min="0.001" step="0.001" disabled={!canEdit || saving} value={item.quantity ?? 1} onChange={event => changeItemQuantity(item.id,Number(event.target.value)||1)}/></label>)}{!catalog.some(item => item.kind === "Produto") && <p>Nenhum produto aplicado nesta OS.</p>}</article><article className="os-card"><div className="os-card-heading"><div><span className="os-section-label">SERVIÇOS ADICIONADOS</span><h3>Serviços e materiais da OS</h3></div><div className="os-inline-form"><input disabled={!canEdit || saving} value={newService} onChange={event => setNewService(event.target.value)} placeholder="Nome do serviço"/><input disabled={!canEdit || saving} value={servicePrice} onChange={event => setServicePrice(event.target.value)} inputMode="decimal" placeholder="Preço"/><button className="os-primary-button" onClick={addService}><Plus size={14}/> Adicionar</button></div></div><div className="os-items-table"><div className="os-items-head"><span>Serviço / produto</span><span>Tipo</span><span>Valor</span><span/></div>{catalog.map(item => {const definition=catalogSource.find(row=>String(row.id)===item.id);const sheet=item.technicalSheetSnapshot ?? (Array.isArray(definition?.technicalSheet)?definition.technicalSheet as RecordItem[]:[]);return <div className="os-item-row" key={item.id}><span>{item.name}{sheet.length>0&&<div className="os-material-confirmation"><small>Ficha técnica • ajuste para o consumo real desta visita</small>{sheet.map(line=>{const product=catalogSource.find(row=>String(row.id)===String(line.productId));const current=item.actualMaterials?.find(row=>row.productId===String(line.productId))?.quantity??Number(line.quantityPerUnit||0)*Number(item.quantity||1);return <label key={String(line.productId)}>{String(product?.name||line.productId)}<input type="number" min="0" step="0.001" disabled={!canEdit||saving} value={current} onChange={event=>updateMaterialUse(item.id,String(line.productId),Number(event.target.value)||0)}/></label>;})}<button type="button" className="os-secondary-button" disabled={!canEdit||saving||item.materialsConfirmed} onClick={()=>confirmMaterialUse(item.id)}>{item.materialsConfirmed?"Consumo real confirmado":"Confirmar consumo real"}</button></div>}</span><span>{item.kind} • qtd. <input type="number" min="0.001" step="0.001" disabled={!canEdit||saving} value={item.quantity||1} onChange={event=>changeItemQuantity(item.id,Number(event.target.value)||1)}/></span><span>{itemAmount(item)===undefined?"Valor não registrado":money(Number(itemAmount(item)))}</span><button onClick={() => setDraft(current => ({ ...current, catalogItems: (current.catalogItems || []).filter(existing => existing.id !== item.id) }))} aria-label={`Remover ${item.name}`}><X size={14}/></button></div>;})}{!catalog.length && <p className="os-empty">Nenhum serviço ou material vinculado.</p>}</div><div className="os-totals"><span>Produtos / materiais <b>{money(productsTotal)}</b></span><span>Serviços <b>{money(servicesTotal)}</b></span><span>Desconto <input disabled={!canEdit || saving} value={String(discount)} onChange={event => setField("discount", Number(event.target.value.replace(",", ".")) || 0)}/></span><strong>TOTAL DA OS <b>{money(total)}</b></strong></div></article></div>}

    {activeTab === "Equipamentos" && <div className="os-tab-content"><article className="os-card">
      <div style={{ padding:"14px", border:"1px solid #cbdff3", borderRadius:12, background:"#f7fbff", marginBottom:12, display:"grid", gap:9 }}>
        <label htmlFor="os-label-number" style={{ fontWeight:800, color:"#07376b" }}>Número da etiqueta permanente</label>
        <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
          <input disabled={!canEdit || saving} id="os-label-number" value={labelCode} onChange={event=>{setLabelCode(event.target.value.toUpperCase());setLabelNotFound(false);setLabelNotice("");}} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();void lookupLabel();}}} placeholder="Ex.: PT-000001" maxLength={15} autoComplete="off" style={{ flex:"1 1 190px", minWidth:160, padding:"10px 12px", border:"1px solid #abc5df", borderRadius:8 }} />
          <button type="button" className="os-secondary-button" disabled={labelBusy} onClick={()=>void lookupLabel()}>{labelBusy ? "Consultando..." : "Localizar e vincular etiqueta"}</button>
          {labelNotFound && canManageLabels && onAssignEquipmentLabel && linkedEquipment.length === 1 && <button type="button" className="os-secondary-button" disabled={labelBusy} onClick={()=>void registerLabel()}>Registrar número neste equipamento</button>}
        </div>
        <small style={{ color:"#526d87" }}>Digite o número impresso na etiqueta. Se já estiver cadastrado, o equipamento será vinculado à OS e manterá todo o histórico anterior. Para cadastrar uma etiqueta nova, vincule antes o equipamento correto à OS.</small>
        {labelNotice && <small role="status" style={{ color:"#07376b", fontWeight:600 }}>{labelNotice}</small>}
      </div>
      <div className="os-card-heading"><div><span className="os-section-label">EQUIPAMENTO DO ATENDIMENTO (OPCIONAL)</span><h3>{linkedEquipment.length || 0} equipamento(s) relacionado(s)</h3></div><label>Vincular equipamento existente<select disabled={!canEdit||saving} value="" onChange={event=>{const id=event.target.value;if(id)setDraft(current=>({...current,equipmentIds:[...new Set([...(Array.isArray(current.equipmentIds)?current.equipmentIds as string[]:typeof current.equipmentId==="string"?[current.equipmentId]:[]),id])]}));}}><option value="">Selecione um equipamento do cliente</option>{availableEquipment.filter(item=>!selectedEquipmentIds.includes(String(item.id))).map(item=><option key={String(item.id)} value={String(item.id)}>{text(item,"name","description","model")} • {text(item,"serial","serialNumber","assetCode")}</option>)}</select></label></div><div className="os-equipment-grid">{linkedEquipment.map(item => <div className="os-equipment-card" key={text(item, "id", "name")}><div className="os-equipment-icon"><Wrench size={18}/></div><div><h4>{text(item, "name", "description", "model") || "Equipamento"}</h4><p>{text(item, "brand", "manufacturer")} • {text(item, "capacity", "capacityBtu", "model")}</p><small>Patrimônio: {text(item, "assetCode", "patrimony", "patrimonio") || "Não informado"} • Série: {text(item, "serial", "serialNumber") || "Não informada"}</small></div><div className="os-equipment-actions"><button onClick={() => setActiveTab("Histórico")}>Histórico</button><button onClick={() => setActiveTab("Fotos")}>Fotos</button></div><EquipmentLabelControl equipmentId={String(item.id)} registeredCode={String(item.permanentLabelCode || "")} enabled={item.publicMaintenanceHistoryEnabled === true} canManage={canManageLabels} onToggle={onToggleEquipmentLabel} customerId={String(item.customerId || "")} historicalOrderIds={Array.isArray(item.historicalServiceOrderIds) ? item.historicalServiceOrderIds as string[] : []} orders={serviceOrders} onLinkHistoricalOrder={onLinkHistoricalOrder}/></div>)}{!linkedEquipment.length && <div className="os-empty"><Wrench size={22}/><p>Nenhum equipamento foi vinculado a esta OS.</p><small>Selecione acima um equipamento cadastrado para este cliente. O vínculo é opcional.</small></div>}</div></article></div>}

    {activeTab === "Diagnóstico" && <div className="os-tab-content">{recentPriorOrder && <aside role="status" style={{padding:"14px 16px",marginBottom:12,border:"1px solid #f0c36d",borderLeft:"5px solid #d99012",borderRadius:12,background:"#fff8e8",color:"#26384b"}}><b>Possível reincidência no equipamento</b><p style={{margin:"6px 0"}}>Há uma OS corretiva concluída nos últimos 30 dias para este mesmo equipamento: <strong>#{text(recentPriorOrder,"id","orderId")}</strong>{recentPriorDate ? " • " + recentPriorDate : ""}.</p>{recentPriorSummary && <p style={{margin:"6px 0",color:"#52677d"}}>Registro anterior: {recentPriorSummary.slice(0,260)}</p>}<p style={{margin:"6px 0 0",fontSize:13}}>Compare o sintoma e as medições anteriores antes de definir a causa. O alerta é apenas um apoio à avaliação técnica.</p><button type="button" className="os-link-button" onClick={()=>setActiveTab("Histórico")}>Consultar histórico do equipamento</button></aside>}<article className="os-card"><details className="os-guided-review"><summary>Checklist de execução • {guidedProgress.completed}/{guidedProgress.total}</summary><div className="os-guided-items">{guidedChecklist.map(item=><label key={item.key}><input type="checkbox" checked={Boolean(guidedDone[item.key])} disabled={!canEdit||saving||item.key==="equipmentLabel"} onChange={event=>setField("mobileChecklist",{...guidedDone,[item.key]:event.target.checked})}/><span>{item.label}{item.key==="equipmentLabel"?" — anexe a foto na aba Fotos ou marque ausência":""}</span></label>)}</div></details></article>        <article className="os-card"><div className="os-card-heading"><div><span className="os-section-label">DIAGNÓSTICO TÉCNICO</span><h3>Conclusão da avaliação</h3></div><button className="os-ai-button" onClick={() => assist("diagnosis")}><Sparkles size={14}/> Auxiliar com IA</button></div><textarea disabled={!canEdit || saving} value={String(draft.diagnosis || "")} onChange={event => setField("diagnosis", event.target.value)} placeholder="Registre apenas fatos, medições e conclusões observadas..."/></article>
        <article className="os-card"><div className="os-card-heading"><div><span className="os-section-label">SERVIÇO EXECUTADO</span><h3>O que foi realizado</h3></div><button className="os-ai-button" onClick={() => assist("executedService")}><Sparkles size={14}/> Auxiliar com IA</button></div><textarea disabled={!canEdit || saving} value={String(draft.executedService || "")} onChange={event => setField("executedService", event.target.value)} placeholder="Descreva exatamente o serviço executado..."/></article><HvacDiagnosticWorkspace order={draft as unknown as RecordItem} linkedEquipment={linkedEquipment} errorCodes={errorCodes} manuals={manuals} catalog={catalogSource} canEdit={canEdit} onApply={payload=>setDraft(current=>({...current,...payload}))} onPatch={payload=>setDraft(current=>({...current,...payload}))}/></div>}

    {activeTab === "Fotos" && <div className="os-tab-content"><article className="os-card"><div className="os-card-heading"><div><span className="os-section-label">REGISTRO FOTOGRÁFICO</span><h3>Evidências por categoria</h3></div></div>{individualEquipmentLabels()}{perEquipment&&equipmentInstallation()}{labelEvidence.total===0&&<div role="group" aria-labelledby="os-equipment-label-evidence" style={{padding:"14px",marginBottom:14,border:"1px solid #2b5879",borderRadius:12,background:"#102b44"}}><b id="os-equipment-label-evidence">Identificação do equipamento • obrigatório para concluir</b><p>Fotografe a etiqueta de identificação. Se o aparelho não tiver etiqueta, marque a opção abaixo.</p><label style={{display:"flex",alignItems:"center",gap:9}}><input type="checkbox" disabled={!canEdit||saving||(photos["Etiqueta"]||[]).length>0} checked={Boolean(draft.equipmentLabelAbsent)} onChange={event=>{setField("equipmentLabelAbsent",event.target.checked);if(!event.target.checked)setField("equipmentLabelAbsentReason","");}}/> Etiqueta ausente</label>{Boolean(draft.equipmentLabelAbsent)&&<label>Motivo (opcional)<input disabled={!canEdit||saving} value={String(draft.equipmentLabelAbsentReason||"")} maxLength={300} onChange={event=>setField("equipmentLabelAbsentReason",event.target.value)} placeholder="Ex.: etiqueta removida ou ilegível"/></label>}</div>}<div className="os-photo-categories">{["Antes", "Durante", "Depois", "Equipamento", ...(labelEvidence.total?[]:["Etiqueta"]), "Defeito", "Medições", "Outros"].map(category => <div className="os-photo-category" key={category}><div><b>{category}</b><span>{(photos[category] || []).length} foto(s)</span></div><label><Camera size={17}/> Tirar ou escolher foto<input disabled={!canEdit || saving} type="file" accept="image/*" capture="environment" onChange={event => void addPhoto(category, event.target.files?.[0])}/></label><div className="os-photo-thumbs">{(photos[category] || []).map((src, index) => <img key={index} src={src} alt={`${category} ${index + 1}`}/>)}</div></div>)}</div><p className="os-helper-text"><ImagePlus size={14}/> Cada evidência deve permanecer associada à OS, técnico, data/hora, equipamento e ambiente.</p></article></div>}

    {activeTab === "Histórico" && <div className="os-tab-content os-history-layout"><article className="os-card"><div className="os-card-heading"><div><span className="os-section-label">HISTÓRICO DESTA OS</span><h3>Linha do tempo operacional</h3></div><History size={18}/></div>{history.length ? <div className="os-timeline">{history.map((event, index) => <div className="os-timeline-item" key={String(event.id || index)}><i/><div><b>{text(event, "status", "action") || "Atualização registrada"}</b><small><Clock3 size={12}/> {text(event, "createdAt", "date") || "Data não informada"}</small><p>{text(event, "internalNote", "customerNote", "description")}</p></div></div>)} </div> : <p className="os-empty">Ainda não há eventos registrados nesta OS.</p>}</article><article className="os-card"><div className="os-card-heading"><div><span className="os-section-label">HISTÓRICO DO AMBIENTE</span><h3>{selectedRoom}</h3></div></div><p className="os-helper-text">As ordens anteriores do ambiente aparecerão aqui quando estiverem vinculadas ao mesmo cadastro.</p></article></div>}

    {activeTab === "Financeiro" && <div className="os-tab-content"><article className="os-card"><span className="os-section-label">RESUMO FINANCEIRO</span><h3>Receita, custos e margem</h3><div className="os-form-grid"><label>Valor dos serviços<input disabled={!canEdit||saving} type="number" min="0" step="0.01" value={draft.servicesTotal===undefined?"":String(draft.servicesTotal)} placeholder="Valor ainda não detalhado" onChange={event=>setField("servicesTotal",Number(event.target.value))}/></label><label>Valor dos produtos<input disabled={!canEdit||saving} type="number" min="0" step="0.01" value={draft.productsTotal===undefined?"":String(draft.productsTotal)} placeholder="Valor ainda não detalhado" onChange={event=>setField("productsTotal",Number(event.target.value))}/></label></div><div className="os-finance-grid"><div><small>Serviços</small><b>{money(servicesTotal)}</b></div><div><small>Produtos / materiais</small><b>{money(productsTotal)}</b></div><div><small>Desconto</small><b>{money(discount)}</b></div><div className="highlight"><small>Total da OS</small><b>{money(total)}</b></div></div><div className="os-cost-grid"><label>Mão de obra<input disabled={!canEdit || saving} type="number" min="0" step="0.01" value={laborCost || ""} onChange={event=>setField("laborCost",Number(event.target.value)||0)}/></label><label>Deslocamento<input disabled={!canEdit || saving} type="number" min="0" step="0.01" value={travelCost || ""} onChange={event=>setField("travelCost",Number(event.target.value)||0)}/></label><label>Terceiros<input disabled={!canEdit || saving} type="number" min="0" step="0.01" value={outsourcedCost || ""} onChange={event=>setField("outsourcedCost",Number(event.target.value)||0)}/></label><label>Impostos<input disabled={!canEdit || saving} type="number" min="0" step="0.01" value={taxCost || ""} onChange={event=>setField("taxCost",Number(event.target.value)||0)}/></label><label>Comissão<input disabled={!canEdit || saving} type="number" min="0" step="0.01" value={commissionCost || ""} onChange={event=>setField("commissionCost",Number(event.target.value)||0)}/></label><label>Materiais (custo)<input disabled={!canEdit || saving} readOnly value={materialCost.toFixed(2)}/></label></div><div className="os-margin-summary"><span><small>Custo total</small><b>{money(totalCost)}</b></span><span><small>Margem bruta</small><b>{money(grossMargin)}</b></span><span className={marginPercent<15?"risk":marginPercent<30?"attention":"healthy"}><small>Margem</small><b>{marginPercent.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1})}%</b></span></div><p className="os-helper-text">A margem considera os custos informados na OS e o custo cadastrado dos materiais aplicados.</p></article></div>}

    {activeTab === "Docs" && <div className="os-tab-content"><article className="os-card"><span className="os-section-label">DOCUMENTOS DA OS</span><h3>Relatório, fotos e assinaturas</h3><p>Abra a prévia dos dados salvos desta ordem para conferir, imprimir ou baixar o PDF.</p><button className="os-primary-button" onClick={onViewReport}><FileText size={15}/> Visualizar relatório da OS</button></article></div>}

  </section>;
}
