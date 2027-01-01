"use client";
import {annualMaintenanceVisit} from "@/lib/private-maintenance-visit-display";
import {employeeJobTitle} from "@/lib/employee-job-title";
import { lockProarSession } from "@/lib/client-session-lock";
import BtgPdvTest from "@/components/BtgPdvTest";
import { CUSTOMER_NAME_FIELDS, PRODUCT_TEXT_FIELDS, findUniqueRegistrationName, normalizeRegistration, uppercaseRegistrationText } from "@/lib/registration-uppercase";
import { npsRequestMessage, npsSurveyOpen } from "@/lib/service-order-nps";
import {DEFAULT_PDV_TERMS,PDV_TERM_METHOD,PDV_TERM_MAX_DAYS,PDV_TERM_MAX_INSTALLMENTS,PDV_TERM_TITLE_PREFIX,pdvMethods,pdvTermAmount,pdvTermSchedule,pdvTermsFrom,summarizePdvPayments,type PdvPayment,type PdvTerms} from "@/lib/pdv-payments";
import {usePdvCartRecovery} from "@/components/usePdvCartRecovery";
import type {PdvCartBackup} from "@/lib/pdv-offline";
import {PDV_PRICE_PERMISSION,normalizePdvPriceOverrideReason,validPdvUnitPrice,enteredPdvPayments,newPdvDraftId,pdvDraftCommand,pdvDraftKey,pdvNeedsReview,readPdvDrafts,storePdvDraft,type PdvDraft} from "@/lib/pdv-offline";
import { CompanyReportLetterhead } from "@/components/CompanyReportLetterhead";
import {PROJECT_COST_MODULE,type ProjectCostRevision} from "@/lib/project-cost-control";
import {ProjectCostControl} from "@/components/ProjectCostControl";
import {ORDER_COST_MODULE,type OrderCostEntry} from "@/lib/order-cost-entries";
import {COST_RATE_MODULE,type CostRate} from "@/lib/company-cost-rates";
import {TenderLotSimulator} from "@/components/TenderLotSimulator";
import {CommercialPriceIntelligence} from "@/components/CommercialPriceIntelligence";
import { ChatGPTAssistant } from "@/components/ChatGPTAssistant";
import {CustomerAddressFields} from "@/components/CustomerAddressFields";
import type {CustomerAddress} from "@/lib/customer-address";
import {ServiceOrderReportPreview} from "../components/ServiceOrderReportPreview";
import {prepareOrderWorkspaceSave,orderStatusTone,workspaceDraftKey,makeWorkspaceDraft,type OrderScheduleSeed} from "../lib/order-workspace-state";
import {prepareBatchVisits,type BatchVisit} from "@/lib/agenda-batch";
import {BrazilianScheduleInput} from "@/components/BrazilianScheduleInput";
import {formatCnpjInput,formatBrazilPhone} from "@/lib/erp-presentation";
import {OperationalAgenda} from "../components/OperationalAgenda";
import {radarEvidence,radarQueryState,radarQueryCopy,type RadarEvidence} from "@/lib/procurement/radar-query-state";
import {BiddingDocumentsWorkspace} from "@/components/BiddingDocumentsWorkspace";

import { createPortal } from "react-dom";

import { EMPLOYEE_ACCESS_MODULES, EMPLOYEE_ACCESS_PROFILES, employeeAccessPreset, employeeAccessRole } from "@/lib/employee-access-presets";
import { employeeStatusTone } from "@/lib/proar-visual-status";
import { employeePasswordIssue } from "@/lib/employee-password-validation";
import { orderCreationProblem, orderContactPlan, orderScheduleProblem, shortOrderSchedule, type OrderCreateProblem, type OrderCreateField } from "@/lib/order-create-validation";
import { clearOrderCreateDraft, orderCreateDraftKey, orderCreateDraftStorage, orderDraftFailureMessage, parseOrderCreateDraft, writeOrderCreateDraft, type OrderCreateFields } from "@/lib/order-create-draft";
import { exploreOrderSchedule,employeeScheduleProblem } from "@/lib/order-schedule-validation";
import { orderSectorLocationOptions, orderSectorUnitSelection } from "@/lib/order-location-options";
import { isQuoteApproved, validOperationalRecordId } from "@/lib/operational-follow-through";
import {pdvMarginRequirement,pdvMarginReason,pdvMarginTerms} from "@/lib/pdv-margin-approval";
import {readDesktopAccessCache,writeDesktopAccessCache} from "@/lib/desktop-access-cache";
import {DesktopOfflineReadiness} from "@/components/DesktopOfflineReadiness";
import {DesktopOfflineReviewPanel} from "@/components/DesktopOfflineReviewPanel";
import { prepareSystemShell } from "@/lib/mobile-shell";
import { DesktopOsDrafts } from "@/components/DesktopOsDrafts";
import { desktopOsQueuePrefix,nextDesktopOsId,readDesktopOsDrafts,reviseDesktopOsDraft,saveDesktopOsDraft,syncDesktopOsDraft,type DesktopOsDraft } from "@/lib/desktop-os-offline";
import { desktopOperationChanges,desktopQueuePrefix,enqueueDesktopOperation,legacyDesktopOperationsCount,readDesktopOperations,syncDesktopOperations,type DesktopOfflineOperation } from "@/lib/desktop-offline-operations";
import { stateSaveOutcome, type ConfirmedState } from "@/lib/state-save-confirmation";
import { customerReceivableSummary, saleReceivables } from "@/lib/pdv-receivables";
import { formatBrazilDate } from "@/lib/date-format";
import { PdvReceivables } from "@/components/PdvReceivables";
import { OnDemandActivityCenter } from "@/components/OnDemandActivityCenter";
import type { CostLine } from "@/lib/catalog-cost-engine";
import { CatalogBidSimulator } from "@/components/CatalogBidSimulator";
import { CatalogAdvancedSimulators } from "@/components/CatalogAdvancedSimulators";
import { CatalogCostComposer } from "@/components/CatalogCostComposer";
import { quoteMarginWarnings } from "@/lib/catalog-operational-costs";
import { CatalogMarginOverview } from "@/components/CatalogMarginOverview";
import { CatalogTechnicalSheetEditor } from "@/components/CatalogTechnicalSheetEditor";
import { RegistrationAIAssistant } from "@/components/RegistrationAIAssistant";
import { type TechnicalSheetLine } from "@/lib/catalog-quantity-pricing";
import {resolveBudgetAssistantSeed,type BudgetAssistantSeed} from "@/lib/proar-budget-assistant";
import { BUDGET_PRICE_TABLES,normalizeBudgetPriceTable,resolveBudgetUnitPrice,type BudgetPriceTable, PDV_PRICE_TABLES, PRODUCT_PRICE_TABLES, normalizePdvPriceTable, resolvePdvUnitPrice, validProductTablePrices, type PdvPriceTable, type ProductTablePrices } from "@/lib/pdv-price-tables";
import { EmployeeSignatureEditor } from "@/components/EmployeeSignatureEditor";
import { readOrderSignatures } from "@/lib/service-order-signatures";
import { serviceOrderDocumentData } from "@/lib/mobile-order-records";
import { EmployeeRoutesTab } from "@/components/EmployeeRoutesTab";
import {estimateWorkMaterials} from "@/lib/work-material-estimate";
import type {MaterialPlanningHistoryEntry} from "@/lib/work-material-history";
import { WorkMaterialPlanningPanel, RESERVA_MATERIAL_PLANNING, type WorkMaterialPlanning } from "@/components/WorkMaterialPlanningPanel";
import { WorkStageSchedulePanel } from "@/components/WorkStageSchedulePanel";
import { WorkMaterialRequisitionPanel } from "@/components/WorkMaterialRequisitionPanel";
import { WorkQuoteMapPanel } from "@/components/WorkQuoteMapPanel";
import { WorkInventoryPanel } from "@/components/WorkInventoryPanel";
import { WorkMeasurementPanel } from "@/components/WorkMeasurementPanel";
import {workCompositionHouseIds} from "@/lib/work-stage-composition";
import {WorkCompositionPurchasePanel} from "@/components/WorkCompositionPurchasePanel";
import { WorkStageConsumptionPanel } from "@/components/WorkStageConsumptionPanel";
import type {WorkRequisition} from "@/lib/work-material-requisition";
import "./settings.css";
import "./customer-location-first.css";
import "./multiempresa.css";
import "./obra-142.css";
import "./workflow-fixes.css";
import "./access-offline.css";
import "./public-work-share.css";
import "./budget-pdv.css";
import "./licitacoes-restored.css";
import "./commercial-catalog-enhancements.css";
import "./entity-detail-tabs.css";
import "./proar-3-theme.css";
import "./lote-1-operacao.css";
import "./pdv-layout-refinement.css";
import "./header-visibility.css";
import "./service-order-tracking.css";
import "./public-contracts.css";
import "./login-minimal.css";
import "./operational-refresh.css";
import "./catalog-pricing.css";
import "./google-calendar.css";
import "./usability-hardening.css";
import "./fiscal-workspace.css";
import {ProductCatalogImage} from "@/components/ProductCatalogImage";
import "./pdv-polartech.css";
import "./catalog-product-media.css";
import "./responsive-hardening.css";
import "./resilience-status.css";
import "./proar-petroleum-palette.css";
import "./os-create-compact-mobile.css";
import "./os-list-responsive.css";
import "./layout-audit.css";
import "./work-mode-layout.css";
import "./proar-editor-pattern.css";
import "./proar-padrao-unico.css";
import "./audit-visual-layout.css";
import "./erp-final-audit.css";
import {filterOrderCatalog,orderCatalogSubtotal} from "@/lib/order-compact-layout";
import "./order-operation-compact.css";
import "./erp-compact-shell.css";
import {orderDetailAreas,orderSectionTone} from "@/lib/os-detail-layout";
import {allowedFavorites,toggleFavorite} from "@/lib/operational-ux";
import {CustomerQuickDrawer,CustomerQuickRelated,OperationalPrimaryAction,OperationalRowMenu,OperationalFilterChips} from "@/components/OperationalLayout";
import { SystemAppearanceSlot, SystemSidebarSlot } from "@/components/SystemAppearance";
import { GlobalMessageAlerts } from "@/components/GlobalMessageAlerts";
import { agendaOrderNotices } from "@/lib/agenda-order-notices";
import {OrderListAmount} from "@/components/OrderListAmount";
import {orderListValue} from "@/lib/order-list-value";
import { ServiceOrderMobileList } from "@/components/ServiceOrderMobileList";
import { ConnectivityBanner } from "@/components/ResponsivePrimitives";
import { MobileToday } from "@/components/MobileToday";

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type FormEvent, type PointerEvent as ReactPointerEvent, type KeyboardEvent as ReactKeyboardEvent, type HTMLAttributes, type ReactNode } from "react";
function ModalPortal({children,...props}:HTMLAttributes<HTMLDivElement>&{children:ReactNode}) {
  return typeof document==="undefined"?null:createPortal(<div {...props}>{children}</div>,document.body);
}


import {
  Activity, AlertTriangle, CalendarClock, Download, Link2, ArrowDownRight, ArrowRight, ArrowUpRight, Info,
  Bell, Boxes, BriefcaseBusiness, Building2, CalendarDays, ChartNoAxesCombined,
  CheckCircle2, ChevronDown, ChevronRight, CircleDollarSign, ClipboardList,
  Clock3, FileChartColumn, FileText, Filter, Grid2X2, HandCoins, Headphones,
  ArrowLeft, Camera, Contact, Edit3, Eye, EyeOff, Hospital, Landmark, LayoutDashboard, LogIn, LogOut, MapPin,
  CreditCard, Keyboard, Menu, Minus, MoreHorizontal, Package, Phone, Plus, ReceiptText, ScanBarcode, School, Search, Settings,
  ShieldCheck, ShoppingBag, ShoppingCart, Store, TrendingUp, UserCheck, UserRound, Save,
  MessageCircle, PenTool, Tag, Trash2, Database, LockKeyhole, UnlockKeyhole, ImagePlus,
  UsersRound, WalletCards, Warehouse, Wrench, X, Zap, House, History, ImageIcon, RefreshCw, Sparkles, Stethoscope, Smartphone, Star, Maximize2, Minimize2,
} from "lucide-react";
import { PublicContractsPanel, type PublicContractRecord } from "@/components/PublicContractsPanel";
import { PublicCommitmentsPanel, type PublicCommitmentRecord } from "@/components/PublicCommitmentsPanel";
import { BudgetQuickCreateDrawer, type CustomerDraft, type StructureDraft } from "@/components/BudgetQuickCreateDrawer";
import { CustomerSearchSelect } from "@/components/CustomerSearchSelect";
import { CustomerLocationSearch } from "@/components/CustomerLocationSearch";
import { CurrencyInput } from "@/components/CurrencyInput";
import { centsToMoney, moneyToCents } from "@/lib/money-input";
import { validateCpf, validateCnpj, findDuplicateCustomers } from "@/lib/customer-validation";
import {inlineCustomerProblem,inlineOrderCustomerMatches,inlineOrderCustomerAddress,prepareInlineOrderCustomer,type InlineOrderCustomerDraft} from "@/lib/order-inline-customer";
import { customerContactAudit,contactReviewLabels,type ContactReviewFlag } from "@/lib/customer-contact-review";
import { pmocPlanReadiness } from "@/lib/pmoc-plan-readiness";
import { pmocMonthlyBatch, type PmocVisitPlan } from "@/lib/pmoc-visit-monitor";
import { agendaToday } from "@/lib/agenda-calendar";
import { CustomerHierarchyProvider } from "@/components/CustomerHierarchyContext";
import { customerHierarchy, hierarchySelection, isMunicipalCustomer, matchesHierarchyLocation, type HierarchySelection } from "@/lib/customer-hierarchy";
import { TechnicalBasePanel } from "@/components/TechnicalBasePanel";
import { moduleFromSearch, moduleNavigationUrl, canNavigateModule, canNavigateAttendance } from "@/lib/module-navigation";
import { isMobileInterfacePath } from "@/lib/interface-experience";
import { TenderPipelinePanel } from "@/components/TenderPipelinePanel";
import type { TenderTracking } from "@/lib/tender-pipeline";
import { ProcurementReadinessPanel } from "@/components/ProcurementReadinessPanel";
import type { ProcurementData, PricingInput } from "@/lib/procurement-readiness";
import { BiddingOperationsWorkspace } from "@/components/BiddingOperationsWorkspace";
import { WhatsAppWebConnection } from "@/components/WhatsAppWebConnection";
import { OperationalFinance } from "@/components/OperationalFinance";
import { InventoryOperations } from "@/components/InventoryOperations";
import type { OperationalCommand } from "@/lib/operational-ledger";
import {BudgetAcquisitionReview,type BudgetAcquisitionContext} from "@/components/BudgetAcquisitionReview";
import {AcquisitionCostReview} from "@/components/AcquisitionCostReview";
import {confirmPrivateGeneration} from "@/lib/private-maintenance-generation";
import {sameOptionImport} from "@/lib/budget-option-import";
import {PRIVATE_PLAN_LIFECYCLE_MODULE} from "@/lib/private-maintenance-lifecycle";
import {PRIVATE_PLAN_REVIEW_MODULE} from "@/lib/private-maintenance-activation";
import {PRIVATE_PLAN_MODULE} from "@/lib/private-maintenance-plan-draft";
import {ACQUISITION_COST_MODULE} from "@/lib/crm-acquisition-cost";
import { ServiceOrderWorkspace, type WorkspaceOrder } from "@/components/ServiceOrderWorkspace";
import { ServiceReturnEditor } from "@/components/ServiceReturnEditor";
import type {ServiceReturnLink} from "@/lib/service-return-links";
import { canLinkHistoricalServiceOrder, isEquipmentLabelCode, normalizeEquipmentLabelCode } from "@/lib/equipment-label-associations";
import { equipmentLinkedOrders, pmocExecutionEquipmentOptions } from "@/lib/equipment-maintenance-coverage";
import { CustomerProfileWorkspace } from "@/components/CustomerProfileWorkspace";
import { TechnicalCompliancePanel } from "@/components/TechnicalCompliancePanel";
import { IntegrityAudit } from "@/components/IntegrityAudit";
import { calculateCertameItemBalance, createCertameMovement, financialOutstandingValue, financialRealizedValue } from "@/lib/public-contracts";
import { improveTechnicalText } from "@/lib/text-assist";
import { WORK_STATUSES, getWorkProgress, getWorkStatusColor, normalizeWorkStatus, type WorkStatus } from "@/lib/work-status";
import { TenderPortalLinks } from "@/components/TenderPortalLinks";
import { TenderRadarTools, type RadarDiagnostic } from "@/components/TenderRadarTools";
import { TenderAssistant } from "@/components/TenderAssistant";
import { hvacCategory, hvacRelevant, type HvacCategory } from "@/lib/procurement/search-relevance";
import { tenderIdentity } from "@/lib/tender-pipeline";
import { prepareCustomerStructureSave, prepareCustomerStructureInactivation } from "@/lib/customer-structure";
import { dueVisitAlerts } from "@/lib/operational-alerts";
import { deriveOperationalActions, fiscalCertificateAction } from "@/lib/action-center";
import { duplicateOrderItems } from "@/lib/order-guards";
import { lastPurchaseCost, priceAdjustmentPlan, type PriceChange } from "@/lib/price-adjustment";
import { budgetDiscountCheck, installmentPlan, installmentText } from "@/lib/budget-pricing";
import { budgetExpiry, budgetFunnel } from "@/lib/budget-insights";
import { serviceIndicators } from "@/lib/service-indicators";
import { monthlyOrderSeries } from "@/lib/demand-trends";
import ServiceQualityPanel from "@/components/ServiceQualityPanel";
import { EmployeeComplianceEditor } from "@/components/EmployeeComplianceEditor";
import { technicianAbsence } from "@/lib/employee-absence";
import { holidayName } from "@/lib/brazil-holidays";
import { OverdueOrdersReview } from "@/components/OverdueOrdersReview";
import {BudgetOptionComparison} from "@/components/BudgetOptionComparison";
import {BudgetOptionsReadiness} from "@/components/BudgetOptionsReadiness";
import {budgetOptionScope,hasPendingBudgetOptions,normalizeStoredBudgetOptions,type OptionDraft,type StoredBudgetOptions} from "@/lib/budget-option-comparison";
import {prepareOverdueWait,type OverdueWaitRequest} from "@/lib/overdue-order-review";
import { sidebarPinned, sidebarShowAll, sidebarSearch, sidebarSearchMatches } from "@/lib/sidebar-favorites";
import { pdvQuickPicks, pdvVisibleCatalog } from "@/lib/pdv-catalog-view";
import { OperationsActionCenter } from "@/components/OperationsActionCenter";
import { matchesDashboardOrderScope, matchesServiceOrderFilter, serviceOrderStage, type DashboardOrderScope } from "@/lib/dashboard-order-filters";
import { moduleBrandTone } from "@/lib/proar-brand-palette";
import { moduleVisualTone, orderVisualTone } from "@/lib/proar-visual-status";
import { ProarModuleTitle } from "@/components/ProarModuleTitle";
import { DashboardWorkspace } from "@/components/DashboardWorkspace";
import { ApprovalCenter } from "@/components/ApprovalCenter";
import { FiscalWorkspace } from "@/components/FiscalWorkspace";
import { inferFeedbackTone, notifyFeedback, type FeedbackAction, type FeedbackTone } from "@/lib/ui-feedback";
import { friendlyErrorMessage } from "@/lib/error-messages";
import { CURRENT_PROAR_RELEASE, PROAR_RELEASES, type ReleaseNoteType } from "@/lib/release-notes";
import { ActivityCenter } from "@/components/ActivityCenter";
import { DiagnosticManagementDashboard } from "@/components/DiagnosticManagementDashboard";
import { auditMatches, diffAuditRecord } from "@/lib/audit-utils";
import { buildWorkTodaySummary, workDailyLog, workMatchesPriority, workPriorityGroups, type WorkPriorityFilter } from "@/lib/work-operations";
import type {EmployeeComplianceDoc,EmployeeAsset} from "@/lib/employee-management";
import {FIELD_SERVICE_TYPES,type FieldServiceType} from "@/lib/field-service-competencies";
import { allowedMobileDiscount, receiptText, whatsappReceiptUrl } from "@/lib/mobile-sales";
import { barcodeScannerSupported, openRearCamera, scanBarcodeFromVideo } from "@/lib/mobile-barcode";
import { createMobilePaymentIntent, paymentStatusLabel } from "@/lib/mobile-payments";

type IconType = ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
type NavItem = { icon: IconType; name: string; badge?: string };
type EquipmentSeed = { orderId: string; client: string; customerId?: string; unit?: string; name?: string; location?:HierarchySelection };
type GlobalSearchItem = { id: string; title: string; detail: string; module: string; kind: "Cliente" | "OS" | "Cadastro" };
type PendingItem = { id: string; title: string; detail: string; module: string; tone: "blue" | "amber" | "red"; recordId?: string };

const navGroups: { label: string; items: NavItem[] }[] = [
  { label: "OPERAÇÃO DO DIA A DIA", items: [
    { icon: LayoutDashboard, name: "Painel inicial" },
    { icon: Activity, name: "Atividades" },
    { icon: Bell, name: "Central de pendências" },
    { icon: CalendarDays, name: "Agenda" },
    { icon: ClipboardList, name: "Ordens de serviço" },
    { icon: Boxes, name: "Equipamentos" },
    { icon: ShieldCheck, name: "PMOC e conformidade" },
    { icon: Building2, name: "Obras" },
    { icon: FileText, name: "Base Técnica" },
  ]},
  { label: "COMERCIAL & RELACIONAMENTO", items: [
    { icon: UsersRound, name: "Clientes" },
    { icon: FileText, name: "Orçamentos" },
    { icon: ShoppingBag, name: "Vendas" },
    { icon: Landmark, name: "Licitações" },
  ]},
  { label: "ESTOQUE & SUPRIMENTOS", items: [
    { icon: Warehouse, name: "Estoque" },
    { icon: Wrench, name: "Serviços" },
    { icon: Package, name: "Produtos" },
    { icon: ShoppingCart, name: "Compras" },
    { icon: Store, name: "Fornecedores" },
  ]},
  { label: "FINANCEIRO & RESULTADOS", items: [
    { icon: WalletCards, name: "Financeiro" },
    { icon: ReceiptText, name: "Fiscal" },
    { icon: ShieldCheck, name: "Aprovações" },
    { icon: FileChartColumn, name: "Relatórios" },
  ]},
  { label: "ADMINISTRAÇÃO & SISTEMA", items: [
    { icon: BriefcaseBusiness, name: "Funcionários" },
    { icon: Stethoscope, name: "Diagnósticos" },
    { icon: Database, name: "Integridade do Sistema" },
    { icon: Settings, name: "Configurações" },
  ]},
];

type ServiceOrder = {
  privateMaintenanceActivationId?:string; privateMaintenancePlanId?:string; privateMaintenanceDraftId?:string; privateMaintenanceVisitKey?:string; privateMaintenanceTargetDate?:string;
  returnLink?: ServiceReturnLink;
  noCharge?: boolean; noChargeReason?: string;
  rescheduleCount?: number; rescheduleHistory?: { from: string; to: string; at: string; by?: string; reason?: string }[];
  communicationDraft?: {internalNote?:string;customerNote?:string;photos?:string[]};
  pmocExecutionDraft?:Partial<PmocExecution>;
  pmocBeforePhotosDraft?:string[];
  pmocAfterPhotosDraft?:string[];
  changeReason?: string;
  id: string; client: string; unit: string; service: string; tech: string;
  employeeId?: string;
  techId?: string;
  customerId?: string;
  unitId?: string;
  sectorId?: string;
  roomId?: string;
  sourceBudgetId?: string;
  creationRequestId?: string;
  equipmentIds?: string[];
  equipmentId?: string;
  equipmentLabelCode?: string;
  total?: number;
  servicesTotal?: number;
  productsTotal?: number;
  date: string; time: string; address: string; status: string; tone: string; avatar: string;
  checkInAt?: string;
  checkOutAt?: string;
  photoBefore?: string;
  photoAfter?: string;
  clientSignature?: string;
  technicianSignature?: string;
  catalogItems?: { id: string; name: string; kind: "Serviço" | "Produto"; quantity?: number }[];
  reminderEnabled?: boolean;
  reminderAmount?: number;
  reminderUnit?: "Dias" | "Meses";
  reminderDate?: string;
  reminderMessage?: string;
  whatsappConsent?: boolean;
  whatsappOptOut?: boolean;
  reminderStatus?: "Pendente" | "Agendado" | "Enviado";
  lastMaintenanceDate?: string;
  reviewPeriodMonths?: 3 | 6 | 12;
  notifyDaysBefore?: number;
  nfseStatus?: "Não emitida" | "Pendente" | "Validando" | "Transmitindo" | "Processando" | "Autorizada" | "Emitida" | "Rejeitada" | "Erro" | "Cancelada" | "Contingência";
  nfseNumber?: string;
  nfseVerificationCode?: string;
  nfseIssuedAt?: string;
  nfseValue?: number;
  trackingToken?: string;
  whatsappPhone?: string;
  whatsappUpdatesEnabled?: boolean;
  whatsappAppointmentReminderEnabled?: boolean;
  whatsappStatusUpdatesEnabled?: boolean;
  appointmentReminderHours?: number;
  timeline?: ServiceOrderTimelineEvent[];
  assistance?: AssistanceEntry;
  pmoc?: PmocRecord;
  pmocExecutions?: PmocExecution[];
  certameId?: string;
  contractItems?: {
    certameItemId: string;
    description: string;
    quantity: number;
    unitValue: number;
    reservationMovementId?: string;
    executionMovementId?: string;
    releaseMovementId?: string;
  }[];
  sector?: string;
  room?: string;
  structureId?: string;
  priority?: "Baixa" | "Normal" | "Alta" | "Urgente";
  serviceType?: string;
  checklist?: string;
  tag?: string;
  externalCode?: string;
  checkInRequirement?: string;
  estimatedDurationMinutes?: number;
  googleCalendarEventId?: string;
  googleCalendarEventUrl?: string;
  googleCalendarId?: string;
  googleCalendarSyncedAt?: string;
  googleCalendarSyncEnabled?: boolean;
  pmocRepeatEnabled?: boolean;
  npsEnabled?: boolean;
  request?: string;
  discount?: number;
  photos?: Record<string, string[]>;
};

type ServiceOrderTimelineEvent = {
  id: string;
  createdAt: string;
  previousStatus?: string;
  status: string;
  technician?: string;
  internalNote?: string;
  customerNote?: string;
  photos?: string[];
  customerVisible?: boolean;
  whatsappQueued?: boolean;
};

type AssistanceEntry = {
  requestedAt?: string;
  arrivalAt?: string;
  equipment?: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  pickupLocation?: string;
  pickupReason?: string;
  authorizedBy?: string;
  accessories?: string;
  reportedDefect?: string;
  receivedBy?: string;
  condition?: "Excelente" | "Bom" | "Regular" | "Com avarias" | "Danificado";
  inspection?: Record<string, boolean>;
  inspectionNotes?: string;
  missingParts?: string;
  entryPhotos?: string[];
  exitPhotos?: string[];
};

type PmocRecord = {
  applicability?: "Obrigatório" | "Não obrigatório" | "Verificar aplicabilidade";
  hasPmoc?: boolean;
  identifier?: string;
  implementationDate?: string;
  reviewDate?: string;
  technicalResponsible?: string;
  professionalCouncil?: string;
  professionalRegistration?: string;
  responsibilityDocument?: string;
  plan?: { activity: string; periodicity: string }[];
};

type PmocExecution = {
  id: string;
  equipmentId?: string;
  createdAt: string;
  equipment: string;
  location?: string;
  capacityBtu?: number;
  beforeCondition?: string;
  services: string[];
  products?: { product: string; manufacturer?: string; purpose?: string; lot?: string; quantity?: string; sanitaryRecord?: string }[];
  pending?: { type: string; description: string; urgency: string }[];
  technicalNote?: string;
  beforePhotos?: string[];
  afterPhotos?: string[];
  technician?: string;
  responsibleTechnical?: string;
  signature?: string;
  nextMaintenanceDate?: string;
};

type Customer = {
  changeReason?: string;
  contacts?: { id: string; name: string; role: string; phone?: string; email?: string; receivesBilling?: boolean }[];
  id: string; name: string; doc: string; contact: string; phone: string; whatsapp?: string;
  address: string; units: number; status: string;
  personType?: "PF" | "PJ";
  organizationType?: "Empresa" | "Pessoa Física" | "Prefeitura" | "Órgão Público" | "Autarquia" | "Fundação" | "Entidade Pública" | "Outro";
  legalName?: string;
  tradeName?: string;
  email?: string;
  zipCode?: string;
  street?: string;
  addressNumber?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  stateRegistration?: string;
  municipalRegistration?: string;
  cnaeMain?: string;
  taxStatus?: string;
  creditLimit?: number;
  balancePosted?: number;
  financialStatus?: "Liberado" | "Alerta" | "Somente à vista" | "Bloqueado";
};

type HouseWorkStatus = WorkStatus;
type LegacyHouseWorkStatus = "AG FRIGORÍGENA" | "AG VENTO KIT" | "VENTOKIT E FRIGORÍGENA OK" | "AG ACABAMENTO" | "AG EXAUSTOR" | "AG TAMPA FRIGORÍGENA" | "FIM" | "ag_exaustor" | "ag_exautor";
type HouseStagePhoto = { label: string; url: string };
type HouseWorkUpdate = { id: string; status: HouseWorkStatus | LegacyHouseWorkStatus; previousStatus?: string; note: string; responsible?: string; photo?: string; photos?: string[] | HouseStagePhoto[]; createdAt: string; completedAt?: string; origin?: string };
type HouseIncident = { id: string; type: "Perda" | "Roubo"; note: string; photo: string; responsible: string; createdAt: string };
type ExternalObservation = { id: string; author: string; role: string; houseId: string; environment?: string; stage?: string; description: string; photos?: string[]; createdAt: string; status: "Aberto" | "Em análise" | "Resolvido" };
type HouseWorkItem = { id: string; block: string; lot: number; kind?: "house" | "common"; name?: string; status: HouseWorkStatus | LegacyHouseWorkStatus; photo?: string; photos?: string[] | HouseStagePhoto[]; note?: string; updatedAt?: string; history: HouseWorkUpdate[]; incidents?: HouseIncident[]; externalObservations?: ExternalObservation[] };
type WorkBlock = { block: string; houses: number };
type WorkExternalAccess = { id: string; name: string; role: "Engenheiro" | "Fiscal"; username: string; passwordHash: string; active: boolean; createdAt: string };
type WorkProject = { id: string; name: string; blocks: WorkBlock[]; commonAreas: string[]; createdAt: string; externalAccess?: WorkExternalAccess[]; materialPlanning?: WorkMaterialPlanning; materialPlanningHistory?: MaterialPlanningHistoryEntry[]; materialRequisitions?: WorkRequisition[] };

const HOUSE_BLOCKS = [
  { block: "A", houses: 5 }, { block: "B", houses: 24 }, { block: "C1", houses: 16 },
  { block: "C2", houses: 16 }, { block: "D", houses: 6 }, { block: "E", houses: 5 },
  { block: "F", houses: 27 }, { block: "G", houses: 12 }, { block: "H1", houses: 10 },
  { block: "H2", houses: 10 }, { block: "I", houses: 12 },
] as const;
const RESERVA_IMPERIAL: WorkProject = { id: "reserva-imperial", name: "Reserva Imperial", blocks: HOUSE_BLOCKS.map(item => ({...item})), commonAreas: ["Academia", "Salão de Festas", "Área Gourmet", "Administrativo"], createdAt: "2026-08-11T00:00:00.000Z", materialPlanning: {...RESERVA_MATERIAL_PLANNING, environments: RESERVA_MATERIAL_PLANNING.environments.map(item => ({...item}))} };
const HOUSE_STATUSES: { name: HouseWorkStatus; color: string }[] = WORK_STATUSES.map(name => ({ name, color: getWorkStatusColor(name) }));
const HOUSE_STAGE_PHOTOS: Record<HouseWorkStatus, string[]> = {
  "INÍCIO DE OBRA": [],
  "AG. FRIGORÍGENA": ["Sala", "Quarto Frente", "Quarto Meio", "Quarto Fundo", "Home"],
  "AG. ACABAMENTO": ["Sala", "Quarto Frente", "Quarto Meio", "Quarto Fundo", "Home", "VTK Fundo"],
  "AG. TUBULAÇÃO FORÇADA": ["Tubulação Forçada"],
  "AG. ACABAMENTO EXAUSTÃO": ["Acabamento Exaustão"],
  "AG. EXAUSTOR": ["VTK Exaustor", "Acabamento Externo"],
  "AG. TAMPA FRIGORÍGENA": ["Sala", "Quarto Frente", "Quarto Meio", "Quarto Fundo", "Home"],
  "SERVIÇO CONCLUÍDO": [],
};
// Evidências fotográficas são sempre opcionais. A ausência de foto jamais bloqueia
// uma atualização de etapa; quando presente, ela continua vinculada ao histórico.
const HOUSE_STAGE_OPTIONAL_PHOTOS: HouseWorkStatus[] = ["INÍCIO DE OBRA", "AG. FRIGORÍGENA", "AG. ACABAMENTO", "AG. TUBULAÇÃO FORÇADA", "AG. ACABAMENTO EXAUSTÃO", "AG. EXAUSTOR", "AG. TAMPA FRIGORÍGENA", "SERVIÇO CONCLUÍDO"];
const normalizeHouseStatus = (status: HouseWorkStatus | LegacyHouseWorkStatus | string) => normalizeWorkStatus(status);
const normalizeStagePhotos = (photos: HouseWorkUpdate["photos"], photo: string | undefined, status: HouseWorkStatus | LegacyHouseWorkStatus): HouseStagePhoto[] => {
  const values = photos?.length ? photos : photo ? [photo] : [];
  const normalized = normalizeHouseStatus(status);
  const labels = normalized === "STATUS NÃO IDENTIFICADO" ? [] : HOUSE_STAGE_PHOTOS[normalized];
  return values.map((item, index) => typeof item === "string" ? { label: labels[index] || `Foto ${index + 1}`, url: item } : item);
};

type TenantCompany = {
  id: string;
  legalName: string;
  tradeName: string;
  cnpj: string;
  city: string;
  state: string;
  phone: string;
  whatsapp?: string;
  email: string;
  address: string;
  zipCode?: string;
  stateRegistration?: string;
  municipalRegistration?: string;
  companyType?: string;
  taxRegime?: string;
  logo?: string;
  status: "Ativa" | "Bloqueada";
  createdAt: string;
};

const DEFAULT_COMPANY: TenantCompany = {
  id: "polartech-principal",
  legalName: "PolarTech Mirassol Ar Condicionado",
  tradeName: "PolarTech",
  cnpj: "45.823.828/0001-88",
  city: "Mirassol",
  state: "SP",
  phone: "+55 17 2122-2806",
  email: "",
  address: "",
  status: "Ativa",
  createdAt: new Date().toISOString(),
};

const companyStorageKey = (companyId: string, resource: string) => `proar-v4:${companyId}:${resource}`;
const normalizeCnpj = (value: string) => value.replace(/\D/g, "").slice(0, 14);
const customerDocumentError = (value?: string) => {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 11) return validateCpf(digits) ? "" : "CPF inválido. Confira os dígitos verificadores.";
  if (digits.length === 14) return validateCnpj(digits) ? "" : "CNPJ inválido. Confira os dígitos verificadores.";
  return "CPF deve ter 11 dígitos ou CNPJ deve ter 14 dígitos.";
};
const formatCnpj = (value: string) => value.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{0,2}).*/, "$1.$2.$3/$4-$5");
async function prepareCatalogImage(file: File): Promise<{dataUrl:string;name:string}> {
  if (!file.type.startsWith("image/")) throw new Error("Selecione uma imagem válida.");
  if (file.size > 8 * 1024 * 1024) throw new Error("A imagem original deve ter no máximo 8 MB.");
  const source=URL.createObjectURL(file);
  try {
    const image=await new Promise<HTMLImageElement>((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>resolve(img);
      img.onerror=()=>reject(new Error("Não foi possível ler a imagem."));
      img.src=source;
    });
    const maxWidth=960,maxHeight=720;
    const scale=Math.min(1,maxWidth/image.naturalWidth,maxHeight/image.naturalHeight);
    const width=Math.max(1,Math.round(image.naturalWidth*scale));
    const height=Math.max(1,Math.round(image.naturalHeight*scale));
    const canvas=document.createElement("canvas");
    canvas.width=width; canvas.height=height;
    const context=canvas.getContext("2d");
    if(!context)throw new Error("Não foi possível preparar a imagem.");
    context.drawImage(image,0,0,width,height);
    let quality=.8;
    let dataUrl=canvas.toDataURL("image/webp",quality);
    while(dataUrl.length>520000&&quality>.45){quality-=.1;dataUrl=canvas.toDataURL("image/webp",quality);}
    if(dataUrl.length>700000)throw new Error("A imagem ficou muito grande mesmo após otimização. Escolha outra foto.");
    return {dataUrl,name:file.name.replace(/\.[^.]+$/,"")+".webp"};
  } finally { URL.revokeObjectURL(source); }
}

const companyIdFromCnpj = (cnpj: string) => normalizeCnpj(cnpj) || `empresa-${Date.now()}`;

type ModuleRecord = {
  quoteOptionsDraft?:StoredBudgetOptions<PurchaseItem>|null;
  lossReason?: string;
  optionImportProof?: import("@/lib/budget-option-import").OptionImportProof;
  clientApproval?: { decision: "Aprovado" | "Recusado"; name: string; comment?: string; at: string };
  sourceBudgetId?: string;
  tracking?: TenderTracking;
  procurement?: ProcurementData;
  pricing?: PricingInput;
  id: string;
  name: string;
  client: string;
  customerId?: string;
  unitId?: string;
  sectorId?: string;
  roomId?: string;
  description: string;
  createdAt: string;
  kind?: "Serviço" | "Produto";
  status?: string;
  date?: string;
  value?: number;
  category?: string;
  productGroup?: string;
  purchaseItems?: PurchaseItem[];
  paymentType?: "À vista" | "A prazo";
  paymentMethod?: string;
  pdvPayments?: PdvPayment[];
  pdvTermStartDate?: string;
  pdvTerms?: PdvTerms;
  priceTable?: PdvPriceTable;
  budgetPriceTable?:BudgetPriceTable;
  pdvPaymentIntent?: {method:string;amount:number;status:string}[];
  installments?: number;
  firstDueDate?: string;
  paymentInstallments?: PurchaseInstallment[];
  purchaseId?: string;
  installmentNumber?: number;
  reminderMessage?: string;
  whatsappConsent?: boolean;
  whatsappOptOut?: boolean;
  serviceOrderId?: string;
  unit?: string;
  structureId?: string;
  sector?: string;
  room?: string;
  phone?: string;
  contact?: string;
  doc?: string;
  engineer?: string;
  address?: string;
  blockLot?: string;
  endDate?: string;
  progress?: number;
  commission?: number;
  cost?: number;
  costLines?: CostLine[];
  costTaxPercent?: number;
  costMarginPercent?: number;
  costCardFeePercent?: number;
  costExpensePercent?: number;
  unitOfMeasure?: string;
  ncm?: string;
  cest?: string;
  cfop?: string;
  cst?: string;
  csosn?: string;
  taxOrigin?: string;
  serviceCode?: string;
  issRate?: number;
  tablePrices?: ProductTablePrices;
  wholesalePrice?: number;
  wholesaleMinimumQuantity?: number;
  technicalSheet?: TechnicalSheetLine[];
  transactionType?: "Pagar" | "Receber";
  settledValue?: number;
  settlementDate?: string;
  settlementMethod?: string;
  settlementAccount?: string;
  interestValue?: number;
  discountValue?: number;
  discount?: number;
  discountPercent?: number;
  subtotal?: number;
  surcharge?: number;
  reference?: string;
  seller?: string;
  approvalRequired?: boolean;
  approvalStatus?: "Pendente" | "Aprovado" | "Rejeitado";
  approvalDecidedAt?: string;
  approvalDecidedBy?: string;
  approvalDecisionReason?: string;
  pdvMarginApprovalReason?: string;
  pdvMarginApprovalBasis?: string;
  pdvMarginApprovals?: {id:string;approvedBy:string;approvedAt:string;reason:string;fingerprint:string;rule:string}[];
  changeReason?: string;
  stockAdjustmentReason?: string;
  receiptHistory?: { id: string; createdAt: string; items: { itemId: string; productId: string; quantity: number }[] }[];
  settlementHistory?: { id: string; value: number; interest: number; discount: number; method: string; account: string; createdAt: string }[];
  empenhoId?: string;
  invoiceNumber?: string;
  invoiceSeries?: string;
  supplierDoc?: string;
  invoiceIssuedAt?: string;
  employeeDiscountLimitPercent?:number;
  commercialPriceOwner?:string;
  employeeJobTitle?: string;
  employeeRole?: string;
  accessProfile?: string;
  employeePermissions?: Record<string, ("Visualizar" | "Criar" | "Editar" | "Excluir")[]>;
  employeeSignature?:string;
  employeeSignatureUpdatedAt?:string;
  employeeSignatureUpdatedBy?:string;
  employeeUsername?: string;
  employeePasswordHash?: string;
  mobileAccessEnabled?: boolean;
  restrictLoginToWorkHours?: boolean;
  workdayStart?: string;
  workdayEnd?: string;
  requireGpsForOs?: boolean;
  workdayToleranceMinutes?: number;
  monthlyHourTarget?: number;
  overtimeRequiresApproval?: boolean;
  attendanceAdjustmentReason?: string;
  serviceCompetencies?: FieldServiceType[];
  employeeDocuments?: EmployeeComplianceDoc[];
  employeeAbsences?: import("@/lib/employee-absence").EmployeeAbsence[];
  commissionPercent?: number;
  employeeAssets?: EmployeeAsset[];
  timeBankMinutes?: number;
  sku?: string;
  barcode?: string;
  brand?: string;
  model?: string;
  supplier?: string;
  stockCurrent?: number;
  stockMin?: number;
  stockMax?: number;
  stockLocation?: string;
  warrantyMonths?: number;
  estimatedMinutes?: number;
  lastPurchaseDate?: string;
  lastPurchaseValue?: number;
  lastPurchaseSupplier?: string;
  legalName?: string;
  tradeName?: string;
  email?: string;
  zipCode?: string;
  street?: string;
  addressNumber?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  stateRegistration?: string;
  municipalRegistration?: string;
  cnaeMain?: string;
  taxStatus?: string;
  equipmentType?: string;
  capacityBtus?: number;
  serialNumber?: string;
  voltage?: string;
  refrigerant?: string;
  installationLocation?: string;
  installationDate?: string;
  nextMaintenanceDate?: string;
  equipmentUnit?: string;
  frequency?: string;
  current?: string;
  power?: string;
  refrigerantCharge?: string;
  manufactureDate?: string;
  manufacturerCode?: string;
  equipmentLabelImage?: string;
  equipmentLabelImageName?: string;
  equipmentLabelHistory?: string[];
  publicMaintenanceHistoryEnabled?: boolean;
  permanentLabelCode?: string;
  historicalServiceOrderIds?: string[];
  diagnosticHistory?: Record<string,unknown>[];
  lastDiagnosticAt?: string;
  sourceUrl?: string;
  verified?: boolean;
  equipmentTypes?: string[];
  models?: string[];
  capacitiesBtus?: number[];
  catalogImage?: string;
  catalogImageName?: string;
  catalogImageUpdatedAt?: string;
  parentUnit?: string;
  parentId?: string;
  hierarchyLevel?: "Cliente" | "Diretoria" | "Secretaria" | "Departamento" | "Órgão" | "Unidade" | "Filial" | "Setor" | "Sala" | "Ambiente";
  environmentType?: string;
  roomNumber?: string;
  floor?: string;
  block?: string;
  localResponsible?: string;
  extension?: string;
  criticality?: string;
  priorityAttendance?: boolean;
  certameCustomerId?: string;
  administrativeProcess?: string;
  modality?: string;
  biddingNumber?: string;
  auctionNumber?: string;
  minutesNumber?: string;
  contractNumber?: string;
  contractObject?: string;
  certameItems?: PublicContractRecord["certameItems"];
  certameId?: string;
  empenhoNumber?: string;
  empenhoFicha?: string;
  empenhoProcess?: string;
  empenhoPurchaseOrder?: string;
  empenhoAuthorization?: string;
  empenhoAllocations?: PublicCommitmentRecord["empenhoAllocations"];
  auditModule?: string;
  recordId?: string;
  auditAction?: string;
  auditDetail?: string;
  auditUser?: string;
  auditChanges?: { field:string; before:string; after:string }[];
  auditBeforeData?: Record<string,unknown>;
  auditAfterData?: Record<string,unknown>;
};

// Fonte única para os seletores Cliente → Unidade/Filial/Setor. Ela lê os
// registros existentes do módulo de estruturas, sem criar cópias paralelas.
const normalizeRelation = (value?: string) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-BR");
function customerStructures(customerName: string, customers: Customer[], structures: ModuleRecord[], includeInactive = false) {
  const customer = customers.find(item => item.name === customerName);
  const keys = [customerName, customer?.name, customer?.legalName, customer?.tradeName].map(normalizeRelation).filter(Boolean);
  return structures
    .filter(item => item.customerId ? Boolean(customer?.id && item.customerId === customer.id) : keys.includes(normalizeRelation(item.client)))
    .filter(item => includeInactive || !/^inativ/i.test(item.status ?? ""))
    .sort((a, b) => {
      const aMain = /matriz|unidade principal|sede/i.test(`${a.name} ${a.category ?? ""}`) ? 0 : 1;
      const bMain = /matriz|unidade principal|sede/i.test(`${b.name} ${b.category ?? ""}`) ? 0 : 1;
      return aMain - bMain || a.name.localeCompare(b.name, "pt-BR");
    });
}

function customerLocations(customerName: string, customers: Customer[], structures: ModuleRecord[], unitName = "") {
  const all = customerStructures(customerName, customers, structures);
  const isRoom = (item: ModuleRecord) => Boolean(item.environmentType) || /sala|ambiente|consult|labor|farm|uti|recep|almox|audit|cozinha|cpd|quarto/i.test(`${item.name} ${item.category ?? ""}`);
  const isSector = (item: ModuleRecord) => /secretaria|setor|departamento|área|local de atendimento/i.test(`${item.category ?? ""} ${item.hierarchyLevel ?? ""}`) && !isRoom(item);
  const units = all.filter(item => !isSector(item) && !isRoom(item));
  const selectedUnit = all.find(item => item.name === unitName);
  const sectors = unitName ? all.filter(item => isSector(item) && (normalizeRelation(item.parentUnit) === normalizeRelation(unitName) || item.parentId === selectedUnit?.id)) : [];
  const unlinkedSectors = all.filter(item => isSector(item) && !item.parentUnit && !item.parentId);
  return { units, sectors, unlinkedSectors };
}

function mergeImportedServices(modules: Record<string, ModuleRecord[]>) {
  // O catálogo comercial padrão não fica mais embutido no bundle público.
  // Serviços já persistidos no banco continuam intactos; os padrões são carregados após autenticação.
  return modules;
}

type PurchaseItem = {
  id: string;
  description: string;
  quantity: number;
  unitValue: number;
  productId?: string;
  registerProduct?: boolean;
  kind?: "Produto" | "Serviço" | "Custo adicional";
  unitOfMeasure?: string;
  discountPercent?: number;
  priceRule?: string;
  priceOverride?: true;
  priceOverrideReason?: string;
  catalogUnitValue?: number;
};

type PurchaseInstallment = { number: string; dueDate: string; value: number };

const orders: ServiceOrder[] = [];
const customers: Customer[] = [];
const tiagoEmployee: ModuleRecord = { employeeJobTitle: "Técnico de Campo", id: "FUN-000001", name: "Tiago Viana", client: "tiago.viana", description: "Funcionário e técnico responsável", createdAt: "Cadastro principal", status: "Ativo", category: "Técnico", employeeRole: "Técnico de Campo", employeePermissions: { Clientes: ["Visualizar"], "Ordens de serviço": ["Visualizar", "Editar"], Agenda: ["Visualizar", "Editar"], Serviços: ["Visualizar"] }, employeeUsername: "tiago.viana" };
const linkedUnits: Record<string, { icon: IconType; name: string; type: string; doc: string; responsible: string; phone: string; address: string; orders: number }[]> = {};
const linkedSectors: Record<string, { icon: IconType; name: string; type: string; doc: string; responsible: string; phone: string; address: string; orders: number }[]> = {};

function normalizeGlobalSearch(value: string) {
  return value.toLocaleLowerCase("pt-BR");
}

function highlightGlobalSearch(value: string, query: string) {
  const term = query.trim();
  if (!term) return value;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return value.split(new RegExp(`(${escaped})`, "ig")).map((part, index) =>
    part.toLocaleLowerCase("pt-BR") === term.toLocaleLowerCase("pt-BR")
      ? <mark className="proar-search-highlight" key={index}>{part}</mark>
      : part
  );
}

function Header({ primaryAction, title, subtitle, currentModule, onMenu, searchItems, pendingItems, visitAlertCount, onSearchSelect, onPendingSelect, userName, userRole, company, onCompanySettings, onSwitchUser, online, syncing, onPull, messageAlerts }: { primaryAction?:{label:string;compactLabel?:string;onClick:()=>void;testId?:string};messageAlerts?: React.ReactNode; title: string; subtitle: string; currentModule:string; onMenu: () => void; onNew: (option: string) => void; searchItems: GlobalSearchItem[]; pendingItems: PendingItem[]; visitAlertCount:number; onSearchSelect: (item: GlobalSearchItem) => void; onPendingSelect: (item: PendingItem) => void; userName: string; userRole: string; company: Pick<TenantCompany,"tradeName"|"cnpj"|"city"|"state">; onCompanySettings?:()=>void; onSwitchUser: () => void; online: boolean; syncing: boolean; onPull: () => void; onPush: () => void }) {
  const [searchOpen,setSearchOpen]=useState(false);
  const [pendingOpen,setPendingOpen]=useState(false);
  const [profileOpen,setProfileOpen]=useState(false);
  const profileTrigger=useRef<HTMLButtonElement>(null);
  const [query,setQuery]=useState("");
  const [searchCategory,setSearchCategory]=useState<"Todos"|"Cliente"|"OS"|"Cadastro">("Todos");
  const [searchHistory,setSearchHistory]=useState<string[]>([]);
  const [activeSearchIndex,setActiveSearchIndex]=useState(-1);
  useEffect(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem("proar-global-search-history")||"[]");
      if(Array.isArray(saved))setSearchHistory(saved.filter((item):item is string=>typeof item==="string").slice(0,5));
    }catch{}
  },[]);
  useEffect(()=>{setActiveSearchIndex(-1);},[query,searchCategory]);
  useEffect(()=>{
    const handler=(event:KeyboardEvent)=>{
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"){
        event.preventDefault();setSearchOpen(true);setPendingOpen(false);setProfileOpen(false);
      }
      if(event.key==="Escape"){if(document.activeElement?.closest(".erp-profile-menu"))profileTrigger.current?.focus();setSearchOpen(false);setPendingOpen(false);setProfileOpen(false);}
    };
    const outside=(event:PointerEvent)=>{
      const target=event.target;
      if(!(target instanceof Element))return;
      if(!target.closest(".header-global-search"))setSearchOpen(false);
      if(!target.closest(".header-pending"))setPendingOpen(false);
      if(!target.closest(".erp-profile-menu"))setProfileOpen(false);
    };
    window.addEventListener("keydown",handler);
    document.addEventListener("pointerdown",outside);
    return()=>{window.removeEventListener("keydown",handler);document.removeEventListener("pointerdown",outside);};
  },[]);
  const normalizedQuery=normalizeGlobalSearch(query.trim());
  const matches=normalizedQuery.length<2?[]:searchItems
    .filter(item=>searchCategory==="Todos"||item.kind===searchCategory)
    .filter(item=>normalizeGlobalSearch(`${item.title} ${item.detail} ${item.module}`).includes(normalizedQuery))
    .slice(0,10);
  const selectSearchItem=(item:GlobalSearchItem)=>{
    const term=query.trim();
    if(term.length>=2){
      const next=[term,...searchHistory.filter(entry=>entry.toLocaleLowerCase("pt-BR")!==term.toLocaleLowerCase("pt-BR"))].slice(0,5);
      setSearchHistory(next);
      try{localStorage.setItem("proar-global-search-history",JSON.stringify(next));}catch{}
    }
    onSearchSelect(item);setSearchOpen(false);setQuery("");setActiveSearchIndex(-1);
  };
  const onSearchKeyDown=(event:ReactKeyboardEvent<HTMLInputElement>)=>{
    if(event.key==="ArrowDown"&&matches.length){event.preventDefault();setActiveSearchIndex(index=>index<0?0:(index+1)%matches.length);}
    else if(event.key==="ArrowUp"&&matches.length){event.preventDefault();setActiveSearchIndex(index=>index<=0?matches.length-1:index-1);}
    else if(event.key==="Enter"&&activeSearchIndex>=0&&matches[activeSearchIndex]){event.preventDefault();selectSearchItem(matches[activeSearchIndex]);}
    else if(event.key==="Escape"){event.preventDefault();setSearchOpen(false);}
  };
  const ModuleIcon=navGroups.flatMap(group=>group.items).find(item=>item.name===currentModule)?.icon??Grid2X2;
  const companyDocument=company.cnpj?(normalizeCnpj(company.cnpj).length===14?formatCnpj(normalizeCnpj(company.cnpj)):company.cnpj):"CNPJ pendente";
  return <header className="topbar topbar-user-only proar-standard-topbar erp-compact-shell-header" data-compact-actions={currentModule==="Clientes"||currentModule==="Ordens de serviço"?"true":undefined}>
    <div className="headline">
      <button className="menu-toggle" aria-label="Abrir menu" onClick={onMenu}><Menu size={20}/></button>
      <div className="headline-copy"><div className="eyebrow" aria-hidden="true">{currentModule==="Painel inicial"&&<><ChevronRight size={10}/><b>{currentModule}</b></>}</div><ProarModuleTitle moduleName={currentModule} icon={ModuleIcon}>{title}</ProarModuleTitle><p>{subtitle}</p></div>
    </div>
    <div className="top-actions top-actions-user-only">
      <div className="header-action-group" role="group" aria-label="Ferramentas do cabeçalho">{primaryAction&&<OperationalPrimaryAction {...primaryAction}/>}
      <span id="proar-header-assistant-dock" className="proar-header-context-dock"/><span id="proar-header-guide-dock" className="proar-header-context-dock"/>
      <a href="/mobile" className="header-tool-button header-field-link" aria-label="Abrir ProAR Mobile no celular" title="ProAR Mobile — versão mobile"><Smartphone size={16}/></a>
      <div className="header-global-search">
        <button className="header-tool-button" aria-label="Busca global" title="Busca global (Ctrl+K)" aria-expanded={searchOpen} aria-controls="proar-global-search-popover" onClick={()=>{setSearchOpen(value=>!value);setPendingOpen(false)}}><Search size={16}/></button>
        {searchOpen&&<div id="proar-global-search-popover" className="header-popover search-popover" role="dialog" aria-label="Busca global do ProAR">
          <label className="proar-search-input"><Search size={14}/><input autoFocus role="combobox" aria-label="Pesquisar em clientes, ordens e cadastros" aria-autocomplete="list" aria-expanded={matches.length>0} aria-controls="proar-global-search-results" aria-activedescendant={activeSearchIndex>=0?`proar-search-result-${activeSearchIndex}`:undefined} value={query} onChange={event=>setQuery(event.target.value)} onKeyDown={onSearchKeyDown} placeholder="Cliente, CNPJ, OS, série, NF..." /></label>
          <div className="proar-search-filters" aria-label="Filtrar resultados por tipo">
            {(["Todos","Cliente","OS","Cadastro"] as const).map(category=><button type="button" key={category} aria-pressed={searchCategory===category} onClick={()=>setSearchCategory(category)}>{category}</button>)}
          </div>
          {query.trim().length<2?
            <div className="proar-search-history"><small>{searchHistory.length?"Buscas recentes":"Digite pelo menos 2 caracteres para pesquisar."}</small>{searchHistory.map(term=><button type="button" key={term} onClick={()=>setQuery(term)}><span aria-hidden="true">↺</span>{term}</button>)}</div>:
            matches.length?
              <div id="proar-global-search-results" className="header-result-list" role="listbox" aria-label="Resultados da busca">
                {matches.map((item,index)=><button id={`proar-search-result-${index}`} role="option" aria-selected={activeSearchIndex===index} key={`${item.module}-${item.id}`} onMouseEnter={()=>setActiveSearchIndex(index)} onClick={()=>selectSearchItem(item)}><b>{highlightGlobalSearch(item.title,query)}</b><span>{highlightGlobalSearch(item.detail||item.module,query)}</span><em>{item.module}</em></button>)}
              </div>:
              <small>Nenhum registro encontrado nos dados carregados.</small>}
        </div>}
      </div>
      {messageAlerts?<div className="header-pending">{messageAlerts}</div>:<div className="header-pending">
        <span className="proar-visit-live" role="status">{visitAlertCount>0?`${visitAlertCount} lembrete(s) de agendamento`:""}</span>
        <button className="header-tool-button" aria-label={visitAlertCount?`Próximas ações: ${visitAlertCount} lembrete(s) de agendamento`:"Próximas ações"} title="Próximas ações e lembretes de agenda" aria-expanded={pendingOpen} onClick={()=>{setPendingOpen(value=>!value);setSearchOpen(false)}}><Bell size={16}/>{pendingItems.length>0&&<i>{Math.min(pendingItems.length,99)}</i>}</button>
        {pendingOpen&&<div className="header-popover pending-popover"><div className="header-popover-title"><b>Próximas ações</b><span>{pendingItems.length}</span></div>{pendingItems.length?<div className="header-result-list">{pendingItems.slice(0,10).map(item=><button key={item.id} className={item.tone} onClick={()=>{onPendingSelect(item);setPendingOpen(false)}}><b>{item.title}</b><span>{item.detail}</span><em>{item.module}</em></button>)}</div>:<small>Nenhuma pendência identificada.</small>}</div>}
      </div>}
      <button className={`header-tool-button sync-state ${online?"online":"offline"}`} aria-label={online?"Atualizar dados":"Sem conexão"} title={online?"Atualizar dados do banco":"Sem conexão"} disabled={!online||syncing} onClick={onPull}><RefreshCw size={16} className={syncing?"spin":""}/></button>
      </div>
      <div className="erp-profile-menu">
        <button type="button" ref={profileTrigger} className="profile erp-profile-trigger" aria-label="Perfil e empresa" aria-expanded={profileOpen} aria-controls="erp-profile-panel" title={userName+" • "+company.tradeName} onClick={()=>{setProfileOpen(value=>!value);setSearchOpen(false);setPendingOpen(false);}}>
          <div className="profile-avatar" aria-hidden="true">{userName.split(" ").map(word => word[0]).slice(0,2).join("").toUpperCase()}<span /></div><div className="erp-profile-user"><strong>{userName}</strong><small>{userRole}</small></div><ChevronDown size={13} aria-hidden="true"/>
        </button>
        <section id="erp-profile-panel" className="erp-profile-panel" aria-label="Dados do perfil e empresa" hidden={!profileOpen}>
          <div className="erp-profile-panel-user"><strong>{userName}</strong><small>{userRole}</small></div>
          <div className="erp-profile-company"><Building2 size={16} aria-hidden="true"/><div><strong>{company.tradeName}</strong><small>{companyDocument}</small><small>{[company.city,company.state].filter(Boolean).join("/")||"Localidade não informada"}</small></div></div>
          <SystemAppearanceSlot/>
          {onCompanySettings&&<button type="button" className="erp-profile-action" onClick={()=>{setProfileOpen(false);onCompanySettings();}}>Dados da empresa e configurações</button>}
          <a href="/mobile" className="erp-profile-action"><Smartphone size={15} aria-hidden="true"/>Abrir ProAR Mobile</a>
          <button type="button" className="erp-profile-action" onClick={()=>{setProfileOpen(false);onSwitchUser();}}><LockKeyhole size={15} aria-hidden="true"/>Bloquear ou trocar usuário</button>
        </section>
      </div>
      <button className="switch-user-btn" aria-label="Bloquear sistema ou trocar usuário" title="Bloquear sistema ou trocar usuário" onClick={onSwitchUser}><LockKeyhole size={16}/><span>Bloquear</span></button>
    </div>
  </header>;
}

function Sidebar({ current, setCurrent, open, toggle, close, permissions, role, entitledModules, preferenceScope }: { current: string; setCurrent: (s: string) => void; open: boolean; toggle: () => void; close: () => void; permissions?: string[]; role?: string; entitledModules?: string[]; preferenceScope:string }) {
  const [versionOpen,setVersionOpen]=useState(false);
  const [navQuery,setNavQuery]=useState("");
  const drawerRef=useRef<HTMLElement>(null);
  const closeRef=useRef<HTMLButtonElement>(null);
  const closeDrawer=()=>{setNavQuery("");close();};
  useEffect(()=>{
    if(!open||!window.matchMedia("(max-width:800px)").matches)return;
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const frame=requestAnimationFrame(()=>closeRef.current?.focus());
    return ()=>{cancelAnimationFrame(frame);if(previous?.isConnected)previous.focus({preventScroll:true});};
  },[open]);
  const [selectedVersion,setSelectedVersion]=useState(CURRENT_PROAR_RELEASE.version);
  const selectedRelease=PROAR_RELEASES.find(item=>item.version===selectedVersion)??CURRENT_PROAR_RELEASE;
  const noteClass=(type:ReleaseNoteType)=>type.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const allowed = (name: string) => canNavigateModule(name,{role,permissions},entitledModules);
  const home={name:"Painel inicial",label:"Início",icon:LayoutDashboard};
  const agenda={name:"Agenda",label:"Agenda",icon:CalendarDays};
  const os={name:"Ordens de serviço",label:"OS",icon:ClipboardList};
  const pdv={name:"Vendas",label:"PDV",icon:ShoppingBag};
  const allNavNames = navGroups.flatMap(group => group.items.map(item => item.name));
  const favoritesKey=preferenceScope?"proar:nav:favorites:"+preferenceScope:"";
  const [storedFavorites,setStoredFavorites]=useState<{scope:string;items:string[]}>({scope:"",items:[]});
  useEffect(()=>{let items:string[]=[];try{const data=favoritesKey?JSON.parse(window.localStorage.getItem(favoritesKey)||"[]"):[];items=Array.isArray(data)?data.filter((value):value is string=>typeof value==="string"):[];}catch{}setStoredFavorites({scope:favoritesKey,items});},[favoritesKey]);
  const favoriteNames=allowedFavorites(storedFavorites.scope===favoritesKey?storedFavorites.items:[],allNavNames,allowed);
  const activeFavorite=favoriteNames.includes(current);
  const canFavorite=Boolean(favoritesKey&&allNavNames.includes(current)&&allowed(current)&&(activeFavorite||favoriteNames.length<6));
  const saveFavorite=()=>{if(!canFavorite)return;const items=toggleFavorite(favoriteNames,current,allNavNames,allowed);setStoredFavorites({scope:favoritesKey,items});try{window.localStorage.setItem(favoritesKey,JSON.stringify(items));}catch{}};
  const pinnedNames = [...favoriteNames,...sidebarPinned(role, allNavNames, allowed).filter(name=>!favoriteNames.includes(name))];
  const pinnedItems = pinnedNames.map(name => navGroups.flatMap(group => group.items).find(item => item.name === name)).filter((item): item is NavItem => Boolean(item));
  const otherCount = allNavNames.filter(name => allowed(name) && !pinnedNames.includes(name)).length;
  const [showAllStored,setShowAllStored]=useState(()=>{try{return typeof window!=="undefined"&&window.localStorage.getItem("proar:nav:show-all")==="1";}catch{return false;}});
  const showAll = sidebarShowAll(showAllStored, current, pinnedNames);
  const toggleShowAll=()=>{const next=!showAll;setShowAllStored(next);try{window.localStorage.setItem("proar:nav:show-all",next?"1":"0");}catch{/* armazenamento indisponível */}};
  const searching=open&&Boolean(navQuery.trim());
  const searchResults=searching?sidebarSearch(navGroups.flatMap(group=>group.items),navQuery,allowed):[];
  const showAttendance=canNavigateAttendance({role,permissions},entitledModules)&&(!searching||sidebarSearchMatches("Atendimento",navQuery));
  const attendanceLink=<a className="proar-sidebar-attendance-link" href="/atendimento" aria-label="Atendimento" title="Central de Atendimento (WhatsApp, E-mail e CRM)"><span className="nav-icon"><MessageCircle size={17} strokeWidth={1.9}/></span><span className="nav-label">Atendimento</span></a>;
  const showAutomation=role==="Administrador"&&(!searching||sidebarSearchMatches("Automação Inteligente",navQuery));
  const showTasks=!searching||sidebarSearchMatches("Minhas tarefas automáticas",navQuery);
  const renderNavItem=({icon: Icon, name, badge}: NavItem) => <button key={name} aria-label={name} title={name} data-proar-tone={moduleVisualTone(name)} data-proar-brand={moduleBrandTone(name)} aria-current={current===name?"page":undefined} className={current === name ? "erp-nav-item active" : "erp-nav-item"} onClick={() => { setCurrent(name); closeDrawer(); }}>
          <span className="nav-icon"><Icon size={17} strokeWidth={1.9}/></span><span className="nav-label" title={name}>{name}</span>{badge && <em>{badge}</em>}
        </button>;
  const mobileItems = (/t[eé]cnico/i.test(role || "")
    ? [home,agenda,os,{name:"Equipamentos",label:"Equip.",icon:Boxes},{name:"PMOC e conformidade",label:"PMOC",icon:ShieldCheck}]
    : /finance/i.test(role || "")
    ? [home,{name:"Financeiro",label:"Financeiro",icon:WalletCards},{name:"Fiscal",label:"Fiscal",icon:ReceiptText},{name:"Compras",label:"Compras",icon:ShoppingCart}]
    : /vendedor/i.test(role || "")
    ? [home,pdv,{name:"Clientes",label:"Clientes",icon:UsersRound},{name:"Orçamentos",label:"Orç.",icon:FileText}]
    : [home,agenda,os,pdv]
  ).filter(item=>allowed(item.name)).slice(0,4);
  return <>
    {open && <button className="backdrop" aria-label="Fechar menu" onClick={closeDrawer} />}
    <aside ref={drawerRef} id="proar-modules-sidebar" className={`sidebar ${open ? "open" : ""}`} onKeyDown={event=>{if(!open||!window.matchMedia("(max-width:800px)").matches)return;if(event.key==="Escape"){event.preventDefault();event.stopPropagation();closeDrawer();}else if(event.key==="Tab"){const focusable=Array.from(drawerRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]),a[href],input:not([disabled])")??[]).filter(item=>item.getClientRects().length>0&&item.tabIndex>=0);const first=focusable[0],last=focusable.at(-1);if(first&&last&&event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(first&&last&&!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}}}>
      <div className="brand"><div className="brand-mark brand-logo"><img src="/brand/proar-system-512.png?v=20261015" alt="Ícone ProAR"/></div><div className="brand-copy"><strong>ProAR</strong><small>GESTÃO DE SERVIÇOS</small><em>BY TAV's</em></div><button type="button" className="proar-mobile-menu-close" aria-label="Fechar menu principal" ref={closeRef} onClick={closeDrawer}><X size={20}/></button></div>
      <SystemSidebarSlot/>
      <nav aria-label="Módulos do ProAR completo">
        {open&&<div className="proar-mobile-module-search"><label><Search size={17} aria-hidden="true"/><input type="search" value={navQuery} onChange={event=>setNavQuery(event.target.value)} placeholder="Buscar módulo..." aria-label="Buscar módulo do menu"/></label>{navQuery&&<button type="button" aria-label="Limpar busca de módulos" onClick={()=>setNavQuery("")}><X size={16}/></button>}</div>}
        {searching?<div className="nav-group proar-nav-search-results"><p role="status">{searchResults.length+Number(showAttendance)+Number(showAutomation)+Number(showTasks)} resultado(s)</p>{searchResults.map(renderNavItem)}{showAttendance&&attendanceLink}{!searchResults.length&&!showAttendance&&!showAutomation&&!showTasks&&<span className="proar-nav-search-empty">Nenhum módulo encontrado.</span>}</div>:<>
        {favoritesKey&&<div className="nav-group proar-personal-favorites"><p>FAVORITOS</p><button type="button" className="proar-favorite-toggle" title={activeFavorite?"Remover módulo dos favoritos":favoriteNames.length>=6?"Remova um favorito para adicionar outro":"Favoritar módulo atual"} aria-label={activeFavorite?"Remover módulo dos favoritos":"Favoritar módulo atual"} aria-pressed={activeFavorite} disabled={!canFavorite} onClick={saveFavorite}><span className="nav-icon"><Star size={17} fill={activeFavorite?"currentColor":"none"}/></span><span className="nav-label">{activeFavorite?"Remover favorito":"Favoritar módulo atual"}</span></button>{pinnedItems.filter(item=>favoriteNames.includes(item.name)).map(renderNavItem)}</div>}
        {pinnedItems.some(item=>!favoriteNames.includes(item.name))&&<div className="nav-group nav-pinned"><p>PRINCIPAIS</p>{pinnedItems.filter(item=>!favoriteNames.includes(item.name)).map(renderNavItem)}</div>}
        {showAttendance&&<div className="nav-group nav-attendance"><p>RELACIONAMENTO</p>{attendanceLink}</div>}
        {otherCount>0&&<div className="nav-group nav-show-all-group"><button type="button" className="nav-show-all" title={showAll?"Recolher módulos":"Todos os módulos"} aria-label={showAll?"Recolher módulos":`Todos os módulos (${otherCount})`} aria-expanded={showAll} aria-controls="proar-nav-all" onClick={toggleShowAll}><span className="nav-icon">{showAll?<ChevronDown size={17}/>:<ChevronRight size={17}/>}</span><span>{showAll?"Recolher módulos":`Todos os módulos (${otherCount})`}</span></button></div>}
        <div id="proar-nav-all" hidden={!showAll}>{navGroups.map(group => { const visibleItems = group.items.filter(item => allowed(item.name)&&!pinnedNames.includes(item.name)); return visibleItems.length ? <div className="nav-group" key={group.label}>
        <p>{group.label}</p>
        {visibleItems.map(renderNavItem)}
      </div> : null; })}</div></>}</nav>
      {showAutomation&&<div className="nav-group"><p>AUTOMAÇÕES</p><button type="button" className="erp-nav-item" aria-label="Automação Inteligente" title="Automação Inteligente" onClick={()=>{window.location.assign("/automacoes");}}><span className="nav-icon"><Zap size={17}/></span><span>Automação Inteligente</span></button></div>}
      {showTasks&&<div className="nav-group"><p>MINHAS ATIVIDADES</p><button type="button" className="erp-nav-item" aria-label="Minhas tarefas automáticas" title="Minhas tarefas automáticas" onClick={()=>window.location.assign("/automacoes/minhas-tarefas")}><span className="nav-icon"><ClipboardList size={17}/></span><span>Minhas tarefas automáticas</span></button></div>}
      {!searching&&<div className="help-card"><div><Headphones size={17}/></div><strong>Suporte ProAR</strong><p>Conte com a nossa equipe sempre que precisar.</p><button>Falar com especialista <ArrowRight size={12}/></button></div>}
      {!searching&&<div className="secure"><ShieldCheck size={13}/><span>Ambiente seguro</span><button type="button" className="version-button" onClick={()=>setVersionOpen(true)} title="Ver novidades desta versão">v{CURRENT_PROAR_RELEASE.version}</button></div>}
    </aside>
    {versionOpen&&<div className="version-modal-layer" role="dialog" aria-modal="true" aria-label="Novidades do ProAR"><button className="version-modal-backdrop" aria-label="Fechar histórico de versões" onClick={()=>setVersionOpen(false)}/><section className="version-modal">
      <header><div><span><Sparkles size={14}/> NOVIDADES DO PROAR</span><h2>Versão {selectedRelease.version}</h2><p>{selectedRelease.title} • {selectedRelease.date}</p></div><button type="button" aria-label="Fechar" onClick={()=>setVersionOpen(false)}><X size={18}/></button></header>
      <div className="version-modal-body">
        <aside>{PROAR_RELEASES.map((release,index)=><button type="button" key={release.version} className={selectedRelease.version===release.version?"active":""} onClick={()=>setSelectedVersion(release.version)}><b>v{release.version}</b><small>{release.date}</small>{index===0&&<em>Atual</em>}</button>)}</aside>
        <main>
          <div className="version-summary"><span>v{selectedRelease.version}</span><div><h3>{selectedRelease.title}</h3><p>{selectedRelease.summary}</p></div></div>
          <div className="version-notes">{selectedRelease.notes.map((note,index)=><article key={`${note.type}-${note.title}-${index}`} className={`release-${noteClass(note.type)}`}><span>{note.type==="Correção"?<CheckCircle2 size={16}/>:note.type==="Segurança"?<ShieldCheck size={16}/>:note.type==="Novidade"?<Sparkles size={16}/>:<RefreshCw size={16}/>}</span><div><header><b>{note.title}</b><em>{note.type}</em></header><small>{note.module||"Sistema"}</small><p>{note.description}</p></div></article>)}</div>
        </main>
      </div>
      <footer><span>Histórico de melhorias do ProAR</span><button type="button" className="primary-btn" onClick={()=>setVersionOpen(false)}>Entendi</button></footer>
    </section></div>}
    <nav className="mobile-nav" aria-label="Navegação rápida" style={{"--proar-mobile-nav-items":mobileItems.length+1} as React.CSSProperties}>
      {mobileItems.map(({name,label,icon:Icon})=><button key={name} type="button" data-proar-brand-nav data-proar-brand={moduleBrandTone(name)} aria-current={current===name?"page":undefined} className={current===name?"active":""} onClick={()=>{setCurrent(name);close();}}><Icon size={18} aria-hidden="true"/><span>{label}</span></button>)}
      <button type="button" aria-controls="proar-modules-sidebar" aria-expanded={open} onClick={toggle}><Menu size={18} aria-hidden="true"/><span>Menu</span></button>
    </nav>
  </>;
}

function CustomerDetail({ relatedModules, onMergeCustomer, customerId, customers, structures, serviceOrders, modules, canEdit, onBack, onOpen, onUpdateCustomer, onUpdateStructure, onDeleteStructure }: { relatedModules: string[]; onMergeCustomer?: (sourceId: string, targetId: string) => Promise<boolean>; customerId: string; customers: Customer[]; structures: ModuleRecord[]; serviceOrders: ServiceOrder[]; modules: Record<string, ModuleRecord[]>; canEdit: boolean; onBack: () => void; onOpen: (name: string) => void; onUpdateCustomer:(customer:Customer)=>Promise<boolean>; onUpdateStructure: (record: ModuleRecord) => void | boolean | Promise<boolean>; onDeleteStructure: (record: ModuleRecord) => void | boolean | Promise<boolean> }) {
  const customer = customers.find(item => item.id === customerId);
  if (!customer) return null;
  return <CustomerProfileWorkspace
    key={customer.id}
    customer={customer}
    customers={customers}
    structures={structures}
    serviceOrders={serviceOrders}
    modules={modules}
    relatedModules={relatedModules}
    canEdit={canEdit}
    onBack={onBack}
    onOpen={onOpen}
    onUpdateCustomer={updated=>onUpdateCustomer(updated as Customer)}
    onUpdateStructure={updated => onUpdateStructure(updated as ModuleRecord)}
    onDeleteStructure={record => onDeleteStructure(record as ModuleRecord)}
    onMergeInto={onMergeCustomer ? targetId => onMergeCustomer(customer.id, targetId) : undefined}
  />;
}

function Customers({ headerPrimary=false, relatedAccess, relatedModules, onMergeCustomer, onOpen, onDelete, onUpdate, onUpdateStructure, onDeleteStructure, canEdit, canCreate, customers, structures, serviceOrders, modules }: {headerPrimary?:boolean;relatedModules:string[];relatedAccess?:{orders:boolean;equipment:boolean;budgets:boolean};onMergeCustomer?: (sourceId: string, targetId: string) => Promise<boolean>; onOpen: (name: string) => void; onDelete: (customer: Customer) => void; onUpdate: (customer: Customer) => Promise<boolean>; onUpdateStructure: (record: ModuleRecord) => void | boolean | Promise<boolean>; onDeleteStructure: (record: ModuleRecord) => void | boolean | Promise<boolean>; canEdit: boolean; canCreate: boolean; customers: Customer[]; structures: ModuleRecord[]; serviceOrders: ServiceOrder[]; modules: Record<string, ModuleRecord[]> }) {
  const [query, setQuery] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState("");
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [editingCustomerInitial, setEditingCustomerInitial] = useState<Customer | null>(null);
  const [customerEditError,setCustomerEditError] = useState("");
  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);
  const [filter,setFilter]=useState<"all"|"active"|"inactive"|"missingPhone">("all");
  const [contactFilter,setContactFilter]=useState<"all"|ContactReviewFlag>("all");
  const [typeFilter,setTypeFilter]=useState("");
  const [cityFilter,setCityFilter]=useState("");
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [sort,setSort]=useState<"original"|"az"|"za">("original");
  const [previewId,setPreviewId]=useState("");
  const [page,setPage]=useState(1);
  const [pageSize,setPageSize]=useState(25);
  const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
  const contactAudit=useMemo(()=>customerContactAudit(customers,structures),[customers,structures]);
  const contactFlags=(id:string)=>contactAudit.entries.get(id)?.flags||[];
  const cities=useMemo(()=>[...new Set(customers.map(c=>c.city?.trim()).filter((v):v is string=>Boolean(v)))].sort((a,b)=>a.localeCompare(b,"pt-BR")),[customers]);
  const filtered=useMemo(()=>{
    const q=normalize(query),digits=query.replace(/\D/g,"");
    const result=customers.filter(c=>{
      const haystack=normalize([c.name,c.legalName,c.tradeName,c.doc,c.contact,c.phone,c.whatsapp,c.email,c.city,c.state,c.address].filter(Boolean).join(" "));
      const numberMatch=digits.length>=3&&/^[\d\s.()/+-]+$/.test(query)&&[c.doc,c.phone,c.whatsapp].some(v=>v?.replace(/\D/g,"").includes(digits));
      return (!q||haystack.includes(q)||numberMatch)&&(filter==="all"||(filter==="active"&&c.status==="Ativo")||(filter==="inactive"&&c.status==="Inativo")||(filter==="missingPhone"&&c.status==="Ativo"&&Boolean(contactAudit.entries.get(c.id)?.flags.length)&&(contactFilter==="all"||contactAudit.entries.get(c.id)?.flags.includes(contactFilter))))&&(!typeFilter||c.personType===typeFilter||(!c.personType&&c.doc.replace(/\D/g,"").length===(typeFilter==="PF"?11:14)))&&(!cityFilter||c.city?.trim()===cityFilter);
    });
    return sort==="original"?result:[...result].sort((a,b)=>(sort==="az"?1:-1)*a.name.localeCompare(b.name,"pt-BR"));
  },[customers,query,filter,typeFilter,cityFilter,sort,contactAudit,contactFilter]);
  const totalPages=Math.max(1,Math.ceil(filtered.length/pageSize));
  const currentPage=Math.min(page,totalPages);
  const pageRows=filtered.slice((currentPage-1)*pageSize,currentPage*pageSize);
  const preview=filtered.find(c=>c.id===previewId&&!contactAudit.entries.get(c.id)?.flags.includes("identity"));
  const counts={all:customers.length,active:customers.filter(c=>c.status==="Ativo").length,inactive:customers.filter(c=>c.status==="Inativo").length,missingPhone:contactAudit.counts.all,units:customers.reduce((total,c)=>total+(Number(c.units)||0),0)};
  const activeFilters=Number(Boolean(typeFilter))+Number(Boolean(cityFilter));
  useEffect(()=>setPage(1),[query,filter,typeFilter,cityFilter,sort,pageSize,contactFilter]);
  const initials=(name:string)=>name.trim().split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase()||"—";
  const avatarTone=(id:string)=>["cyan","violet","emerald","amber"][Array.from(id).reduce((sum,x)=>sum+x.charCodeAt(0),0)%4];
  const clearFilters=()=>{setQuery("");setFilter("all");setContactFilter("all");setTypeFilter("");setCityFilter("");setSort("original");};
  const exportCustomers=()=>{if(!canEdit||!filtered.length)return;const safe=(v:unknown)=>{const s=String(v??"");return /^[\s]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s)?"'"+s:s;};downloadCsv("clientes-proar.csv",[["Cliente","CPF / CNPJ","Responsável","Telefone","Endereço","Situação"],...filtered.map(c=>[c.name,c.doc,c.contact,c.phone,c.address,c.status].map(safe))]);};
  const customerDirty=Boolean(editingCustomer&&editingCustomerInitial&&JSON.stringify(editingCustomer)!==JSON.stringify(editingCustomerInitial));
  const openCustomerEditor=(customer:Customer)=>{setEditingCustomer(null);setEditingCustomerInitial(null);setCustomerEditError("");setSelectedCustomer(customer.id);};
  const undoCustomerAudit=async(item:ModuleRecord)=>{
    if(!canEdit)return;
    const recordId=String(item.recordId||"");
    const before=item.auditBeforeData as Record<string,unknown>|undefined;
    const expected=item.auditAfterData as Record<string,unknown>|undefined;
    const current=customers.find(customer=>customer.id===recordId);
    if(!recordId||!before||!expected||!current){window.alert("Esta alteração não tem uma versão anterior restaurável.");return;}
    const canonical=(value:unknown):unknown=>Array.isArray(value)?value.map(canonical):value&&typeof value==="object"?Object.fromEntries(Object.entries(value as Record<string,unknown>).sort(([a],[b])=>a.localeCompare(b)).map(([key,entry])=>[key,canonical(entry)])):value;
    if(JSON.stringify(canonical(current))!==JSON.stringify(canonical(expected))){window.alert("O cadastro mudou depois desta alteração. Atualize o histórico antes de desfazer para evitar sobrescrever dados recentes.");return;}
    if(!window.confirm(`Restaurar os dados do cliente para o estado anterior a “${item.name}”? O ProAR registrará esta restauração no histórico.`))return;
    if(await onUpdate({...before,id:current.id} as unknown as Customer))setHistoryCustomer(null);
  };
  const closeCustomerEditor=()=>{if(customerDirty&&!window.confirm("Existem alterações não salvas neste cliente. Deseja sair e descartar as alterações?"))return;setEditingCustomer(null);setEditingCustomerInitial(null);};
  useEffect(()=>{const beforeUnload=(event:BeforeUnloadEvent)=>{if(!customerDirty)return;event.preventDefault();event.returnValue=""};window.addEventListener("beforeunload",beforeUnload);return()=>window.removeEventListener("beforeunload",beforeUnload)},[customerDirty]);
  if (selectedCustomer) return <CustomerDetail relatedModules={relatedModules} onMergeCustomer={onMergeCustomer} customerId={selectedCustomer} customers={customers} structures={structures} serviceOrders={serviceOrders} modules={modules} canEdit={canEdit} onUpdateCustomer={onUpdate} onUpdateStructure={onUpdateStructure} onDeleteStructure={onDeleteStructure} onBack={() => setSelectedCustomer("")} onOpen={name=>name==="Licitações"?window.dispatchEvent(new CustomEvent("proar:navigate",{detail:name})):onOpen(name)}/>;
  return <section className="module-page customer-directory">
    <div className="customer-directory-heading"><div><span className="section-kicker"><UsersRound size={15}/> RELACIONAMENTO E CADASTROS</span><p>Consulte a base, acompanhe os cadastros e acesse a ficha completa.</p></div><div className="customer-directory-actions"><a className="outline-btn" href="/atendimento"><MessageCircle size={16}/> Atendimento</a>{canCreate&&!headerPrimary&&<button type="button" className="primary-btn" data-testid="customer-new-button" aria-haspopup="dialog" onClick={()=>onOpen("Novo cliente")}><Plus size={17}/> Novo cliente</button>}</div></div>
    <div className="customer-directory-kpis" aria-label="Indicadores da base carregada">
      {([{label:"Total de clientes",value:counts.all,icon:UsersRound,tone:"cyan",note:"Registros da carteira",key:"all"},{label:"Clientes ativos",value:counts.active,icon:UserCheck,tone:"emerald",note:"Cadastros ativos",key:"active"},{label:"Unidades cadastradas",value:counts.units,icon:Building2,tone:"violet",note:"Vinculadas aos clientes",key:null},{label:"Contato a revisar",value:counts.missingPhone,icon:Phone,tone:"amber",note:"Ativos com contato ausente, incompleto ou compartilhado",key:"missingPhone"}] as const).map(({label,value,icon:Icon,tone,note,key})=>key?<button type="button" key={label} data-proar-tone={tone} aria-pressed={filter===key} onClick={()=>setFilter(key)}><span className="customer-kpi-icon"><Icon size={23}/></span><span><small>{label}</small><strong>{value.toLocaleString("pt-BR")}</strong><em>{note}</em></span><ChevronRight size={16}/></button>:<article key={label} data-proar-tone={tone}><span className="customer-kpi-icon"><Icon size={23}/></span><span><small>{label}</small><strong>{value.toLocaleString("pt-BR")}</strong><em>{note}</em></span></article>)}
    </div>
    <div className="customer-directory-controls"><nav aria-label="Situação dos clientes" className="customer-directory-tabs">{([{key:"all",label:"Todos",value:counts.all},{key:"active",label:"Ativos",value:counts.active},{key:"inactive",label:"Inativos",value:counts.inactive},{key:"missingPhone",label:"Contato a revisar",value:counts.missingPhone}] as const).map(item=><button type="button" key={item.key} aria-pressed={filter===item.key} onClick={()=>setFilter(item.key)}>{item.label}<span>{item.value}</span></button>)}</nav><div className="customer-directory-search"><label className="list-search"><Search size={18}/><input aria-label="Pesquisar clientes" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar nome, CPF, CNPJ, telefone ou cidade..."/>{query&&<button type="button" title="Limpar busca" aria-label="Limpar busca" onClick={()=>setQuery("")}><X size={16}/></button>}</label><button type="button" className="outline-btn" aria-expanded={filtersOpen} aria-controls="customer-directory-filters" onClick={()=>setFiltersOpen(v=>!v)}><Filter size={15}/> Filtros{activeFilters>0?" ("+activeFilters+")":""}</button><label className="customer-directory-sort"><span>Ordenar</span><select aria-label="Ordenação de clientes" value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="original">Padrão</option><option value="az">Nome A–Z</option><option value="za">Nome Z–A</option></select></label></div>
    {filtersOpen&&<div className="customer-directory-filters" id="customer-directory-filters"><label>Tipo de pessoa<select value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}><option value="">Todos</option><option value="PF">Pessoa física</option><option value="PJ">Pessoa jurídica</option></select></label><label>Cidade<select value={cityFilter} onChange={e=>setCityFilter(e.target.value)}><option value="">Todas as cidades</option>{cities.map(city=><option key={city}>{city}</option>)}</select></label><button type="button" className="outline-btn" onClick={clearFilters}>Limpar filtros</button></div>}</div>
    {filter==="missingPhone"&&<section className="panel customer-contact-audit" aria-label="Revisão de contatos"><div className="panel-head"><div><h3>Revisão de contatos</h3><p>Formato e vínculo cadastral, não confirmação de WhatsApp ativo. Um cliente pode ter mais de um alerta. Não copie número de unidade para a matriz nem una cadastros sem confirmar titularidade.</p></div></div><nav className="customer-directory-tabs" aria-label="Tipos de revisão de contato">{(["all",...Object.keys(contactReviewLabels)] as ("all"|ContactReviewFlag)[]).map(flag=><button type="button" key={flag} aria-pressed={contactFilter===flag} onClick={()=>{setContactFilter(flag);setPreviewId("");}}>{flag==="all"?"Todas as pendências":contactReviewLabels[flag]}<span>{contactAudit.counts[flag]}</span></button>)}</nav></section>}
    <div className={"customer-directory-grid"+(preview?" has-preview":"")}><div className="panel customer-panel customer-directory-table" data-proar-standard-list="true"><div className="panel-head"><div><span className="section-kicker"><UsersRound size={14}/> CARTEIRA</span><h2>Clientes cadastrados</h2><p>{filtered.length} registro(s) encontrado(s) • Selecione para consultar</p></div>{canEdit&&<button type="button" className="outline-btn" disabled={!filtered.length} onClick={exportCustomers}><FileText size={15}/> Exportar CSV</button>}</div><div className="table-wrap"><table><thead><tr><th>CLIENTE</th><th>CPF / CNPJ</th><th>CONTATO</th><th>LOCALIZAÇÃO</th><th>SITUAÇÃO</th><th>AÇÕES</th></tr></thead><tbody>{pageRows.map(c=><tr key={c.id} className="clickable-row" data-selected={previewId===c.id} title="Duplo clique para abrir a ficha" onDoubleClick={()=>{if(!contactFlags(c.id).includes("identity"))openCustomerEditor(c);}}><td><button className="customer-directory-person" type="button" aria-pressed={previewId===c.id} onClick={()=>setPreviewId(c.id)}><span className="customer-directory-avatar" data-proar-tone={avatarTone(c.id)}>{initials(c.name)}</span><span><strong>{c.name}</strong><small>{c.organizationType|| (c.personType==="PF"?"Pessoa física":c.personType==="PJ"?"Pessoa jurídica":"Cadastro de cliente")}{Number(c.units)>0?" • "+c.units+" unidade(s)":""}</small></span></button></td><td className="customer-directory-doc">{c.doc||"—"}</td><td><div className="customer-directory-contact"><strong>{formatBrazilPhone(c.phone||c.whatsapp)||"Não informado"}</strong>{c.contact&&<small>{c.contact}</small>}{c.status==="Ativo"&&contactFlags(c.id).length>0&&<small className="customer-missing-phone"><AlertTriangle size={12}/> {filter==="missingPhone"?contactFlags(c.id).map(flag=>contactReviewLabels[flag]).join(" · "):"Contato a revisar"}</small>}</div></td><td><div className="customer-directory-location"><MapPin size={15}/><span>{[c.city,c.state].filter(Boolean).join("/")||c.address||"—"}</span></div></td><td><span className={"status "+(c.status==="Ativo"?"green":"")} data-proar-tone={c.status==="Ativo"?"emerald":"neutral"}><i/> {c.status||"Não informado"}</span></td><td><div className="row-actions"><button type="button" className="open-client" disabled={contactFlags(c.id).includes("identity")} onClick={()=>openCustomerEditor(c)}>Abrir <ChevronRight size={14}/></button><OperationalRowMenu label={"Ações de "+c.name}><button type="button" title="Histórico do cliente" aria-label={"Histórico de "+c.name} disabled={contactFlags(c.id).includes("identity")} onClick={()=>setHistoryCustomer(c)}><History size={15}/> Histórico</button>{canEdit&&c.status!=="Inativo"&&!contactFlags(c.id).includes("identity")&&<button type="button" className="delete-action" aria-label={"Inativar "+c.name} title="Inativar cliente" onClick={()=>onDelete(c)}><Trash2 size={14}/> Inativar</button>}</OperationalRowMenu></div></td></tr>)}</tbody></table></div>
    {!filtered.length&&<div className="linked-empty"><UsersRound size={28}/><h4>{customers.length?"Nenhum cliente encontrado":"Nenhum cliente cadastrado"}</h4><p>{customers.length?"Ajuste os filtros ou a pesquisa.":"Os cadastros reais aparecerão aqui."}</p>{customers.length>0&&<button type="button" className="outline-btn" onClick={clearFilters}>Limpar filtros</button>}</div>}
    <footer className="customer-directory-pagination"><span>{filtered.length?((currentPage-1)*pageSize+1)+"–"+Math.min(currentPage*pageSize,filtered.length):"0"} de {filtered.length} clientes</span><label>Por página <select aria-label="Clientes por página" value={pageSize} onChange={e=>setPageSize(Number(e.target.value))}>{[25,50,100].map(n=><option key={n}>{n}</option>)}</select></label><div><button type="button" className="outline-btn" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}><ArrowLeft size={14}/> Anterior</button><span>{currentPage} / {totalPages}</span><button type="button" className="outline-btn" disabled={currentPage>=totalPages} onClick={()=>setPage(currentPage+1)}>Próxima <ChevronRight size={14}/></button></div></footer></div>
    {preview&&<aside className="customer-directory-preview" aria-label="Resumo do cliente"><header><span><Contact size={17}/> Ficha rápida</span><button type="button" className="outline-btn" aria-label="Fechar ficha rápida" onClick={()=>setPreviewId("")}><X size={16}/></button></header><div className="customer-preview-identity"><span className="customer-directory-avatar" data-proar-tone={avatarTone(preview.id)}>{initials(preview.name)}</span><h3>{preview.name}</h3><span className={"status "+(preview.status==="Ativo"?"green":"")}><i/>{preview.status||"Não informado"}</span></div><dl>{([{icon:FileText,label:"CPF / CNPJ",value:preview.doc},{icon:UserRound,label:"Responsável",value:preview.contact},{icon:Phone,label:"Telefone",value:formatBrazilPhone(preview.phone)},{icon:MessageCircle,label:"WhatsApp",value:formatBrazilPhone(preview.whatsapp)},{icon:MapPin,label:"Endereço",value:preview.address||[preview.street,preview.addressNumber,preview.city,preview.state].filter(Boolean).join(", ")},{icon:Building2,label:"Unidades cadastradas",value:String(Number(preview.units)||0)}]).map(({icon:Icon,label,value})=><div key={label}><dt><Icon size={15}/> {label}</dt><dd>{value||"Não informado"}</dd></div>)}</dl>{filter==="missingPhone"&&<section className="customer-contact-evidence" aria-label="Evidências da revisão"><h4>Conferir vínculo e titularidade</h4>{contactAudit.entries.get(preview.id)?.linked.slice(0,6).map((candidate,index)=><p key={candidate.source+candidate.number+index}><strong>{candidate.source} · {candidate.name}</strong><span>{formatBrazilPhone(candidate.number)}</span></p>)}{contactAudit.entries.get(preview.id)?.shared.slice(0,6).map(item=><p key={item.number}><strong>{formatBrazilPhone(item.number)}</strong><span>Mesmo número em {item.others} outro(s) cadastro(s). Não confirma duplicidade de cliente.</span></p>)}<small>Confira as fontes antes de editar a ficha. Nenhum número será alterado automaticamente.</small></section>}<CustomerQuickRelated customerId={preview.id} orders={relatedAccess?.orders?serviceOrders:undefined} equipment={relatedAccess?.equipment?modules.Equipamentos:undefined} budgets={relatedAccess?.budgets?modules.Orçamentos:undefined}/><button type="button" className="primary-btn" onClick={()=>openCustomerEditor(preview)}><Contact size={16}/> Abrir ficha completa <ChevronRight size={15}/></button><button type="button" className="outline-btn" onClick={()=>setHistoryCustomer(preview)}><History size={15}/> Histórico de alterações</button></aside>}</div>
    {editingCustomer && <div className="modal-layer" role="dialog" aria-modal="true"><button className="modal-backdrop" onClick={closeCustomerEditor} aria-label="Fechar"/><div className="modal catalog-edit-modal"><div className="modal-head"><div><span>ALTERAR CLIENTE</span><h2>{editingCustomer.name}</h2><p>Atualize cadastro, endereço e situação.</p></div><button onClick={closeCustomerEditor}><X size={18}/></button></div><div className="catalog-edit-form"><label>Nome / razão social<input value={editingCustomer.name} onChange={event => setEditingCustomer({...editingCustomer,name:event.target.value})}/></label><label>CPF / CNPJ<input value={editingCustomer.doc} onChange={event => setEditingCustomer({...editingCustomer,doc:event.target.value})}/></label><label>Tipo de organização<select value={editingCustomer.organizationType ?? (editingCustomer.personType==="PF"?"Pessoa Física":"Empresa")} onChange={event=>setEditingCustomer({...editingCustomer,organizationType:event.target.value as Customer["organizationType"]})}><option>Empresa</option><option>Pessoa Física</option><option>Prefeitura</option><option>Órgão Público</option><option>Autarquia</option><option>Fundação</option><option>Entidade Pública</option><option>Outro</option></select></label><label>Responsável<input value={editingCustomer.contact} onChange={event => setEditingCustomer({...editingCustomer,contact:event.target.value})}/></label><label>Telefone<input value={editingCustomer.phone} onChange={event => setEditingCustomer({...editingCustomer,phone:event.target.value})}/></label><CustomerAddressFields value={editingCustomer} onChange={patch=>setEditingCustomer(current=>current?{...current,...patch}:current)}/><label>Situação<select value={editingCustomer.status} onChange={event => setEditingCustomer({...editingCustomer,status:event.target.value})}><option>Ativo</option><option>Inativo</option></select></label><label>Limite de crédito<input type="number" min="0" step="0.01" value={editingCustomer.creditLimit ?? 0} onChange={event => setEditingCustomer({...editingCustomer,creditLimit:Math.max(0,Number(event.target.value)||0)})}/></label><label>Saldo lançado<input type="number" min="0" step="0.01" value={editingCustomer.balancePosted ?? 0} onChange={event => setEditingCustomer({...editingCustomer,balancePosted:Math.max(0,Number(event.target.value)||0)})}/></label><label>Situação financeira<select value={editingCustomer.financialStatus ?? "Liberado"} onChange={event => setEditingCustomer({...editingCustomer,financialStatus:event.target.value as Customer["financialStatus"]})}><option>Liberado</option><option>Alerta</option><option>Somente à vista</option><option>Bloqueado</option></select></label></div>{customerEditError&&<p className="customer-document-error" role="alert">{customerEditError}</p>}<div className="modal-actions">{customerDirty&&<span className="unsaved-indicator"><AlertTriangle size={13}/> Alterações não salvas</span>}<button className="outline-btn" onClick={closeCustomerEditor}>Cancelar</button><button className="primary-btn" onClick={() => {const error=customerDocumentError(editingCustomer.doc);if(error){setCustomerEditError(error);return;}setCustomerEditError("");void onUpdate(editingCustomer).then(saved=>{if(saved){setEditingCustomer(null);setEditingCustomerInitial(null);}else setCustomerEditError("O banco não confirmou. Os campos foram mantidos.");});}}><CheckCircle2 size={15}/> Salvar alterações</button></div></div></div>}
    {historyCustomer&&(()=>{const audit=(modules.Auditoria??[]).filter(item=>auditMatches(item as unknown as Record<string,unknown>,"Clientes",historyCustomer.id,historyCustomer.name));return <div className="modal-layer" role="dialog" aria-modal="true"><button className="modal-backdrop" aria-label="Fechar histórico" onClick={()=>setHistoryCustomer(null)}/><div className="modal audit-history-modal"><div className="modal-head"><div><span>HISTÓRICO DO REGISTRO</span><h2>{historyCustomer.name}</h2><p>{historyCustomer.id} • alterações registradas na auditoria</p></div><button onClick={()=>setHistoryCustomer(null)}><X size={18}/></button></div><div className="record-audit-list">{audit.length?audit.map(item=><article key={item.id}><span><History size={14}/></span><div><header><b>{item.name}</b><time>{item.createdAt}</time></header><p>{item.auditDetail||item.description}</p><small>{item.auditUser||item.client||"Sistema"}</small>{canEdit&&item.auditModule==="Clientes"&&item.recordId&&item.auditBeforeData&&item.auditAfterData?<button type="button" className="outline-btn" onClick={()=>undoCustomerAudit(item)}>Desfazer edição</button>:null}{item.auditChanges?.length?<div className="record-audit-changes">{item.auditChanges.map((change,index)=><em key={index}><b>{change.field}</b> {change.before} → <strong>{change.after}</strong></em>)}</div>:null}</div></article>):<div className="entity-empty"><History size={20}/><span>Nenhuma alteração auditada para este cliente ainda.</span></div>}</div><div className="modal-actions"><button className="primary-btn" onClick={()=>setHistoryCustomer(null)}>Fechar</button></div></div></div>})()}
  </section>;
}

function serviceOrderReviewDate(order: ServiceOrder) {
  if (!order.lastMaintenanceDate || !order.reviewPeriodMonths) return "";
  const date = new Date(`${order.lastMaintenanceDate}T12:00:00`);
  date.setMonth(date.getMonth() + order.reviewPeriodMonths);
  return date.toISOString().slice(0, 10);
}

async function quickPrintServiceOrder(order: ServiceOrder, company: TenantCompany) {
  try {
    const [{buildServiceOrderReceiptPdf},{prepareReportImages}]=await Promise.all([import("@/lib/service-order-receipt-pdf"),import("@/lib/report-preview-images")]);
    const prepared=await prepareReportImages(order as unknown as Record<string,unknown>);
    const document=serviceOrderDocumentData(prepared.order,company);
    buildServiceOrderReceiptPdf(document,document.photos.map(photo=>photo.id)).save(`ordem-servico-${order.id.replace(/[^a-z0-9_-]/gi,"-")}.pdf`);
  } catch { window.alert("Não foi possível gerar o PDF da OS. Tente novamente."); }
}

function ServiceOrders({ headerPrimary=false,canViewFinancial=false,onQuickCustomer, onOpen, onSelect, onDelete, onUpdate, onBulkUpdate, serviceOrders: sourceServiceOrders, customers, company, role, dashboardScope }: {headerPrimary?:boolean;canViewFinancial?:boolean;onQuickCustomer?:(id:string)=>void;onBulkUpdate?: (request: OverdueWaitRequest) => Promise<boolean>; dashboardScope?:DashboardOrderScope; onOpen: (name: string) => void; onSelect: (order: ServiceOrder) => void; onDelete: (order: ServiceOrder) => void; onUpdate: (order: ServiceOrder) => Promise<ServiceOrder|null>; serviceOrders: ServiceOrder[]; customers: Customer[]; company: TenantCompany; role?: string }) {
  const [query, setQuery] = useState("");
  const [expandedService,setExpandedService]=useState("");
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [techFilter,setTechFilter]=useState("");
  const [priorityFilter,setPriorityFilter]=useState("");
  const [fromDate,setFromDate]=useState("");
  const [toDate,setToDate]=useState("");
  const [sort,setSort]=useState<"original"|"dateAsc"|"dateDesc">("original");
  const [page,setPage]=useState(1);
  const [pageSize,setPageSize]=useState(25);
  const filterCount=[techFilter,priorityFilter,fromDate,toDate].filter(Boolean).length;
  const resetExtra=()=>{setTechFilter("");setPriorityFilter("");setFromDate("");setToDate("");setSort("original");};
  const technicianOptions=[...new Set(sourceServiceOrders.map(order=>order.tech).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
  const technicianMode = /t[eé]cnico|prestador/i.test(role || "");
  const showAmount=canViewFinancial&&!technicianMode;
  const [visibility, changeVisibility] = useState<string>(dashboardScope?.filters ?? (technicianMode ? "Hoje" : "Em aberto"));
  const [activeScope, setActiveScope] = useState(dashboardScope);
  function setVisibility(value:string) { changeVisibility(value); setActiveScope(undefined); }
  useEffect(() => {
    const handler = (event: Event) => {
      const detail=(event as CustomEvent<{module?:string;recordId?:string}>).detail;
      if(detail?.module!=="Ordens de serviço" || !detail.recordId) return;
      const order=sourceServiceOrders.find(item=>item.id===detail.recordId);
      if(order) onSelect(order);
    };
    window.addEventListener("proar:focus-record",handler);
    return()=>window.removeEventListener("proar:focus-record",handler);
  },[sourceServiceOrders,onSelect]);
  const normalizeSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
  const todayIso = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const orderStage = serviceOrderStage;
  const stageOrders = {
    scheduled: sourceServiceOrders.filter(order => orderStage(order) === "Programadas"),
    active: sourceServiceOrders.filter(order => orderStage(order) === "Em andamento"),
    completed: sourceServiceOrders.filter(order => orderStage(order) === "Concluídas"),
  };
  const billedCount = stageOrders.completed.filter(order => order.nfseStatus === "Autorizada" || order.nfseStatus === "Emitida" || /faturad/i.test(order.status)).length;
  const activeCheckins = stageOrders.active.filter(order => Boolean(order.checkInAt && !order.checkOutAt)).length;
  const visibleOrders = sourceServiceOrders.filter(order => {
    const customer = customers.find(item => item.name === order.client);
    const matchesSearch = !query.trim() || normalizeSearch([order.id, order.client, order.unit, order.address, order.tech, order.service, order.serviceType, customer?.legalName, customer?.tradeName, customer?.doc, customer?.phone].filter(Boolean).join(" ")).includes(normalizeSearch(query));
    const matchesFilter = activeScope ? matchesDashboardOrderScope(order,activeScope) : matchesServiceOrderFilter(order,visibility,todayIso);
    return matchesSearch && matchesFilter && (!techFilter||(techFilter==="__none"? !order.tech:order.tech===techFilter)) && (!priorityFilter||(priorityFilter==="__none"?!order.priority:order.priority===priorityFilter)) && (!fromDate||Boolean(order.date&&order.date>=fromDate)) && (!toDate||Boolean(order.date&&order.date<=toDate));
  });
  const serviceOrders = sort==="original"?visibleOrders:[...visibleOrders].sort((a,b)=>{
    if(!a.date||!b.date)return Number(!a.date)-Number(!b.date);
    const result=(a.date+"T"+(a.time||"23:59")).localeCompare(b.date+"T"+(b.time||"23:59"));
    return sort==="dateAsc"?result:-result;
  });
  useEffect(()=>setPage(1),[query,visibility,techFilter,priorityFilter,fromDate,toDate,sort,pageSize,activeScope]);
  const totalPages=Math.max(1,Math.ceil(serviceOrders.length/pageSize));
  const currentPage=Math.min(page,totalPages);
  const pageOrders=technicianMode?serviceOrders:serviceOrders.slice((currentPage-1)*pageSize,currentPage*pageSize);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const reviewAlerts = serviceOrders.filter(order => {
    const reviewDate = serviceOrderReviewDate(order);
    if (!reviewDate) return false;
    const alertDate = new Date(`${reviewDate}T12:00:00`);
    alertDate.setDate(alertDate.getDate() - (order.notifyDaysBefore ?? 15));
    return alertDate <= new Date() && new Date(`${reviewDate}T23:59:59`) >= new Date();
  });
  const pmocDueSoon = sourceServiceOrders.flatMap(order => {
    const candidates: { order: ServiceOrder; equipment: string; date: string; daysLeft: number }[] = [];
    const addDueDate = (equipment: string, date?: string) => {
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
      const daysLeft = Math.ceil((Date.parse(date + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
      if (daysLeft >= 0 && daysLeft <= 5) candidates.push({ order, equipment, date, daysLeft });
    };
    if (order.pmoc?.hasPmoc) addDueDate("Plano / contrato PMOC", order.pmoc.reviewDate || serviceOrderReviewDate(order));
    for (const execution of order.pmocExecutions || []) addDueDate(execution.equipment || "Equipamento sem identificação", execution.nextMaintenanceDate);
    return candidates;
  }).filter((item, index, all) => all.findIndex(candidate => candidate.order.id === item.order.id && candidate.equipment === item.equipment && candidate.date === item.date) === index)
    .sort((a, b) => a.daysLeft - b.daysLeft || a.date.localeCompare(b.date));
  const sendWhatsApp = (order: ServiceOrder) => {
    const customer = customers.find(item => item.name === order.client);
    const phone = String(customer?.whatsapp || customer?.phone || "").replace(/\D/g, "");
    if (!phone) return window.alert("O cliente desta OS não possui WhatsApp cadastrado.");
    const internationalPhone = phone.startsWith("55") ? phone : "55" + phone;
    const scheduled = order.date ? " prevista para " + new Date(order.date + "T12:00:00").toLocaleDateString("pt-BR") + (order.time ? " às " + order.time : "") : "";
    const message = "Olá " + order.client + ", aqui é da PolarTech. Estou entrando em contato sobre a OS " + order.id + ", do serviço " + order.service + ", na unidade " + (order.unit || "informada") + scheduled + ". Como podemos ajudar?";
    window.open("https://wa.me/" + internationalPhone + "?text=" + encodeURIComponent(message), "_blank", "noopener,noreferrer");
  };
  const sendPmocWhatsApp = (order: ServiceOrder, equipment: string, date: string) => {
    const customer = customers.find(item => item.name === order.client);
    const phone = String(customer?.whatsapp || customer?.phone || "").replace(/\D/g, "");
    if (!phone) return window.alert("O cliente desta OS não possui WhatsApp cadastrado.");
    const internationalPhone = phone.startsWith("55") ? phone : "55" + phone;
    const due = new Date(date + "T12:00:00").toLocaleDateString("pt-BR");
    const message = "Olá " + order.client + ", aqui é da PolarTech. A manutenção preventiva do equipamento " + equipment + ", na unidade " + (order.unit || "informada") + ", está prevista para " + due + ". Podemos combinar o agendamento?";
    window.open("https://wa.me/" + internationalPhone + "?text=" + encodeURIComponent(message), "_blank", "noopener,noreferrer");
  };
  const emitNfse = async (order: ServiceOrder) => {
    if(order.noCharge===true){window.alert("Esta OS está marcada sem cobrança. Confira a situação no Financeiro antes de emitir.");return;}
    const customer = customers.find(item => item.name === order.client);
    if (!customer?.doc) return window.alert("Cadastre o CPF/CNPJ do cliente antes de emitir a NFS-e.");
    const rawValue = window.prompt("Valor da NFS-e (R$):", String(order.nfseValue || ""));
    if (rawValue === null) return;
    const value = Number(rawValue.replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) return window.alert("Informe um valor válido.");
    try {
      const configResponse=await fetch("/api/fiscal-config",{cache:"no-store"});
      const fiscal=await configResponse.json();
      if(!configResponse.ok)throw new Error(fiscal.error||"Não foi possível carregar a configuração fiscal da empresa.");
      const nfseConfig=fiscal.nfse||{};
      if(!nfseConfig.serviceCode||!nfseConfig.municipalityCode)throw new Error("Configure o código do serviço e o município emissor em Configurações → Fiscal antes de preparar a NFS-e Nacional.");
      onUpdate({ ...order, nfseStatus:"Processando", nfseValue:value });
      const response = await fetch("/api/nfse/issue", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ serviceOrderId:order.id, customer:{ name:order.client, document:customer.doc, unit:order.unit, address:order.address }, service:{ description:nfseConfig.defaultServiceDescription||order.service, value }, nfse:{provider:"SEFIN Nacional",environment:fiscal.company?.environment||"Homologação",taxRegime:fiscal.company?.taxRegime,municipalityCode:nfseConfig.municipalityCode,serviceCode:nfseConfig.serviceCode,nbsCode:nfseConfig.nbsCode,issRate:nfseConfig.issRate,rpsSeries:nfseConfig.rpsSeries,issWithheld:nfseConfig.issWithheld,specialTaxRegime:nfseConfig.specialTaxRegime} }) });
      const result = await response.json().catch(()=>({}));
      if (response.status === 202 || result.status === "Processando") {
        onUpdate({ ...order, nfseStatus:"Processando", nfseValue:value });
        window.alert("A NFS-e foi recebida para processamento, mas ainda não está autorizada. Consulte novamente antes de enviar ao cliente.");
        return;
      }
      if (!response.ok || result.issued !== true || result.status !== "Autorizada") throw new Error(result.error || "A emissão não foi confirmada pela SEFIN Nacional.");
      const provider = result.result?.result || result.result?.data || result.result || {};
      onUpdate({ ...order, nfseStatus:"Autorizada", nfseValue:value, nfseNumber:String(provider.number || provider.numero || provider.nfseNumber || ""), nfseVerificationCode:String(provider.verificationCode || provider.codigoVerificacao || provider.chave || provider.key || ""), nfseIssuedAt:new Date().toISOString() });
      window.alert(`NFS-e autorizada${provider.number || provider.numero ? `: ${provider.number || provider.numero}` : "."}`);
    } catch (error) { onUpdate({ ...order, nfseStatus:"Rejeitada", nfseValue:value }); window.alert(error instanceof Error ? error.message : "Não foi possível autorizar a NFS-e."); }
  };
  const myTodayOrders = visibleOrders.filter(order => order.date === todayIso);
  const openOrders = stageOrders.scheduled.length + stageOrders.active.length;
  const reviewCount = reviewAlerts.length;
  const orderActions = (order: ServiceOrder) => <div className="row-actions quick-order-actions">
    <button type="button" className="os-desktop-action" title="Abrir OS" aria-label={`Abrir ${order.id}`} onClick={() => onSelect(order)}><Eye size={14}/></button>
    <OperationalRowMenu label={`Ações de ${order.id}`}>{onQuickCustomer&&order.customerId&&<button type="button" onClick={()=>onQuickCustomer(order.customerId!)}><UserRound size={14}/> Ficha rápida do cliente</button>}<button type="button" title="Imprimir PDF" aria-label="Imprimir PDF" onClick={() => quickPrintServiceOrder(order, company)}><FileText size={14}/><span>Imprimir PDF</span></button>
    <button type="button" className="whatsapp-action" title="Abrir conversa no WhatsApp" aria-label="Abrir conversa no WhatsApp" onClick={() => sendWhatsApp(order)}><MessageCircle size={14}/><span>WhatsApp</span></button>
    <button type="button" title={order.nfseStatus === "Emitida" ? `NFS-e ${order.nfseNumber || "emitida"}` : "Emitir NFS-e de serviço"} aria-label="NFS-e de serviço" onClick={() => void emitNfse(order)}><ReceiptText size={14}/><span>NFS-e</span></button>
    <button type="button" className="delete-action" aria-label={`Excluir ${order.id}`} onClick={() => onDelete(order)}><Trash2 size={14}/><span>Excluir</span></button></OperationalRowMenu>
  </div>;
  const orderIndicators = <div className="module-summary os-premium-kpis">
    <article data-proar-tone="cyan"><span><ClipboardList size={22}/></span><div><small>ORDENS ABERTAS</small><strong>{openOrders}</strong><em>{sourceServiceOrders.filter(item => matchesServiceOrderFilter(item,"Hoje",today)).length} para hoje</em></div></article>
    <article data-proar-tone="violet"><span><UserCheck size={22}/></span><div><small>TÉCNICOS NAS OS ABERTAS</small><strong>{new Set([...stageOrders.scheduled, ...stageOrders.active].map(item => item.tech).filter(Boolean)).size}</strong></div></article>
    <article data-proar-tone="emerald"><span><CheckCircle2 size={22}/></span><div><small>FINALIZADAS</small><strong>{stageOrders.completed.length}</strong><em>{billedCount} faturadas</em></div></article>
    <article data-proar-tone="amber"><span><Bell size={22}/></span><div><small>REVISÕES PRÓXIMAS</small><strong>{reviewCount}</strong><em>Nas ordens filtradas</em></div></article>
  </div>;
  return <section className={`module-page service-orders os-premium-directory ${technicianMode ? "technician-mode" : ""}`}>
    {technicianMode && <section className="technician-command">
      <div><span className="section-kicker"><Wrench size={12}/> MODO TÉCNICO</span><h2>Atendimentos do dia</h2><p>Abra a OS, execute o checklist, registre materiais/fotos e finalize com assinatura.</p></div>
      <div className="technician-command-grid">{myTodayOrders.map(order=><button key={order.id} onClick={()=>onSelect(order)}><span><b>{order.time || "A definir"}</b><small>{order.id}</small></span><div><strong>{order.client}</strong><small>{order.unit} • {order.service}</small></div><em>{order.status}</em><ChevronRight size={16}/></button>)}{!myTodayOrders.length&&<div className="linked-empty"><CheckCircle2 size={22}/><h4>Nenhum atendimento hoje</h4><p>Use a Agenda para consultar os próximos serviços.</p></div>}</div>
    </section>}
    {!technicianMode&&<header className="os-premium-heading"><div><span className="section-kicker"><ClipboardList size={15}/> GESTÃO OPERACIONAL</span><p>Consulte, filtre e acompanhe os atendimentos da equipe.</p></div><span className="os-premium-total"><ClipboardList size={18}/><strong>{sourceServiceOrders.length.toLocaleString("pt-BR")}</strong> OS na base carregada</span></header>}
    <div className="module-toolbar os-list-toolbar"><label className="list-search"><Search size={15}/><input aria-label="Buscar ordens de serviço" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Buscar OS, cliente, serviço ou unidade..."/>{query&&<button type="button" className="os-search-clear" aria-label="Limpar pesquisa" onClick={()=>setQuery("")}><X size={15}/></button>}</label>{technicianMode&&<label className="status-filter"><Filter size={14}/><select aria-label="Exibir ordens" value={visibility} onChange={event=>setVisibility(event.target.value)}><option>Em aberto</option><option>Programadas</option><option>Em andamento</option><option>Todas</option><option>Concluídas</option><option>Canceladas</option><option>Hoje</option><option>Atrasadas</option></select></label>}{!technicianMode&&<button className="outline-btn os-filter-toggle" type="button" aria-expanded={filtersOpen} aria-controls="os-premium-filters" onClick={()=>setFiltersOpen(value=>!value)}><Filter size={15}/> Filtros{filterCount>0?` (${filterCount})`:""}</button>}{!technicianMode&&<button type="button" className="outline-btn os-list-export" disabled={!visibleOrders.length} title="Exportar as OS desta lista para Excel (CSV)" onClick={()=>downloadCsv(`ordens-de-servico-${todayIso}.csv`,[["OS","Cliente","Serviço","Data","Hora","Técnico","Situação",...(showAmount?["Valor registrado","Conferência do valor"]:[])],...visibleOrders.map(order=>[order.id,order.client,order.service,order.date,order.time||"",order.tech||"",order.status,...(showAmount?[String(orderListValue(order).amount??""),orderListValue(order).label]:[])])])}><Download size={15}/> Exportar</button>}{!headerPrimary&&<button type="button" className="primary-btn os-list-create" aria-label="Nova ordem de serviço" onClick={() => onOpen("Nova ordem de serviço")}><Plus size={16}/><span className="os-create-full">Nova ordem de serviço</span><span className="os-create-short">Nova OS</span></button>}</div>
    {!technicianMode&&filtersOpen&&<div className="os-premium-filters" id="os-premium-filters"><label>Técnico<select value={techFilter} onChange={e=>setTechFilter(e.target.value)}><option value="">Todos</option><option value="__none">Sem técnico</option>{technicianOptions.map(name=><option key={name}>{name}</option>)}</select></label><label>Prioridade<select value={priorityFilter} onChange={e=>setPriorityFilter(e.target.value)}><option value="">Todas</option>{["Baixa","Normal","Alta","Urgente"].map(value=><option key={value}>{value}</option>)}<option value="__none">Não informada</option></select></label><label>Data inicial<input type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/></label><label>Data final<input type="date" value={toDate} min={fromDate||undefined} onChange={e=>setToDate(e.target.value)}/></label><button type="button" className="outline-btn" onClick={resetExtra}><X size={14}/> Limpar filtros</button></div>}
    {!technicianMode&&<nav className="premium-status-tabs" aria-label="Situação das ordens de serviço">{(["Todas","Em aberto","Programadas","Em andamento","Concluídas","Atrasadas","Canceladas","Hoje"] as const).map((item,index)=><button type="button" key={item} data-proar-tone={["neutral","cyan","cyan","violet","emerald","rose","neutral","cyan"][index]} aria-pressed={!activeScope&&visibility===item} onClick={()=>setVisibility(item)}>{item}<span>{sourceServiceOrders.filter(order=>matchesServiceOrderFilter(order,item,todayIso)).length}</span></button>)}</nav>}
    {!technicianMode&&<OperationalFilterChips count={visibleOrders.length} chips={[{label:"Busca",value:query.trim(),clear:()=>setQuery("")},{label:"Técnico",value:techFilter==="__none"?"Sem técnico":techFilter,clear:()=>setTechFilter("")},{label:"Prioridade",value:priorityFilter==="__none"?"Não informada":priorityFilter,clear:()=>setPriorityFilter("")},{label:"De",value:fromDate?formatBrazilDate(fromDate,fromDate):"",clear:()=>setFromDate("")},{label:"Até",value:toDate?formatBrazilDate(toDate,toDate):"",clear:()=>setToDate("")}]} />}
    {activeScope&&<div className="os-dashboard-filter" role="status"><span>Filtro do Início: <strong>{activeScope.filters}</strong>{activeScope.filters!=="Atrasadas"&&` • ${activeScope.since.split("-").reverse().join("/")} a ${activeScope.today.split("-").reverse().join("/")}`}{activeScope.technician!=="Todos"&&` • Técnico: ${activeScope.technician}`}{activeScope.status!=="Todos"&&` • Situação: ${activeScope.status}`}</span><button type="button" className="outline-btn" onClick={()=>setVisibility("Todas")}>Limpar filtros do Início</button></div>}
    {!technicianMode&&onBulkUpdate&&!activeScope&&visibility==="Atrasadas"&&<OverdueOrdersReview key={company.id} orders={sourceServiceOrders.filter(order=>matchesServiceOrderFilter(order,"Atrasadas",todayIso))} canEdit onApply={onBulkUpdate} onOpen={onSelect}/>}
    {!technicianMode&&<details className="os-operations-details"><summary><span><ClipboardList size={15} aria-hidden="true"/> Indicadores e gestão</span><span>{billedCount} faturadas · {Math.max(0,stageOrders.completed.length-billedCount)} aguardam faturamento <ChevronDown size={14} aria-hidden="true"/></span></summary>
    {!technicianMode&&!activeScope&&(()=>{const indicators=serviceIndicators(sourceServiceOrders as never,todayIso.slice(0,7));return <div className="service-indicators" aria-label="Indicadores de atendimento do mês"><span><small>ATENDIDAS NO MÊS</small><b>{indicators.concluded}</b></span><span><small>ABERTURA → ATENDIMENTO</small><b>{indicators.averageLeadDays===null?"—":`${indicators.averageLeadDays.toLocaleString("pt-BR")} dia${indicators.averageLeadDays===1?"":"s"}`}</b></span><span><small>RESOLVIDAS NA 1ª VISITA</small><b>{indicators.firstVisitRate===null?"—":`${indicators.firstVisitRate}%`}</b></span><span><small>REAGENDADAS NO MÊS</small><b>{indicators.rescheduled}</b></span><span title={indicators.cancelReasons.map(([reason,count])=>`${reason}: ${count}`).join("\n")}><small>CANCELADAS NO MÊS</small><b>{indicators.cancelled}</b>{indicators.cancelReasons[0]&&<em>{indicators.cancelReasons[0][0]}</em>}</span></div>;})()}
    {!technicianMode&&!activeScope&&<ServiceQualityPanel orders={sourceServiceOrders as never} today={todayIso}/>}
    {!technicianMode&&!activeScope&&(()=>{const series=monthlyOrderSeries(sourceServiceOrders as never,todayIso,12);const max=Math.max(1,...series.rows.map(row=>row.concluded+row.other));return <details className="order-seasonality"><summary>Sazonalidade: OS por mês nos últimos 12 meses{series.peakMonth?` • pico em ${new Date(`${series.peakMonth}-15T12:00:00Z`).toLocaleDateString("pt-BR",{month:"long",year:"numeric",timeZone:"UTC"})}`:""}</summary><div className="order-seasonality-bars" role="img" aria-label={series.rows.map(row=>`${row.month}: ${row.concluded} concluídas e ${row.other} outras`).join("; ")}>{series.rows.map(row=><div key={row.month} title={`${row.concluded} concluídas • ${row.other} outras`}><span className="bar"><i className="other" style={{height:`${row.other/max*100}%`}}/><i className="done" style={{height:`${row.concluded/max*100}%`}}/></span><b>{row.concluded+row.other}</b><small>{new Date(`${row.month}-15T12:00:00Z`).toLocaleDateString("pt-BR",{month:"short",timeZone:"UTC"}).replace(".","")}</small></div>)}</div><p className="table-description"><span className="legend done"/> concluídas <span className="legend other"/> abertas, agendadas ou em andamento. Use para planejar equipe e estoque antes do pico.</p></details>;})()}
    <div className="service-order-flow" role="group" aria-label="Fluxo das ordens de serviço">
      <button type="button" data-proar-tone="cyan" aria-pressed={visibility === "Programadas"} onClick={() => setVisibility("Programadas")}><span><CalendarDays size={20}/></span><div><strong>Programadas</strong><small>Fila e agenda futura</small></div><b>{stageOrders.scheduled.length}</b></button>
      <button type="button" data-proar-tone="violet" aria-pressed={visibility === "Em andamento"} onClick={() => setVisibility("Em andamento")}><span><Clock3 size={20}/></span><div><strong>Em andamento</strong><small>{activeCheckins} com check-in registrado</small></div><b>{stageOrders.active.length}</b></button>
      <button type="button" data-proar-tone="emerald" aria-pressed={visibility === "Concluídas"} onClick={() => setVisibility("Concluídas")}><span><CheckCircle2 size={20}/></span><div><strong>Concluídas</strong><small>{billedCount} faturadas • {Math.max(0,stageOrders.completed.length-billedCount)} aguardam faturamento</small></div><b>{stageOrders.completed.length}</b></button>
    </div>
    {orderIndicators}</details>}
    {technicianMode&&<details className="os-operations-details"><summary><span>Resumo da operação</span><span>{openOrders} abertas <ChevronDown size={14}/></span></summary>{orderIndicators}</details>}
    {pmocDueSoon.length > 0 && <section className="pmoc-due-soon-panel" aria-live="polite"><header><div><span className="section-kicker"><Bell size={12}/> PREVENTIVAS PRÓXIMAS</span><h3>PMOC com vencimento em até 5 dias</h3><p>Equipamentos e planos com data registrada nas OS.</p></div><strong>{pmocDueSoon.length} alerta(s)</strong></header><div className="pmoc-due-soon-list">{pmocDueSoon.map((item,index)=>{const customer=customers.find(entry=>entry.name===item.order.client);return <article className="pmoc-due-item urgent" key={item.order.id + "-" + item.equipment + "-" + item.date + "-" + index}><span className="pmoc-due-indicator" aria-hidden="true"/><div className="pmoc-due-copy"><small>{item.order.client} • {item.order.unit || "Unidade não informada"} • {item.order.id}</small><b>{item.equipment}</b><span>Vence {item.daysLeft === 0 ? "hoje" : "em " + item.daysLeft + " dia(s)"} • {new Date(item.date + "T12:00:00").toLocaleDateString("pt-BR")}</span></div><div className="pmoc-due-actions"><button type="button" onClick={()=>onSelect(item.order)}>Abrir OS</button>{(customer?.whatsapp || customer?.phone) && <button type="button" className="pmoc-whatsapp-action" onClick={()=>sendPmocWhatsApp(item.order,item.equipment,item.date)}>Preparar WhatsApp</button>}</div></article>})}</div></section>}
    <div className="panel customer-panel os-list-panel" data-proar-standard-list="true">
      <div className="panel-head"><div><span className="section-kicker"><ClipboardList size={14}/> CARTEIRA DE SERVIÇOS</span><h2>Atendimentos cadastrados</h2><p aria-live="polite">{serviceOrders.length} {serviceOrders.length===1?"ordem encontrada":"ordens encontradas"}</p></div><div className="os-premium-table-tools">{!technicianMode&&<label>Ordenar<select aria-label="Ordenar ordens de serviço" value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="original">Padrão</option><option value="dateAsc">Data crescente</option><option value="dateDesc">Data decrescente</option></select></label>}<ContextReports title="Ordens de Serviço" company={company} columns={["OS","Cliente","Situação"]} rows={serviceOrders.map(order=>[order.id,order.client,order.status])}/></div></div>
      {serviceOrders.length ? <>
        <div className="table-wrap os-desktop-list os-responsive-directory"><table data-os-financial={showAmount||undefined}><colgroup><col className="os-col-id"/><col className="os-col-client"/><col className="os-col-service"/><col className="os-col-schedule"/><col className="os-col-technician"/>{showAmount&&<col className="os-col-value"/>}<col className="os-col-status"/><col className="os-col-actions"/></colgroup><thead><tr><th>ORDEM</th><th>CLIENTE / LOCAL</th><th>SERVIÇO / PRIORIDADE</th><th>DATA / HORÁRIO</th><th>TÉCNICO</th>{showAmount&&<th>VALOR REGISTRADO</th>}<th>SITUAÇÃO</th><th>AÇÕES RÁPIDAS</th></tr></thead><tbody>{pageOrders.map(order => { const reviewDate = serviceOrderReviewDate(order); const annual=annualMaintenanceVisit(order); return <tr className="clickable-row" title="Clique duas vezes para abrir a ordem" onDoubleClick={() => onSelect(order)} key={`manage-${order.id}`}><td><button type="button" className="order-id os-open-id" onClick={()=>onSelect(order)} aria-label={`Abrir ordem ${order.id}`}>{order.id}<ChevronRight size={13}/></button></td><td><div className="client-cell"><span className="os-premium-avatar">{order.avatar||order.client.split(/\s+/).filter(Boolean).slice(0,2).map(word=>word[0]).join("")||"—"}</span><div><strong>{order.client}</strong><small>{order.unit||"Local não informado"}</small></div></div></td><td><div className="os-premium-service"><button type="button" className="os-service-toggle" data-os-service-description aria-expanded={expandedService===order.id} title={order.service} onClick={()=>setExpandedService(previous=>previous===order.id?"":order.id)} onDoubleClick={e=>e.stopPropagation()}><span>{order.service||"Não informado"}</span><ChevronDown size={13} aria-hidden="true"/></button>{order.serviceType&&<small>{order.serviceType}</small>}{annual&&<small data-proar-tone="cyan">{annual.label} · Alvo {annual.targetLabel}</small>}<span className="os-priority-pill" data-proar-tone={order.priority==="Urgente"?"rose":order.priority==="Alta"?"amber":order.priority==="Baixa"?"neutral":"cyan"}><Tag size={12}/>{order.priority||"—"}</span></div></td><td><div className="os-premium-date"><strong>{order.date ? new Date(`${order.date}T12:00:00`).toLocaleDateString("pt-BR") : "Sem data"}</strong><small><Clock3 size={12}/>{order.time || "Sem horário"}</small>{reviewDate && <small className="review-date" title="Próxima revisão"><Bell size={12}/><span>Rev. {new Date(`${reviewDate}T12:00:00`).toLocaleDateString("pt-BR")}</span></small>}</div></td><td><div className="tech"><span>{(order.tech || "").split(" ").map(name => name[0]).slice(0,2).join("")}</span>{order.tech || "Sem técnico"}</div></td>{showAmount&&<td><OrderListAmount order={order}/></td>}<td><span className={`status ${order.tone}`} data-proar-tone={orderVisualTone(order.status)}><i aria-hidden="true"/> {order.status}</span></td><td>{orderActions(order)}</td></tr>; })}</tbody></table></div>
        <ServiceOrderMobileList orders={pageOrders} showAmount={showAmount} today={todayIso} onOpen={onSelect} renderActions={orderActions}/>
        {!technicianMode&&<footer className="os-premium-pagination"><span>{(currentPage-1)*pageSize+1}–{Math.min(currentPage*pageSize,serviceOrders.length)} de {serviceOrders.length} ordens</span><label>Por página<select aria-label="Ordens por página" value={pageSize} onChange={e=>setPageSize(Number(e.target.value))}>{[25,50,100].map(value=><option key={value}>{value}</option>)}</select></label><div><button type="button" className="outline-btn" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}><ArrowLeft size={14}/> Anterior</button><span>{currentPage} / {totalPages}</span><button type="button" className="outline-btn" disabled={currentPage>=totalPages} onClick={()=>setPage(currentPage+1)}>Próxima <ChevronRight size={14}/></button></div></footer>}
      </> : <div className="linked-empty"><ClipboardList size={22}/><h4>{sourceServiceOrders.length ? "Nenhuma ordem para estes filtros" : "Nenhuma ordem cadastrada"}</h4><p>{sourceServiceOrders.length ? "Altere a busca ou a situação." : "Crie uma nova ordem para iniciar a operação."}</p>{sourceServiceOrders.length>0&&<button type="button" className="outline-btn" onClick={()=>{setQuery("");setVisibility("Todas");resetExtra();}}><Filter size={14}/> Limpar busca e ver todas</button>}</div>}
    </div>
  </section>;
}

function Agenda({ onQuickCustomer,batchScope, onBatchSave, companyId, serviceOrders, onOpen, onSelect, onScheduleUpdate, onAddress, customers, structures, staff, canContact, canManageField, tvDataStatus, tvLastSync }: {onQuickCustomer?:(id:string)=>void;batchScope?:string;onBatchSave?:(rows:BatchVisit[])=>Promise<boolean>;companyId:string; serviceOrders: ServiceOrder[]; onOpen: (name: string,seed?:OrderScheduleSeed) => void; onSelect: (order: ServiceOrder) => void; onScheduleUpdate?: (order:ServiceOrder)=>Promise<unknown>;customers:Customer[];structures:ModuleRecord[];staff:ModuleRecord[];canContact:boolean;canManageField:boolean;onAddress:(order:ServiceOrder)=>void;tvDataStatus:"synced"|"syncing"|"offline"|"pending";tvLastSync:string }) {
  return <OperationalAgenda onQuickCustomer={onQuickCustomer} batchScope={batchScope} onBatchSave={onBatchSave} canContact={canContact} tvDataStatus={tvDataStatus} tvLastSync={tvLastSync} onAddress={onAddress} companyId={companyId} orders={serviceOrders} customers={customers as unknown as Record<string,unknown>[]} structures={structures} technicians={staff.filter(item=>!/inativ/i.test(item.status||"Ativo")).map(item=>item.name)} technicianProfiles={staff.map(item=>({id:item.id,name:item.name,status:item.status,serviceCompetencies:item.serviceCompetencies,employeeRole:item.employeeRole,category:item.category,accessProfile:item.accessProfile,workdayStart:item.workdayStart,workdayEnd:item.workdayEnd}))} canManageField={canManageField} fieldResources={canManageField?staff.map(item=>({id:item.id,name:item.name,status:item.status,documents:item.employeeDocuments?.map(d=>({name:d.name,kind:d.kind,expiresAt:d.expiresAt,status:d.status})),assets:item.employeeAssets?.map(a=>({name:a.name,kind:a.kind,returnedAt:a.returnedAt,condition:a.condition}))})):[]} onScheduleUpdate={onScheduleUpdate} onCreate={seed=>onOpen("Nova ordem de serviço",seed)} onSelect={onSelect}/>;
}

async function imageFileToDataUrl(file: File) {
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = reject;
    element.src = source;
  });
  const scale = Math.min(1, 960 / image.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.68);
}

function SignaturePad({ label, value, onChange }: { label: string; value?: string; onChange: (value: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (value) {
      const image = new Image();
      image.onload = () => context.drawImage(image, 0, 0, canvas.width, canvas.height);
      image.src = value;
    }
  }, [value]);

  const point = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * (canvas.width / rect.width), y: (event.clientY - rect.top) * (canvas.height / rect.height) };
  };
  const start = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    drawing.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    const context = event.currentTarget.getContext("2d");
    const position = point(event);
    context?.beginPath();
    context?.moveTo(position.x, position.y);
  };
  const move = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const context = event.currentTarget.getContext("2d");
    const position = point(event);
    if (context) {
      context.strokeStyle = "#102b4b";
      context.lineWidth = 3;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.lineTo(position.x, position.y);
      context.stroke();
    }
  };
  const finish = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    drawing.current = false;
    onChange(event.currentTarget.toDataURL("image/png"));
  };

  return <div className={`signature-pad ${value ? "signed" : ""}`}>
    <div><span><PenTool size={15}/></span><div><b>{label}</b><small>{value ? "Assinatura registrada" : "Assine no quadro abaixo"}</small></div><button type="button" onClick={() => onChange("")}>Limpar</button></div>
    <canvas ref={canvasRef} width={720} height={180} onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}/>
  </div>;
}

function OrderDetail({ order, onRegisterEquipment, onDuplicate, focusAddress=false, customerPhone, company, catalog, contracts, close, onUpdate, onSyncEquipmentDiagnostic, onToggleEquipmentLabel, onLinkHistoricalOrder, onAssignEquipmentLabel, canManageLabels, serviceOrders, onDelete, canEdit, customers, employees, structures, equipment, errorCodes, manuals }: { order: ServiceOrder; onRegisterEquipment?: (order: ServiceOrder) => void; onDuplicate?: (order: ServiceOrder) => void; focusAddress?:boolean; customerPhone?: string; company: TenantCompany; catalog: ModuleRecord[]; contracts: PublicContractRecord[]; close: () => void; onUpdate: (order: ServiceOrder) => Promise<unknown>; onSyncEquipmentDiagnostic?: (equipmentId:string, entry:Record<string,unknown>)=>Promise<unknown>; onToggleEquipmentLabel?: (equipmentId:string, enabled:boolean)=>Promise<boolean>; onLinkHistoricalOrder?: (equipmentId:string, orderId:string, linked:boolean)=>Promise<boolean>; onAssignEquipmentLabel?: (equipmentId:string, code:string, customerId:string)=>Promise<boolean>; canManageLabels?: boolean; serviceOrders?: ServiceOrder[]; onDelete?: (order: ServiceOrder) => void; canEdit: boolean; customers: Customer[]; employees: ModuleRecord[]; structures: ModuleRecord[]; equipment: ModuleRecord[]; errorCodes: ModuleRecord[]; manuals: ModuleRecord[] }) {
  const [currentOrder, setCurrentOrder] = useState(order);
  const [orderFocus,setOrderFocus]=useState(false);
  const [mobileSaveSlot,setMobileSaveSlot]=useState<HTMLDivElement|null>(null);
  const linkedCustomer = currentOrder.customerId ? customers.find(customer => customer.id === currentOrder.customerId) : undefined;
  const matchedCustomer = linkedCustomer || customers.find(customer => [customer.name, customer.legalName, customer.tradeName].some(name => normalizeRelation(name) === normalizeRelation(currentOrder.client)));
  const annualVisit=annualMaintenanceVisit(order);
  const displayCustomerName = matchedCustomer?.name || currentOrder.client || "Cliente não informado";
  const isPlaceholderLocation = (value:unknown) => value == null || /^(undefined|null|unidade principal|cliente principal|endereço principal|local não informado|local de atendimento não selecionado|sala\s*\/\s*ambiente não informado|sala ou ambiente)$/i.test(String(value).trim());
  const displayOrderLocation = !isPlaceholderLocation(currentOrder.unit) ? currentOrder.unit : !isPlaceholderLocation(currentOrder.room) ? String(currentOrder.room) : "Local de atendimento não selecionado";
  const [confirmedBase,setConfirmedBase]=useState(order);
  const [detailTab,setDetailTab]=useState("Ordem");
  const detailScrollRef=useRef<HTMLDivElement>(null);
  const previousDetailTab=useRef(detailTab);
  useEffect(()=>{if(previousDetailTab.current!==detailTab&&window.matchMedia("(max-width:700px)").matches&&detailScrollRef.current)detailScrollRef.current.scrollTop=0;previousDetailTab.current=detailTab;},[detailTab]);
  const [dirty, setDirty] = useState(false);
  const changeWorkspace=useCallback((change:React.SetStateAction<WorkspaceOrder>)=>{if(!canEdit)return;setCurrentOrder(current=>(typeof change==="function"?change(current as unknown as WorkspaceOrder):change) as ServiceOrder);setDirty(true);},[canEdit]);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState("");
  const [googleCalendarSyncing, setGoogleCalendarSyncing] = useState(false);
  const [itemsTab, setItemsTab] = useState<"Serviços" | "Produtos">("Serviços");
  const [itemSearch, setItemSearch] = useState("");
  const [contractItemId, setContractItemId] = useState("");
  const [contractQuantity, setContractQuantity] = useState("1");
  const statusDraft=currentOrder.status;
  const setStatusDraft=(value:string)=>{setCurrentOrder(current=>({...current,status:value,tone:orderStatusTone(value)}));setDirty(true);};
  const internalUpdate=currentOrder.communicationDraft?.internalNote??"";
  const customerUpdate=currentOrder.communicationDraft?.customerNote??"";
  const statusPhotos=currentOrder.communicationDraft?.photos??[];
  const setInternalUpdate=(value:string)=>{setCurrentOrder(current=>({...current,communicationDraft:{...current.communicationDraft,internalNote:value}}));setDirty(true);};
  const setCustomerUpdate=(value:string)=>{setCurrentOrder(current=>({...current,communicationDraft:{...current.communicationDraft,customerNote:value}}));setDirty(true);};
  const setStatusPhotos=(change:React.SetStateAction<string[]>)=>{setCurrentOrder(current=>({...current,communicationDraft:{...current.communicationDraft,photos:typeof change==="function"?change(current.communicationDraft?.photos??[]):change}}));setDirty(true);};
  const [assistanceOpen, setAssistanceOpen] = useState(Boolean(order.assistance?.requestedAt && !order.assistance?.arrivalAt));
  const assistance=currentOrder.assistance??{};
  const setAssistance=(change:React.SetStateAction<AssistanceEntry>)=>{setCurrentOrder(current=>({...current,assistance:typeof change==="function"?change(current.assistance??{}):change}));setDirty(true);};
  const assistancePhotos=currentOrder.assistance?.entryPhotos??[];
  const setAssistancePhotos=(change:React.SetStateAction<string[]>)=>{setCurrentOrder(current=>({...current,assistance:{...current.assistance,entryPhotos:typeof change==="function"?change(current.assistance?.entryPhotos??[]):change}}));setDirty(true);};
  const pmoc=currentOrder.pmoc??{applicability:"Verificar aplicabilidade",hasPmoc:false,plan:[]};
  const setPmoc=(change:React.SetStateAction<PmocRecord>)=>{setCurrentOrder(current=>({...current,pmoc:typeof change==="function"?change(current.pmoc??{applicability:"Verificar aplicabilidade",hasPmoc:false,plan:[]}):change}));setDirty(true);};
  const pmocExecution=currentOrder.pmocExecutionDraft??{equipment:"",location:currentOrder.unit,services:[],products:[],pending:[]};
  const setPmocExecution=(change:React.SetStateAction<Partial<PmocExecution>>)=>{setCurrentOrder(current=>({...current,pmocExecutionDraft:typeof change==="function"?change(current.pmocExecutionDraft??{equipment:"",location:current.unit,services:[],products:[],pending:[]}):change}));setDirty(true);};
  const pmocAssetOptions=pmocExecutionEquipmentOptions(currentOrder as unknown as Record<string,unknown>,equipment as unknown as Record<string,unknown>[]);
  const pmocSelectedAsset=pmocAssetOptions.find(asset=>asset.id===pmocExecution.equipmentId);
  const pmocBeforePhotos=currentOrder.pmocBeforePhotosDraft??[];
  const setPmocBeforePhotos=(change:React.SetStateAction<string[]>)=>{setCurrentOrder(current=>({...current,pmocBeforePhotosDraft:typeof change==="function"?change(current.pmocBeforePhotosDraft??[]):change}));setDirty(true);};
  const pmocAfterPhotos=currentOrder.pmocAfterPhotosDraft??[];
  const setPmocAfterPhotos=(change:React.SetStateAction<string[]>)=>{setCurrentOrder(current=>({...current,pmocAfterPhotosDraft:typeof change==="function"?change(current.pmocAfterPhotosDraft??[]):change}));setDirty(true);};
  const mapsSearch = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.address)}`;
  const mapsEmbed = `https://www.google.com/maps?q=${encodeURIComponent(order.address)}&output=embed`;
  const update = (patch: Partial<ServiceOrder>) => {
    setCurrentOrder(current=>({...current,...patch}));
    setDirty(true);
  };
  const requestClose = () => {
    if(saving){setSaveNotice("Aguarde a confirmação do salvamento para fechar a OS.");return;}
    if(dirty&&!navigator.onLine&&canEdit){
      if(!window.confirm("Sem internet. Guardar as alterações neste aparelho e fechar a OS?"))return;
      setSaving(true);
      void makeWorkspaceDraft(company.id,confirmedBase as unknown as Record<string,unknown>,currentOrder as unknown as Record<string,unknown>)
        .then(draft=>{localStorage.setItem(workspaceDraftKey(company.id,currentOrder.id),JSON.stringify(draft));close();})
        .catch(()=>{setSaveNotice("Não foi possível guardar as alterações no aparelho. Mantenha a OS aberta e salve quando a conexão voltar.");setSaving(false);});
      return;
    }
    if (dirty && !window.confirm("Existem alterações não salvas nesta Ordem de Serviço. Clique em OK para sair sem salvar ou Cancelar para continuar editando.")) return;
    try{localStorage.removeItem(workspaceDraftKey(company.id,currentOrder.id));}catch{}
    close();
  };
  useEffect(() => {
    const warnBeforeUnload = (event: BeforeUnloadEvent) => { if (!dirty) return; event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [dirty]);
  const trackingUrl = currentOrder.trackingToken ? `${window.location.origin}/os/${currentOrder.trackingToken}` : "";
  const whatsappPhone = (currentOrder.whatsappPhone || customerPhone || "").replace(/\D/g, "");
  const toneForStatus = (status: string) => /cancel|atras/i.test(status) ? "red" : /conclu|confirm|entregue/i.test(status) ? "green" : /aguardando|reagend/i.test(status) ? "amber" : "blue";
  const trackingToken = () => currentOrder.trackingToken || (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "") : `${Date.now()}${Math.random().toString(36).slice(2)}`);
  const syncGoogleCalendar = async (sourceOrder: ServiceOrder = currentOrder) => {
    if(!canEdit){setSaveNotice("Você não possui permissão para sincronizar esta OS.");return sourceOrder;}
    if(!sourceOrder.date){setSaveNotice("Informe a data da OS antes de sincronizar com o Google Agenda.");return sourceOrder;}
    setGoogleCalendarSyncing(true); setSaveNotice("Sincronizando com Google Agenda...");
    try{
      const response=await fetch("/api/integrations/google-calendar/sync",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({order:sourceOrder})});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error||"Não foi possível sincronizar.");
      const next:ServiceOrder={...sourceOrder,googleCalendarEventId:result.eventId,googleCalendarEventUrl:result.eventUrl,googleCalendarId:result.calendarId,googleCalendarSyncedAt:result.syncedAt,googleCalendarSyncEnabled:true};
      const confirmed=await onUpdate(next) as ServiceOrder;
      setCurrentOrder(confirmed);setConfirmedBase(confirmed);setDirty(false);setSaveNotice("✓ OS sincronizada com o Google Agenda");
      window.setTimeout(()=>setSaveNotice(""),2600);
      return confirmed;
    }catch(error){setSaveNotice(error instanceof Error?error.message:"Não foi possível sincronizar o Google Agenda.");return sourceOrder;}
    finally{setGoogleCalendarSyncing(false);}
  };
  const saveChanges = async (sourceOrder:ServiceOrder=currentOrder) => {
    if (!dirty || saving || !canEdit || /^cancelada$/i.test(confirmedBase.status)) throw new Error("Não há alterações disponíveis para salvar.");
    setSaving(true); setSaveNotice("");
    try {
      const savedOrder=prepareOrderWorkspaceSave(confirmedBase as unknown as Record<string,unknown>,sourceOrder as unknown as Record<string,unknown>,{internalNote:internalUpdate,customerNote:customerUpdate,photos:statusPhotos,token:trackingToken(),phoneAvailable:Boolean(whatsappPhone),now:new Date().toISOString()}) as ServiceOrder;
      const confirmedOrder = await onUpdate(savedOrder) as ServiceOrder;
      if(!confirmedOrder||confirmedOrder.id!==sourceOrder.id)throw new Error("Gravação não confirmada para esta OS.");
      setCurrentOrder(confirmedOrder); setConfirmedBase(confirmedOrder); setDirty(false); setSaveNotice("✓ Salvo com sucesso.");
      if(confirmedOrder.googleCalendarSyncEnabled && confirmedOrder.date) await syncGoogleCalendar(confirmedOrder);
      return confirmedOrder;
    } catch (error) { setSaveNotice("Não foi possível salvar esta Ordem de Serviço. Verifique os dados e tente novamente."); throw error; }
    finally { setSaving(false); }
  };
  const attachStatusPhoto = async (file?: File) => { if (!file) return; const encoded = await imageFileToDataUrl(file); setStatusPhotos(current => [...current, encoded]); setDirty(true); };
  const attachAssistancePhoto = async (file?: File) => { if (!file) return; const encoded = await imageFileToDataUrl(file); setAssistancePhotos(current => [...current, encoded]); };
  const attachPmocPhoto = async (kind: "before" | "after", file?: File) => {
    if (!file) return;
    const encoded = await imageFileToDataUrl(file);
    (kind === "before" ? setPmocBeforePhotos : setPmocAfterPhotos)(current => [...current, encoded]);
  };
  const registerStatusUpdate = () => {
    const statusChanged = statusDraft !== confirmedBase.status;
    if (!statusChanged && !internalUpdate.trim() && !customerUpdate.trim() && !statusPhotos.length) return;
    const token = trackingToken();
    const event: ServiceOrderTimelineEvent = { id: `evt-${Date.now()}`, createdAt: new Date().toISOString(), previousStatus: confirmedBase.status, status: statusDraft, technician: currentOrder.tech, internalNote: internalUpdate.trim() || undefined, customerNote: customerUpdate.trim() || undefined, photos: statusPhotos.length ? statusPhotos : undefined, customerVisible: Boolean(customerUpdate.trim() || statusPhotos.length), whatsappQueued: Boolean(whatsappPhone && currentOrder.whatsappUpdatesEnabled !== false && (customerUpdate.trim() || statusChanged)) };
    update({ trackingToken: token, status: statusDraft, tone: toneForStatus(statusDraft), timeline: [...(currentOrder.timeline ?? []), event] });
    setInternalUpdate(""); setCustomerUpdate(""); setStatusPhotos([]);
  };
  const requestAssistance = () => {
    const token = trackingToken();
    const requestedAt = new Date().toISOString();
    const entry: AssistanceEntry = { ...assistance, requestedAt, pickupLocation: assistance.pickupLocation || currentOrder.address };
    const event: ServiceOrderTimelineEvent = { id:`evt-${Date.now()}`, createdAt:requestedAt, previousStatus:currentOrder.status, status:"Equipamento encaminhado para assistência", technician:currentOrder.tech, internalNote:entry.pickupReason || "Retirada do equipamento solicitada.", customerNote:"Seu equipamento será encaminhado para avaliação em nossa assistência técnica.", customerVisible:true, whatsappQueued:Boolean(whatsappPhone && currentOrder.whatsappUpdatesEnabled !== false) };
    update({ trackingToken:token, status:"Equipamento encaminhado para assistência", tone:"amber", assistance:entry, timeline:[...(currentOrder.timeline ?? []),event] });
    setAssistance(entry); setAssistanceOpen(true);
  };
  const confirmAssistanceEntry = () => {
    const damaged = assistance.condition === "Com avarias" || assistance.condition === "Danificado";
    if (!assistance.equipment?.trim() || !assistance.serialNumber?.trim() || !assistance.reportedDefect?.trim() || !assistance.receivedBy?.trim() || assistancePhotos.length < 1 || (damaged && !assistance.inspectionNotes?.trim())) return;
    const token = trackingToken(); const arrivalAt = new Date().toISOString();
    const entry: AssistanceEntry = { ...assistance, arrivalAt, entryPhotos: assistancePhotos };
    const event: ServiceOrderTimelineEvent = { id:`evt-${Date.now()}`, createdAt:arrivalAt, previousStatus:currentOrder.status, status:"Equipamento recebido na assistência técnica", technician:assistance.receivedBy, internalNote:entry.inspectionNotes || "Recebimento e inspeção visual registrados.", customerNote:"Seu equipamento foi recebido em nossa assistência técnica e seguirá para diagnóstico.", photos:assistancePhotos, customerVisible:true, whatsappQueued:Boolean(whatsappPhone && currentOrder.whatsappUpdatesEnabled !== false) };
    update({ trackingToken:token, status:"Equipamento recebido na assistência técnica", tone:"blue", assistance:entry, timeline:[...(currentOrder.timeline ?? []),event] });
    setAssistance(entry); setAssistanceOpen(false);
  };
  const uploadPhoto = async (field: "photoBefore" | "photoAfter", file?: File) => {
    if (!file) return;
    update({ [field]: await imageFileToDataUrl(file) });
  };
  const reminderDate = (amount: number, unit: "Dias" | "Meses", startAt?: string) => {
    const date = startAt ? new Date(startAt) : new Date();
    if (unit === "Meses") date.setMonth(date.getMonth() + amount);
    else date.setDate(date.getDate() + amount);
    return date.toISOString().slice(0, 10);
  };
  const configureReminder = (patch: Partial<ServiceOrder>) => {
    const amount = Number(patch.reminderAmount ?? currentOrder.reminderAmount ?? 6);
    const unit = (patch.reminderUnit ?? currentOrder.reminderUnit ?? "Meses") as "Dias" | "Meses";
    const enabled = Boolean(patch.reminderEnabled ?? currentOrder.reminderEnabled);
    update({ reminderAmount: amount, reminderUnit: unit, reminderEnabled: enabled, reminderDate: enabled ? reminderDate(amount, unit, currentOrder.checkOutAt) : "", reminderMessage: patch.reminderMessage ?? currentOrder.reminderMessage ?? "Olá! Está na hora de realizar a higienização preventiva do seu ar-condicionado. Vamos agendar?", reminderStatus: enabled ? (currentOrder.checkOutAt ? "Agendado" : "Pendente") : "Pendente", ...patch });
  };
  const savePmoc = () => {
    update({ pmoc });
  };
  const registerPmocExecution = () => {
    if (!pmocExecution.equipment?.trim() || !(pmocExecution.services ?? []).length || (pmocExecution.equipmentId&&!pmocSelectedAsset)) return;
    const createdAt = new Date().toISOString();
    const entry: PmocExecution = {
      id: `pmoc-${Date.now()}`,
      createdAt,
      equipment: pmocExecution.equipment.trim(),
      equipmentId: pmocSelectedAsset ? String(pmocSelectedAsset.id) : undefined,
      location: pmocExecution.location?.trim() || currentOrder.unit,
      capacityBtu: Number(pmocExecution.capacityBtu) || undefined,
      beforeCondition: pmocExecution.beforeCondition?.trim(),
      services: pmocExecution.services ?? [],
      products: pmocExecution.products ?? [],
      pending: pmocExecution.pending ?? [],
      technicalNote: pmocExecution.technicalNote?.trim(),
      beforePhotos: pmocBeforePhotos,
      afterPhotos: pmocAfterPhotos,
      technician: currentOrder.tech,
      responsibleTechnical: pmoc.technicalResponsible,
      signature: pmocExecution.signature,
      nextMaintenanceDate: pmocExecution.nextMaintenanceDate,
    };
    const timelineEvent: ServiceOrderTimelineEvent = { id: `evt-pmoc-${Date.now()}`, createdAt, status: "Execução PMOC registrada", technician: currentOrder.tech, internalNote: entry.technicalNote || "Higienização/manutenção registrada no histórico PMOC.", customerNote: "A execução de higienização/manutenção foi registrada.", photos: [...pmocBeforePhotos, ...pmocAfterPhotos], customerVisible: true, whatsappQueued: Boolean(whatsappPhone && currentOrder.whatsappUpdatesEnabled !== false) };
    update({ pmoc, pmocExecutions: [...(currentOrder.pmocExecutions ?? []), entry], timeline: [...(currentOrder.timeline ?? []), timelineEvent] });
    setPmocExecution({ equipment: "", location: currentOrder.unit, services: [], products: [], pending: [] });
    setPmocBeforePhotos([]); setPmocAfterPhotos([]);
  };
  const addCatalogItem = (item: ModuleRecord) => {
    const kind = item.kind || "Serviço";
    if (currentOrder.catalogItems?.some(existing => existing.id === item.id)) return;
    update({ catalogItems: [...(currentOrder.catalogItems ?? []), { id:item.id, name:item.name, kind }] });
  };
  const removeCatalogItem = (id: string) => update({ catalogItems: (currentOrder.catalogItems ?? []).filter(item => item.id !== id) });
  const availableCatalogItems = catalog.filter(item => (item.kind || "Serviço") === itemsTab.slice(0,-1) && !currentOrder.catalogItems?.some(existing => existing.id === item.id) && `${item.name} ${item.description || ""}`.toLowerCase().includes(itemSearch.toLowerCase()));
  const availableContracts = contracts.filter(contract => contract.client === currentOrder.client && !/encerr|suspens|cancel/i.test(contract.status ?? ""));
  const selectedContract = availableContracts.find(contract => contract.id === currentOrder.certameId);
  const selectedContractItem = selectedContract?.certameItems?.find(item => item.id === contractItemId);
  const addContractItem = () => {
    if (!selectedContractItem) return;
    const quantity = Number(contractQuantity);
    const balance = calculateCertameItemBalance(selectedContractItem, selectedContractItem.movements ?? []);
    const alreadyLinked = (currentOrder.contractItems ?? []).filter(item => item.certameItemId === selectedContractItem.id).reduce((sum, item) => sum + item.quantity, 0);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity + alreadyLinked > balance.availableQuantity) {
      setSaveNotice(`Saldo do Certame insuficiente. Disponível para novas reservas: ${balance.availableQuantity}.`);
      return;
    }
    update({ contractItems: [...(currentOrder.contractItems ?? []), { certameItemId:selectedContractItem.id, description:selectedContractItem.description, quantity, unitValue:selectedContractItem.unitValue }] });
    setContractItemId(""); setContractQuantity("1"); setSaveNotice("");
  };
  useEffect(()=>{
    if(saveNotice!=="✓ Salvo com sucesso.")return;
    const timer=window.setTimeout(()=>setSaveNotice(""),3200);
    return()=>window.clearTimeout(timer);
  },[saveNotice]);
  const formatMoment = (value?: string) => value ? new Date(value).toLocaleString("pt-BR") : "";
  return typeof document==="undefined"?null:createPortal(<div className="modal-layer" role="dialog" aria-modal="true" aria-label={`Ordem ${order.id}`}>
    <button className="modal-backdrop" onClick={requestClose} aria-label="Fechar ordem"/>
      <div className="modal order-detail-modal" data-proar-detail-compact="true" data-proar-order-focus={orderFocus}>
      <div className="modal-head order-detail-head">
        <div className="order-detail-identity">
          <span className="order-detail-icon" aria-hidden="true"><ClipboardList size={20}/></span>
          <div><span className="order-detail-kicker"><span className="order-detail-kicker-prefix">ORDEM DE SERVIÇO · </span><span className="order-detail-number">{order.id}</span></span><h2>{displayCustomerName}</h2>
          {displayOrderLocation!=="Local de atendimento não selecionado"&&<p>{displayOrderLocation}</p>}</div>
        </div>
        <div className="order-detail-actions">
          <button type="button" className="outline-btn proar-order-focus-toggle" aria-pressed={orderFocus} aria-label={orderFocus?"Sair do modo foco":"Ampliar ordem de serviço"} title={orderFocus?"Sair do modo foco":"Ampliar ordem de serviço"} onClick={()=>setOrderFocus(value=>!value)}>{orderFocus?<Minimize2 size={16}/>:<Maximize2 size={16}/>}<span>{orderFocus?"Sair do foco":"Modo foco"}</span></button>
          <button type="button" className="outline-btn order-detail-report" aria-label="Visualizar relatório" onClick={()=>setDetailTab("Relatórios")}><FileText size={16}/> Relatório</button>
          {(canEdit||onDuplicate||currentOrder.googleCalendarEventUrl)&&<details className="order-detail-more" onKeyDown={event=>{if(event.key==="Escape"&&event.currentTarget.open){event.preventDefault();event.stopPropagation();event.currentTarget.open=false;event.currentTarget.querySelector("summary")?.focus();}}}>
            <summary aria-label="Mais ações da ordem" title="Mais ações da ordem"><MoreHorizontal size={19}/></summary>
            <div className="order-detail-menu">
              {canEdit&&<button type="button" className="google-calendar-sync-btn" disabled={dirty||googleCalendarSyncing||!currentOrder.date} onClick={()=>void syncGoogleCalendar()}><CalendarDays size={15}/>{googleCalendarSyncing?"Sincronizando...":currentOrder.googleCalendarEventId?"Atualizar Google Agenda":"Enviar ao Google Agenda"}</button>}
              {currentOrder.googleCalendarEventUrl&&<button type="button" onClick={()=>window.open(currentOrder.googleCalendarEventUrl,"_blank","noopener,noreferrer")}><ArrowRight size={14}/> Abrir evento</button>}
              {onDuplicate&&!annualVisit&&<button type="button" disabled={dirty} title="Abre uma nova OS com o mesmo cliente, endereço, tipo e descrição" onClick={()=>onDuplicate(currentOrder)}><ClipboardList size={15}/> Duplicar OS</button>}
              {canEdit&&onDelete&&<button className="danger" type="button" onClick={()=>onDelete(currentOrder)}><Trash2 size={15}/> Excluir OS</button>}
            </div>
          </details>}
          <button type="button" className="order-detail-close" onClick={requestClose} aria-label="Fechar"><X size={20}/></button>
        </div>
      </div>
      <div className="os-detail-scroll" ref={detailScrollRef}>
      {saveNotice && (!dirty||saveNotice!=="✓ Salvo com sucesso.") && <div role={saveNotice.startsWith("Não")?"alert":"status"} className={`order-save-notice ${saveNotice.startsWith("✓") ? "saved" : saveNotice.startsWith("Não") ? "error" : "saving"}`}>{saveNotice}</div>}
      {annualVisit&&<div className="order-equipment-prompt" role="note"><CalendarDays size={20} aria-hidden="true"/><div><b>{annualVisit.label}</b><small>Data-alvo: {annualVisit.targetLabel} · {order.date&&order.time&&!/rascunho|cancelad/i.test(order.status)?"Data registrada: "+formatBrazilDate(order.date)+" "+order.time:"Sem agendamento confirmado. Defina endereço, técnico, data e horário."} Cobrança pelas mensalidades, sem cobrança avulsa nesta OS.</small></div></div>}
      {Number(currentOrder.rescheduleCount)>0&&<div className="order-equipment-prompt order-reschedule-note" role="note"><CalendarClock size={20} aria-hidden="true"/><div><b>Reagendada {currentOrder.rescheduleCount} vez{Number(currentOrder.rescheduleCount)===1?"":"es"}</b><small>{(currentOrder.rescheduleHistory||[]).slice(-3).map(item=>`${String(item.from).split("-").reverse().join("/")} → ${String(item.to).split("-").reverse().join("/")}${item.reason?` (${item.reason})`:""}`).join(" • ")}</small></div></div>}
      {(()=>{const duplicated=duplicateOrderItems(currentOrder);const noValue=/conclu[ií]d/i.test(currentOrder.status||"")&&!currentOrder.certameId&&currentOrder.noCharge!==true&&!(currentOrder.catalogItems?.length)&&!(currentOrder.contractItems?.length)&&!(Number(currentOrder.total||currentOrder.nfseValue||0)>0);if(!duplicated.length&&!noValue)return null;return <div className="order-equipment-prompt order-billing-guard" role="alert">{noValue?<AlertTriangle size={20} aria-hidden="true"/>:<AlertTriangle size={20} aria-hidden="true"/>}<div>{noValue&&<><b>OS concluída sem serviço nem valor</b><small>Ela não gera cobrança. Lance o serviço na aba de serviços ou, se for garantia/retorno, marque sem cobrança.</small></>}{duplicated.length>0&&<><b>Item repetido</b><small>{duplicated.join(", ")} aparece mais de uma vez nesta OS. Confira antes de cobrar.</small></>}</div>{noValue&&canEdit&&!dirty&&<button type="button" className="outline-btn" onClick={()=>{const reason=window.prompt("Motivo da OS sem cobrança (garantia, retorno, cortesia):","Garantia");if(!reason||reason.trim().length<5)return;void (async()=>{const next={...currentOrder,noCharge:true,noChargeReason:reason.trim()};const confirmed=await onUpdate(next) as ServiceOrder|null;if(confirmed){setCurrentOrder(confirmed);setConfirmedBase(confirmed);}})();}}>Marcar sem cobrança</button>}</div>;})()}
      {onRegisterEquipment&&!dirty&&/conclu[ií]d/i.test(currentOrder.status||"")&&!(currentOrder.equipmentIds?.length)&&!currentOrder.equipmentId&&<div className="order-equipment-prompt" role="note"><Boxes size={20} aria-hidden="true"/><div><b>Equipamento não cadastrado</b><small>Cadastre o aparelho atendido nesta OS (a foto da etiqueta preenche marca, modelo, BTUs e série) para montar o histórico e o PMOC.</small></div><button type="button" className="primary-btn" onClick={()=>onRegisterEquipment(currentOrder)}><Plus size={15}/> Cadastrar este equipamento</button></div>}
      <nav className="os-context-tabs" aria-label="Áreas da ordem">{orderDetailAreas.map(tab=><button type="button" key={tab} data-os-accent={orderSectionTone(tab)} aria-current={detailTab===tab?"page":undefined} onClick={()=>setDetailTab(tab)}>{tab}</button>)}</nav>
      <label className="os-context-compact" data-os-accent={orderSectionTone(detailTab)}><span>Área da OS</span><select aria-label="Área da ordem de serviço" value={detailTab} onChange={event=>setDetailTab(event.target.value)}>{orderDetailAreas.map(tab=><option key={tab} value={tab}>{tab}</option>)}</select></label>
      <ServiceOrderWorkspace mobileSaveSlot={mobileSaveSlot} focusAddress={focusAddress} order={currentOrder} companyId={company.id} baseOrder={confirmedBase} dirty={dirty} onChange={changeWorkspace} hideBody={detailTab!=="Ordem"} onShowEditor={()=>setDetailTab("Ordem")} onViewReport={()=>setDetailTab("Relatórios")} onClose={requestClose} customers={customers as unknown as Record<string, unknown>[]} employees={employees as unknown as Record<string, unknown>[]} structures={structures as unknown as Record<string, unknown>[]} equipment={equipment as unknown as Record<string, unknown>[]} errorCodes={errorCodes as unknown as Record<string, unknown>[]} manuals={manuals as unknown as Record<string, unknown>[]} catalogSource={catalog as unknown as Record<string, unknown>[]} canEdit={canEdit} onSave={async next => await saveChanges(next as ServiceOrder)} onSyncEquipmentDiagnostic={onSyncEquipmentDiagnostic} onToggleEquipmentLabel={onToggleEquipmentLabel} onLinkHistoricalOrder={onLinkHistoricalOrder} onAssignEquipmentLabel={onAssignEquipmentLabel} canManageLabels={canManageLabels} serviceOrders={serviceOrders}/>
      <fieldset disabled={!canEdit || saving} className="order-detail-content os-complementary" data-empty={detailTab==="Contratos"&&!availableContracts.length||undefined} data-area={detailTab}>
        <div hidden={detailTab!=="Retornos"}><ServiceReturnEditor order={currentOrder} orders={serviceOrders??[]} onChange={returnLink=>update({returnLink})}/></div>
        <div className="order-overview" hidden={detailTab!=="none"}>
          <article><CalendarDays size={17}/><div><small>AGENDAMENTO</small><strong>{order.date ? new Date(`${order.date}T12:00:00`).toLocaleDateString("pt-BR") : "Sem data"} • {order.time || "A definir"}</strong></div></article>
          <article><UserCheck size={17}/><div><small>TÉCNICO RESPONSÁVEL</small><strong>{currentOrder.tech || "Não definido"}</strong></div></article>
          <article><Wrench size={17}/><div><small>SERVIÇO</small><strong>{order.service}</strong></div></article>
          <article><Activity size={17}/><div><small>SITUAÇÃO</small><strong>{currentOrder.status}</strong></div></article>
        </div>
        <section className="os-google-calendar-panel" hidden={detailTab!=="Comunicação"}>
          <div><CalendarDays size={18}/><span><b>Google Agenda</b><small>{currentOrder.googleCalendarEventId ? `Sincronizado${currentOrder.googleCalendarSyncedAt ? ` • ${new Date(currentOrder.googleCalendarSyncedAt).toLocaleString("pt-BR")}` : ""}` : "Ainda não sincronizado"}</small></span></div>
          <label className="tracking-toggle"><input type="checkbox" checked={currentOrder.googleCalendarSyncEnabled===true} onChange={event=>update({googleCalendarSyncEnabled:event.target.checked})}/><span><b>Atualizar automaticamente ao salvar</b><small>Reagenda o mesmo evento sem criar duplicidade.</small></span></label>
          <button className="outline-btn" type="button" disabled={dirty||googleCalendarSyncing||!currentOrder.date} onClick={()=>void syncGoogleCalendar()}><RefreshCw size={14}/>{currentOrder.googleCalendarEventId?"Sincronizar alterações":"Criar evento"}</button>
        </section>
        <section className="os-tracking-panel" hidden={detailTab!=="Comunicação"}>
          <div className="execution-head"><div><span>ACOMPANHAMENTO PELO WHATSAPP</span><h3>Atualizações seguras para o cliente</h3></div><small>{trackingUrl ? "Link ativo" : "Ative ao salvar uma atualização"}</small></div>
          <div className="os-tracking-grid">
            <label>Telefone / WhatsApp<input value={currentOrder.whatsappPhone ?? customerPhone ?? ""} onChange={event => update({ whatsappPhone:event.target.value })} placeholder="(00) 00000-0000"/></label>
            <label className="tracking-toggle"><input type="checkbox" checked={currentOrder.whatsappUpdatesEnabled !== false} onChange={event => update({ whatsappUpdatesEnabled:event.target.checked, trackingToken:trackingToken() })}/><span><b>Cliente recebe atualizações</b><small>Status e fotos liberadas</small></span></label>
            <label className="tracking-toggle"><input type="checkbox" checked={currentOrder.whatsappAppointmentReminderEnabled !== false} onChange={event => update({ whatsappAppointmentReminderEnabled:event.target.checked, trackingToken:trackingToken() })}/><span><b>Lembrete de agendamento</b><small>Antes do atendimento</small></span></label>
            <label>Antecedência do lembrete<select value={currentOrder.appointmentReminderHours ?? 24} onChange={event => update({ appointmentReminderHours:Number(event.target.value), trackingToken:trackingToken() })}><option value="2">2 horas antes</option><option value="24">24 horas antes</option><option value="48">48 horas antes</option></select></label>
          </div>
          {trackingUrl && <div className="tracking-link"><MessageCircle size={18}/><div><b>Link exclusivo do cliente</b><small>Mostra somente status, fotos e atualizações liberadas.</small></div><button type="button" onClick={() => navigator.clipboard.writeText(trackingUrl)}>Copiar link</button><button type="button" disabled={!whatsappPhone} onClick={() => window.open(`https://wa.me/${whatsappPhone.startsWith("55") ? whatsappPhone : `55${whatsappPhone}`}?text=${encodeURIComponent(`Acompanhe sua Ordem de Serviço ${currentOrder.id}: ${trackingUrl}`)}`, "_blank", "noopener,noreferrer")}>Enviar WhatsApp</button>{npsSurveyOpen(currentOrder)&&<button type="button" disabled={!whatsappPhone} title="Abre o WhatsApp com o pedido de avaliação; você confere e envia." onClick={() => window.open(`https://wa.me/${whatsappPhone.startsWith("55") ? whatsappPhone : `55${whatsappPhone}`}?text=${encodeURIComponent(npsRequestMessage(currentOrder.id, trackingUrl))}`, "_blank", "noopener,noreferrer")}>Pedir avaliação</button>}</div>}
          <p className="tracking-disclaimer">O envio automático exige uma integração WhatsApp Business configurada no ambiente seguro. Sem essa configuração, a mensagem fica pronta para envio pelo botão WhatsApp.</p>
        </section>
        <section className="os-status-panel" hidden={detailTab!=="Comunicação"}>
          <div className="execution-head"><div><span>ATUALIZAÇÃO OPERACIONAL</span><h3>Registrar status, fotos e comunicação</h3></div><small>Observações internas nunca são enviadas ao cliente.</small></div>
          <div className="status-update-grid"><label>Novo status<select value={statusDraft} onChange={event => {setStatusDraft(event.target.value);setDirty(true);}}>{["Aberta","Agendada","Cliente confirmado","Técnico a caminho","Técnico no local","Em atendimento","Aguardando material","Aguardando aprovação","Aguardando retorno","Serviço concluído","Aguardando assinatura","Concluída","Reagendada","Cancelada"].map(status => <option key={status}>{status}</option>)}</select></label><label>Observação técnica interna<textarea value={internalUpdate} onChange={event => {setInternalUpdate(event.target.value);setDirty(true);}} placeholder="Visível somente para a equipe..."/><button type="button" className="outline-btn" onClick={()=>{const suggestion=improveTechnicalText(internalUpdate);if(suggestion){setInternalUpdate(suggestion);setDirty(true);}}}>✦ Melhorar com IA</button></label><label>Atualização para o cliente<textarea value={customerUpdate} onChange={event => {setCustomerUpdate(event.target.value);setDirty(true);}} placeholder="Texto que será exibido no acompanhamento e preparado para WhatsApp..."/><button type="button" className="outline-btn" onClick={()=>{const suggestion=improveTechnicalText(customerUpdate,"cliente");if(suggestion){setCustomerUpdate(suggestion);setDirty(true);}}}>✦ Melhorar com IA</button></label><label className="os-photo-upload"><Camera size={18}/><b>Adicionar fotos</b><small>{statusPhotos.length ? `${statusPhotos.length} foto(s) anexada(s)` : "Fotos opcionais nesta etapa"}</small><input type="file" accept="image/*" multiple onChange={event => void Promise.all(Array.from(event.target.files ?? []).map(attachStatusPhoto))}/></label></div>
          {statusPhotos.length > 0 && <div className="os-photo-strip">{statusPhotos.map((photo,index)=><figure key={`${photo.slice(-18)}-${index}`}><img src={photo} alt={`Atualização ${index+1}`}/><button type="button" onClick={()=>setStatusPhotos(current=>current.filter((_,photoIndex)=>photoIndex!==index))}><X size={12}/></button></figure>)}</div>}
          <div className="status-update-actions"><button className="outline-btn" type="button" onClick={requestAssistance}><Package size={15}/> Levar equipamento para assistência</button><button className="primary-btn" type="button" onClick={registerStatusUpdate}><CheckCircle2 size={15}/> Aplicar atualização ao rascunho</button></div>
        </section>
        {availableContracts.length > 0 && <section className="os-contract-panel" hidden={detailTab!=="Contratos"}>
          <div className="execution-head"><div><span>CONTROLE CONTRATUAL INTERNO</span><h3>Itens utilizados do Certame</h3></div><small>Não substitui os serviços executados e não aparece no relatório técnico do cliente.</small></div>
          <div className="os-contract-selector">
            <label>Contratação / Certame<select value={currentOrder.certameId ?? ""} onChange={event => update({ certameId:event.target.value || undefined, contractItems:[] })}><option value="">Selecionar Certame</option>{availableContracts.map(contract => <option key={contract.id} value={contract.id}>{contract.name} • {contract.administrativeProcess || contract.id}</option>)}</select></label>
            <label>Item contratual<select value={contractItemId} disabled={!selectedContract} onChange={event => setContractItemId(event.target.value)}><option value="">Selecionar item</option>{(selectedContract?.certameItems ?? []).map(item => { const balance=calculateCertameItemBalance(item,item.movements??[]); return <option key={item.id} value={item.id}>{item.code || "Item"} • {item.description} • saldo {balance.availableQuantity}</option>; })}</select></label>
            <label>Quantidade<input type="number" min="0.001" step="0.001" value={contractQuantity} onChange={event => setContractQuantity(event.target.value)}/></label>
            <button className="outline-btn" type="button" disabled={!selectedContractItem} onClick={addContractItem}><Plus size={14}/> Reservar ao salvar</button>
          </div>
          {(currentOrder.contractItems ?? []).length > 0 && <div className="os-contract-items">{currentOrder.contractItems?.map((item,index)=><article key={`${item.certameItemId}-${index}`}><span><b>{item.description}</b><small>{item.quantity} × {item.unitValue.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</small></span><strong>{(item.quantity*item.unitValue).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong><button type="button" disabled={Boolean(item.executionMovementId)} onClick={()=>update({contractItems:(currentOrder.contractItems??[]).filter((_,itemIndex)=>itemIndex!==index)})}><Trash2 size={14}/></button></article>)}</div>}
        </section>}
        {assistanceOpen && <section className="assistance-panel" hidden={detailTab!=="Execução"}><div className="execution-head"><div><span>ASSISTÊNCIA TÉCNICA</span><h3>Recebimento obrigatório do equipamento</h3></div><small>Fotos e inspeção preservam o histórico da OS.</small></div>
          <div className="assistance-form"><label>Equipamento *<input value={assistance.equipment ?? ""} onChange={event=>setAssistance(value=>({...value,equipment:event.target.value}))}/></label><label>Marca<input value={assistance.brand ?? ""} onChange={event=>setAssistance(value=>({...value,brand:event.target.value}))}/></label><label>Modelo<input value={assistance.model ?? ""} onChange={event=>setAssistance(value=>({...value,model:event.target.value}))}/></label><label>Número de série *<input value={assistance.serialNumber ?? ""} onChange={event=>setAssistance(value=>({...value,serialNumber:event.target.value}))}/></label><label>Defeito informado *<textarea value={assistance.reportedDefect ?? ""} onChange={event=>setAssistance(value=>({...value,reportedDefect:event.target.value}))}/></label><label>Acessórios recebidos<input value={assistance.accessories ?? ""} onChange={event=>setAssistance(value=>({...value,accessories:event.target.value}))} placeholder="Controle, cabo, tampa..."/></label><label>Peças/acessórios ausentes<input value={assistance.missingParts ?? ""} onChange={event=>setAssistance(value=>({...value,missingParts:event.target.value}))} placeholder="Descreva ausências identificadas"/></label><label>Responsável pelo recebimento *<input value={assistance.receivedBy ?? ""} onChange={event=>setAssistance(value=>({...value,receivedBy:event.target.value}))}/></label><label>Estado geral<select value={assistance.condition ?? "Bom"} onChange={event=>setAssistance(value=>({...value,condition:event.target.value as AssistanceEntry["condition"]}))}>{["Excelente","Bom","Regular","Com avarias","Danificado"].map(item=><option key={item}>{item}</option>)}</select></label></div>
          <div className="inspection-checks">{[["riscos","Possui riscos"],["amassados","Possui amassados"],["partesQuebradas","Possui partes quebradas"],["pecasFaltando","Possui peças faltando"],["parafusosAusentes","Parafusos/tampas ausentes"],["oxidacao","Sinais de oxidação"],["manutencaoAnterior","Marcas de manutenção anterior"],["danosAparentes","Danos aparentes"] as const].map(([key,label])=><label key={key}><input type="checkbox" checked={Boolean(assistance.inspection?.[key])} onChange={event=>setAssistance(value=>({...value,inspection:{...(value.inspection ?? {}),[key]:event.target.checked}}))}/>{label}</label>)}</div>
          <label className="assistance-wide">Observações sobre riscos, avarias e condição{(assistance.condition === "Com avarias" || assistance.condition === "Danificado") ? " *" : ""}<textarea value={assistance.inspectionNotes ?? ""} onChange={event=>setAssistance(value=>({...value,inspectionNotes:event.target.value}))} placeholder="Registre detalhes visuais identificados na entrada..."/></label>
          <label className="assistance-photo-upload"><Camera size={20}/><b>Fotos obrigatórias de entrada *</b><small>{assistancePhotos.length ? `${assistancePhotos.length} foto(s) anexada(s)` : "Anexe ao menos uma foto antes de confirmar"}</small><input type="file" accept="image/*" multiple onChange={event => void Promise.all(Array.from(event.target.files ?? []).map(attachAssistancePhoto))}/></label>{assistancePhotos.length>0&&<div className="os-photo-strip">{assistancePhotos.map((photo,index)=><figure key={`${photo.slice(-18)}-${index}`}><img src={photo} alt={`Entrada ${index+1}`}/><button type="button" onClick={()=>setAssistancePhotos(current=>current.filter((_,photoIndex)=>photoIndex!==index))}><X size={12}/></button></figure>)}</div>}
          <div className="status-update-actions"><small>Para confirmar: equipamento, série, defeito, responsável e ao menos uma foto.</small><button className="primary-btn" type="button" onClick={confirmAssistanceEntry} disabled={!assistance.equipment?.trim() || !assistance.serialNumber?.trim() || !assistance.reportedDefect?.trim() || !assistance.receivedBy?.trim() || !assistancePhotos.length || ((assistance.condition === "Com avarias" || assistance.condition === "Danificado") && !assistance.inspectionNotes?.trim())}><CheckCircle2 size={15}/> Confirmar entrada do equipamento</button></div>
        </section>}
        {(currentOrder.timeline?.length ?? 0) > 0 && <section className="os-timeline" hidden={detailTab!=="Comunicação"}><div className="execution-head"><div><span>LINHA DO TEMPO</span><h3>Histórico do atendimento</h3></div><small>Eventos não são sobrescritos.</small></div>{[...(currentOrder.timeline ?? [])].reverse().map(event=><article key={event.id}><i/><div><header><b>{event.status}</b><time>{formatMoment(event.createdAt)}</time></header><small>{event.technician || "Equipe ProAR"}</small>{event.internalNote&&<p><strong>Interno:</strong> {event.internalNote}</p>}{event.customerNote&&<p><strong>Cliente:</strong> {event.customerNote}</p>}{event.photos?.length?<div className="os-event-photos">{event.photos.map((photo,index)=><img key={`${photo.slice(-16)}-${index}`} src={photo} alt={`Foto do evento ${index+1}`}/>)}</div>:null}</div></article>)}</section>}
        <section className="pmoc-panel" hidden={detailTab!=="PMOC"}>
          <div className="execution-head"><div><span>PMOC E HIGIENIZAÇÃO POR AMBIENTE</span><h3>Plano, evidências e execução técnica</h3></div><small>O certificado registra a execução e não substitui o PMOC.</small></div>
          <div className="pmoc-status-note"><ShieldCheck size={17}/><span><b>Execução do serviço:</b> {currentOrder.pmocExecutions?.length ? "com registros" : "sem registro"} <i/> <b>PMOC:</b> {!pmoc.hasPmoc ? "não cadastrado" : pmoc.reviewDate && pmoc.reviewDate < new Date().toISOString().slice(0,10) ? "vencido" : "vigente / em revisão"} <i/> <b>Documentação:</b> {pmoc.technicalResponsible && pmoc.responsibilityDocument ? "com dados cadastrados" : "com pendências"}</span></div>
          <div className="pmoc-grid">
            <label>Aplicabilidade do PMOC<select value={pmoc.applicability ?? "Verificar aplicabilidade"} onChange={event=>setPmoc(value=>({...value,applicability:event.target.value as PmocRecord["applicability"]}))}><option>Obrigatório</option><option>Não obrigatório</option><option>Verificar aplicabilidade</option></select></label>
            <label className="tracking-toggle"><input type="checkbox" checked={Boolean(pmoc.hasPmoc)} onChange={event=>setPmoc(value=>({...value,hasPmoc:event.target.checked}))}/><span><b>Possui PMOC</b><small>Vincula as execuções desta OS ao plano</small></span></label>
            <label>Número / identificação<input value={pmoc.identifier ?? ""} onChange={event=>setPmoc(value=>({...value,identifier:event.target.value}))} placeholder="PMOC-0000"/></label>
            <label>Data de implantação<input type="date" value={pmoc.implementationDate ?? ""} onChange={event=>setPmoc(value=>({...value,implementationDate:event.target.value}))}/></label>
            <label>Validade / revisão<input type="date" value={pmoc.reviewDate ?? ""} onChange={event=>setPmoc(value=>({...value,reviewDate:event.target.value}))}/></label>
            <label>Responsável técnico<input value={pmoc.technicalResponsible ?? ""} onChange={event=>setPmoc(value=>({...value,technicalResponsible:event.target.value}))} placeholder="Selecionar profissional habilitado"/></label>
            <label>Conselho profissional<input value={pmoc.professionalCouncil ?? ""} onChange={event=>setPmoc(value=>({...value,professionalCouncil:event.target.value}))} placeholder="Conselho / UF"/></label>
            <label>Registro profissional<input value={pmoc.professionalRegistration ?? ""} onChange={event=>setPmoc(value=>({...value,professionalRegistration:event.target.value}))}/></label>
            <label>ART / TRT / documento aplicável<input value={pmoc.responsibilityDocument ?? ""} onChange={event=>setPmoc(value=>({...value,responsibilityDocument:event.target.value}))}/></label>
          </div>
          <div className="pmoc-plan"><div><b>Plano de manutenção configurável</b><small>Defina a periodicidade conforme o PMOC vigente; o sistema não fixa frequências legais.</small></div>{(pmoc.plan ?? []).map((item,index)=><div className="pmoc-plan-row" key={`${item.activity}-${index}`}><input value={item.activity} onChange={event=>setPmoc(value=>({...value,plan:(value.plan??[]).map((record,itemIndex)=>itemIndex===index?{...record,activity:event.target.value}:record)}))} placeholder="Atividade (ex.: Filtros)"/><div className="pmoc-periodicity-control"><select aria-label="Periodicidade da atividade PMOC" value={/(\d{1,4})\s*(?:dia|dias|d)\b/i.test(item.periodicity)?"Personalizada":item.periodicity} onChange={event=>setPmoc(value=>({...value,plan:(value.plan??[]).map((record,itemIndex)=>itemIndex===index?{...record,periodicity:event.target.value}:record)}))}><option value="">Selecione periodicidade</option><option value="Semanal">Semanal (7 dias)</option><option value="Quinzenal">Quinzenal (15 dias)</option><option value="Mensal">Mensal</option><option value="Bimestral">Bimestral</option><option value="Trimestral">Trimestral</option><option value="Semestral">Semestral</option><option value="Anual">Anual</option><option value="Personalizada">Personalizada em dias</option>{item.periodicity&&!["Semanal","Quinzenal","Mensal","Bimestral","Trimestral","Semestral","Anual","Personalizada"].includes(item.periodicity)&&!(/^\s*\d{1,4}\s*(?:dia|dias|d)\s*$/i.test(item.periodicity))&&<option value={item.periodicity}>Valor atual: {item.periodicity}</option>}</select>{(item.periodicity==="Personalizada"||/(\d{1,4})\s*(?:dia|dias|d)\b/i.test(item.periodicity))&&<input aria-label="Intervalo personalizado em dias" type="number" min="1" max="3660" value={String(item.periodicity||"").match(/(\d{1,4})\s*(?:dia|dias|d)\b/i)?.[1]??""} onChange={event=>setPmoc(value=>({...value,plan:(value.plan??[]).map((record,itemIndex)=>itemIndex===index?{...record,periodicity:event.target.value?event.target.value+" dias":"Personalizada"}:record)}))} placeholder="Dias" />}</div><button type="button" className="delete-action" title="Remover atividade" onClick={()=>setPmoc(value=>({...value,plan:(value.plan??[]).filter((_,itemIndex)=>itemIndex!==index)}))}><Trash2 size={14}/></button></div>)}<div className="pmoc-actions"><button type="button" className="outline-btn" onClick={()=>setPmoc(value=>({...value,plan:[...(value.plan??[]),{activity:"",periodicity:""}]}))}><Plus size={14}/> Adicionar atividade</button><button type="button" className="outline-btn" onClick={savePmoc}><CheckCircle2 size={14}/> Aplicar dados do PMOC à OS</button></div></div>
          <div className="pmoc-execution"><div><span>EXECUÇÃO DE HIGIENIZAÇÃO</span><h4>Registro por setor, sala e equipamento</h4><p>O histórico é acumulativo: uma nova execução não substitui a anterior.</p></div><div className="pmoc-grid"><label>Equipamento cadastrado<select value={pmocExecution.equipmentId??""} onChange={event=>{const asset=pmocAssetOptions.find(item=>item.id===event.target.value);setPmocExecution(value=>({...value,equipmentId:asset?String(asset.id):undefined,equipment:asset?String(asset.name||asset.id):""}));}}><option value="">Identificar manualmente (sem vínculo individual)</option>{pmocExecution.equipmentId&&!pmocSelectedAsset&&<option value={pmocExecution.equipmentId}>Vínculo inválido — revise</option>}{pmocAssetOptions.map(asset=><option key={String(asset.id)} value={String(asset.id)}>{String(asset.name||asset.id)} • {String(asset.permanentLabelCode||asset.id)}</option>)}</select></label><label>Equipamento *<input value={pmocExecution.equipment ?? ""} readOnly={Boolean(pmocSelectedAsset)} onChange={event=>setPmocExecution(value=>({...value,equipment:event.target.value,equipmentId:undefined}))} placeholder="Código ou identificação"/></label><label>Setor / sala / ambiente<input value={pmocExecution.location ?? ""} onChange={event=>setPmocExecution(value=>({...value,location:event.target.value}))} placeholder="Unidade • setor • sala"/></label><label>Capacidade instalada (BTU/h)<input type="number" min="0" value={pmocExecution.capacityBtu ?? ""} onChange={event=>setPmocExecution(value=>({...value,capacityBtu:Number(event.target.value)||undefined}))}/></label><label>Estado antes da execução<textarea value={pmocExecution.beforeCondition ?? ""} onChange={event=>setPmocExecution(value=>({...value,beforeCondition:event.target.value}))} placeholder="Filtro, serpentina, turbina, bandeja, dreno e funcionamento..."/></label></div>
            <div className="pmoc-checklist"><b>Serviços executados *</b>{["Desmontagem","Limpeza dos filtros","Higienização da serpentina","Higienização da turbina/ventilador","Limpeza da bandeja","Limpeza/desobstrução do dreno","Limpeza da carenagem","Aplicação de sanitizante","Lubrificação","Montagem","Teste de funcionamento","Não aplicável"].map(service=><label key={service}><input type="checkbox" checked={Boolean(pmocExecution.services?.includes(service))} onChange={event=>setPmocExecution(value=>({...value,services:event.target.checked?[...(value.services??[]),service]:(value.services??[]).filter(item=>item!==service)}))}/>{service}</label>)}</div>
            <div className="pmoc-photo-pair"><label className="assistance-photo-upload"><Camera size={18}/><b>Fotos antes</b><small>{pmocBeforePhotos.length ? `${pmocBeforePhotos.length} anexo(s)` : "Conforme configuração do plano"}</small><input type="file" accept="image/*" multiple onChange={event=>void Promise.all(Array.from(event.target.files??[]).map(file=>attachPmocPhoto("before",file)))}/></label><label className="assistance-photo-upload"><Camera size={18}/><b>Fotos depois</b><small>{pmocAfterPhotos.length ? `${pmocAfterPhotos.length} anexo(s)` : "Foto geral, filtro, serpentina ou resultado"}</small><input type="file" accept="image/*" multiple onChange={event=>void Promise.all(Array.from(event.target.files??[]).map(file=>attachPmocPhoto("after",file)))}/></label></div>
            <div className="pmoc-grid"><label>Produto utilizado<input value={pmocExecution.products?.[0]?.product ?? ""} onChange={event=>setPmocExecution(value=>({...value,products:[{...(value.products?.[0]??{}),product:event.target.value}]}))} placeholder="Produto químico / material"/></label><label>Fabricante / finalidade<input value={`${pmocExecution.products?.[0]?.manufacturer ?? ""}${pmocExecution.products?.[0]?.purpose ? ` • ${pmocExecution.products?.[0]?.purpose}` : ""}`} onChange={event=>setPmocExecution(value=>({...value,products:[{...(value.products?.[0]??{}),product:value.products?.[0]?.product ?? "",manufacturer:event.target.value}]}))} placeholder="Informação documentada"/></label><label>Pendência técnica<select value={pmocExecution.pending?.[0]?.type ?? ""} onChange={event=>setPmocExecution(value=>({...value,pending:event.target.value?[{...(value.pending?.[0]??{}),type:event.target.value,description:value.pending?.[0]?.description ?? "",urgency:value.pending?.[0]?.urgency??"Normal"}]:[]}))}><option value="">Nenhuma</option>{["Filtro danificado","Vazamento","Dreno","Ruído","Oxidação","Serpentina","Motor","Turbina","Sistema elétrico","Controle","Placa","Baixo rendimento","Outro"].map(item=><option key={item}>{item}</option>)}</select></label><label>Observação / recomendação<textarea value={pmocExecution.technicalNote ?? ""} onChange={event=>setPmocExecution(value=>({...value,technicalNote:event.target.value}))} placeholder="Pendências, recomendação e detalhes técnicos..."/></label><label>Próxima manutenção<input type="date" value={pmocExecution.nextMaintenanceDate ?? ""} onChange={event=>setPmocExecution(value=>({...value,nextMaintenanceDate:event.target.value}))}/></label></div>
            <div className="pmoc-actions"><button className="primary-btn" type="button" disabled={!canEdit || !pmocExecution.equipment?.trim() || !(pmocExecution.services??[]).length || Boolean(pmocExecution.equipmentId&&!pmocSelectedAsset)} onClick={registerPmocExecution}><CheckCircle2 size={15}/> Registrar execução no PMOC</button><button className="outline-btn" type="button" onClick={()=>window.print()}><FileText size={15}/> Imprimir certificado</button><button className="outline-btn" type="button" disabled={!confirmedBase.pmocExecutions?.length} onClick={async()=>{try{const {buildCompanySummaryPdf}=await import("@/lib/company-report-pdf");buildCompanySummaryPdf({company,title:`Execuções de PMOC • ${confirmedBase.id}`,context:[{label:"Cliente",value:confirmedBase.client},{label:"Unidade",value:confirmedBase.unit||"Não informada"}],columns:["Data","Equipamento / local","Serviços realizados","Próxima manutenção"],rows:[...(confirmedBase.pmocExecutions??[])].reverse().map(item=>[formatMoment(item.createdAt),[item.equipment,item.location].filter(Boolean).join(" • "),item.services.join(", "),item.nextMaintenanceDate?formatBrazilDate(item.nextMaintenanceDate):"Não definida"]),rowTitle:"Execuções registradas"}).save("relatorio-execucao-pmoc.pdf");}catch{window.alert("Não foi possível gerar o relatório da execução. Tente novamente.");}}}><FileText size={15}/> Relatório das execuções em PDF</button></div>
          </div>
          {(currentOrder.pmocExecutions?.length ?? 0) > 0 && <div className="pmoc-history"><b>Execuções anteriores preservadas</b>{[...(currentOrder.pmocExecutions??[])].reverse().map(item=><article key={item.id}><span><strong>{item.equipment}</strong><small>{item.location || currentOrder.unit} • {formatMoment(item.createdAt)}</small></span><em>{item.services.length} serviço(s)</em><span>{item.nextMaintenanceDate ? `Próxima: ${new Date(`${item.nextMaintenanceDate}T12:00:00`).toLocaleDateString("pt-BR")}` : "Próxima manutenção não definida"}</span></article>)}</div>}
        </section>
        <section className="preventive-engine" hidden={detailTab!=="PMOC"}>
          <div className="execution-head"><div><span>MANUTENÇÃO PREVENTIVA</span><h3>Garantia, revisão e alerta automático</h3></div><small>{serviceOrderReviewDate(currentOrder) ? `Próxima revisão: ${new Date(`${serviceOrderReviewDate(currentOrder)}T12:00:00`).toLocaleDateString("pt-BR")}` : "Configure a recorrência"}</small></div>
          <div className="preventive-fields"><label>Última manutenção<input type="date" value={currentOrder.lastMaintenanceDate ?? currentOrder.date ?? ""} onChange={event => update({ lastMaintenanceDate: event.target.value })}/></label><label>Garantia / revisão<select value={currentOrder.reviewPeriodMonths ?? 6} onChange={event => update({ reviewPeriodMonths: Number(event.target.value) as 3 | 6 | 12 })}><option value="3">3 meses</option><option value="6">6 meses</option><option value="12">12 meses</option></select></label><label>Notificar antes<input type="number" min="1" max="90" value={currentOrder.notifyDaysBefore ?? 15} onChange={event => update({ notifyDaysBefore: Math.max(1, Number(event.target.value) || 15) })}/><small>dias antes</small></label></div>
        </section>
        <section className="order-items-panel" hidden={detailTab!=="none"}>
          <div className="order-item-tabs"><button className={itemsTab === "Serviços" ? "active" : ""} onClick={() => setItemsTab("Serviços")}><Wrench size={15}/> Serviços</button><button className={itemsTab === "Produtos" ? "active" : ""} onClick={() => setItemsTab("Produtos")}><Package size={15}/> Produtos e lembrete</button></div>
          <div className="execution-head"><div><span>{itemsTab === "Serviços" ? "SERVIÇOS DA ORDEM" : "PRODUTOS UTILIZADOS"}</span><h3>{itemsTab === "Serviços" ? "Serviços executados" : "Produtos, materiais e pós-serviço"}</h3></div><small>{currentOrder.catalogItems?.filter(item => item.kind === itemsTab.slice(0, -1)).length ?? 0} item(ns)</small></div>
          {currentOrder.catalogItems?.some(item => item.kind === itemsTab.slice(0, -1)) ? <div className="order-item-list">{currentOrder.catalogItems.filter(item => item.kind === itemsTab.slice(0, -1)).map(item => <article key={item.id}><span>{item.kind === "Produto" ? <Package size={16}/> : <Wrench size={16}/>}</span><div><b>{item.name}</b><small>{item.kind} • incluído na OS</small></div><button type="button" className="delete-action" title="Remover item" onClick={() => removeCatalogItem(item.id)}><Trash2 size={14}/></button></article>)}</div> : <div className="catalog-empty">{itemsTab === "Produtos" ? <Package size={19}/> : <Wrench size={19}/>}<span>Nenhum {itemsTab.toLowerCase()} foi vinculado a esta ordem.</span></div>}
          <div className="order-add-items"><label><Search size={14}/><input value={itemSearch} onChange={event => setItemSearch(event.target.value)} placeholder={`Buscar ${itemsTab.toLowerCase()} para adicionar após o lançamento...`}/></label>{itemSearch && <div className="order-add-results">{availableCatalogItems.slice(0,8).map(item => <button type="button" key={item.id} onClick={() => {addCatalogItem(item);setItemSearch("");}}><Plus size={13}/><span><b>{item.name}</b><small>{item.category || item.kind || "Cadastro"}</small></span></button>)}{!availableCatalogItems.length && <small>Nenhum item disponível.</small>}</div>}</div>
          {itemsTab === "Produtos" && <div className={`service-reminder ${currentOrder.reminderEnabled ? "enabled" : ""}`}>
            <div className="reminder-heading"><span><Bell size={18}/></span><div><small>RELACIONAMENTO PÓS-SERVIÇO</small><h4>Lembrete automático para o cliente</h4><p>Após o check-out, o ProAR agenda uma mensagem de manutenção ou higienização.</p></div><label className="reminder-switch"><input type="checkbox" checked={Boolean(currentOrder.reminderEnabled)} onChange={event => configureReminder({ reminderEnabled: event.target.checked })}/><i/></label></div>
            {currentOrder.reminderEnabled && <div className="reminder-fields"><label>Enviar após<input type="number" min="1" max="60" value={currentOrder.reminderAmount ?? 6} onChange={event => configureReminder({ reminderAmount: Math.max(1, Number(event.target.value) || 1) })}/></label><label>Período<select value={currentOrder.reminderUnit ?? "Meses"} onChange={event => configureReminder({ reminderUnit: event.target.value as "Dias" | "Meses" })}><option>Dias</option><option>Meses</option></select></label><label>Data prevista<input type="date" value={currentOrder.reminderDate ?? reminderDate(6, "Meses", currentOrder.checkOutAt)} onChange={event => update({ reminderDate: event.target.value })}/></label><label className="wide">Mensagem<textarea value={currentOrder.reminderMessage ?? "Olá! Está na hora de realizar a higienização preventiva do seu ar-condicionado. Vamos agendar?"} onChange={event => configureReminder({ reminderMessage: event.target.value })}/></label><label className="wide"><input type="checkbox" checked={currentOrder.whatsappConsent === true} onChange={event => update({ whatsappConsent: event.target.checked })}/> O cliente autorizou receber este lembrete por WhatsApp</label><label className="wide"><input type="checkbox" checked={currentOrder.whatsappOptOut === true} onChange={event => update({ whatsappOptOut: event.target.checked })}/> O cliente solicitou não receber mensagens</label><p className="wide">O envio automático exige autorização registrada e fica bloqueado quando o cliente solicita a interrupção.</p><div className="reminder-summary"><MessageCircle size={15}/><span><b>{customerPhone || "Cliente sem WhatsApp cadastrado"}</b><small>{currentOrder.checkOutAt ? `Agendado para ${new Date(`${currentOrder.reminderDate}T12:00:00`).toLocaleDateString("pt-BR")}` : "Será agendado automaticamente quando o técnico fizer o check-out."}</small></span></div></div>}
          </div>}
        </section>
        <section className="order-map compact-address" hidden={detailTab!=="Execução"}>
          <div className="order-map-head"><div><span><MapPin size={16}/></span><div><small>ENDEREÇO DO ATENDIMENTO</small><strong>{order.address || "Endereço incompleto"}</strong><em>{order.address ? "Endereço da unidade/cliente" : "⚠ Endereço incompleto"}</em></div></div><div className="address-actions">{order.address && <a href={mapsSearch} target="_blank" rel="noreferrer"><MapPin size={13}/> Abrir no Google Maps</a>}<button type="button" disabled={!order.address} onClick={() => order.address && void navigator.clipboard?.writeText(order.address)}>Copiar endereço</button></div></div>
        </section>
        <section className="field-execution" hidden={detailTab!=="Execução"}>
          <div className="execution-head"><div><span>EXECUÇÃO EM CAMPO</span><h3>Registro do atendimento</h3></div><small>Salve a OS para confirmar os registros de campo</small></div>
          <div className="check-actions">
            <button type="button" className={currentOrder.checkInAt ? "done" : ""} onClick={() => !currentOrder.checkInAt && update({ checkInAt: new Date().toISOString(), status: "Em andamento", tone: "blue" })}><LogIn size={18}/><span><b>{currentOrder.checkInAt ? "Check-in realizado" : "Fazer check-in"}</b><small>{currentOrder.checkInAt ? formatMoment(currentOrder.checkInAt) : "Registrar chegada ao cliente"}</small></span></button>
            <button type="button" disabled={!currentOrder.checkInAt} className={currentOrder.checkOutAt ? "done" : ""} onClick={() => { if (currentOrder.checkOutAt) return; const checkOutAt = new Date().toISOString(); update({ checkOutAt, status: "Concluída", tone: "green", reminderDate: currentOrder.reminderEnabled ? reminderDate(currentOrder.reminderAmount ?? 6, currentOrder.reminderUnit ?? "Meses", checkOutAt) : currentOrder.reminderDate, reminderStatus: currentOrder.reminderEnabled ? "Agendado" : currentOrder.reminderStatus }); }}><LogOut size={18}/><span><b>{currentOrder.checkOutAt ? "Check-out realizado" : "Fazer check-out"}</b><small>{currentOrder.checkOutAt ? formatMoment(currentOrder.checkOutAt) : "Registrar saída do cliente"}</small></span></button>
          </div>
          <div className="evidence-grid">
            <label className={`upload-box photo-evidence ${currentOrder.photoBefore ? "has-photo" : ""}`}>{currentOrder.photoBefore ? <img src={currentOrder.photoBefore} alt="Antes do serviço"/> : <Camera size={23}/>}<b>Foto antes do serviço</b><small>{currentOrder.photoBefore ? "Toque para substituir" : "Abrir câmera ou galeria"}</small><input type="file" accept="image/*" capture="environment" onChange={event => uploadPhoto("photoBefore", event.target.files?.[0])}/></label>
            <label className={`upload-box photo-evidence ${currentOrder.photoAfter ? "has-photo" : ""}`}>{currentOrder.photoAfter ? <img src={currentOrder.photoAfter} alt="Depois do serviço"/> : <Camera size={23}/>}<b>Foto depois do serviço</b><small>{currentOrder.photoAfter ? "Toque para substituir" : "Abrir câmera ou galeria"}</small><input type="file" accept="image/*" capture="environment" onChange={event => uploadPhoto("photoAfter", event.target.files?.[0])}/></label>
          </div>
          <div className="signature-grid">
            <SignaturePad label="Assinatura do cliente" value={currentOrder.clientSignature} onChange={clientSignature => update({ clientSignature })}/>
            <SignaturePad label="Assinatura do técnico responsável" value={currentOrder.technicianSignature} onChange={technicianSignature => update({ technicianSignature })}/>
          </div>
        </section>
        {detailTab==="Contratos"&&!availableContracts.length&&<div className="os-area-empty"><FileText aria-hidden="true" size={20}/><div><strong>Nenhum contrato disponível</strong><p>Este cliente não tem um contrato disponível para vincular à OS.</p></div></div>}
      </fieldset>
      {detailTab==="Relatórios"&&<ServiceOrderReportPreview key={confirmedBase.id} orderId={confirmedBase.id} company={company} dirty={dirty}/>}

      <article className="print-service-order">
        <header className="print-order-header"><img src={company.logo || "/proar-logo.png"} alt={company.tradeName}/><div><span>ORDEM DE SERVIÇO</span><h1>{currentOrder.id}</h1><p><b>{company.tradeName}</b> • {company.legalName}</p><p>{company.cnpj ? `CNPJ/CPF: ${company.cnpj}` : "CNPJ/CPF não informado"} • {company.phone || "Telefone não informado"}</p><p>{[company.email, company.address, company.city && company.state ? `${company.city}/${company.state}` : company.city || company.state].filter(Boolean).join(" • ")}</p></div></header>
        <section className="print-order-status"><div><small>SITUAÇÃO</small><strong>{currentOrder.status}</strong></div><div><small>DATA AGENDADA</small><strong>{currentOrder.date ? new Date(`${currentOrder.date}T12:00:00`).toLocaleDateString("pt-BR") : "Não informada"}</strong></div><div><small>HORÁRIO</small><strong>{currentOrder.time || "Não informado"}</strong></div></section>
        <section className="print-block"><h2>Cliente e local do atendimento</h2><div className="print-info-grid"><div><small>CLIENTE</small><strong>{displayCustomerName}</strong></div><div><small>UNIDADE / SETOR</small><strong>{displayOrderLocation}</strong></div><div className="wide"><small>ENDEREÇO</small><strong>{currentOrder.address || "Não informado"}</strong></div><div><small>TÉCNICO RESPONSÁVEL</small><strong>{currentOrder.tech || "Não informado"}</strong></div><div><small>CHECK-IN</small><strong>{currentOrder.checkInAt ? formatMoment(currentOrder.checkInAt) : "Não realizado"}</strong></div><div><small>CHECK-OUT</small><strong>{currentOrder.checkOutAt ? formatMoment(currentOrder.checkOutAt) : "Não realizado"}</strong></div></div></section>
        <section className="print-block"><h2>Serviços prestados</h2>{currentOrder.catalogItems?.length ? <div className="print-service-list">{currentOrder.catalogItems.map((item, index) => <div key={item.id}><b>{String(index + 1).padStart(2, "0")}</b><span><strong>{item.name}</strong><small>{item.kind}</small></span></div>)}</div> : <p className="print-description">{currentOrder.service || "Atendimento técnico"}</p>}</section>
        <section className="print-block print-evidence"><h2>Registro fotográfico</h2><div><figure>{currentOrder.photoBefore ? <img src={currentOrder.photoBefore} alt="Antes do serviço"/> : <div>Foto não adicionada</div>}<figcaption>ANTES DO SERVIÇO</figcaption></figure><figure>{currentOrder.photoAfter ? <img src={currentOrder.photoAfter} alt="Depois do serviço"/> : <div>Foto não adicionada</div>}<figcaption>DEPOIS DO SERVIÇO</figcaption></figure></div></section>
        <section className="print-block print-signatures"><h2>Confirmação do atendimento</h2><div><figure>{readOrderSignatures(currentOrder as unknown as Record<string,unknown>).client.image ? <img src={readOrderSignatures(currentOrder as unknown as Record<string,unknown>).client.image} alt="Assinatura do cliente"/> : <div/>}<figcaption><strong>Assinatura do cliente</strong><span>{displayCustomerName}</span></figcaption></figure><figure>{readOrderSignatures(currentOrder as unknown as Record<string,unknown>).technician.image ? <img src={readOrderSignatures(currentOrder as unknown as Record<string,unknown>).technician.image} alt="Assinatura do técnico"/> : <div/>}<figcaption><strong>Assinatura do técnico responsável</strong><span>{currentOrder.tech}</span></figcaption></figure></div></section>
        <footer className="print-order-footer"><span>{company.legalName} • {company.cnpj || "CNPJ não informado"}</span><span>Documento gerado pelo ProAR em {new Date().toLocaleString("pt-BR")}</span></footer>
      </article>
      </div>
      <div className="os-mobile-save-slot" ref={setMobileSaveSlot}/>
    </div>
  </div>,document.body);
}

function CommercialRecordsManager({ title, records, onConvert, onDelete, onEdit, onReceivables }: { title: "Orçamentos" | "Vendas"; records: ModuleRecord[]; onConvert?: (record: ModuleRecord, target: "Pedido" | "Ordem de serviço") => void; onDelete?: (record: ModuleRecord) => void; onEdit?: (record: ModuleRecord) => void; onReceivables?: (record: ModuleRecord) => void }) {
  const [query,setQuery]=useState(""); const [status,setStatus]=useState("Todos");
  const statuses=["Todos",...Array.from(new Set(records.map(item=>item.status||"Sem situação")))];
  const visible=records.filter(item=>(status==="Todos"||(item.status||"Sem situação")===status)&&`${item.id} ${item.client} ${item.name} ${item.unit||""}`.toLowerCase().includes(query.toLowerCase()));
  const total=visible.reduce((sum,item)=>sum+(item.value||0),0); const approved=records.filter(item=>/aprov|confirm|convert|fatur|conclu/i.test(item.status||"")).length;
  return <section className="commercial-manager panel"><header><div><span className="section-kicker"><FileChartColumn size={12}/> GERENCIADOR DE {title.toUpperCase()}</span><h3>Controle comercial</h3><p>{onEdit ? "Dê dois cliques no pedido para editar os dados e itens." : "Consulte, filtre e acompanhe todos os registros sem precisar abrir um por um."}</p></div><div className="commercial-kpis"><span><small>REGISTROS</small><b>{records.length}</b></span><span><small>VALOR FILTRADO</small><b>R$ {total.toLocaleString("pt-BR",{minimumFractionDigits:2})}</b></span><span><small>APROVADOS / CONCLUÍDOS</small><b>{approved}</b></span></div></header><div className="commercial-manager-toolbar"><label><Search size={15}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder={`Pesquisar ${title.toLowerCase()} por cliente, número ou unidade...`}/></label><select value={status} onChange={event=>setStatus(event.target.value)}>{statuses.map(item=><option key={item}>{item}</option>)}</select></div>{visible.length?<div className="table-wrap"><table><thead><tr><th>NÚMERO</th><th>CLIENTE / UNIDADE</th><th>SITUAÇÃO</th><th>ITENS</th><th>VALOR</th><th>DATA</th><th>AÇÕES</th></tr></thead><tbody>{visible.map(record=><tr key={record.id} className={onEdit ? "editable-row" : ""} onDoubleClick={()=>onEdit?.(record)} title={onEdit ? "Dê dois cliques para alterar este pedido" : undefined}><td><b className="order-id">{record.id}</b></td><td><strong>{record.client||"—"}</strong><small className="table-description">{record.unit||"Matriz"}</small></td><td><span className={`workflow-status ${/aprov|confirm|convert|fatur|conclu/i.test(record.status||"")?"done":/cancel|reprov|vencid/i.test(record.status||"")?"blocked":""}`} data-proar-tone={orderVisualTone(record.status||"Registrado")}>{record.status||"Registrado"}</span></td><td>{record.purchaseItems?.length??0}</td><td><b>R$ {(record.value??0).toLocaleString("pt-BR",{minimumFractionDigits:2})}</b>{title==="Vendas"&&!pdvNeedsReview(record.status)&&record.pdvPayments?.map(item=><small className="table-description" key={item.method}>{item.method}: {item.amount.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}{item.method===PDV_TERM_METHOD&&record.pdvTerms&&` · ${record.pdvTerms.installments}x`}</small>)}</td><td>{record.date?new Date(`${record.date}T12:00:00`).toLocaleDateString("pt-BR"):record.createdAt}</td><td><div className="record-actions">{onReceivables&&record.pdvTermStartDate&&<button type="button" title="Parcelas da venda" aria-label={`Parcelas da venda ${record.id}`} onClick={event=>{event.stopPropagation();onReceivables(record);}}><WalletCards size={14}/> Parcelas</button>}{onEdit&&<button title="Alterar pedido" onClick={event=>{event.stopPropagation();onEdit(record)}}><Edit3 size={14}/></button>}{title==="Orçamentos"&&onConvert&&<><button title="Converter em venda" onClick={()=>onConvert(record,"Pedido")}><ShoppingBag size={14}/></button><button title="Converter em OS" onClick={()=>onConvert(record,"Ordem de serviço")}><ClipboardList size={14}/></button></>}<button title="Imprimir" onClick={()=>window.print()}><ReceiptText size={14}/></button>{onDelete&&<button className="danger" title="Excluir" onClick={()=>onDelete(record)}><Trash2 size={14}/></button>}</div></td></tr>)}</tbody></table></div>:<div className="linked-empty compact"><Search size={20}/><h4>Nenhum registro encontrado</h4><p>Altere os filtros para consultar outros registros.</p></div>}</section>;
}

function BudgetPricingPanel({cart,catalog,discount,surcharge,total,customer,onAddObservation}:{cart:PurchaseItem[];catalog:ModuleRecord[];discount:number;surcharge:number;total:number;customer?:Customer;onAddObservation:(line:string)=>void}){
  const [installmentCount,setInstallmentCount]=useState(1);
  const [installmentRate,setInstallmentRate]=useState(0);
  const pricingCheck=budgetDiscountCheck(cart,catalog as unknown as {id?:string;averageCost?:unknown;cost?:unknown}[],discount,surcharge,Number((customer as unknown as {maxDiscountPercent?:number}|undefined)?.maxDiscountPercent)||undefined);
  const markupRisk=quoteMarginWarnings(cart.map(item=>({id:item.productId,quantity:item.quantity,unitPrice:item.unitValue,discountPercent:item.discountPercent})),catalog,discount,surcharge);
  const installment=installmentPlan(total,installmentCount,installmentRate);
  const line=installmentText(installment,installmentRate);
  return <>
    <div className="budget-installments wide"><label>Simular parcelas<select value={installmentCount} onChange={event=>setInstallmentCount(Number(event.target.value))}>{Array.from({length:12},(_,index)=>index+1).map(count=><option key={count} value={count}>{count===1?"À vista":`${count}x`}</option>)}</select></label>{installmentCount>1&&<><label>Juros ao mês (%)<input type="number" min="0" max="20" step="0.01" value={installmentRate||""} onChange={event=>setInstallmentRate(Math.max(0,Number(event.target.value)))} placeholder="0 = sem juros"/></label><p>{line}</p><button type="button" className="outline-btn compact" disabled={!installment.total} onClick={()=>onAddObservation(line)}>Incluir nas observações</button></>}</div>
    {(markupRisk.belowCost>0||markupRisk.belowTarget>0||markupRisk.unknown>0)&&<div className="budget-pricing-check wide" role="status"><p data-tone={markupRisk.belowCost?"red":"amber"}>{markupRisk.belowCost>0?markupRisk.belowCost+" item(ns) abaixo do custo/equilíbrio. Requer aprovação gerencial. ":""}{markupRisk.belowTarget>0?markupRisk.belowTarget+" item(ns) abaixo da margem mínima cadastrada. Requer aprovação gerencial. ":""}{markupRisk.unknown>0?markupRisk.unknown+" item(ns) sem composição validada.":""}</p><small>Estimativa com rateio proporcional do desconto e acréscimo.</small></div>}{(pricingCheck.warnings.length>0||pricingCheck.margin!==null)&&<div className="budget-pricing-check wide" role={pricingCheck.warnings.length?"alert":"status"}>{pricingCheck.warnings.map(item=><p key={item.text} data-tone={item.tone}>{item.text}</p>)}{pricingCheck.margin!==null&&<small>Margem sobre o custo médio dos produtos: {pricingCheck.margin.toLocaleString("pt-BR")}%{pricingCheck.missingCost?` • ${pricingCheck.missingCost} produto(s) sem custo cadastrado`:""}</small>}</div>}
  </>;
}

function BudgetPDV({ initialAssistantSeed,customers, structures, catalog, budgets, relatedOrders, onSave, onConvert, onDelete, onCreateCustomer, onCreateStructure, focusedId, offlineScope, offline, canCreateOffline, acquisitionContext, companyName = "", companyPhone = "" }: { acquisitionContext?:BudgetAcquisitionContext; initialAssistantSeed?:BudgetAssistantSeed; companyName?: string; companyPhone?: string; focusedId?:string; offlineScope:string; offline:boolean; canCreateOffline:boolean; customers: Customer[]; structures: ModuleRecord[]; catalog: ModuleRecord[]; budgets: ModuleRecord[]; relatedOrders: ServiceOrder[]; onSave: (record: ModuleRecord) => Promise<boolean>; onConvert: (record: ModuleRecord, target: "Pedido" | "Ordem de serviço") => void; onDelete: (record: ModuleRecord) => void; onCreateCustomer: (draft: CustomerDraft) => Promise<Customer|null>; onCreateStructure: (draft: StructureDraft & { client: string }) => Promise<ModuleRecord|null> }) {
  const [budgetQuery,setBudgetQuery]=useState("");
  const [budgetFilter,setBudgetFilter]=useState("Todos");
  const [tab,setTab]=useState<"novo"|"lista">(focusedId?"lista":initialAssistantSeed?"novo":"lista");
  useEffect(()=>{
    if(!focusedId)return;
    const item=document.getElementById(`budget-record-${focusedId}`);
    item?.scrollIntoView({block:"nearest"});
    item?.focus({preventScroll:true});
  },[focusedId,tab,budgets]);
  const preparedAssistant=initialAssistantSeed?resolveBudgetAssistantSeed(initialAssistantSeed,customers,catalog):null;
  const [cart, setCart] = useState<PurchaseItem[]>(()=>preparedAssistant?.items.map((item,index)=>({id:`ORC-IA-${initialAssistantSeed?.requestId}-${index}`,productId:item.productId,description:item.name,quantity:item.quantity,unitValue:item.unitValue,priceRule:item.priceRule,kind:item.kind,unitOfMeasure:item.unitOfMeasure,discountPercent:0}))??[]);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"Todos" | "Produto" | "Serviço">("Todos");
  const [customer, setCustomer] = useState(preparedAssistant?.customer?.name||"");
  const [budgetCustomerId,setBudgetCustomerId]=useState(preparedAssistant?.customer?.id||"");
  const [unit, setUnit] = useState("");
  const [validity, setValidity] = useState(7);
  const [priceTable, setPriceTable] = useState<BudgetPriceTable>(preparedAssistant&&initialAssistantSeed?initialAssistantSeed.table:"Padrão");
  const [reference, setReference] = useState("");
  const [seller, setSeller] = useState("");
  const [discount, setDiscount] = useState(0);
  const [surcharge, setSurcharge] = useState(0);
  const [payment, setPayment] = useState("PIX");
  const [observations, setObservations] = useState("");
  const [notice, setNotice] = useState(initialAssistantSeed?(preparedAssistant?"Orçamento preparado pela ProAR IA. Confira itens e condições antes de salvar.":"Os dados preparados mudaram. Selecione cliente e itens novamente."):"");
  const [approvalLinks,setApprovalLinks]=useState<Record<string,{token:string;decision:{decision:"Aprovado"|"Recusado";name:string;comment?:string;at:string;version:string}|null}>>({});
  const [linkBusy,setLinkBusy]=useState("");
  const budgetToday=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const budgetMatches=(record:ModuleRecord,filter:string)=>filter==="Todos"||filter==="Vencidos"&&budgetExpiry(record,budgetToday)?.tone==="danger"||filter==="Convertidos"&&/convertid/i.test(record.status||"")||filter==="Enviados"&&/^(enviado|aguardando retorno|em negociação)$/i.test(record.status||"");
  const filteredBudgets=budgets.filter(record=>budgetMatches(record,budgetFilter)&&(!budgetQuery.trim()||[record.id,record.client,record.name,record.reference].some(value=>normalizeRelation(value||"").includes(normalizeRelation(budgetQuery)))));

  useEffect(()=>{
    if(offline)return;
    const controller=new AbortController();
    fetch("/api/budget-link?list=1",{cache:"no-store",signal:controller.signal}).then(response=>response.ok?response.json():null).then(data=>{if(data?.links)setApprovalLinks(Object.fromEntries((data.links as {budgetId:string;token:string;decision:null|{decision:"Aprovado"|"Recusado";name:string;comment?:string;at:string;version:string}}[]).map(link=>[link.budgetId,{token:link.token,decision:link.decision}])));}).catch(()=>{});
    return()=>controller.abort();
  },[offline]);
  const shareApprovalLink=async(record:ModuleRecord)=>{
    if(linkBusy||hasPendingBudgetOptions(record)||record.optionImportProof)return;
    setLinkBusy(record.id);setNotice("");
    try{
      const response=await fetch("/api/budget-link",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({budget:record,companyName,companyPhone})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Não foi possível gerar o link.");
      setApprovalLinks(current=>({...current,[record.id]:{token:result.token,decision:result.decision}}));
      const url=`${window.location.origin}/orcamento/${result.token}`;
      try{await navigator.clipboard.writeText(url);setNotice(`Link de aprovação copiado: ${url}`);}catch{window.prompt("Copie o link de aprovação:",url);}
      // Gerar/copiar link não comprova envio ao cliente. Preserve o status do ERP.
    }catch(error){setNotice(error instanceof Error?error.message:"Não foi possível gerar o link.");}
    finally{setLinkBusy("");}
  };
  const applyClientDecision=async(record:ModuleRecord,decision:{decision:"Aprovado"|"Recusado";name:string;comment?:string;at:string;version:string})=>{
    if(budgetSaveLock.current)return;
    budgetSaveLock.current=true;setBudgetSaving(true);
    try{
      const response=await fetch("/api/budget-link?list=1",{cache:"no-store"}),data=await response.json();
      const link=response.ok&&Array.isArray(data.links)?data.links.find((item:{budgetId:string})=>item.budgetId===record.id):null;
      if(!link||link.version!==decision.version||link.decision?.version!==decision.version||link.decision?.decision!==decision.decision||link.decision?.at!==decision.at){setNotice("A proposta ou resposta mudou. Atualize a lista e confira novamente.");return;}
      const verified=link.decision as typeof decision;
      const ok=await onSave(verified.decision==="Aprovado"?{...record,status:"Aprovado",clientApproval:verified,changeReason:`Aprovado pelo cliente (${verified.name}) pelo link`}:{...record,status:"Perdido",lossReason:`Recusado pelo cliente${verified.comment?`: ${verified.comment}`:""}`,clientApproval:verified,changeReason:`Recusado pelo cliente (${verified.name}) pelo link`});
      setNotice(ok?`Resposta do cliente registrada em ${record.id}.`:"O banco não confirmou. Atualize e tente novamente.");
    }catch{setNotice("Não foi possível confirmar a versão e a resposta. Nenhuma confirmação foi presumida.");}
    finally{budgetSaveLock.current=false;setBudgetSaving(false);}
  };
  const changeBudgetStatus=(record:ModuleRecord,status:string)=>{
    if(hasPendingBudgetOptions(record)){setNotice("Abra o rascunho para revisar as opções.");return;}
    if(status==="Perdido"){const reason=window.prompt("Motivo da perda (ex.: preço, prazo, fechou com concorrente, desistiu):",record.lossReason||"");if(!reason||reason.trim().length<3)return;void onSave({...record,status,lossReason:reason.trim(),changeReason:`Orçamento perdido: ${reason.trim()}`});return;}
    void onSave({...record,status,changeReason:`Status comercial atualizado para ${status}`});
  };
  const funnel=budgetFunnel(budgets,`${budgetToday.slice(0,7)}-01`);
  const [quickCreate, setQuickCreate] = useState<"customer" | "structure" | null>(null);
  const [editingBudgetId,setEditingBudgetId]=useState<string | null>(null);
  const [optionPlanEpoch,setOptionPlanEpoch]=useState(0);
  const [optionDrafts,setOptionDrafts]=useState<OptionDraft<PurchaseItem>[]>([]);
  const [optionDraftInvalid,setOptionDraftInvalid]=useState(false);
  const [editingEndDate,setEditingEndDate]=useState<string | null>(null);
  const [budgetSaving,setBudgetSaving]=useState(false);
  const [budgetError,setBudgetError]=useState("");
  const budgetSaveLock=useRef(false);
  const newBudgetId=useRef<string|null>(null);
  const [localBudgetDrafts,setLocalBudgetDrafts]=useState<ModuleRecord[]>([]);
  const [localBudgetError,setLocalBudgetError]=useState("");
  const restoredBudgetId=useRef<string|null>(null);
  const localBudgetPrefix=offlineScope?"budget-draft:"+offlineScope:"";
  const readLocalBudgets=useCallback(()=>{
    setLocalBudgetError("");
    if(!localBudgetPrefix){setLocalBudgetDrafts([]);return;}
    try{
      const records=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i))
        .filter((key):key is string=>Boolean(key?.startsWith(localBudgetPrefix))).map(key=>{
          const row=JSON.parse(localStorage.getItem(key)||"null") as ModuleRecord;
          if(!row||typeof row.id!=="string"||key!==localBudgetPrefix+row.id||row.status!=="Em elaboração"||!Array.isArray(row.purchaseItems))throw new Error();
          return row;
        });
      setLocalBudgetDrafts(records);
    }catch{setLocalBudgetError("Há rascunhos de orçamento que não puderam ser lidos. Nenhum foi removido.");}
  },[localBudgetPrefix]);
  useEffect(()=>{
    readLocalBudgets();
    const onStorage=(event:StorageEvent)=>{if(localBudgetPrefix&&event.key?.startsWith(localBudgetPrefix))readLocalBudgets();};
    window.addEventListener("storage",onStorage);
    return()=>window.removeEventListener("storage",onStorage);
  },[localBudgetPrefix,readLocalBudgets]);
  const budgetCustomerField=useRef<HTMLDivElement>(null);
  const budgetItemsField=useRef<HTMLDivElement>(null);

  const items = catalog.filter(item => (item.kind === "Produto" || item.kind === "Serviço") && item.status !== "Inativo" && (kindFilter === "Todos" || item.kind === kindFilter) && `${item.name} ${item.id} ${item.category}`.toLowerCase().includes(search.toLowerCase()));
  const itemTotal=(item:PurchaseItem)=>item.quantity*item.unitValue*(1-Math.min(100,Math.max(0,item.discountPercent??0))/100);
  const productsTotal = cart.filter(item => item.kind === "Produto").reduce((sum, item) => sum + itemTotal(item), 0);
  const servicesTotal = cart.filter(item => item.kind === "Serviço").reduce((sum, item) => sum + itemTotal(item), 0);
  const additionalCosts = cart.filter(item => item.kind === "Custo adicional").reduce((sum, item) => sum + itemTotal(item), 0);
  const subtotal = productsTotal + servicesTotal + additionalCosts;
  const total = Math.max(0, subtotal - discount + surcharge);

  const add = (record: ModuleRecord) => {
    setCart(current => {
      const existing = current.find(item => item.productId === record.id);
      if(existing) return current.map(item => item.productId === record.id ? { ...item, quantity: item.quantity + 1 } : item);
      return [...current, {
        id:`ORC-ITEM-${Date.now()}-${current.length}`,
        productId:record.id,
        description:record.name,
        quantity:1,
        unitValue:resolveBudgetUnitPrice(record,priceTable).price,
        priceRule:resolveBudgetUnitPrice(record,priceTable).rule,
        kind:record.kind,
        unitOfMeasure:record.unitOfMeasure || (record.kind==="Serviço"?"SV":"UN"),
        discountPercent:0,
      }];
    });
    setSearch("");
  };
  const update = (id: string, changes: Partial<PurchaseItem>) => setCart(current => current.map(item => item.id === id ? { ...item, ...changes } : item));
  const clearDraft=()=>{setOptionDrafts([]);setOptionDraftInvalid(false);setOptionPlanEpoch(value=>value+1);restoredBudgetId.current=null;newBudgetId.current=null;setBudgetError("");setCart([]);setDiscount(0);setSurcharge(0);setObservations("");setUnit("");setReference("");setSearch("");setEditingBudgetId(null);setEditingEndDate(null);};
  const editBudget=(record:ModuleRecord, local=false)=>{
    if(budgetSaveLock.current)return;
    setOptionPlanEpoch(value=>value+1);
    try{const stored=normalizeStoredBudgetOptions(record.quoteOptionsDraft,record);setOptionDrafts((stored?.options||[]) as OptionDraft<PurchaseItem>[]);setOptionDraftInvalid(false);}catch{setOptionDrafts([]);setOptionDraftInvalid(true);}
    restoredBudgetId.current=local?record.id:null;
    newBudgetId.current=local?record.id:null;
    setBudgetError("");
    setBudgetCustomerId(record.customerId || "");
    setEditingBudgetId(local?null:record.id);
    setPriceTable(normalizeBudgetPriceTable(record.budgetPriceTable||String(record.description||"").match(/^Tabela: ([^•]+)/)?.[1]?.trim()));
    setEditingEndDate(record.endDate || null);
    setCustomer(record.client || "");
    setUnit(record.structureId || "");
    setCart((record.purchaseItems || []) as PurchaseItem[]);
    setDiscount(Number(record.discount || 0));
    setSurcharge(Number(record.surcharge || 0));
    setReference(record.reference || "");
    setSeller(record.seller || "");
    setPayment(record.paymentMethod || "PIX");
    const description=String(record.description || "");
    setObservations(description.includes(" • ") ? description.split(" • ").slice(2).join(" • ") : "");
    if(record.endDate){
      const days=Math.max(1,Math.round((new Date(record.endDate+"T12:00:00").getTime()-Date.now())/86400000));
      setValidity([7,15,30,60].reduce((best,value)=>Math.abs(value-days)<Math.abs(best-days)?value:best,7));
    }
    setTab("novo");
    setNotice(local?"Rascunho reaberto deste aparelho. Confira os valores e salve quando tiver conexão.":`Alterando ${record.id}. Salve para confirmar as mudanças.`);
  };

  const optionEndDate=editingEndDate||(()=>{const day=new Date(budgetToday+"T12:00:00Z");day.setUTCDate(day.getUTCDate()+validity);return day.toISOString().slice(0,10);})();
  const comparisonScope=budgetOptionScope({customerId:budgetCustomerId,structureId:unit,paymentMethod:payment,budgetPriceTable:priceTable,endDate:optionEndDate});
  const storedComparison=Boolean(editingBudgetId&&hasPendingBudgetOptions(budgets.find(record=>record.id===editingBudgetId)||{}));
  const save = async (status:"Em elaboração"|"Enviado") => {
    if(budgetSaveLock.current)return;
    setNotice("");
    setBudgetError("");
    if(optionDraftInvalid){setBudgetError("Comparação salva inválida. Confira ou descarte expressamente antes de salvar.");return;}
    if(status==="Enviado"&&(optionDrafts.length||storedComparison)){setBudgetError("Para finalizar uma proposta única, descarte a comparação e salve o rascunho antes.");return;}
    if (!customer || !cart.length) {
      setBudgetError(!customer?"Selecione o cliente do orçamento.":"Adicione pelo menos um produto ou serviço.");
      const target=!customer?budgetCustomerField.current:budgetItemsField.current;
      target?.scrollIntoView({block:"nearest"});
      target?.querySelector<HTMLElement>("input,button,select")?.focus();
      return;
    }
    if(offline && (status!=="Em elaboração"||editingBudgetId||!localBudgetPrefix||!canCreateOffline)){
      setBudgetError("Sem conexão: somente rascunhos novos podem ser guardados neste aparelho. Não houve envio.");
      return;
    }
    if(!offline&&restoredBudgetId.current&&budgets.some(row=>row.id===restoredBudgetId.current)){
      setBudgetError("O banco já tem um orçamento com esta referência. Confira o registro salvo antes de descartar a cópia local.");return;
    }
    let budgetLocation:HierarchySelection | undefined;
    const selectedCustomer=customers.find(item=>item.id===budgetCustomerId) || customers.find(item=>item.name===customer);
    if(selectedCustomer && isMunicipalCustomer(selectedCustomer)) {
      try { budgetLocation=hierarchySelection(selectedCustomer,customerHierarchy(selectedCustomer,structures,customers),unit); }
      catch(error) { setBudgetError(error instanceof Error?error.message:"Local inválido."); return; }
    }
    const record: ModuleRecord = {
      ...(editingBudgetId ? budgets.find(item => item.id === editingBudgetId) : {}),
      id:editingBudgetId || (newBudgetId.current ??= `ORC-${crypto.randomUUID().replace(/-/g,"").slice(0,12)}`),
      name:`Orçamento • ${customer}`,
      client:customer,
      customerId:selectedCustomer?.id,
      unit:selectedBudgetStructure?.name || "",
      structureId:selectedBudgetStructure?.id,
      sector:/secretaria|setor|departamento|diretoria|órgão|area|área/i.test(`${selectedBudgetStructure?.category ?? ""} ${selectedBudgetStructure?.hierarchyLevel ?? ""}`) ? selectedBudgetStructure?.name : undefined,
      description:`Tabela: ${priceTable} • Condição: ${payment}${reference ? ` • Ref.: ${reference}` : ""}${seller ? ` • Vendedor: ${seller}` : ""}${observations ? ` • ${observations}` : ""}`,
      createdAt:editingBudgetId ? (budgets.find(item=>item.id===editingBudgetId)?.createdAt || new Date().toLocaleString("pt-BR")) : new Date().toLocaleString("pt-BR"),
      date:new Date().toISOString().slice(0,10),
      endDate:optionEndDate,
      status,
      approvalStatus:editingBudgetId && budgets.find(item=>item.id===editingBudgetId)?.approvalRequired ? "Pendente" : undefined,
      value:total,
      budgetPriceTable:priceTable,
      subtotal,
      discount,
      discountPercent: subtotal > 0 ? (discount / subtotal) * 100 : 0,
      surcharge,
      reference,
      seller,
      category:"Produtos e serviços",
      purchaseItems:cart,
      paymentMethod:payment,
      ...(budgetLocation || {}),
      ...(storedComparison?{quoteOptionsDraft:null}:{}),
    };
    if(optionDrafts.length&&editingBudgetId&&(budgets.find(item=>item.id===editingBudgetId)?.status!=="Em elaboração"||budgets.find(item=>item.id===editingBudgetId)?.clientApproval)){setBudgetError("Crie uma nova proposta em rascunho para comparar alternativas; preserve o orçamento anterior e seu aceite.");return;}
    try{if(optionDrafts.length)record.quoteOptionsDraft=normalizeStoredBudgetOptions({version:1,scope:comparisonScope,options:optionDrafts},record) as StoredBudgetOptions<PurchaseItem>;}catch(e){setBudgetError(e instanceof Error?e.message:"Comparação inválida.");return;}
    if(offline){
      try{
        const key=localBudgetPrefix+record.id,data=JSON.stringify(record);
        if(data.length>70_000||(!localStorage.getItem(key)&&localBudgetDrafts.length>=24))throw new Error();
        localStorage.setItem(key,data);
        restoredBudgetId.current=record.id;
        readLocalBudgets();
        setNotice("Orçamento guardado neste aparelho. Ainda não foi sincronizado nem enviado ao cliente.");
      }catch{setBudgetError("Não foi possível guardar o orçamento neste aparelho. Os campos continuam na tela.");}
      return;
    }
    budgetSaveLock.current=true;
    setBudgetSaving(true);
    try {
      if(!await onSave(record)) {
        setBudgetError("O banco não confirmou o orçamento. Os campos foram mantidos. Verifique a conexão ou as permissões e tente novamente.");
        return;
      }
      if(localBudgetPrefix&&restoredBudgetId.current===record.id){
        try{localStorage.removeItem(localBudgetPrefix+record.id);readLocalBudgets();}catch{/* o banco já confirmou */}
      }
      clearDraft();
      setNotice(status==="Em elaboração" ? `${record.id} salvo como rascunho.` : `${record.id} finalizado e salvo com sucesso.`);
      if(status==="Enviado") setTab("lista");
    } catch {
      setBudgetError("Não foi possível confirmar o orçamento. Os campos foram mantidos. Tente novamente.");
    } finally {
      budgetSaveLock.current=false;
      setBudgetSaving(false);
    }
  };

  const registerAcceptance = async (record: ModuleRecord) => {
    if (budgetSaveLock.current || hasPendingBudgetOptions(record) || isQuoteApproved(record) || record.approvalRequired&&record.approvalStatus!=="Aprovado" || !/^(enviado|em negociação|aguardando retorno)$/i.test(record.status || "")) return;
    if (!window.confirm(`O cliente confirmou o aceite de ${record.id}? Esta ação registra o aceite, mas não cria a OS.`)) return;
    budgetSaveLock.current=true;
    setBudgetSaving(true);
    setNotice("");
    try {
      setNotice(await onSave({...record,status:"Aprovado"}) ? "Aceite registrado. A conversão em OS está disponível." : "O banco não confirmou o aceite. Tente novamente.");
    } catch {
      setNotice("Não foi possível confirmar o aceite. Tente novamente.");
    } finally {
      budgetSaveLock.current=false;
      setBudgetSaving(false);
    }
  };
  const customerUnits = customer ? customerStructures(customer, customers, structures) : [];
  const selectedBudgetStructure = customerUnits.find(item => item.id === unit);
  const budgetStructureLabel = (item: ModuleRecord) => {
    const byId = new Map(customerUnits.map(entry => [entry.id, entry]));
    const chain: string[] = [];
    let current: ModuleRecord | undefined = item;
    const visited = new Set<string>();
    while (current && !visited.has(current.id) && chain.length < 5) {
      visited.add(current.id);
      chain.unshift(current.name);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return chain.join(" → ");
  };
  useEffect(() => {
    if (customer && !customerUnits.some(item => item.id === unit)) setUnit(customerUnits[0]?.id ?? "");
  }, [customer, customerUnits, unit]);

  return <section className="budget-pdv budget-workspace">
    <nav className="budget-workspace-tabs" aria-label="Áreas do orçamento">
      <button type="button" className={tab==="lista"?"active":""} aria-pressed={tab==="lista"} onClick={()=>setTab("lista")}><FileText size={15}/> Orçamentos <span>{budgets.length}</span></button>
      <button type="button" className={tab==="novo"?"active":""} aria-pressed={tab==="novo"} onClick={()=>setTab("novo")}><Plus size={15}/> Novo orçamento</button>
    </nav>

      {(localBudgetDrafts.length>0||localBudgetError)&&<section className="panel" aria-label="Orçamentos guardados neste aparelho">
        <h3>Orçamentos guardados neste aparelho</h3>
        {localBudgetError&&<p role="alert">{localBudgetError}</p>}
        {localBudgetDrafts.map(row=><p key={row.id}>{row.client} • {row.id} • Não sincronizado{" "}
          <button type="button" className="outline-btn" disabled={budgetSaving} onClick={()=>editBudget(row,true)}>Reabrir rascunho</button>{" "}
          <button type="button" className="outline-btn" disabled={budgetSaving} onClick={()=>{
            if(!window.confirm("Descartar apenas esta cópia do aparelho?"))return;
            try{localStorage.removeItem(localBudgetPrefix+row.id);readLocalBudgets();}catch{setLocalBudgetError("Não foi possível remover a cópia.");}
          }}>Descartar cópia</button>
        </p>)}
      </section>}

    {tab==="novo" ? <>
      <section className="budget-order-head panel">
        <header><div><span className="section-kicker"><FileText size={12}/> ORÇAMENTO</span><h2>{editingBudgetId ? "Editar orçamento" : "Novo orçamento"}</h2><p>Monte a proposta comercial em uma única tela, com itens, condições e totais.</p></div><span className="budget-draft-chip">{editingBudgetId ? editingBudgetId : "Rascunho"}</span></header>
        <div className="budget-order-fields" inert={budgetSaving}>
          <div ref={budgetCustomerField} className="budget-customer-field budget-field-wide"><span className="budget-field-label">Cliente</span><CustomerSearchSelect customers={customers} value={customer} customerIdValue={budgetCustomerId} locationId={unit} onLocationChange={selection=>{setUnit(selection.structureId||"");setBudgetCustomerId(selection.customerId);}} onChange={(value,selected) => { setCustomer(value);setBudgetCustomerId(selected?.id||""); setUnit(""); }} />{customer && <small className="budget-customer-selected"><CheckCircle2 size={11}/> Cliente selecionado</small>}</div>
          <label>Validade<select value={validity} onChange={event => {setValidity(Number(event.target.value));setEditingEndDate(null);}}><option value={7}>7 dias</option><option value={15}>15 dias</option><option value={30}>30 dias</option><option value={60}>60 dias</option></select></label>
          <label className="budget-price-table-field">Tabela de preços<select value={priceTable} onChange={event=>{if(cart.length){setNotice("A tabela selecionada vale para novos itens; os valores já lançados foram preservados.");}setPriceTable(normalizeBudgetPriceTable(event.target.value));}}>{BUDGET_PRICE_TABLES.map(table=><option key={table}>{table}</option>)}</select><small>Aplica aos novos itens; mantém preços já lançados. A alçada individual é verificada ao salvar.</small></label>
          <label>Referência<input value={reference} onChange={event=>setReference(event.target.value)} placeholder="Ref. comercial, obra ou pedido"/></label>
          <label>Vendedor<input value={seller} onChange={event=>setSeller(event.target.value)} placeholder="Responsável comercial"/></label>
          {customer ? <label className="budget-field-wide">Órgão / Diretoria / Unidade / Setor<select value={unit} onChange={event => setUnit(event.target.value)}><option value="">Selecione a estrutura vinculada</option>{customerUnits.map(item => <option key={item.id} value={item.id}>{budgetStructureLabel(item)} • {item.category || "Unidade"}</option>)}</select></label> : <div className="budget-field-wide budget-no-customer"><span>Selecione um cliente para carregar unidades e setores vinculados.</span></div>}
          <div className="budget-head-actions"><button type="button" className="budget-quick-trigger" onClick={() => setQuickCreate("customer")}><Plus size={13}/> Novo cliente</button>{customer&&<button type="button" className="budget-quick-trigger" onClick={() => setQuickCreate("structure")}><Plus size={13}/> Nova estrutura</button>}</div>
        </div>
      </section>

      {budgetError && <div role="alert" className="pdv-notice"><AlertTriangle size={16}/>{budgetError}</div>}
      {notice && <div className="pdv-notice" role="status"><CheckCircle2 size={15}/>{notice}<button onClick={() => setNotice("")}><X size={13}/></button></div>}

      <section className="budget-item-entry panel" ref={budgetItemsField} inert={budgetSaving}>
        <header><div><span className="section-kicker"><ShoppingCart size={12}/> ITENS DO ORÇAMENTO</span><h3>Adicionar produto ou serviço</h3></div><div className="budget-kind-tabs">{(["Todos","Produto","Serviço"] as const).map(kind => <button className={kindFilter === kind ? "active" : ""} key={kind} onClick={() => setKindFilter(kind)}>{kind}</button>)}</div></header>
        <div className="budget-item-command">
          <label className="budget-item-search"><span>Código / descrição</span><div><Search size={16}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Digite código, produto ou serviço..."/></div>{search.trim()&&<div className="budget-item-results">{items.slice(0,8).map(item=><button key={item.id} onClick={()=>add(item)}><span className={item.kind==="Produto"?"product":"service"}>{item.kind==="Produto"?<Package size={15}/>:<Wrench size={15}/>}</span><div><b>{item.name}</b><small>{item.id} • {item.category || item.kind}</small></div><strong>R$ {(item.value??0).toLocaleString("pt-BR",{minimumFractionDigits:2})}</strong><Plus size={14}/></button>)}{!items.length&&<small className="budget-item-no-result">Nenhum item encontrado.</small>}</div>}</label>
          <button className="budget-add-first" disabled={!search.trim()||items.length!==1} title={items.length>1?"Selecione o item exato nos resultados":undefined} onClick={()=>{if(search.trim()&&items.length===1)add(items[0]);}}><Plus size={15}/> Adicionar</button>
          <button className="budget-clear-search" onClick={()=>setSearch("")}>Limpar</button>
        </div>
      </section>

      <section className="budget-line-items panel" data-empty={!cart.length} inert={budgetSaving}>
        <div className="budget-line-table-wrap"><table><thead><tr><th>CÓDIGO</th><th>DESCRIÇÃO</th><th>QTD.</th><th>UN.</th><th>VALOR UNIT.</th><th>DESC. %</th><th>TOTAL</th><th></th></tr></thead><tbody>{cart.map(item=><tr key={item.id}><td><b>{item.productId||item.id}</b><small>{item.kind}</small></td><td><strong>{item.description}</strong></td><td><input aria-label={`Quantidade ${item.description}`} type="number" min="0.001" step="0.001" value={item.quantity} onChange={event=>update(item.id,{quantity:Number(event.target.value)})}/></td><td><input aria-label={`Unidade ${item.description}`} value={item.unitOfMeasure||""} onChange={event=>update(item.id,{unitOfMeasure:event.target.value.toUpperCase().slice(0,6)})}/></td><td><input aria-label={`Valor unitário ${item.description}`} type="number" min="0" step="0.01" value={item.unitValue} onChange={event=>update(item.id,{unitValue:Number(event.target.value)})}/></td><td><input aria-label={`Desconto ${item.description}`} type="number" min="0" max="100" step="0.01" value={item.discountPercent??0} onChange={event=>update(item.id,{discountPercent:Math.min(100,Math.max(0,Number(event.target.value)))})}/></td><td><strong>R$ {itemTotal(item).toLocaleString("pt-BR",{minimumFractionDigits:2})}</strong></td><td><button title="Remover item" onClick={()=>setCart(current=>current.filter(record=>record.id!==item.id))}><Trash2 size={14}/></button></td></tr>)}</tbody></table></div>
        {!cart.length&&<div className="budget-lines-empty"><div><Plus size={24}/></div><b>Nenhum item adicionado</b><p>Use a busca acima para localizar produtos e serviços.</p></div>}
      </section>

      <section className="budget-finish panel">
        <div className="budget-condition-fields" inert={budgetSaving}>
          <label>Forma de pagamento<select value={payment} onChange={event => setPayment(event.target.value)}>{["PIX","Dinheiro","Cartão de crédito","Cartão de débito","Boleto","Transferência","A combinar"].map(item => <option key={item}>{item}</option>)}</select></label>
          <label>Desconto geral<input type="number" min="0" max={subtotal} step="0.01" value={discount || ""} onChange={event => setDiscount(Math.max(0,Number(event.target.value)))} placeholder="R$ 0,00"/></label>
          <label>Acréscimo<input type="number" min="0" step="0.01" value={surcharge || ""} onChange={event => setSurcharge(Math.max(0,Number(event.target.value)))} placeholder="R$ 0,00"/></label>
          <BudgetOptionComparison key={optionPlanEpoch} scope={comparisonScope} items={cart} discount={discount} surcharge={surcharge} catalog={catalog} disabled={budgetSaving||optionDraftInvalid} options={optionDrafts} setOptions={setOptionDrafts} onApply={option=>{setCart(option.items);setDiscount(option.discount);setSurcharge(option.surcharge);setBudgetError("");setNotice("Composição copiada para revisão. Confira a margem e salve somente quando os valores estiverem confirmados.");}}/>
          {optionDraftInvalid&&<div className="wide" role="alert">Comparação anterior não pôde ser validada. <button type="button" className="outline-btn" onClick={()=>{setOptionDraftInvalid(false);setOptionDrafts([]);setNotice("Descarte preparado. Salve o rascunho para confirmar.");}}>Descartar comparação inválida</button></div>}
          <BudgetPricingPanel cart={cart} catalog={catalog} discount={discount} surcharge={surcharge} total={total} customer={customers.find(item=>item.id===budgetCustomerId)||customers.find(item=>item.name===customer)} onAddObservation={line=>setObservations(current=>current.includes(line)?current:[current.trim(),line].filter(Boolean).join("\n"))}/>
          <label className="wide">Observações<textarea value={observations} onChange={event => setObservations(event.target.value)} placeholder="Prazo, garantia, condições comerciais e observações do orçamento..."/></label>
        </div>
        <div className="budget-summary-bar">
          <div><small>SUBTOTAL</small><b>R$ {subtotal.toLocaleString("pt-BR",{minimumFractionDigits:2})}</b></div>
          <div><small>DESCONTO</small><b>- R$ {discount.toLocaleString("pt-BR",{minimumFractionDigits:2})}</b></div>
          <div><small>ACRÉSCIMO</small><b>R$ {surcharge.toLocaleString("pt-BR",{minimumFractionDigits:2})}</b></div>
          <div className="budget-grand-total"><small>TOTAL DO ORÇAMENTO</small><strong>R$ {total.toLocaleString("pt-BR",{minimumFractionDigits:2})}</strong></div>
          <div className="budget-final-actions"><button className="outline-btn" disabled={budgetSaving||(offline&&!canCreateOffline)} onClick={()=>void save("Em elaboração")}><Save size={15}/> {offline?"Guardar neste aparelho":"Salvar rascunho"}</button><button className="primary-btn" disabled={budgetSaving||offline||Boolean(optionDrafts.length)||storedComparison||optionDraftInvalid} onClick={()=>void save("Enviado")}><CheckCircle2 size={16}/> {budgetSaving?"Salvando orçamento…":"Finalizar orçamento"}</button></div>
        </div>
      </section>
    </> : <>
      {acquisitionContext&&<BudgetAcquisitionReview context={acquisitionContext}/>}
      {acquisitionContext&&<AcquisitionCostReview context={acquisitionContext}/>}
      <div className="budget-saved panel budget-saved-readable">
        {notice&&<p role="status">{notice}</p>}
        <header><div><span className="section-kicker"><History size={12}/> ACOMPANHAMENTO COMERCIAL</span><h3>Orçamentos salvos</h3></div><small>{budgets.length} {budgets.length===1?"orçamento":"orçamentos"}</small></header>
        <div className="budget-funnel" aria-label="Conversão do mês"><div><small>ENVIADOS NO MÊS</small><b>{funnel.sent}</b></div><div><small>APROVADOS</small><b>{funnel.won}</b><span>{funnel.wonValue.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</span></div><div><small>PERDIDOS</small><b>{funnel.lost}</b>{funnel.reasons.length>0&&<span>{funnel.reasons.map(([reason,count])=>`${reason} (${count})`).join(" • ")}</span>}</div><div><small>EM ABERTO</small><b>{funnel.open}</b><span>{funnel.openValue.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</span></div><div><small>CONVERSÃO</small><b>{funnel.rate===null?"—":`${funnel.rate}%`}</b></div></div>
        <div className="budget-list-filters"><label className="list-search"><Search size={15}/><input aria-label="Buscar orçamento" placeholder="Cliente, número ou referência" value={budgetQuery} onChange={e=>setBudgetQuery(e.target.value)}/></label><div role="group" aria-label="Filtrar orçamentos">{["Todos","Enviados","Vencidos","Convertidos"].map(filter=><button type="button" key={filter} aria-pressed={budgetFilter===filter} onClick={()=>setBudgetFilter(filter)}>{filter} <strong>{budgets.filter(record=>budgetMatches(record,filter)).length}</strong></button>)}</div></div>
        {filteredBudgets.length ? <div className="budget-saved-list">{filteredBudgets.map(record => {
          const status=record.status || "Em elaboração";
          const linkedOrders=relatedOrders.filter(order=>order.sourceBudgetId===record.id);
          const converted=/convertid/i.test(status)||linkedOrders.length>0;
          const expired=budgetExpiry(record,budgetToday)?.tone==="danger";
          const managerPending=record.approvalRequired===true&&record.approvalStatus!=="Aprovado";
          const optionPending=hasPendingBudgetOptions(record);
          const convertReason=converted?"Orçamento já convertido. Confira o vínculo.":expired?"Orçamento vencido. Revise a validade e confirme a aprovação antes de gerar a OS.":!isQuoteApproved(record)?"Disponível após aprovação do orçamento":undefined;
          const choices=["Em elaboração","Enviado","Aguardando retorno","Em negociação","Aprovado","Perdido","Cancelado"];
          const tone=/aprovad|convertid/i.test(status)?"emerald":/cancelad|perdid/i.test(status)?"rose":/negocia|aguard/i.test(status)?"amber":/enviado/i.test(status)?"cyan":"neutral";
          return <article id={`budget-record-${record.id}`} tabIndex={focusedId===record.id?0:undefined} aria-current={focusedId===record.id?"true":undefined} key={record.id} onDoubleClick={()=>editBudget(record)} title="Dê dois cliques para alterar este orçamento">
            <div className="budget-saved-identity"><small>{record.id}</small><strong>{record.client || "Consumidor final"}</strong><small>{record.purchaseItems?.length ?? 0} item(ns) • {record.reference ? `Ref. ${record.reference} • ` : ""}{record.endDate ? `Válido até ${new Date(`${record.endDate}T12:00:00`).toLocaleDateString("pt-BR")}` : record.createdAt}</small></div>
            {(()=>{const expiry=budgetExpiry(record,budgetToday);const link=approvalLinks[record.id];const pending=link?.decision&&!/aprovad|convertid|perdid|cancelad/i.test(status);return <div className="budget-saved-flags">{optionPending&&<span className="budget-flag" data-status-tone="warning">Alternativas em rascunho</span>}{managerPending&&<span className="budget-flag" data-status-tone="danger">Aguardando aprovação gerencial</span>}{expiry&&<span className="budget-flag" data-status-tone={expiry.tone}>{expiry.label}</span>}{record.lossReason&&/perdid/i.test(status)&&<span className="budget-flag" data-status-tone="danger">Perda: {record.lossReason}</span>}{link&&!link.decision&&<span className="budget-flag" data-status-tone="info">Link enviado, sem resposta</span>}{link?.decision&&<span className="budget-flag" data-status-tone={link.decision.decision==="Aprovado"?"success":"danger"}>{link.decision.decision} pelo cliente ({link.decision.name}, {new Date(link.decision.at).toLocaleDateString("pt-BR")}){link.decision.comment?` — ${link.decision.comment}`:""}</span>}{pending&&link?.decision&&<button type="button" className="outline-btn compact" disabled={budgetSaving||optionPending} onClick={()=>void applyClientDecision(record,link.decision!)}>Registrar resposta do cliente</button>}</div>;})()}
            <div className="budget-saved-value"><small>{optionPending?"Composição em edição":"Valor total"}</small><b>{(record.value ?? 0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</b></div>
            <label className="budget-saved-status" data-proar-tone={tone}><small>Situação</small><select aria-label={`Status do orçamento ${record.id}`} value={status} disabled={optionPending} onChange={event=>changeBudgetStatus(record,event.target.value)}>{!choices.includes(status)&&<option value={status} disabled>{status}</option>}{choices.map(choice=><option key={choice}>{choice}</option>)}</select></label>
            <div className="budget-saved-actions">{record.optionImportProof&&<small>Alternativa {record.optionImportProof.label} aprovada por {record.optionImportProof.acceptedBy}</small>}{optionPending&&!offline&&<BudgetOptionsReadiness key={JSON.stringify(record.quoteOptionsDraft)} budgetId={record.id} disabled={budgetSaving}/>}<button className="budget-saved-edit" type="button" disabled={Boolean(record.optionImportProof)} title={record.optionImportProof?"Aceite preservado; crie outro orçamento para alterar condições.":undefined} onClick={() => editBudget(record)}><Edit3 size={14}/> Alterar</button><button onClick={() => onConvert(record,"Pedido")} disabled={optionPending||managerPending||!/Aprovado|Em negociação|Enviado|Aguardando retorno/i.test(record.status||"")} title={managerPending?"Aguarde a aprovação gerencial":undefined}><ShoppingBag size={14}/> Converter em venda</button>{(!record.approvalRequired||record.approvalStatus==="Aprovado") && /^(enviado|em negociação|aguardando retorno)$/i.test(record.status||"")&&<button type="button" disabled={budgetSaving} onClick={()=>void registerAcceptance(record)}>Registrar aceite</button>}<button onClick={() => onConvert(record,"Ordem de serviço")} disabled={optionPending||budgetSaving||converted||!isQuoteApproved(record)} title={convertReason}><ClipboardList size={14}/> Converter em OS</button>{!/convertid|cancelad|perdid/i.test(status)&&!offline&&<button type="button" disabled={optionPending||Boolean(record.optionImportProof)||managerPending||linkBusy===record.id||!record.purchaseItems?.length} onClick={()=>void shareApprovalLink(record)} title={managerPending?"Aguarde a aprovação gerencial":"Gera o link para o cliente aprovar ou recusar e copia para enviar"}><Link2 size={14}/> {linkBusy===record.id?"Gerando...":approvalLinks[record.id]?"Copiar link de aprovação":"Link de aprovação"}</button>}{linkedOrders.length===1&&<a className="outline-btn" href={"/?tab=os&registro="+encodeURIComponent(linkedOrders[0].id)}><ClipboardList size={14}/> Abrir {linkedOrders[0].id}</a>}{linkedOrders.length>1&&<small role="status">Mais de uma OS vinculada. Confira o histórico.</small>}{!converted&&<details className="budget-secondary-actions"><summary>Mais ações</summary><button type="button" className="danger" aria-label={`Cancelar orçamento ${record.id}`} title="Cancelar mantendo o histórico; exige motivo e confirmação" onClick={()=>onDelete(record)}><Trash2 size={14}/> Cancelar orçamento</button></details>}</div>
          </article>;
        })}</div> : <div className="linked-empty"><FileText size={22}/><h4>{budgets.length?"Nenhum orçamento encontrado neste filtro":"Nenhum orçamento salvo"}</h4></div>}
      </div>
    </>}

    <BudgetQuickCreateDrawer open={Boolean(quickCreate)} mode={quickCreate ?? "customer"} customerName={customer} customers={customers} structures={structures} onClose={() => setQuickCreate(null)} onCreateCustomer={async created => { const result = await onCreateCustomer(created); if (result) { setCustomer(result.name); setBudgetCustomerId(result.id); setUnit(""); setNotice("Cliente criado e selecionado no orçamento."); } return result; }} onCreateStructure={async created => { const result = await onCreateStructure(created); if (result) { setUnit(result.id); setNotice("Estrutura criada e selecionada no orçamento."); } return result; }} />
  </section>;
}

type TenderDocument = { sequencialDocumento?: number; tipoDocumentoNome?: string; titulo?: string; dataPublicacaoPncp?: string; url?: string; uri?: string };
type Tender = { attachmentCheckedAt?:string; attachmentError?:string; attachmentHistory?:Array<{at:string;id:number;title:string;kind:string;detail:string}>; officialCheckedAt?:string; officialCheckAttemptAt?:string; officialCheckError?:string; changeHistory?:Array<{at:string;summary:string}>; numeroCompra?:string; sourceExternalId?:string; validationStatus?:"active_confirmed"|"history"|"incomplete"; validationReason?:string; situacaoCompraNome?:string; numeroControlePNCP?: string; objetoCompra?: string; modalidadeNome?: string; dataEncerramentoProposta?: string; dataPublicacaoPncp?: string; valorTotalEstimado?: number; linkSistemaOrigem?: string; sourcePortal?: string; distanciaMirassol?: number; anoCompra?: number; sequencialCompra?: number; orgaoEntidade?: { razaoSocial?: string; cnpj?: string }; unidadeOrgao?: { municipioNome?: string; ufSigla?: string; nomeUnidade?: string } };
type LicitacoesTab = "Habilitação e BDI" | "Radar" | "Empenhos / Saldo Contratual" | "Documentos" | "Auditoria" | "Dados Reais";

function LicitacoesWorkspace({
  modules, customers, orders, company, catalog, onSaveRecord, onDeleteRecord, onReadyToInvoice, onOpenTender,
}: {
  modules: Record<string, ModuleRecord[]>;
  catalog:import("@/lib/procurement/catalog-pricing").CatalogRecord[];
  company: TenantCompany;
  customers: Customer[];
  orders: ServiceOrder[];
  onSaveRecord: (moduleName: string, record: ModuleRecord) => Promise<boolean>;
  onDeleteRecord: (moduleName: string, record: ModuleRecord) => void;
  onReadyToInvoice: (record: PublicCommitmentRecord) => Promise<boolean>;
  onOpenTender: (item: Tender) => void;
}) {
  const [tab, setTab] = useState<LicitacoesTab>("Radar");
  const [editingDocument,setEditingDocument]=useState<ModuleRecord|null>(null);
  const contracts = (modules.Certames ?? []) as PublicContractRecord[];
  const commitments = (modules.Empenhos ?? []) as PublicCommitmentRecord[];
  const documents = modules["Documentação / Habilitação"] ?? [];
  const audits = modules.Auditoria ?? [];
  const tabs: LicitacoesTab[] = ["Radar", "Habilitação e BDI", "Empenhos / Saldo Contratual", "Documentos", "Auditoria", "Dados Reais"];
  const publicAudit = audits.filter(item => /certame|empenho|licita|document|públic|public/i.test(`${item.name ?? ""} ${item.description ?? ""} ${item.category ?? ""}`));
  const realSets = [
    { label: "Certames", count: contracts.length, detail: "Registros contratuais persistidos no estado compartilhado" },
    { label: "Empenhos", count: commitments.length, detail: "Empenhos vinculados aos certames e faturamento" },
    { label: "Documentos", count: documents.length, detail: "Documentação / Habilitação cadastrada no ProAR" },
    { label: "Auditoria", count: audits.length, detail: "Eventos de rastreabilidade registrados pelo sistema" },
  ];
  return <section className="licitacoes-workspace">
    <header className="licitacoes-workspace-head">
      <div><span className="section-kicker"><Landmark size={13}/> LICITAÇÕES E CONTRATOS PÚBLICOS</span><p>Radar multifonte, execução contratual, documentos e rastreabilidade em um único módulo.</p></div>
    </header>
    <nav className="licitacoes-module-tabs" role="tablist" aria-label="Áreas do módulo Licitações">
      {tabs.map(item => <button key={item} type="button" role="tab" aria-selected={tab===item} className={tab===item?"active":""} onClick={()=>setTab(item)}>{item}</button>)}
    </nav>
    {tab==="Radar" && <BiddingModule catalog={catalog} company={company} trackingRecords={modules["Acompanhamento de licitações"]??[]} onSaveTracking={record=>onSaveRecord("Acompanhamento de licitações",record as ModuleRecord)} qualificationDocuments={documents} onManageDocuments={()=>setTab("Habilitação e BDI")} imported={modules["Oportunidades importadas"]??[]} onImport={record=>onSaveRecord("Oportunidades importadas",record as ModuleRecord)} onOpen={onOpenTender}/>}
    {tab==="Empenhos / Saldo Contratual" && <div className="licitacoes-tab-stack">
      <PublicContractsPanel records={contracts} customers={customers} onSave={record=>onSaveRecord("Certames",record as ModuleRecord)} onDelete={record=>onDeleteRecord("Certames",record as ModuleRecord)}/>
      <PublicCommitmentsPanel orders={orders} contracts={contracts} customers={customers.map(customer=>({name:customer.name,doc:customer.doc}))} commitments={commitments} onSave={record=>onSaveRecord("Empenhos",record as ModuleRecord)} onReadyToInvoice={onReadyToInvoice} onCancel={record=>onSaveRecord("Empenhos",record as ModuleRecord)}/>
    </div>}
    {tab==="Habilitação e BDI" && <><TenderLotSimulator key={company.id}/><ProcurementReadinessPanel documents={documents} compositions={modules["Composições de licitação"]??[]} onSave={(module,record)=>onSaveRecord(module,record as ModuleRecord)}/></>}
    {tab==="Documentos" && <section className="licitacoes-data-panel panel"><BiddingDocumentsWorkspace companyName={company.legalName}/><header><div><span className="section-kicker"><FileText size={13}/> HABILITAÇÃO</span><h3>Documentos</h3><p>Documentos reais já cadastrados em Documentação / Habilitação.</p></div><strong>{documents.length} registros</strong></header><div className="licitacoes-record-list">{documents.map(item=><article key={item.id}><div><b>{item.name}</b><small>{item.category || "Documento"} • {item.client || "PolarTech"}</small><p>{item.description || "Sem observação adicional."}</p></div><span>{item.status || "Cadastrado"}</span><div className="record-actions"><button title="Alterar documento" onClick={()=>setEditingDocument({...item})}><Edit3 size={14}/></button><button className="danger" title="Excluir / inativar documento" onClick={()=>onDeleteRecord("Documentação / Habilitação",item)}><Trash2 size={14}/></button></div></article>)}{!documents.length&&<div className="linked-empty"><FileText size={23}/><h4>Nenhum documento cadastrado</h4><p>Esta aba não cria dados fictícios. Cadastros reais aparecerão aqui após confirmação no banco.</p></div>}</div></section>}
    {tab==="Auditoria" && <section className="licitacoes-data-panel panel"><header><div><span className="section-kicker"><ShieldCheck size={13}/> RASTREABILIDADE</span><h3>Auditoria de Licitações</h3><p>Eventos relacionados a licitações, certames, empenhos e documentação.</p></div><strong>{publicAudit.length} eventos</strong></header><div className="licitacoes-record-list">{publicAudit.slice(0,250).map(item=><article key={item.id}><div><b>{item.name}</b><small>{item.createdAt || item.date || "Data não informada"} • {item.client || "Sistema"}</small><p>{item.description || "Evento registrado."}</p></div><span>{item.status || "Registrado"}</span></article>)}{!publicAudit.length&&<div className="linked-empty"><ShieldCheck size={23}/><h4>Sem eventos específicos de licitações</h4><p>A auditoria será preenchida pelas operações confirmadas no ProAR.</p></div>}</div></section>}
    {tab==="Dados Reais" && <section className="licitacoes-data-panel panel"><header><div><span className="section-kicker"><Database size={13}/> FONTE DE VERDADE</span><h3>Dados reais do módulo</h3><p>Visão somente leitura dos conjuntos carregados no estado compartilhado do ProAR. Resultados externos do Radar não são convertidos em cadastro automaticamente.</p></div><span className="real-data-badge"><CheckCircle2 size={14}/> Somente leitura</span></header><div className="licitacoes-real-grid">{realSets.map(item=><article key={item.label}><small>{item.label.toUpperCase()}</small><strong>{item.count}</strong><p>{item.detail}</p></article>)}</div><div className="bidding-safety-note"><ShieldCheck size={16}/><span><b>Integridade dos dados</b> Nenhum resultado encontrado nos portais públicos substitui Certames, Empenhos ou documentos existentes sem uma ação confirmada do usuário.</span></div></section>}
    {editingDocument&&<div className="modal-layer" role="dialog" aria-modal="true"><button className="modal-backdrop" aria-label="Fechar" onClick={()=>setEditingDocument(null)}/><div className="modal catalog-edit-modal"><div className="modal-head"><div><span>ALTERAR DOCUMENTO</span><h2>{editingDocument.name}</h2><p>Atualize os dados de habilitação sem criar um novo registro.</p></div><button onClick={()=>setEditingDocument(null)}><X size={18}/></button></div><div className="catalog-edit-form"><label>Nome<input value={editingDocument.name} onChange={event=>setEditingDocument({...editingDocument,name:event.target.value})}/></label><label>Categoria<input value={editingDocument.category||""} onChange={event=>setEditingDocument({...editingDocument,category:event.target.value})}/></label><label>Cliente / órgão<input value={editingDocument.client||""} onChange={event=>setEditingDocument({...editingDocument,client:event.target.value})}/></label><label>Situação<input value={editingDocument.status||""} onChange={event=>setEditingDocument({...editingDocument,status:event.target.value})}/></label><label className="wide">Observações<textarea value={editingDocument.description||""} onChange={event=>setEditingDocument({...editingDocument,description:event.target.value})}/></label></div><div className="modal-actions"><button className="outline-btn" onClick={()=>setEditingDocument(null)}>Cancelar</button><button className="primary-btn" onClick={async()=>{const ok=await onSaveRecord("Documentação / Habilitação",editingDocument);if(ok)setEditingDocument(null)}}><Save size={14}/> Salvar alterações</button></div></div></div>}
  </section>;
}

function BiddingModule({ onOpen, imported, onImport, qualificationDocuments, onManageDocuments, trackingRecords, onSaveTracking, company, catalog }: { catalog:import("@/lib/procurement/catalog-pricing").CatalogRecord[]; company:TenantCompany; trackingRecords:ModuleRecord[];onSaveTracking:(record:Record<string,unknown>&{id:string;name:string})=>Promise<boolean>; qualificationDocuments:ModuleRecord[]; onManageDocuments:()=>void; onOpen: (tender: Tender) => void; imported:ModuleRecord[];onImport:(record:Record<string,unknown>&{id:string;name:string})=>Promise<boolean> }) {
  const [diagnostics,setDiagnostics]=useState<RadarDiagnostic[]>([]);
  const [tenders,setTenders]=useState<Tender[]>([]); const [query,setQuery]=useState("");
  const [municipalityMode,setMunicipalityMode]=useState<"all"|"include"|"exclude">("all");
  const [selectedMunicipalities,setSelectedMunicipalities]=useState<string[]>([]);
  const [cityDirectory,setCityDirectory]=useState<Array<{name:string;uf:string;distance:number}>>([]);
  const [cityDirectoryRadius,setCityDirectoryRadius]=useState<number|null>(null);
  const [cityFilterText,setCityFilterText]=useState("");
  const [savedSearches,setSavedSearches]=useState<Array<{id:string;name:string;query:string;radius:number;municipalityMode:"all"|"include"|"exclude";selectedMunicipalities:string[];onlyOpen:boolean;searchHorizon:number;source:string;orderBy:"distancia"|"valor"}>>([]);
  const [saveSearchName,setSaveSearchName]=useState("");
  const [hvacScope,setHvacScope]=useState<"all"|HvacCategory>("all");
  const [regionalProgress,setRegionalProgress]=useState<{next:number|null;attempted:number;complete:number;total:number}|null>(null);
  const [regionalBusy,setRegionalBusy]=useState(false);
  const regionalAbort=useRef<AbortController|null>(null);
  const loadedRegionalKey=useRef("");
  const activeSearch=useRef<AbortController|null>(null);
  const [coverage,setCoverage]=useState<Record<string,any>|null>(null);
  const [searchRevision,setSearchRevision]=useState(0);
  const [onlyOpen,setOnlyOpen]=useState(true);const [searchHorizon,setSearchHorizon]=useState(366); const [source,setSource]=useState("Todos"); const [radius,setRadius]=useState(200); const [orderBy,setOrderBy]=useState<"distancia"|"valor">("distancia"); const [loading,setLoading]=useState(true); const [warning,setWarning]=useState(""); const [lastScan,setLastScan]=useState("");
  const [sourceLabel,setSourceLabel]=useState("Aguardando consulta oficial"); const [partial,setPartial]=useState(false);
  const [resultScope,setResultScope]=useState(""); const [searchEvidence,setSearchEvidence]=useState<RadarEvidence>("none"); const [lastAttempt,setLastAttempt]=useState("");
  const [selected,setSelected]=useState<Tender|null>(null); const [documents,setDocuments]=useState<TenderDocument[]>([]); const [documentLoading,setDocumentLoading]=useState(false); const [detailWarning,setDetailWarning]=useState("");
  const regionalKey=JSON.stringify([company.id,radius,query.trim(),source,onlyOpen,searchHorizon,municipalityMode,[...selectedMunicipalities].sort(),orderBy]);
  const load=async(monitor=true)=>{
    if(regionalAbort.current)return;
    setRegionalProgress(null);setLoading(true);setWarning("");setLastAttempt(new Date().toISOString());
    activeSearch.current?.abort();
    const controller=new AbortController();activeSearch.current=controller;const timeout=window.setTimeout(()=>controller.abort(),125000);
    try{
      const params=new URLSearchParams({raio_km:String(radius),termo:query.trim(),ordenar_por:orderBy,apenasAbertas:String(onlyOpen),dataFinal:new Date(Date.now()+searchHorizon*86400000).toISOString().slice(0,10),municipiosModo:municipalityMode,municipios:JSON.stringify(selectedMunicipalities)});
      if(source!=="Todos")params.set("portais",source);
      const url=monitor?`/api/licitacoes?${params}&monitor=1`:`/api/licitacoes?${params}`;
      const response=await fetch(url,{cache:"no-store",signal:controller.signal});
      let result=await response.json().catch(()=>({}));
      if(!response.ok||!Array.isArray(result.data))throw new Error(result.error||result.warning||`Consulta de licitações retornou resposta não confirmada (HTTP ${response.status}).`);
      let data=result.data;let effectiveWarning=result.warning||"";
      if(monitor&&(!data.length||radius>200)){
        const direct=await fetch(`/api/licitacoes?${params}`,{cache:"no-store",signal:controller.signal});
        const directResult=await direct.json().catch(()=>({}));
        if(direct.ok&&Array.isArray(directResult.data)){result=directResult;data=directResult.data;effectiveWarning=directResult.warning||"";}
        else{effectiveWarning=directResult.error||directResult.warning||`Consulta direta retornou HTTP ${direct.status} sem resultado confirmado.`;}
      }
      if(activeSearch.current!==controller)return;
      const evidence=radarEvidence(result);
      setDiagnostics(Array.isArray(result.sourceDiagnostics)?result.sourceDiagnostics:[]);
      setCoverage(result.coverage||null);loadedRegionalKey.current=regionalKey;
      setResultScope(regionalKey);setSearchEvidence(evidence);setTenders(data);
      setSourceLabel(String(result.source||"Fonte não confirmada"));
      setPartial(Boolean(result.partial)||evidence!=="confirmed");
      setWarning(effectiveWarning);
      const observedScan=typeof result.lastScan==="string"&&Number.isFinite(Date.parse(result.lastScan))?result.lastScan:"";
      setLastScan(evidence==="confirmed"?(observedScan||new Date().toISOString()):evidence==="snapshot"?observedScan:"");
    }catch(error){
      if(activeSearch.current!==controller)return;
      const timedOut=error instanceof DOMException&&error.name==="AbortError";
      // An interrupted refresh must not erase a compatible saved list. Never reuse data from another query.
      const preserve=resultScope===regionalKey&&searchEvidence!=="none"&&tenders.length>0;
      let cached:Record<string,any>|null=null;
      if(!preserve)try{const value=JSON.parse(localStorage.getItem(`proar:licitacoes:radar:v5:${company.id}`)||"null");if(value?.scope===regionalKey&&Array.isArray(value.data)&&value.data.length&&typeof value.lastScan==="string"&&Number.isFinite(Date.parse(value.lastScan)))cached=value;}catch{}
      setResultScope(regionalKey);setPartial(true);
      if(preserve||cached){
        loadedRegionalKey.current=regionalKey;setSearchEvidence("snapshot");setSourceLabel("Última lista salva · atualização não confirmada");
        if(cached){setTenders(cached.data);setLastScan(cached.lastScan);setDiagnostics(Array.isArray(cached.diagnostics)?cached.diagnostics:[]);setCoverage(cached.coverage||null);}
      }else{
        loadedRegionalKey.current="";setTenders([]);setDiagnostics([]);setCoverage(null);setSearchEvidence("none");setSourceLabel("Fonte não confirmada");setLastScan("");
      }
      setWarning(timedOut?"A consulta aos portais públicos excedeu 125 segundos e foi interrompida. Isso indica timeout ou indisponibilidade de uma fonte; tente novamente.":error instanceof Error?error.message:"Não foi possível consultar as licitações.");
    }finally{window.clearTimeout(timeout);if(activeSearch.current===controller){activeSearch.current=null;setLoading(false);}}
  };
  useEffect(()=>{
    setTenders([]);setDiagnostics([]);setCoverage(null);setLastScan("");setWarning("");setResultScope("");setSearchEvidence("none");setSourceLabel("Aguardando consulta oficial");
    const cacheKey=`proar:licitacoes:radar:v5:${company.id}`;
    try{
      const cached=JSON.parse(localStorage.getItem(cacheKey)||"null");
      if(cached&&cached.scope===regionalKey&&Array.isArray(cached.data)&&cached.data.length){
        setResultScope(cached.scope);setSearchEvidence("snapshot");setTenders(cached.data);setLastScan(cached.lastScan||"");setSourceLabel(cached.source||"Última busca salva");setPartial(true);setCoverage(cached.coverage||null);setDiagnostics(Array.isArray(cached.diagnostics)?cached.diagnostics:[]);setWarning("Última busca salva; atualizando fontes oficiais.");
      }
    }catch{}
    try{const searches=JSON.parse(localStorage.getItem(`proar:licitacoes:buscas:v1:${company.id}`)||"[]");if(Array.isArray(searches))setSavedSearches(searches);}catch{}
    void load(true);
    return()=>{const pending=activeSearch.current;activeSearch.current=null;pending?.abort();};
  },[company.id]);
  useEffect(()=>{
    if(!loading&&!regionalBusy&&resultScope===regionalKey&&searchEvidence!=="none"&&tenders.length)try{localStorage.setItem(`proar:licitacoes:radar:v5:${company.id}`,JSON.stringify({scope:resultScope,data:tenders,lastScan,source:sourceLabel,partial,coverage,diagnostics,warning,savedAt:new Date().toISOString()}));}catch{}
  },[loading,regionalBusy,resultScope,regionalKey,searchEvidence,tenders,lastScan,sourceLabel,partial,coverage,diagnostics,warning,company.id]);
  useEffect(()=>{if(searchRevision>0)void load(false);},[searchRevision]);
  useEffect(()=>{
    const controller=new AbortController();setCityDirectoryRadius(null);setCityDirectory([]);
    void fetch(`/api/licitacoes/cidades?raio_km=${radius}`,{cache:"no-store",signal:controller.signal}).then(response=>response.ok?response.json():null).then(result=>{
      if(!Array.isArray(result?.cities))return;
      const cities=result.cities as Array<{name:string;uf:string;distance:number}>;
      if(controller.signal.aborted)return;
      setCityDirectory(cities);setCityDirectoryRadius(radius);
      const available=new Set(cities.map(city=>`${city.name}|${city.uf}`));
      setSelectedMunicipalities(current=>current.filter(key=>available.has(key)));
    }).catch(()=>{});
    return()=>controller.abort();
  },[radius,company.id]);

  useEffect(()=>{setRegionalProgress(null);regionalAbort.current?.abort();},[regionalKey]);
  useEffect(()=>()=>regionalAbort.current?.abort(),[]);
  const scanRegional=async()=>{
    if(loading||regionalAbort.current||query.trim()||municipalityMode!=="all"||source!=="Todos")return;
    const previous=regionalProgress?.next===null?null:regionalProgress;
    let progress=previous;
    let offset=previous?.next??0;
    const controller=new AbortController();regionalAbort.current=controller;setRegionalBusy(true);setLastAttempt(new Date().toISOString());
    try{
      while(!controller.signal.aborted){
        const params=new URLSearchParams({raio_km:String(radius),regionalOffset:String(offset),apenasAbertas:String(onlyOpen),dataFinal:new Date(Date.now()+searchHorizon*86400000).toISOString().slice(0,10),municipiosModo:"all"});
        const requestBatch=async()=>{
          const requestController=new AbortController();
          const abort=()=>requestController.abort();
          controller.signal.addEventListener("abort",abort,{once:true});
          const timeout=window.setTimeout(abort,125000);
          try{
            if(controller.signal.aborted)throw new Error("Varredura interrompida.");
            const response=await fetch("/api/licitacoes?"+params,{cache:"no-store",signal:requestController.signal});
            const result=await response.json();
            if(!response.ok||!result.regionalBatch||!Array.isArray(result.data))throw new Error(result.error||"Lote municipal não confirmado.");
            return result;
          }finally{window.clearTimeout(timeout);controller.signal.removeEventListener("abort",abort);}
        };
        let result;
        try{result=await requestBatch();}catch(error){if(controller.signal.aborted)throw error;setWarning("Falha no lote municipal. Repetindo uma vez…");result=await requestBatch();}
        if(controller.signal.aborted)break;
        const batch=result.regionalBatch;
        if(!Number.isInteger(batch.attempted)||batch.attempted<0||!Number.isInteger(batch.total)||!Number.isInteger(batch.complete)||batch.complete<0||batch.complete>batch.attempted||(batch.nextOffset!==null&&(!Number.isInteger(batch.nextOffset)||batch.nextOffset<=offset||batch.nextOffset>batch.total)))throw new Error("Progresso inválido recebido da consulta.");
        const sameFilters=loadedRegionalKey.current===regionalKey;
        loadedRegionalKey.current=regionalKey;
        setTenders(current=>Array.from(new Map([...(sameFilters?current:[]),...result.data as Tender[]].map(t=>[tenderIdentity(t),t])).values()).sort((a,b)=>(a.distanciaMirassol??Infinity)-(b.distanciaMirassol??Infinity)));
        setDiagnostics(current=>[...(sameFilters?current:[]),...(Array.isArray(result.sourceDiagnostics)?result.sourceDiagnostics:[])]);
        progress={next:batch.nextOffset,attempted:(progress?.attempted??0)+batch.attempted,complete:(progress?.complete??0)+batch.complete,total:batch.total};
        setRegionalProgress(progress);setResultScope(regionalKey);setSearchEvidence(current=>radarEvidence(result)==="confirmed"||sameFilters&&current==="confirmed"?"confirmed":radarEvidence(result));setSourceLabel("Varredura municipal PNCP · resultados acumulados");setCoverage(null);setPartial(true);if(radarEvidence(result)==="confirmed")setLastScan(new Date().toISOString());
        if(batch.nextOffset===null){setWarning(progress.complete<progress.total?"Varredura municipal finalizada com cobertura parcial. Confira as fontes com falha.":"Varredura municipal PNCP concluída; a cobertura dos demais portais é independente.");break;}
        offset=batch.nextOffset;
        setWarning("Varredura municipal em andamento; resultados acumulados.");
        await new Promise<void>(resolve=>window.setTimeout(resolve,1200));
      }
    }catch(error){if(!controller.signal.aborted)setWarning((error instanceof Error?error.message:"Falha na varredura municipal.")+" Retome a varredura para tentar novamente o lote pendente.");}
    finally{if(regionalAbort.current===controller){regionalAbort.current=null;setRegionalBusy(false);}}
  };
  const openDetail=async(item:Tender)=>{setSelected(item);setDocuments([]);setDetailWarning(""); if(!item.orgaoEntidade?.cnpj||!item.anoCompra||!item.sequencialCompra){setDetailWarning("Esta fonte não informou todos os identificadores necessários para consultar os detalhes e anexos automaticamente. Use o portal de origem.");return;}setDocumentLoading(true);try{const identifiers={cnpj:item.orgaoEntidade.cnpj,ano:String(item.anoCompra),sequencial:String(item.sequencialCompra)};const detailResponse=await fetch(`/api/licitacoes?${new URLSearchParams({detail:"1",...identifiers})}`,{cache:"no-store"});const detailResult=await detailResponse.json();if(detailResult.warning)setDetailWarning(detailResult.warning);if(detailResponse.ok&&detailResult.data)setSelected(current=>current?{...current,...detailResult.data}:current);const response=await fetch(`/api/licitacoes?${new URLSearchParams({documents:"1",...identifiers})}`,{cache:"no-store"});const result=await response.json();if(!response.ok)throw new Error(result.error||"Falha ao consultar documentos");setDocuments(Array.isArray(result.data)?result.data:[]);if(result.warning)setDetailWarning(result.warning);}catch(error){setDetailWarning(error instanceof Error?error.message:"Não foi possível consultar edital e anexos.");}finally{setDocumentLoading(false);}};
  // A API é a fonte de verdade da pesquisa: ela normaliza termos, aplica raio, fonte e ordenação.
  // Não refiltrar por texto no navegador evita perder resultados como “ar-condicionado” ao buscar “ar condicionado”.
  const scopeMatches=resultScope===regionalKey;
  const currentDiagnostics=scopeMatches?diagnostics:[];
  const currentCoverage=scopeMatches?coverage:null;
  const sourceHealth=Object.values(currentDiagnostics.reduce<Record<string,RadarDiagnostic>>((summary,item)=>{
    const base=item.source.split(" · ")[0].replace(/-(?:SP|MG|MS|PR|GO)(?:-.*)?$/i,"");
    const suffix=item.mode==="direct"?" · direto":item.mode==="pncp_bridge"?" · via PNCP":"";
    const label=`${base}${suffix}`;
    const prior=summary[label];
    const errors=[prior?.error,item.error].filter(Boolean);
    const details=[prior?.detail,item.detail].filter(Boolean);
    summary[label]={...item,source:label,count:(prior?.count??0)+(item.count??0),status:prior?prior.status==="ok"&&item.status==="ok"?"ok":"error":item.status,error:errors.length?[...new Set(errors)].join("; "):undefined,detail:details.length?[...new Set(details)].join(" "):undefined};
    return summary;
  },{}));
  const scopedTenders=(scopeMatches?tenders:[]).filter(item=>{
    const closing=item.dataEncerramentoProposta?new Date(item.dataEncerramentoProposta).getTime():Number.NaN;
    return hvacRelevant(item.objetoCompra??"")&&(typeof item.distanciaMirassol==="number"&&Number.isFinite(item.distanciaMirassol)&&item.distanciaMirassol<=radius)&&(!onlyOpen||(item.validationStatus!=="history"&&Number.isFinite(closing)&&closing>Date.now()));
  });
  const visible=scopedTenders.filter(item=>hvacScope==="all"||hvacCategory(item.objetoCompra??"")===hvacScope);
  const queryState=radarQueryState({loading:loading||regionalBusy,filtersChanged:!scopeMatches,evidence:searchEvidence,partial,warning});
  const queryCopy=radarQueryCopy(queryState,visible.length);
  const categorySummaries=([{id:"servicos",label:"Serviços de climatização"},{id:"equipamentos",label:"Equipamentos e materiais"},{id:"revisao",label:"Relevância a conferir"}] as const).map(category=>{const items=scopedTenders.filter(t=>hvacCategory(t.objetoCompra??"")===category.id);return {...category,count:items.length,total:items.reduce((sum,t)=>sum+(Number.isFinite(t.valorTotalEstimado)?t.valorTotalEstimado!:0),0)};});
  const sources=["Todos","PNCP","Portal Municipal","Compras.gov.br","BEC-SP","Portal de Compras Públicas","BLL Compras","Licitações-e"];
  const filteredCityDirectory=cityDirectory.filter(city=>`${city.name} ${city.uf}`.toLocaleLowerCase("pt-BR").includes(cityFilterText.trim().toLocaleLowerCase("pt-BR")));
  const saveSearch=()=>{
    const name=saveSearchName.trim();
    if(!name)return;
    const entry={id:crypto.randomUUID(),name,query,radius,municipalityMode,selectedMunicipalities:[...selectedMunicipalities],onlyOpen,searchHorizon,source,orderBy};
    const next=[entry,...savedSearches.filter(item=>item.name.toLocaleLowerCase("pt-BR")!==name.toLocaleLowerCase("pt-BR"))].slice(0,15);
    setSavedSearches(next);setSaveSearchName("");
    try{localStorage.setItem(`proar:licitacoes:buscas:v1:${company.id}`,JSON.stringify(next));}catch{}
  };
  const applySavedSearch=(entry:typeof savedSearches[number])=>{
    setQuery(entry.query);setRadius(entry.radius);setMunicipalityMode(entry.municipalityMode);setSelectedMunicipalities(entry.selectedMunicipalities||[]);
    setOnlyOpen(entry.onlyOpen);setSearchHorizon(entry.searchHorizon);setSource(entry.source);setOrderBy(entry.orderBy);
    setSearchRevision(value=>value+1);
  };
  const deleteSavedSearch=(id:string)=>{
    const next=savedSearches.filter(item=>item.id!==id);setSavedSearches(next);
    try{localStorage.setItem(`proar:licitacoes:buscas:v1:${company.id}`,JSON.stringify(next));}catch{}
  };
  const toggleMunicipality=(key:string)=>setSelectedMunicipalities(current=>current.includes(key)?current.filter(item=>item!==key):[...current,key]);
  return <section className="bidding-restored"><TenderAssistant key={company.id} tenders={visible} queryState={queryState} onOpen={item=>void openDetail(item as Tender)}/><TenderRadarTools diagnostics={currentDiagnostics} lastScan={scopeMatches?lastScan:""} query={query} radius={radius} imported={imported} onSave={onImport} onOpen={record=>void openDetail(record as Tender)}/><div className="bidding-hero"><div><span className="section-kicker"><Landmark size={12}/> MONITOR DE OPORTUNIDADES</span><h2>Licitações públicas</h2><p>Pesquisa fontes públicas conectadas, aplica o raio desde Mirassol/SP e mostra quais fontes responderam. Conectores diretos variam conforme disponibilidade de cada portal.</p></div><div><span><Zap size={16}/><b>Monitor automático ativo</b><small>Base Mirassol/SP • raio configurável até 1.000 km</small></span><button onClick={()=>void load(false)} disabled={loading||regionalBusy}><RefreshCw size={15}/>{loading?"Buscando...":"Buscar agora"}</button></div></div><div className="bidding-query-health" role="status"><span className={queryState==="pending"?"loading":queryState==="available"?"online":"warning"}>{queryCopy.title}</span><small>{queryCopy.count}</small><small>Base Mirassol/SP · raio selecionado: {radius} km · portal: {source}</small><small>Fonte da lista: {scopeMatches?sourceLabel:"Aguardando busca dos filtros selecionados"}</small><small>{scopeMatches&&lastScan?`Dados de ${new Date(lastScan).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}`:"Dados ainda não datados"}{scopeMatches&&lastAttempt?` · última tentativa ${new Date(lastAttempt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}`:""}</small></div><div className="bidding-filters panel"><label><Search size={16}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="HVAC completo: deixe vazio; ou busque município, processo, PMOC..."/></label><select value={source} onChange={event=>setSource(event.target.value)}>{sources.map(item=><option key={item}>{item}</option>)}</select><select value={radius} onChange={event=>setRadius(Number(event.target.value))} aria-label="Raio desde Mirassol">{[25,50,100,150,200,250,400,600,800,1000].map(km=><option key={km} value={km}>Até {km} km</option>)}</select><select value={orderBy} onChange={event=>setOrderBy(event.target.value as "distancia"|"valor")} aria-label="Ordenar resultados"><option value="distancia">Mais próximos</option><option value="valor">Maior valor</option></select><button onClick={()=>void load(false)} disabled={loading||regionalBusy}><Filter size={14}/> Aplicar busca</button></div>{warning&&<div className="bidding-warning"><AlertTriangle size={15}/>{warning}</div>}<section className="panel procurement-radar-panel" aria-label="Filtros, cobertura e resultados da busca de licitações">
      <div className="procurement-filter-row">
        <label>Municípios na área<select value={municipalityMode} onChange={event=>setMunicipalityMode(event.target.value as "all"|"include"|"exclude")}><option value="all">Todas as cidades no raio</option><option value="include">Somente cidades selecionadas</option><option value="exclude">Todas, exceto selecionadas</option></select></label>
        <label>Prazo de propostas<select value={searchHorizon} onChange={event=>setSearchHorizon(Number(event.target.value))}><option value={30}>Próximos 30 dias</option><option value={90}>Próximos 90 dias</option><option value={366}>Próximos 12 meses</option></select></label>
        <label className="procurement-checkbox"><input type="checkbox" checked={onlyOpen} onChange={event=>setOnlyOpen(event.target.checked)}/> Somente prazos em aberto</label>
        <button type="button" className="primary-btn procurement-search-button" disabled={loading||regionalBusy} onClick={()=>void load(false)}><Search size={15}/>{loading?"Buscando fontes...":"Buscar oportunidades"}</button>      </div>
      <div className="panel" style={{padding:12,display:"grid",gap:8}}>
        <label>Tipo de oportunidade<select aria-label="Tipo de oportunidade HVAC" value={hvacScope} onChange={event=>setHvacScope(event.target.value as "all"|HvacCategory)}><option value="all">Todas de climatização (inclui revisão)</option><option value="servicos">Instalação, manutenção, PMOC e serviços</option><option value="equipamentos">Equipamentos, materiais e acessórios</option><option value="revisao">Objetos mistos / relevância a conferir</option></select></label>
        <div className="bidding-summary">{categorySummaries.map(category=><article key={category.id}><button type="button" className="outline-btn" aria-pressed={hvacScope===category.id} onClick={()=>setHvacScope(current=>current===category.id?"all":category.id)}>{category.label}</button><small>{queryState==="available"||category.count?category.count+" carregada(s)":"A confirmar"}</small><strong>{queryState==="available"||category.count?category.total.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}):"—"}</strong><small>Soma dos valores estimados informados na lista</small></article>)}</div><b>Varredura individual por município • PNCP</b><small>Consulta automática em lotes de três municípios, do mais próximo ao mais distante. Mantenha esta tela aberta; resultados são acumulados e é possível interromper e retomar.</small>
        {regionalProgress&&<div role="status">{regionalProgress.attempted} de {regionalProgress.total} municípios tentados • {regionalProgress.complete} com todas as modalidades consultadas sem erro ou corte<progress style={{width:"100%"}} value={regionalProgress.attempted} max={regionalProgress.total||1}/></div>}
        <button type="button" className="outline-btn" disabled={loading||regionalBusy||!!query.trim()||municipalityMode!=="all"||source!=="Todos"} onClick={()=>void scanRegional()}>{regionalBusy?"Varredura automática em andamento…":regionalProgress?.next===null?"Reiniciar varredura municipal":regionalProgress?"Retomar varredura automática":"Iniciar varredura automática"}</button>
        {regionalBusy&&<button type="button" className="outline-btn" onClick={()=>regionalAbort.current?.abort()}>Interromper consulta</button>}
        <small>Disponível com todos os municípios, todos os portais e campo de pesquisa vazio. Não representa cobertura direta de todos os portais.</small>
      </div><p className="procurement-help">Base geográfica: Mirassol/SP • {cityDirectoryRadius===radius?`${cityDirectory.length} município(s)`:"Municípios a confirmar"} no raio de {radius} km • distâncias aproximadas. A busca consulta fontes públicas conectadas e filtra os resultados pela área escolhida.</p>
      <div className="procurement-saved-searches">
        <div className="procurement-save-form"><input value={saveSearchName} onChange={event=>setSaveSearchName(event.target.value)} placeholder="Nome para salvar esta busca"/><button className="outline-btn" disabled={!saveSearchName.trim()} onClick={saveSearch}><Save size={14}/>Salvar busca</button></div>
        <select aria-label="Abrir busca salva" defaultValue="" onChange={event=>{const entry=savedSearches.find(item=>item.id===event.target.value);if(entry)applySavedSearch(entry);event.target.value="";}}><option value="">Abrir busca salva…</option>{savedSearches.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
        {savedSearches.map(item=><span className="procurement-saved-chip" key={item.id}><button onClick={()=>applySavedSearch(item)}>{item.name}</button><button aria-label={`Excluir busca ${item.name}`} onClick={()=>deleteSavedSearch(item.id)}><X size={12}/></button></span>)}
      </div>
      <details className="procurement-city-picker">
        <summary><span><MapPin size={16}/>Selecionar cidades</span><b>{municipalityMode==="all"?"Todas no raio":`${selectedMunicipalities.length} selecionada(s)`}</b></summary>
        <div className="procurement-city-tools"><input value={cityFilterText} onChange={event=>setCityFilterText(event.target.value)} placeholder="Filtrar cidades por nome ou UF"/><button className="outline-btn" onClick={()=>setSelectedMunicipalities(cityDirectory.map(city=>`${city.name}|${city.uf}`))}>Selecionar todas</button><button className="outline-btn" onClick={()=>setSelectedMunicipalities([])}>Limpar seleção</button><span>{filteredCityDirectory.length} exibida(s)</span></div>
        <div className="procurement-city-list">{filteredCityDirectory.map(city=>{const key=`${city.name}|${city.uf}`;return <label key={key}><input type="checkbox" checked={selectedMunicipalities.includes(key)} onChange={()=>toggleMunicipality(key)}/><span>{city.name}/{city.uf}</span><small>{city.distance} km</small></label>})}</div>
        <small className="procurement-help">A busca abrange municípios cadastrados na base geográfica dos estados SP, MG, MS, PR e GO. A seleção limita os resultados; ela não altera a cidade de origem.</small>
      </details>
      <div className="procurement-coverage">
        <header><div><b>Cobertura das fontes</b><small>{currentCoverage?.municipalitiesWithResults??"—"} de {currentCoverage?.municipalitiesInRadius??(cityDirectoryRadius===radius?cityDirectory.length:"—")} municípios com resultados · {currentCoverage?.sourceRuns??(currentDiagnostics.length||"—")} consultas registradas</small><small>{currentCoverage?.radiusKm?`Raio dos dados: ${currentCoverage.radiusKm} km`:`Raio selecionado: ${radius} km (cobertura a confirmar)`}</small></div><span className={queryState==="available"?"healthy":"attention"}>{queryCopy.title}</span></header>
        <div className="procurement-source-grid">{sourceHealth.map((item,index)=><article key={item.source+index}><span className={item.status==="ok"?"source-state ok":"source-state failed"}>{item.status==="ok"?"Respondeu":"Atenção"}</span><b>{item.source.replace(" · via PNCP","")}</b><small>{item.mode==="direct"?"Consulta direta":item.mode==="pncp_bridge"?"Identificada pelo PNCP":"Fonte oficial"} • {item.count} resultado(s)</small>{item.detail&&<small>{item.detail}</small>}{item.error&&<small className="source-error">{item.error}</small>}</article>)}</div>
        <p className="procurement-help">O PNCP e o Compras.gov.br são consultados por dados públicos. Portais como BLL e sistemas municipais aparecem como consulta direta somente quando o conector está configurado; publicação encontrada via PNCP é identificada como ponte, não como varredura direta.</p>
      </div>
      <div className="procurement-results-head"><div><b>Oportunidades encontradas</b><small>{queryCopy.count} · ordenação selecionada: {orderBy==="distancia"?"distância":"valor estimado"}</small></div><a href="https://pncp.gov.br/app/editais" target="_blank" rel="noreferrer">Abrir PNCP</a></div>
      <div className="procurement-results-table"><table><thead><tr><th>Município / distância</th><th>Processo e objeto</th><th>Prazo</th><th>Fonte e situação</th><th></th></tr></thead><tbody>{visible.slice(0,100).map((item,index)=><tr key={item.numeroControlePNCP||item.sourceExternalId||item.linkSistemaOrigem||index}><td><b>{item.unidadeOrgao?.municipioNome||"Município pendente"}/{item.unidadeOrgao?.ufSigla||"—"}</b><small>{item.distanciaMirassol!==undefined?`${item.distanciaMirassol} km de Mirassol`:"Distância não confirmada"}</small></td><td><b>{item.modalidadeNome||"Modalidade não informada"} {item.numeroCompra||item.numeroControlePNCP||""}</b><small>{item.objetoCompra||"Objeto não informado"}</small></td><td>{item.dataEncerramentoProposta?new Date(item.dataEncerramentoProposta).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Prazo a confirmar"}<small>{item.validationStatus==="active_confirmed"?"Prazo futuro confirmado":item.validationStatus==="history"?"Prazo encerrado / histórico":"Conferir prazo na origem"}</small></td><td><b>{item.sourcePortal||"PNCP"}</b><small>{item.situacaoCompraNome||"Situação não informada"}</small></td><td><button type="button" className="outline-btn" onClick={()=>void openDetail(item)}>Ver edital</button></td></tr>)}</tbody></table>{visible.length>100&&<p>Mostrando 100 de {visible.length} resultados; os demais continuam no acompanhamento abaixo.</p>}{!visible.length&&<p role="status">{queryCopy.emptyDetail}</p>}</div>
    </section><TenderPipelinePanel company={{name:company.legalName,cnpj:company.cnpj,address:company.address,email:company.email}} tenders={visible} queryState={queryState} records={trackingRecords.filter(record=>{const tender=record.tracking?.tender;return !!tender&&typeof tender.distanciaMirassol==="number"&&tender.distanciaMirassol<=radius&&(hvacScope==="all"||hvacCategory(tender.objetoCompra??"")===hvacScope);})} documents={qualificationDocuments} diagnostics={currentDiagnostics} onSave={record=>onSaveTracking(record)} onOpen={item=>void openDetail(item)}/><details className="panel"><summary style={{padding:16,cursor:"pointer",fontWeight:600}}>Análise de edital com IA, portais e ferramentas de apoio</summary><BiddingOperationsWorkspace catalog={catalog} key={company.id} companyDefaults={{name:company.legalName,cnpj:company.cnpj,address:company.address,email:company.email}} documents={qualificationDocuments} onManageDocuments={onManageDocuments} diagnostics={currentDiagnostics} tenders={visible} onOpen={item=>{void openDetail(item);onOpen(item);}}/></details><div className="bidding-summary"><article><small>OPORTUNIDADES CARREGADAS</small><strong>{queryState==="available"||visible.length?visible.length:"—"}</strong></article><article><small>RAIO DESDE MIRASSOL</small><strong>{radius} km</strong></article><article><small>DATA DOS DADOS</small><strong>{scopeMatches&&lastScan?new Date(lastScan).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"A confirmar"}</strong></article></div>{loading&&<div className="bidding-loading"><RefreshCw size={24}/>Consultando os portais públicos...</div>}{selected&&<div className="modal-layer tender-detail-layer" role="dialog" aria-modal="true"><button className="modal-backdrop" aria-label="Fechar" onClick={()=>setSelected(null)}/><div className="modal tender-detail-modal"><div className="modal-head"><div><span>FICHA DA LICITAÇÃO</span><h2>{selected.modalidadeNome||"Licitação pública"}</h2><p>{selected.numeroControlePNCP||"Número PNCP não informado"}</p></div><button onClick={()=>setSelected(null)}><X size={18}/></button></div><div className="tender-detail-grid"><label className="wide"><small>OBJETO</small><strong>{selected.objetoCompra||"Não informado"}</strong></label><label><small>ÓRGÃO</small><strong>{selected.orgaoEntidade?.razaoSocial||"Não informado"}</strong></label><label><small>CNPJ DO ÓRGÃO</small><strong>{selected.orgaoEntidade?.cnpj||"Não informado"}</strong></label><label><small>UNIDADE</small><strong>{selected.unidadeOrgao?.nomeUnidade||"Não informada"}</strong></label><label><small>MUNICÍPIO</small><strong>{selected.unidadeOrgao?.municipioNome||"Não informado"}/{selected.unidadeOrgao?.ufSigla||""}</strong></label><label><small>PUBLICAÇÃO</small><strong>{selected.dataPublicacaoPncp?new Date(selected.dataPublicacaoPncp).toLocaleString("pt-BR"):"Não informada"}</strong></label><label><small>ENCERRAMENTO</small><strong>{selected.dataEncerramentoProposta?new Date(selected.dataEncerramentoProposta).toLocaleString("pt-BR"):"Não informado"}</strong></label><label><small>VALOR ESTIMADO</small><strong>{selected.valorTotalEstimado!==undefined?`R$ ${selected.valorTotalEstimado.toLocaleString("pt-BR",{minimumFractionDigits:2})}`:"Não informado pela fonte"}</strong></label><label><small>DISTÂNCIA</small><strong>{selected.distanciaMirassol!==undefined?`${selected.distanciaMirassol} km de Mirassol`:"A confirmar"}</strong></label></div><section className="tender-documents"><header><div><FileText size={17}/><span><b>Histórico de alterações oficiais</b><small>Conferência por identificador PNCP; ausência de resposta não confirma cancelamento.</small></span></div></header><p>Situação informada: {selected.situacaoCompraNome||"Não confirmada"} • Última conferência direta do monitor: {selected.officialCheckedAt?new Date(selected.officialCheckedAt).toLocaleString("pt-BR"):"Não registrada"}</p>{selected.officialCheckError&&<p role="status">{selected.officialCheckError}</p>}{selected.changeHistory?.length?selected.changeHistory.map((event,index)=><article key={index}><span><b>{event.summary}</b><small>{new Date(event.at).toLocaleString("pt-BR")}</small></span></article>):<p>Nenhuma mudança registrada nesta ficha.</p>}</section><section className="tender-documents"><header><div><FileText size={17}/><span><b>Histórico de anexos oficiais</b><small>Monitoramento de metadados; não compara o conteúdo integral dos PDFs.</small></span></div></header><p>Última conferência da lista: {selected.attachmentCheckedAt?new Date(selected.attachmentCheckedAt).toLocaleString("pt-BR"):"Não registrada"}</p>{selected.attachmentError&&<p role="status">{selected.attachmentError}</p>}{selected.attachmentHistory?.length?selected.attachmentHistory.map((event,index)=><article key={index}><span><b>{event.kind} • {event.title}</b><small>{new Date(event.at).toLocaleString("pt-BR")} • {event.detail}</small></span></article>):<p>Nenhuma alteração de anexos registrada nesta ficha.</p>}</section><section className="tender-documents"><header><div><FileText size={17}/><span><b>Edital e documentos</b><small>Documentos oficiais vinculados à contratação.</small></span></div>{documentLoading&&<RefreshCw size={16}/>}</header>{detailWarning&&<div className="bidding-warning"><AlertTriangle size={14}/>{detailWarning}</div>}{documents.length?<div>{documents.map((doc,index)=>{const url=doc.url||doc.uri;return <article key={`${doc.sequencialDocumento||index}-${doc.titulo||"documento"}`}><span><b>{doc.titulo||doc.tipoDocumentoNome||`Documento ${index+1}`}</b><small>{doc.tipoDocumentoNome||"Documento PNCP"}{doc.dataPublicacaoPncp?` • ${new Date(doc.dataPublicacaoPncp).toLocaleDateString("pt-BR")}`:""}</small></span>{url&&<a href={url} target="_blank" rel="noreferrer"><FileText size={14}/> Baixar / abrir</a>}</article>})}</div>:!documentLoading&&<p className="tender-no-docs">Nenhum documento retornado automaticamente. O portal de origem continua disponível abaixo.</p>}</section><div className="modal-actions"><button className="outline-btn" onClick={()=>setSelected(null)}>Fechar</button><TenderPortalLinks tender={selected}/></div></div></div>}</section>;
}

type SaleItem = { id: string; name: string; code: string; price: number; basePrice?: number; tablePrices?: ProductTablePrices; wholesalePrice?: number; wholesaleMinimumQuantity?: number; kind: "Produto" | "Serviço"; unit: string; image?: string; description?: string; category?:string; barcode?:string; sku?:string; stock?:number };
type CartItem = SaleItem & { quantity: number; priceOverride?: true; priceOverrideReason?: string; catalogUnitValue?: number };
type PdvResume = {cart:CartItem[];discount:number;customer:string;location:HierarchySelection|null;unit:string;payment:string;payments:{method:string;amount:number}[];priceTable:string;terms?:PdvTerms};

function SalesPDV({ btgTestAllowed, customers, structures, records, sales, receivables, accounts, orderOwners, onSettle, canSettle, onSave, onDelete, draftStoreKey, onSyncDraft, canEdit, canAdjustPrice, canApproveMargin, bankAvailable }: { btgTestAllowed:boolean;receivables?:ModuleRecord[];accounts:ModuleRecord[];orderOwners:ServiceOrder[];onSettle:(command:OperationalCommand)=>Promise<void>;canSettle:boolean;customers: Customer[]; structures: ModuleRecord[]; records: ModuleRecord[]; sales: ModuleRecord[]; onSave: (record: ModuleRecord) => Promise<boolean>; onDelete: (record: ModuleRecord) => void; draftStoreKey:string; onSyncDraft:(command:OperationalCommand,isMounted:()=>boolean)=>Promise<void>; canEdit:boolean; canAdjustPrice:boolean; canApproveMargin:boolean; bankAvailable:boolean }) {
  const [drafts,setDrafts]=useState<PdvDraft<PdvResume>[]>([]);
  const [draftStoreAvailable,setDraftStoreAvailable]=useState(false);
  const [currentDraft,setCurrentDraft]=useState("");
  const [networkOnline,setNetworkOnline]=useState(true);
  const online=bankAvailable&&networkOnline;
  const [syncing,setSyncing]=useState("");
  const saleBusy=useRef(false);
  const pdvMounted=useRef(false);
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    const refreshDrafts=()=>{
      try{setDrafts(readPdvDrafts<PdvResume>(localStorage,draftStoreKey));setDraftStoreAvailable(true);}
      catch{setDraftStoreAvailable(false);}
    };
    const updateConnection=()=>setNetworkOnline(navigator.onLine);
    const syncTabs=(event:StorageEvent)=>{if(event.key===draftStoreKey)refreshDrafts();};
    pdvMounted.current=true;refreshDrafts();updateConnection();
    window.addEventListener("storage",syncTabs);window.addEventListener("online",updateConnection);window.addEventListener("offline",updateConnection);
    return ()=>{pdvMounted.current=false;window.removeEventListener("storage",syncTabs);window.removeEventListener("online",updateConnection);window.removeEventListener("offline",updateConnection);};
  },[draftStoreKey]);
  const [salesView, setSalesView] = useState<"nova" | "historico" | "caixa">("nova");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [undoneLine,setUndoneLine]=useState<CartItem|null>(null);
  const cartHeadingRef=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(!undoneLine)return;
    const timer=window.setTimeout(()=>setUndoneLine(null),5000);
    return ()=>window.clearTimeout(timer);
  },[undoneLine]);
  const [search, setSearch] = useState("");
  const [catalogCategory,setCatalogCategory]=useState("Todos");
  const [activeTab, setActiveTab] = useState<"itens" | "cliente" | "pagamento" | "opcoes">("itens");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [discount, setDiscount] = useState(0);
  const [customer, setCustomer] = useState("");
  const [saleLocation,setSaleLocation]=useState<HierarchySelection | null>(null);
  const [unit, setUnit] = useState("");
  const [payment, setPayment] = useState("PIX");
  const [terms, setTerms] = useState<PdvTerms>(DEFAULT_PDV_TERMS);
  const [payments, setPayments] = useState<PdvPayment[]>([]);
  const [priceTable, setPriceTable] = useState<PdvPriceTable>("Padrão");
  const [selectedItemId, setSelectedItemId] = useState("");
  const [recentItemId, setRecentItemId] = useState("");
  const [pdvNotice, setPdvNotice] = useState<{ message: string; tone: FeedbackTone } | null>(null);
  const setNotice = (message: string, tone: FeedbackTone = inferFeedbackTone(message)) =>
    setPdvNotice(message ? { message, tone } : null);
  const [fullScreen, setFullScreen] = useState(false);
  const [mobileOsLink,setMobileOsLink]=useState("");
  const [scannerOpen,setScannerOpen]=useState(false);
  const scannerVideoRef=useRef<HTMLVideoElement>(null);
  const [scannerNotice,setScannerNotice]=useState("");
  const [paymentNotice,setPaymentNotice]=useState("");
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>({});
  const [priceEdit,setPriceEdit]=useState<{id:string;value:number;reason:string}|null>(null);
  const [editingSale, setEditingSale] = useState<ModuleRecord | null>(null);
  const [receivableSale,setReceivableSale]=useState<ModuleRecord|null>(null);
  const pdvRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if(window.matchMedia("(min-width: 768px) and (pointer: fine)").matches)searchRef.current?.focus({preventScroll:true});
  },[]);
  const quickSaleCatalog: SaleItem[] = records.filter(item => (item.kind === "Produto" || item.kind === "Serviço") && item.status !== "Inativo").map(item => ({ id:item.id, name:item.name, code:item.id, price:item.value ?? 0, basePrice:item.value ?? 0, tablePrices:item.tablePrices, wholesalePrice:item.wholesalePrice, wholesaleMinimumQuantity:item.wholesaleMinimumQuantity, kind:item.kind!, unit:item.unitOfMeasure || (item.kind === "Serviço" ? "serviço" : "un"), image:item.catalogImage, description:item.description, category:item.category?.trim(), barcode:item.barcode, sku:item.sku, stock:item.stockCurrent }));
  const catalogCategories=[...new Set(quickSaleCatalog.map(item=>item.category).filter((x):x is string=>Boolean(x)&&!["Todos","Produtos","Serviços"].includes(x!)))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
  const normalizeSaleSearch=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
  const [pdvShowAll,setPdvShowAll]=useState(false);
  const pdvPicks=pdvQuickPicks(quickSaleCatalog,sales,12);
  const filteredCatalog = quickSaleCatalog.filter(item => (catalogCategory==="Todos"||catalogCategory==="Produtos"&&item.kind==="Produto"||catalogCategory==="Serviços"&&item.kind==="Serviço"||item.category===catalogCategory)
    && normalizeSaleSearch(`${item.name} ${item.code} ${item.kind} ${item.category||""} ${item.barcode||""} ${item.sku||""}`).includes(normalizeSaleSearch(search)));
  const visibleCatalog=pdvVisibleCatalog({filtered:filteredCatalog,quickPicks:pdvPicks,search,category:catalogCategory,showAll:pdvShowAll});
  const subtotal = centsToMoney(cart.reduce((sum, item) => sum + moneyToCents(item.price * item.quantity), 0));
  const mobileSale = typeof window !== "undefined" && (window.location.pathname==="/mobile" || window.location.pathname.startsWith("/mobile/"));
  const effectiveDiscount = centsToMoney(moneyToCents(mobileSale ? allowedMobileDiscount(discount,subtotal,5,false) : discount));
  const markupRisk=quoteMarginWarnings(cart.map(item=>({id:item.id,quantity:item.quantity,unitPrice:item.price})),records,effectiveDiscount);
  const recoverableCart=useMemo(()=>cart.map(({id,quantity})=>({id,quantity})),[cart]);
  const cartRecovery=usePdvCartRecovery(draftStoreKey,canEdit&&!mobileSale&&!editingSale&&!currentDraft,recoverableCart,priceTable);
  const availableCartCopies=cartRecovery.rows.filter(copy=>copy.id!==cartRecovery.currentId()&&!drafts.some(draft=>draft.id===copy.id)&&!sales.some(sale=>sale.id===copy.id));

  const shutdownCamera=useRef<()=>void>(()=>{});
  useEffect(()=>()=>shutdownCamera.current(),[scannerOpen]);
  const startMobileScan=async()=>{
    const video=scannerVideoRef.current;
    if(!video)return;
    if(!barcodeScannerSupported()){setScannerNotice("Leitura automática indisponível. Use a busca ou um leitor USB.");return;}
    shutdownCamera.current();
    const attempt={cancelled:false};
    shutdownCamera.current=()=>{attempt.cancelled=true;};
    try{
      const stop=await openRearCamera(video);
      if(attempt.cancelled){stop();return;}
      setScannerNotice("Aponte a câmera para o código.");
      let looking=false;
      const timer=window.setInterval(async()=>{
        if(looking||attempt.cancelled)return;
        looking=true;
        try{
          const hit=await scanBarcodeFromVideo(video);
          if(!hit||attempt.cancelled)return;
          setSearch(hit.value);setScannerOpen(false);
          setNotice("Código lido. Confira o item antes de adicionar.");
          shutdownCamera.current();requestAnimationFrame(()=>searchRef.current?.focus());
        }catch{/* sem leitura, tente o próximo quadro */}
        finally{looking=false;}
      },650);
      const timeout=window.setTimeout(()=>{shutdownCamera.current();setScannerNotice("Tempo de leitura encerrado. Tente novamente ou use a busca.");},45000);
      shutdownCamera.current=()=>{attempt.cancelled=true;clearInterval(timer);clearTimeout(timeout);stop();};
    }catch(error){if(!attempt.cancelled)setScannerNotice(error instanceof Error?error.message:"Não foi possível iniciar a câmera.");}
  };
  const prepareMobilePayment=()=>{try{const intent=createMobilePaymentIntent(editingSale?.id||`VENDA-${Date.now()}`,total,payment==="PIX"?"PIX":payment==="Dinheiro"?"Dinheiro":"Cartão");setPaymentNotice(paymentStatusLabel(intent.status))}catch(error){setPaymentNotice(error instanceof Error?error.message:"Não foi possível preparar o pagamento.")}};
  const total = Math.max(0, centsToMoney(moneyToCents(subtotal) - moneyToCents(effectiveDiscount)));
  const breakdown = summarizePdvPayments(payments,total);
  const {immediate:immediateValue,deferred,remaining,change,overpaid:nonCashOverpayment}=breakdown;
  const hasTerm=payments.some(item=>item.method===PDV_TERM_METHOD);
  const validatedTerms=pdvTermsFrom(terms);
  const termSchedule=deferred>0&&validatedTerms?pdvTermSchedule(deferred,validatedTerms,editingSale?.pdvTermStartDate):[];
  const termLocked=Boolean(editingSale?.pdvTermStartDate);
  const paymentHeadingRef=useRef<HTMLHeadingElement>(null);
  const openPaymentPanel=()=>{
    setActiveTab("pagamento");
    requestAnimationFrame(()=>{
      paymentHeadingRef.current?.focus({preventScroll:true});
      paymentHeadingRef.current?.scrollIntoView({block:"nearest"});
    });
  };
  const addPayment=(method:string)=>{
    setPayment(method);
    setPayments(current=>current.some(item=>item.method===method)?current:[...current,{method,amount:summarizePdvPayments(current,total).remaining}]);
  };
  const customerId=customer?(saleLocation?.customerId||(editingSale?.client===customer?editingSale.customerId:undefined)):undefined;
  const selectedCustomer=customerId?customers.find(item=>item.id===customerId):findUniqueRegistrationName(customers,customer);
  const marginSale={value:total,priceTable,purchaseItems:cart.map(item=>({id:item.id,kind:item.kind,quantity:item.quantity,unitValue:item.price,priceOverride:item.priceOverride,catalogUnitValue:item.catalogUnitValue}))};
  const marginRisk=pdvMarginRequirement(marginSale,records);
  const marginNeedsApproval=marginRisk.required&&(!editingSale||pdvNeedsReview(editingSale.status)||pdvMarginTerms(marginSale)!==pdvMarginTerms({...editingSale,customerId:undefined,structureId:undefined})||(selectedCustomer?.id||"")!==(editingSale.customerId||"")||(saleLocation?.structureId||(editingSale.client===customer?editingSale.structureId:undefined)||"")!==(editingSale.structureId||""));
  const customerUnits=selectedCustomer?customerStructures(selectedCustomer.name,[selectedCustomer],structures):[];
  const creditSummary=(()=>{
    if(!receivables||!selectedCustomer)return null;
    const orderOwner=new Map(orderOwners.map(row=>[row.id,row.customerId]));
    const saleOwner=new Map(sales.map(row=>[row.id,row.customerId]));
    return customerReceivableSummary(receivables,selectedCustomer.id,row=>row.customerId||(row.saleId?saleOwner.get(row.saleId):undefined)||(row.serviceOrderId?orderOwner.get(row.serviceOrderId):undefined)||findUniqueRegistrationName(customers,row.client)?.id);
  })();
  useEffect(() => {
    if (customer && !customerUnits.some(item => item.name === unit)) setUnit(customerUnits[0]?.name ?? "");
  }, [customer, customerUnits, unit]);

  const priceEditActive=Boolean(priceEdit&&cart.some(item=>item.id===priceEdit.id));
  const openSalePrice = () => canEdit&&(!editingSale||pdvNeedsReview(editingSale.status))&&!saving&&!syncing;
  const mayAdjustPrice = (item:CartItem) => openSalePrice()&&canAdjustPrice&&item.kind==="Produto";
  const defaultLinePrice=(item:CartItem)=>{
    const current=quickSaleCatalog.find(row=>row.id===item.id);
    const catalog=current??item;
    return resolvePdvUnitPrice(catalog,item.quantity,priceTable).unitPrice;
  };
  const choosePriceTable=(value:string)=>{
    const next=normalizePdvPriceTable(value);
    if(!next||next===priceTable||!openSalePrice())return;
    setPriceTable(next);
    setPriceEdit(null);
    setCart(current=>current.map(item=>{
      const catalog=quickSaleCatalog.find(row=>row.id===item.id)??item;
      const price=resolvePdvUnitPrice(catalog,item.quantity,next).unitPrice;
      return {...item,basePrice:catalog.basePrice,tablePrices:catalog.tablePrices,
        price:item.priceOverride?item.price:price,catalogUnitValue:item.priceOverride?price:undefined};
    }));
    if(cart.length)setNotice("Tabela aplicada ao carrinho. Confira os valores e os pagamentos antes de finalizar.");
  };
  const openPriceEdit=(item:CartItem)=>{
    if(mayAdjustPrice(item))setPriceEdit({id:item.id,value:item.price,reason:item.priceOverrideReason??""});
  };
  const applyPriceEdit=(item:CartItem,restore=false)=>{
    if(restore ? !openSalePrice() : (!mayAdjustPrice(item)||priceEdit?.id!==item.id))return;
    const original=defaultLinePrice(item);
    const value=restore?original:(priceEdit?.value??0);
    if(!restore&&!validPdvUnitPrice(value)){setNotice("Informe um preço unitário maior que zero e com até duas casas decimais.");return;}
    const adjusted=moneyToCents(value)!==moneyToCents(original);
    const reason=adjusted?normalizePdvPriceOverrideReason(priceEdit?.reason):"";
    if(adjusted&&!reason){setNotice("Informe o motivo interno do ajuste (8 a 240 caracteres).");return;}
    setCart(current=>current.map(row=>row.id===item.id?{...row,price:value,priceOverride:adjusted?true:undefined,priceOverrideReason:reason||undefined,catalogUnitValue:adjusted?original:undefined}:row));
    setPriceEdit(null);
    setNotice(adjusted?"Preço ajustado só nesta venda. Confira o total e os pagamentos.":"Preço do catálogo aplicado no carrinho.");
  };
  const markRecentItem = (id: string) => {
    setRecentItemId(id);
    window.setTimeout(() => setRecentItemId(current => current === id ? "" : current), 1500);
  };
  const addItem = (item: SaleItem, quantity = 1) => {
    if(undoneLine?.id===item.id)setUndoneLine(null);
    setQuantityDrafts(current=>current[item.id]===undefined?current:Object.fromEntries(Object.entries(current).filter(([key])=>key!==item.id)));
    setCart(current => {
    const existing = current.find(record => record.id === item.id);
    const nextQuantity = (existing?.quantity || 0) + quantity;
    const basePrice = item.basePrice ?? item.price;
    const resolved = resolvePdvUnitPrice(item,nextQuantity,priceTable);
    if (existing) return [{ ...existing, ...item, basePrice, price:existing.priceOverride?existing.price:resolved.unitPrice, quantity:nextQuantity }, ...current.filter(record => record.id !== item.id)];
    return [{ ...item, basePrice, price:resolved.unitPrice, quantity:nextQuantity } , ...current];
    });
    setSelectedItemId(item.id); markRecentItem(item.id);
  };
  const launchCommand = () => {
    const command = search.trim();
    if (!command) return;
    const match = command.match(/^(\d+(?:[.,]\d+)?)\s*(?:x|\*)\s*(.+)$/i);
    const quantity = match ? Number(match[1].replace(",", ".")) : 1;
    const term=normalizeSaleSearch(match?.[2]??command);
    const item=quickSaleCatalog.find(record=>[record.code,record.sku,record.barcode].some(value=>value&&normalizeSaleSearch(value)===term))
      ?? filteredCatalog.find(record=>normalizeSaleSearch(`${record.code} ${record.name} ${record.sku||""} ${record.barcode||""}`).includes(term))
      ?? quickSaleCatalog.find(record=>normalizeSaleSearch(`${record.code} ${record.name}`).includes(term));
    if (!item) { setNotice("Produto ou serviço não encontrado."); return; }
    addItem(item, quantity);
    setSearch("");
  };
  const formatQuantity = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  const clearQuantityEntry=(id:string)=>setQuantityDrafts(current=>current[id]===undefined?current:Object.fromEntries(Object.entries(current).filter(([key])=>key!==id)));
  const removeCartLine=(id:string)=>{
    const line=cart.find(item=>item.id===id);
    if(!line||saving||syncing)return;
    setCart(current=>current.filter(item=>item.id!==id));
    clearQuantityEntry(id);
    if(priceEdit?.id===id)setPriceEdit(null);
    if(selectedItemId===id)setSelectedItemId("");
    if(!editingSale||pdvNeedsReview(editingSale.status))setUndoneLine(line);
  };
  const undoCartRemoval=()=>{
    const line=undoneLine;
    if(!line||saving||syncing)return;
    setUndoneLine(null);
    const catalog=quickSaleCatalog.find(item=>item.id===line.id);
    if(!catalog){setNotice("O item não está mais disponível no catálogo.");return;}
    const reference=resolvePdvUnitPrice(catalog,line.quantity,priceTable).unitPrice;
    setCart(current=>current.some(item=>item.id===line.id)?current:[{...line,...catalog,price:line.priceOverride?line.price:reference,catalogUnitValue:line.priceOverride?reference:undefined},...current]);
    setSelectedItemId(line.id);markRecentItem(line.id);
  };
  const changeQuantity = (id: string, amount: number) => {
    const item=cart.find(row=>row.id===id);
    if(!item||saving||syncing)return;
    if(Math.round((item.quantity+amount)*1000)<=0){removeCartLine(id);return;}
    clearQuantityEntry(id);
    setCart(current=>current.map(row=>{
      if(row.id!==id)return row;
      const quantity=Math.round((row.quantity+amount)*1000)/1000;
      const resolved=resolvePdvUnitPrice(row,quantity,priceTable);
      return {...row,quantity,price:row.priceOverride?row.price:resolved.unitPrice};
    }).filter(row=>row.quantity>0));
  };
  const typeQuantity = (id: string, raw: string) => {
    setQuantityDrafts(current => ({ ...current, [id]: raw }));
    const quantity = Number(raw.trim().replace(",", "."));
    if (Number.isFinite(quantity) && quantity > 0) setCart(current => current.map(item => {if(item.id!==id)return item;const resolved=resolvePdvUnitPrice(item,quantity,priceTable);return {...item,price:item.priceOverride?item.price:resolved.unitPrice,quantity:Math.round(quantity*1000)/1000};}));
  };
  const confirmQuantity = (item: CartItem) => {
    const raw = quantityDrafts[item.id];
    const quantity = raw === undefined ? item.quantity : Number(raw.trim().replace(",", "."));
    setQuantityDrafts(current => ({ ...current, [item.id]: Number.isFinite(quantity) && quantity > 0 ? formatQuantity(Math.round(quantity * 1000) / 1000) : formatQuantity(item.quantity) }));
  };
  const resetSale=()=>{
    cartRecovery.clear();
    setUndoneLine(null);
    setPriceEdit(null);setCart([]);setQuantityDrafts({});setDiscount(0);setPayments([]);setPayment("PIX");setTerms(DEFAULT_PDV_TERMS);setPriceTable("Padrão");setCustomer("");setSaleLocation(null);setUnit("");setActiveTab("itens");setEditingSale(null);setCurrentDraft("");
  };
  const makeDraft=(row:string,attempted=false):PdvDraft<PdvResume>=>{
    const proposal={items:cart.map(item=>({id:item.id,quantity:item.quantity,unitPrice:item.price,priceOverride:item.priceOverride,priceOverrideReason:item.priceOverrideReason})),customerId:selectedCustomer?.id||"",structureId:saleLocation?.structureId||"",discount:effectiveDiscount,paymentMethod:breakdown.net[0]?.method||payment,plannedPayments:enteredPdvPayments(payments),priceTable,...(hasTerm?{terms}:{})};
    const form={cart:cart.map(item=>({...item,image:undefined})),discount,customer,location:saleLocation,unit,payment,payments:enteredPdvPayments(payments),priceTable,...(hasTerm?{terms}:{})};
    return {id:row,updatedAt:new Date().toISOString(),proposal,form,attempted};
  };
  const restoreWorkingCart=(copy:PdvCartBackup)=>{
    if(!canEdit||mobileSale||saleBusy.current||editingSale||currentDraft||cart.length||drafts.some(item=>item.id===copy.id)||sales.some(sale=>sale.id===copy.id))return;
    const restored:CartItem[]=[];
    for(const line of copy.lines){
      const item=quickSaleCatalog.find(row=>row.id===line.id);
      if(!item){setNotice("Um item da cópia não está no catálogo disponível. A cópia foi preservada; atualize o catálogo antes de retomar.");return;}
      restored.push({...item,quantity:line.quantity,price:resolvePdvUnitPrice(item,line.quantity,copy.priceTable).unitPrice});
    }
    cartRecovery.adopt(copy.id);
    setPriceTable(copy.priceTable);setCart(restored);setQuantityDrafts({});setActiveTab("itens");
    setNotice("Itens retomados. Confira preços e selecione cliente e pagamento novamente. Nenhuma venda foi confirmada.");
  };
  const saveLocalDraft=()=>{
    if(!canEdit||!cart.length||editingSale||mobileSale)return;
    if(priceEditActive){setNotice("Aplique ou cancele a edição do preço antes de salvar.");return;}
    if(customer&&!selectedCustomer?.id){setNotice("Confira o cadastro do cliente antes de salvar o rascunho.");return;}
    const row=currentDraft||cartRecovery.currentId()||newPdvDraftId();
    try{
      setDrafts(storePdvDraft(localStorage,draftStoreKey,makeDraft(row),row));
      resetSale();
      setNotice("Rascunho salvo neste computador. Nenhum pagamento, estoque ou nota foi confirmado.");
    }catch(error){setNotice(error instanceof Error?error.message:"Não foi possível salvar o rascunho neste navegador.");}
  };
  const resumeDraft=(row:PdvDraft<PdvResume>,replacePrices=false)=>{
    if(!canEdit||row.attempted||saleBusy.current)return;
    if(cart.length&&currentDraft!==row.id&&!window.confirm("Abrir este rascunho e descartar o carrinho atual não salvo?"))return;
    cartRecovery.detach();
    const {form}=row;
    const draftTable=normalizePdvPriceTable(row.proposal.priceTable)??"Padrão";
    const refreshed=replacePrices?form.cart.map(item=>{
      const catalogItem=quickSaleCatalog.find(current=>current.id===item.id);
      if(!catalogItem)return item;
      const price=resolvePdvUnitPrice(catalogItem,item.quantity,draftTable).unitPrice;
      return {...catalogItem,quantity:item.quantity,price:item.priceOverride?item.price:price,priceOverride:item.priceOverride,priceOverrideReason:item.priceOverrideReason,catalogUnitValue:item.priceOverride?price:undefined};
    }):form.cart;
    setUndoneLine(null);setPriceEdit(null);setEditingSale(null);setCurrentDraft(row.id);setCart(refreshed);setQuantityDrafts({});setDiscount(form.discount);setCustomer(form.customer);
    setSaleLocation(form.location);setUnit(form.unit);setPayment(form.payment);setPayments(form.payments);setTerms(form.terms??DEFAULT_PDV_TERMS);setPriceTable(draftTable);setSalesView("nova");setActiveTab("itens");
    setNotice(replacePrices?"Confira os preços atualizados e salve o rascunho antes de sincronizar.":"Rascunho aberto. Salve para manter as alterações neste computador.");
  };
  const syncDraft=async(row:PdvDraft<PdvResume>)=>{
    if(!canEdit||!online||!navigator.onLine||saleBusy.current||currentDraft===row.id)return;
    saleBusy.current=true;setSyncing(row.id);
    try{
      const stored=readPdvDrafts<PdvResume>(localStorage,draftStoreKey).find(item=>item.id===row.id);
      if(!stored)throw Error("Rascunho não encontrado neste navegador.");
      const pending={...stored,attempted:true};
      setDrafts(storePdvDraft(localStorage,draftStoreKey,pending,row.id));
      try{await onSyncDraft(pdvDraftCommand(pending),()=>pdvMounted.current);}
      catch(error){
        // Only a definitive server business rejection allows editing this payload.
        if(error instanceof Error&&"editable" in error&&error.editable)setDrafts(storePdvDraft(localStorage,draftStoreKey,{...pending,attempted:false},row.id));
        throw error;
      }
      try{setDrafts(storePdvDraft<PdvResume>(localStorage,draftStoreKey,null,row.id));}catch{/* Same ID can be retried if local cleanup failed. */}
      setNotice("Pedido localizado ou sincronizado. Confira a situação no Histórico. Nenhum pagamento ou documento fiscal foi confirmado por esta consulta.");
    }catch(error){setNotice(error instanceof Error?error.message:"Não foi possível confirmar o envio. Tente novamente com o mesmo rascunho.");}
    finally{saleBusy.current=false;setSyncing("");}
  };
  const finishSale = async () => {
    if(!canEdit||saleBusy.current)return;
    if(priceEditActive){setNotice("Aplique ou cancele a edição do preço antes de finalizar.");return;}
    if(!online||!navigator.onLine){setNotice("Sem conexão. Use “Salvar rascunho neste computador”. Nenhum pedido ou pagamento foi confirmado.", "warning");return;}
    if(currentDraft){setNotice("Salve as alterações do rascunho e sincronize o pedido antes de finalizar.");return;}
    if (!cart.length) {
      setNotice("Adicione pelo menos um item à venda.");
      return;
    }
    if (remaining > 0) { setNotice(`Falta informar R$ ${remaining.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}.`); setActiveTab("pagamento"); return; }
    if (nonCashOverpayment) { setNotice("Valor informado superior ao total da venda. Ajuste o pagamento.", "warning"); setActiveTab("pagamento"); return; }
    if (!breakdown.valid) { setNotice("Confira os valores informados em cada forma de pagamento."); setActiveTab("pagamento"); return; }
    if (deferred>0&&!termSchedule.length) { setNotice("Confira o número de parcelas e os dias de vencimento da venda a prazo."); setActiveTab("pagamento"); return; }
    if (deferred>0&&!selectedCustomer?.id) { setNotice("Selecione um cliente cadastrado antes de finalizar a venda a prazo."); setActiveTab("cliente"); return; }
    if (selectedCustomer?.financialStatus === "Bloqueado") { setNotice("Cliente bloqueado pelo financeiro. A venda não pode ser concluída."); return; }
    if (selectedCustomer?.creditLimit && (selectedCustomer.balancePosted ?? 0) + total > selectedCustomer.creditLimit && breakdown.net.some(entry=>entry.method==="Boleto")) { setNotice("Limite de crédito excedido para venda a prazo. Solicite liberação do financeiro."); return; }
    if(customer&&!selectedCustomer?.id){setNotice("Confira o cadastro do cliente antes de concluir o pedido.");return;}
    const recoverable=!editingSale&&!mobileSale;
    const saleId=editingSale?.id??(recoverable?(cartRecovery.currentId()||newPdvDraftId()):`VEN-${Date.now().toString().slice(-6)}`);
    const sale: ModuleRecord = {
      ...(editingSale ?? {}), id:saleId, name:`Venda • ${customer || "Consumidor final"}`, client:customer || "Consumidor final", unit, paymentMethod:breakdown.net[0]?.method||payment, pdvPayments:breakdown.net, priceTable, pdvTerms:deferred>0?validatedTerms??undefined:undefined, value:total, status:pdvNeedsReview(editingSale?.status) ? "Pedido confirmado" : editingSale?.status || "Pedido confirmado", category:"Venda PDV", description:`Subtotal R$ ${subtotal.toLocaleString("pt-BR",{minimumFractionDigits:2})} • desconto R$ ${effectiveDiscount.toLocaleString("pt-BR",{minimumFractionDigits:2})}`, serviceOrderId:mobileOsLink || undefined, purchaseItems:cart.map(item=>({id:item.id,productId:item.id,description:item.name,quantity:item.quantity,unitValue:item.price,kind:item.kind,priceOverride:item.priceOverride,priceOverrideReason:item.priceOverrideReason,catalogUnitValue:item.catalogUnitValue,priceRule:item.priceOverride?"Preço ajustado no PDV":resolvePdvUnitPrice(item,item.quantity,priceTable).priceRule})), createdAt:editingSale?.createdAt ?? new Date().toLocaleString("pt-BR"), date:editingSale?.date ?? new Date().toISOString().slice(0,10),
    };
    Object.assign(sale,saleLocation || (editingSale && editingSale.client===customer ? {} : {customerId:undefined,structureId:undefined,unitId:undefined,sectorId:undefined,roomId:undefined,sector:undefined,room:undefined}));
    if(selectedCustomer?.id)sale.customerId=selectedCustomer.id;
    // Only the authenticated approving manager may explicitly authorize this
    // exception. A local draft never carries the reason or approval proof.
    if(marginNeedsApproval){
      if(!canApproveMargin){setNotice("Margem abaixo da política. Solicite ao gestor a confirmação da venda. O carrinho foi preservado.","warning");return;}
      const review=pdvMarginRequirement(sale,records);
      const reason=pdvMarginReason(window.prompt(review.reason+" Total: "+total.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})+". Informe o motivo da autorização gerencial (10 a 240 caracteres)."));
      if(!reason){setNotice("Autorização gerencial não registrada. Venda não confirmada.","warning");return;}
      sale.pdvMarginApprovalReason=reason;
      sale.pdvMarginApprovalBasis=review.fingerprint;
    }
    if(pdvNeedsReview(editingSale?.status)&&!window.confirm(deferred>0
      ? (immediateValue>0?"Você conferiu o valor pago no ato? ":"")+"Confirma a venda e os vencimentos informados? Nenhuma nota fiscal será emitida."
      : "Você conferiu o recebimento por um meio independente (app bancário, maquininha ou caixa)? O ProAR não verificou o pagamento nem emitirá nota fiscal."))return;
    saleBusy.current=true;setSaving(true);
    try{
      if(recoverable){
        try{setDrafts(storePdvDraft(localStorage,draftStoreKey,makeDraft(saleId,true),saleId));cartRecovery.discard(saleId);}
        catch{setNotice("Não foi possível gravar a cópia de segurança neste computador. Não enviamos o pedido; mantenha o carrinho aberto.");return;}
      }
      if(!await onSave(sale)){
        if(recoverable){resetSale();setNotice("Banco não confirmou o pedido. Use “Conferir envio” para recuperar a mesma venda sem duplicar.", "warning");}
        else setNotice("O pedido não foi confirmado. Seus itens continuam no carrinho; confira o histórico antes de tentar novamente.", "error");
        return;
      }
      if(recoverable)try{setDrafts(storePdvDraft<PdvResume>(localStorage,draftStoreKey,null,saleId));}catch{/* Recovery remains safe under the same order ID. */}
      resetSale();
      setNotice(deferred>0
        ? `Pedido ${sale.id} confirmado. Confira as parcelas em Contas a receber.`
        : `Pedido ${sale.id} confirmado no sistema. Nenhuma nota fiscal foi emitida nesta etapa.`);
    }catch{
      if(recoverable){resetSale();setNotice("Resultado inconclusivo. Recuperação disponível em “Conferir envio”, com o mesmo identificador.", "warning");}
      else setNotice("O pedido não foi confirmado. Confira o histórico antes de tentar novamente.", "error");
    }
    finally{saleBusy.current=false;setSaving(false);}
  };
  const editSavedSale = (sale: ModuleRecord) => {
    if(!canEdit||!online||saleBusy.current){setNotice("O histórico é somente leitura sem conexão.");return;}
    if(cart.length&&!window.confirm("Abrir este pedido e descartar o carrinho atual não salvo?"))return;
    cartRecovery.detach();
    setUndoneLine(null);setPriceEdit(null);setCurrentDraft("");setSalesView("nova");setPayments(pdvNeedsReview(sale.status)?[]:sale.pdvPayments??[]);setTerms(sale.pdvTerms??DEFAULT_PDV_TERMS);setPriceTable(sale.priceTable??"Padrão");setQuantityDrafts({});
    setSaleLocation(null); setEditingSale(sale); setCustomer(sale.client === "Consumidor final" ? "" : sale.client); setUnit(sale.unit || ""); setPayment(sale.paymentMethod || "PIX");
    const match = sale.description?.match(/desconto R\$ ([\d.,]+)/i); setDiscount(match ? Number(match[1].replace(".","").replace(",",".")) || 0 : 0);
    setCart((sale.purchaseItems ?? []).map(item => ({ id:item.productId || item.id, name:item.description, code:item.productId || item.id, price:item.unitValue, priceOverride:item.priceOverride,priceOverrideReason:item.priceOverrideReason,catalogUnitValue:item.catalogUnitValue, quantity:item.quantity, kind:item.kind === "Serviço" ? "Serviço" : "Produto", unit:records.find(record => record.id === (item.productId || item.id))?.unitOfMeasure || "un" })));
    setActiveTab("itens"); setNotice(pdvNeedsReview(sale.status)
      ? `Pedido ${sale.id} aguarda conferência. ${sale.pdvPaymentIntent?.length ? "Indicações não verificadas: "+sale.pdvPaymentIntent.map(item=>item.method+" "+item.amount.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})).join(", ")+". " : ""}Confira o valor pago no ato, se houver, e confirme a condição combinada com o cliente.`
      : `Editando ${sale.id}. Ajuste os itens e clique em “Atualizar pedido”.`);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "F1") { event.preventDefault(); setActiveTab("cliente"); }
      if (event.key === "F2") { event.preventDefault(); setShortcutsOpen(value => !value); }
      if (event.key === "F3") { event.preventDefault(); setActiveTab("opcoes"); }
      if (event.key === "F4") { event.preventDefault(); setActiveTab("pagamento"); }
      if (event.key === "F5") { event.preventDefault(); setSalesView("historico"); }
      if (event.key === "F6") { event.preventDefault(); setActiveTab("itens"); requestAnimationFrame(()=>searchRef.current?.focus()); }
      if (event.key === "F7") { event.preventDefault(); setActiveTab("pagamento"); }
      if (event.key === "F8" && salesView==="nova") { event.preventDefault(); if (selectedItemId) removeCartLine(selectedItemId); }
      if (event.key === "F9") { event.preventDefault(); if (cart.length && window.confirm("Cancelar a venda atual?")) { resetSale(); setSelectedItemId(""); setNotice("Venda atual cancelada. Nenhum histórico foi alterado."); } }
      if (event.key === "F10") { event.preventDefault(); setActiveTab("opcoes"); }
      if (event.key === "F11") { event.preventDefault(); setNotice("Vendedor: usuário atual."); }
      if (event.key === "F12") { event.preventDefault(); setSalesView("nova"); setShortcutsOpen(false); }
      if (event.key === "Escape") setShortcutsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const toggleFullScreen = async () => {
    if (!document.fullscreenElement) { await pdvRef.current?.requestFullscreen(); setFullScreen(true); }
    else { await document.exitFullscreen(); setFullScreen(false); }
  };
  return <section className={`pdv-page pdv-polartech pdv-counter ${fullScreen ? "pdv-fullscreen" : ""}`} ref={pdvRef}>
    <header className="pdv-counter-bar">
      <div className="pdv-counter-identity"><span className="pdv-counter-icon"><ShoppingBag size={19} aria-hidden="true"/></span><span>Ponto de venda</span></div>
      <nav className="sales-mode-tabs" aria-label="Áreas do PDV">
        <button type="button" className={salesView==="nova"?"active":""} aria-current={salesView==="nova"?"page":undefined} onClick={()=>setSalesView("nova")}>Nova venda</button>
        <button type="button" className={salesView==="historico"?"active":""} aria-current={salesView==="historico"?"page":undefined} onClick={()=>setSalesView("historico")}>Histórico</button>
        <button type="button" className={salesView==="caixa"?"active":""} aria-current={salesView==="caixa"?"page":undefined} onClick={()=>setSalesView("caixa")}>Caixa</button>
      </nav>
      <div className="pdv-counter-tools">
        <span className="pdv-connection" data-online={online}><i aria-hidden="true"/>{online?"Conectado":networkOnline?"Em contingência":"Sem conexão"}</span>
        {salesView==="nova"&&<div className="pdv-shortcuts">
          <button type="button" aria-label={fullScreen?"Sair da tela cheia":"Maximizar PDV"} title={fullScreen?"Sair da tela cheia":"Maximizar PDV"} onClick={()=>void toggleFullScreen()}><Grid2X2 size={16}/></button>
          <button type="button" aria-label="Atalhos do PDV" title="Atalhos do PDV (F2)" onClick={()=>setShortcutsOpen(true)}><Keyboard size={17}/></button>
        </div>}
      </div>
    </header>
    {!mobileSale&&(!online||!draftStoreAvailable||drafts.length>0)&&<div className="panel pdv-notice pdv-offline-strip" role="region" aria-label="Rascunhos locais do PDV">
      <div><strong>{online?"Rascunhos locais":"PDV sem conexão"}</strong><p>{draftStoreAvailable?"Rascunhos ficam neste computador e não entram no caixa nem confirmam Pix, cartão, estoque ou nota.": "O armazenamento do navegador está indisponível. Não feche a tela se houver itens no carrinho."}</p></div>
      {drafts.map(row=><div className="row-actions" key={row.id}><span>{row.form.customer||"Consumidor final"} · {row.proposal.items.length} item(ns) · {new Date(row.updatedAt).toLocaleString("pt-BR")} {row.attempted?"· envio a conferir":""}</span><button className="outline-btn" type="button" disabled={!canEdit||!!syncing||row.attempted} onClick={()=>resumeDraft(row)}>Retomar</button><button className="outline-btn" type="button" disabled={!canEdit||!online||!!syncing||row.attempted} onClick={()=>resumeDraft(row,true)}>Recarregar preços</button><button className="outline-btn" type="button" disabled={!canEdit||!online||!!syncing||currentDraft===row.id} onClick={()=>void syncDraft(row)}>{syncing===row.id?"Conferindo…":row.attempted?"Conferir envio":"Sincronizar pedido"}</button><button className="outline-btn" type="button" disabled={!canEdit||!!syncing||row.attempted||currentDraft===row.id} onClick={()=>{if(window.confirm("Descartar este rascunho deste computador?"))try{setDrafts(storePdvDraft<PdvResume>(localStorage,draftStoreKey,null,row.id));}catch{setNotice("Não foi possível descartar o rascunho.");}}}>Descartar</button></div>)}
    </div>}
    {!mobileSale&&!editingSale&&!currentDraft&&canEdit&&availableCartCopies.length>0&&<section className="panel pdv-notice" aria-label="Itens de carrinhos recuperáveis"><strong>Retomar carrinho interrompido</strong><p>O ProAR guarda itens e quantidades neste aparelho por 48 horas. Cliente e pagamento não são guardados nesta cópia.</p>{availableCartCopies.slice(0,5).map(copy=><div className="row-actions" key={copy.id}><span>{copy.lines.length} item(ns) • {new Date(copy.updatedAt).toLocaleString("pt-BR")}</span><button type="button" className="outline-btn" disabled={!!cart.length||saving||!!syncing} onClick={()=>restoreWorkingCart(copy)}>Retomar itens</button><button type="button" className="outline-btn" disabled={saving||!!syncing} onClick={()=>{if(window.confirm("Descartar esta cópia dos itens neste aparelho?"))cartRecovery.discard(copy.id);}}>Descartar cópia</button></div>)}</section>}
    {cartRecovery.error&&<p className="pdv-notice pdv-counter-notice" data-tone="error" role="alert"><AlertTriangle aria-hidden="true" size={17}/><span>Não foi possível manter uma cópia automática deste carrinho. Não feche a tela antes de salvar o rascunho.</span></p>}
    {pdvNotice && <div className="pdv-notice pdv-counter-notice" data-tone={pdvNotice.tone} role={pdvNotice.tone === "error" ? "alert" : "status"}>
      {pdvNotice.tone === "success" ? <CheckCircle2 aria-hidden="true" size={17}/> :
        pdvNotice.tone === "warning" || pdvNotice.tone === "error" ? <AlertTriangle aria-hidden="true" size={17}/> : <Info aria-hidden="true" size={17}/>}
      <span>{pdvNotice.message}</span>
      <button type="button" aria-label="Fechar aviso" onClick={() => setNotice("")}><X size={15}/></button>
    </div>}
    {salesView === "historico" ? <CommercialRecordsManager title="Vendas" records={sales} onEdit={editSavedSale} onDelete={onDelete} onReceivables={receivables?setReceivableSale:undefined}/> : salesView === "caixa" ? <div className="panel pdv-cash-panel"><h3>Caixa</h3><p>Total das vendas confirmadas no caixa, sem incluir os valores a prazo. Consulte as baixas dessas parcelas em Financeiro.</p><strong>R$ {centsToMoney(sales.filter(item=>!/cancelad/i.test(item.status||"") && !pdvNeedsReview(item.status)).reduce((sum,item)=>sum+Math.max(0,moneyToCents(item.value??0)-moneyToCents(pdvTermAmount(item.pdvPayments))),0)).toLocaleString("pt-BR",{minimumFractionDigits:2})}</strong></div> : <>
    {(mobileSale||scannerOpen)&&<div className="pdv-command">{mobileSale&&<div className="pdv-mobile-actions"><button onClick={()=>setScannerOpen(v=>!v)}><ScanBarcode size={15}/> Ler código</button><label>Vincular OS<input value={mobileOsLink} onChange={e=>setMobileOsLink(e.target.value)} placeholder="OS-0001"/></label>{cart.length>0&&<button onClick={()=>{const txt=receiptText({id:editingSale?.id||"VENDA",customer:customer||"Consumidor final",total,payment,items:cart.map(i=>({name:i.name,quantity:i.quantity}))});window.open(whatsappReceiptUrl(selectedCustomer?.phone||"",txt),"_blank","noopener,noreferrer")}}><MessageCircle size={15}/> Comprovante</button>}</div>}{scannerOpen&&<div className="pdv-mobile-scanner"><Camera size={18}/><b>Leitor por câmera</b><video ref={scannerVideoRef} playsInline muted/><small>{scannerNotice||"Aponte a câmera para EAN, UPC, Code 128 ou QR."}</small><button onClick={startMobileScan}>Iniciar câmera</button><button onClick={()=>{setScannerOpen(false);searchRef.current?.focus()}}>Busca manual</button></div>}
    </div>}
    <nav className="pdv-tabs" aria-label="Etapas da venda">
      <button type="button" aria-pressed={activeTab === "itens"} className={activeTab === "itens" ? "active" : ""} onClick={() => setActiveTab("itens")}><ScanBarcode size={15}/><span>Itens</span></button>
      <button type="button" aria-pressed={activeTab === "cliente"} className={activeTab === "cliente" ? "active" : ""} onClick={() => setActiveTab("cliente")}><UserRound size={15}/><span>Cliente</span></button>
      <button type="button" aria-pressed={activeTab === "pagamento"} className={activeTab === "pagamento" ? "active" : ""} onClick={() => setActiveTab("pagamento")}><CreditCard size={15}/><span>Pagamento</span></button>
      <button type="button" aria-pressed={activeTab === "opcoes"} className={activeTab === "opcoes" ? "active" : ""} onClick={() => setActiveTab("opcoes")}><MoreHorizontal size={15}/><span>Mais opções</span></button>
    </nav>
    <div className="pdv-cart-dock" data-has-items={cart.length>0} data-can-undo={Boolean(undoneLine)}>
      {undoneLine&&<div className="pdv-cart-undo"><span role="status">Item removido do carrinho.</span><button type="button" disabled={saving||Boolean(syncing)} onClick={undoCartRemoval}>Desfazer</button></div>}
      {cart.length>0&&<a className="pdv-cart-jump" href="#polartech-carrinho" onClick={event=>{
        if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
        if(cartHeadingRef.current){event.preventDefault();cartHeadingRef.current.focus({preventScroll:true});cartHeadingRef.current.scrollIntoView({block:"start"});}
      }}><span><ShoppingCart size={17} aria-hidden="true"/> Ver carrinho</span><b>{formatQuantity(cart.reduce((sum,item)=>sum+item.quantity,0))} item(ns) · {total.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</b></a>}
    </div>
    {creditSummary&&<div className="pdv-credit-summary" aria-label="Pendências financeiras do cliente">
          <div><small>Em aberto</small><strong>{creditSummary.open.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></div>
          <div data-overdue={creditSummary.overdue>0}><small>Vencido · {creditSummary.overdueCount} título(s)</small><strong>{creditSummary.overdue.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></div>
          <div><small>Próximo vencimento</small><strong>{formatBrazilDate(creditSummary.nextDue,"Nenhum")}</strong></div>
        </div>}
    <div className="pdv-operational-grid pdv-operational-grid-modern"><div className="pdv-layout">
      <div className="pdv-workspace panel" data-section={activeTab}>
        {activeTab === "itens" && <>
          <div className="pdv-find"><label className="pdv-search"><Search size={20}/><input ref={searchRef} type="search" enterKeyHint="search" value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();launchCommand();}}} aria-label="Buscar no catálogo" placeholder="Nome, código ou referência"/><kbd>F6</kbd></label>
            <button type="button" className="outline-btn pdv-scan" aria-label="Ler código" aria-expanded={scannerOpen} onClick={()=>setScannerOpen(value=>!value)}><ScanBarcode size={20}/><span>Ler código</span></button></div>
          <div className="pdv-counter-context">
            <button type="button" className="pdv-customer-quick" onClick={()=>setActiveTab("cliente")}><UserRound size={17} aria-hidden="true"/><span><small>Cliente</small><strong>{customer||"Consumidor final"}</strong></span><ChevronRight size={15} aria-hidden="true"/></button>
            <label className="pdv-price-quick">Tabela de preço<select value={priceTable} disabled={!openSalePrice()} onChange={event=>choosePriceTable(event.target.value)}>{PDV_PRICE_TABLES.map(table=><option key={table}>{table}</option>)}</select></label>
          </div>
          <div className="pdv-category-row" role="group" aria-label="Categorias do catálogo">{["Todos","Produtos","Serviços",...(catalogCategories.length>4?[]:catalogCategories)].map(name=><button key={name} type="button" aria-pressed={catalogCategory===name} onClick={()=>setCatalogCategory(name)}>{name==="Todos"?<Grid2X2 size={15}/>:name==="Produtos"?<Package size={15}/>:name==="Serviços"?<Wrench size={15}/>:null}{name}</button>)}{catalogCategories.length>4&&<label className="pdv-category-more"><span className="visually-hidden">Mais categorias</span><select value={catalogCategories.includes(catalogCategory)?catalogCategory:""} onChange={event=>setCatalogCategory(event.target.value||"Todos")}><option value="">Mais categorias ({catalogCategories.length})</option>{catalogCategories.map(name=><option key={name} value={name}>{name}</option>)}</select></label>}</div>
          <p className="pdv-catalog-count" aria-live="polite">{visibleCatalog.collapsed?`Mais vendidos • ${visibleCatalog.items.length} de ${filteredCatalog.length} itens. Busque pelo nome ou código para ver os demais.`:`${filteredCatalog.length} ${filteredCatalog.length===1?"item":"itens"}`}</p>
          <div className="pdv-catalog">{visibleCatalog.items.map(item => <button type="button" key={item.id} onClick={() => addItem(item)}>
            <span className={`pdv-catalog-thumb ${item.kind === "Serviço" ? "service" : "product"}`}>{item.kind==="Serviço"?<Wrench size={28}/>:<Package size={28}/>}
              <ProductCatalogImage record={{...item,catalogImage:item.image}}/></span>
            <div className="pdv-catalog-meta"><small className="pdv-item-kind">{item.kind === "Serviço" ? <Wrench size={12} aria-hidden="true"/> : <Package size={12} aria-hidden="true"/>}{item.kind}</small><small>{item.sku||item.code}</small><strong>{item.name}</strong>
              <b>{resolvePdvUnitPrice(item,1,priceTable).unitPrice.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})} <small>/ {item.unit}</small></b>
              {item.kind==="Produto"&&typeof item.stock==="number"&&Number.isFinite(item.stock)&&<small>Estoque {online?"":"do último acesso "}{formatQuantity(item.stock)} {item.unit}</small>}</div><span className="pdv-tile-add"><Plus size={16}/></span>
          </button>)}</div>
          {visibleCatalog.collapsed&&<button type="button" className="outline-btn pdv-show-all" onClick={()=>setPdvShowAll(true)}><Grid2X2 size={15}/> Ver todos os {filteredCatalog.length} itens</button>}
          {!visibleCatalog.collapsed&&pdvShowAll&&!search.trim()&&catalogCategory==="Todos"&&<button type="button" className="outline-btn pdv-show-all" onClick={()=>setPdvShowAll(false)}>Mostrar só os mais vendidos</button>}
          {!filteredCatalog.length && <div className="linked-empty"><Package size={23}/><h4>{quickSaleCatalog.length?"Nenhum item encontrado":"Nenhum produto ou serviço disponível"}</h4><p>{quickSaleCatalog.length?"Tente outro nome, código ou categoria.":"Confira o catálogo de Produtos e Serviços."}</p></div>}
        </>}
        {activeTab === "cliente" && <div className="pdv-hidden-panel"><div className="pdv-panel-title"><UserRound size={20}/><div><h3>Cliente da venda</h3><p>Opcional para vendas rápidas.</p></div></div><label>Selecionar cliente<CustomerSearchSelect customers={customers} value={customer} customerIdValue={selectedCustomer?.id} disabled={termLocked} locationId={saleLocation?.structureId} onLocationChange={selection=>{setSaleLocation(selection);setUnit(selection.unit);}} emptyValue="" emptyLabel="Consumidor final" onChange={(value,chosen)=>{setCustomer(value);const root=customers.find(item=>item.id===chosen?.id);setSaleLocation(root?hierarchySelection(root,[]):null);setUnit("");}} /></label>{customer && <>{customerUnits.length ? <label>Unidade / filial / setor<select value={unit} onChange={event=>setUnit(event.target.value)}>{customerUnits.map(item=><option key={item.name} value={item.name}>{item.name} • {item.category || "Unidade"}</option>)}</select></label> : <p className="field-hint">Nenhuma unidade/filial/setor cadastrado para este cliente.</p>}<div className={`credit-check ${selectedCustomer?.financialStatus === "Bloqueado" ? "blocked" : ""}`}><CircleDollarSign size={17}/><div><b>Crédito</b><small>{selectedCustomer?.creditLimit ? "Limite cadastrado: "+selectedCustomer.creditLimit.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}) : "Sem limite cadastrado"}</small></div><strong>{selectedCustomer?.financialStatus ?? "Liberado"}</strong></div></>}<button className="outline-btn"><Plus size={14}/> Cadastro rápido</button></div>}
        {activeTab === "pagamento" && <div className="pdv-hidden-panel">
          <div className="pdv-panel-title"><CreditCard size={20}/><div><h3 ref={paymentHeadingRef} tabIndex={-1}>Pagamentos</h3><p>Divida o valor entre as formas de pagamento. Confira Pix e cartão no meio de origem: este registro não confirma recebimento bancário.</p></div></div>
          <div className="payment-grid" role="group" aria-label="Adicionar forma de pagamento">{pdvMethods.map(option=><button type="button" aria-pressed={payments.some(item=>item.method===option)} className={payments.some(item=>item.method===option)?"active":""} key={option} disabled={termLocked||option===PDV_TERM_METHOD&&Boolean(editingSale&&!pdvNeedsReview(editingSale.status))} onClick={()=>addPayment(option)}>{option}</button>)}</div>
          <div className="pdv-payment-lines">{payments.map((entry,index)=><div className="pdv-payment-line" key={entry.method}><label>{entry.method}<CurrencyInput aria-label={entry.method===PDV_TERM_METHOD?"Valor a prazo":"Valor pago em "+entry.method} disabled={termLocked} value={entry.amount} onValueChange={amount=>setPayments(current=>current.map((item,i)=>i===index?{...item,amount}:item))}/></label><button type="button" disabled={termLocked} aria-label={"Remover "+entry.method} onClick={()=>setPayments(current=>current.filter(item=>item.method!==entry.method))}><X size={15}/></button></div>)}</div>
          {btgTestAllowed&&canEdit&&canSettle&&cart.length>0&&!editingSale&&!currentDraft&&!mobileSale&&<BtgPdvTest proposal={makeDraft("").proposal} total={total} online={online}/>}
          <div className="pdv-payment-check" aria-live="polite"><span>Valor no ato <b>{immediateValue.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</b></span>{deferred>0&&<span>A prazo <b>{deferred.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</b></span>}<span>Falta informar <b>{remaining.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</b></span>{nonCashOverpayment&&<em>O valor sem dinheiro supera o total da venda. Confira os pagamentos.</em>}</div>
          {hasTerm&&<fieldset className="pdv-term-options" disabled={termLocked}>
            <legend>Condição a prazo</legend>
            {termLocked&&<p className="field-hint">Condição já registrada no Financeiro. Para alterar, cancele a venda e faça uma nova.</p>}
            <div className="pdv-term-fields">
              <label>Número de parcelas<input type="number" inputMode="numeric" min={1} max={PDV_TERM_MAX_INSTALLMENTS} value={terms.installments||""} onChange={event=>setTerms(current=>({...current,installments:Number(event.target.value)}))}/></label>
              <label>1º vencimento em dias<input type="number" inputMode="numeric" min={1} max={PDV_TERM_MAX_DAYS} value={terms.firstDueInDays||""} onChange={event=>setTerms(current=>({...current,firstDueInDays:Number(event.target.value)}))}/></label>
              {terms.installments>1&&<label>Intervalo em dias<input type="number" inputMode="numeric" min={1} max={PDV_TERM_MAX_DAYS} value={terms.intervalDays||""} onChange={event=>setTerms(current=>({...current,intervalDays:Number(event.target.value)}))}/></label>}
            </div>
            {deferred>0&&(termSchedule.length>0
              ? <ol className="pdv-term-schedule" aria-label="Previsão de vencimentos">{termSchedule.map(row=><li key={row.number}><span>{row.number}ª parcela · {row.dueDate.split("-").reverse().join("/")}</span><strong>{row.value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></li>)}</ol>
              : <p className="field-hint">Confira a quantidade de parcelas, os dias e o valor a prazo.</p>)}
          </fieldset>}
          {deferred>0&&!selectedCustomer?.id&&<button type="button" className="outline-btn" onClick={()=>setActiveTab("cliente")}><UserRound size={16}/>Selecionar cliente para venda a prazo</button>}
        </div>}
        {activeTab === "opcoes" && <div className="pdv-hidden-panel"><div className="pdv-panel-title"><Tag size={20}/><div><h3>Opções da venda</h3><p>Recursos menos utilizados ficam ocultos aqui.</p></div></div><label className="pdv-mobile-price-table">Tabela de preço<select value={priceTable} disabled={!openSalePrice()} onChange={event=>choosePriceTable(event.target.value)}>{PDV_PRICE_TABLES.map(table=><option key={table}>{table}</option>)}</select></label><label>Desconto em reais<CurrencyInput aria-label="Desconto em reais" value={discount} onValueChange={setDiscount} maxLength={18}/>{mobileSale&&discount>effectiveDiscount&&<small>Limite operacional mobile aplicado: 5% sem autorização gerencial.</small>}</label>{(markupRisk.belowCost>0||markupRisk.belowTarget>0)&&<p role="alert" data-status-tone={markupRisk.belowCost?"error":"warning"}>Atenção: {markupRisk.belowCost+markupRisk.belowTarget} item(ns) abaixo do limite de custo ou margem. Revise o desconto antes de finalizar.</p>}<label>Observações<textarea placeholder="Informações adicionais para o comprovante..."/></label></div>}
      </div>
      <aside className="pdv-cart panel" id="polartech-carrinho" aria-label="Carrinho da venda" data-filled={cart.length>0}>
        <div className="pdv-cart-head"><div><ReceiptText size={17}/><span><strong ref={cartHeadingRef} tabIndex={-1} role="heading" aria-level={3}>Carrinho da venda</strong><small>{formatQuantity(cart.reduce((sum, item) => sum + item.quantity, 0))} item(ns)</small></span></div>{cart.length > 0 && <button onClick={resetSale}><Trash2 size={13}/> Limpar</button>}</div>
        <div className="pdv-cart-items">{cart.length ? cart.map(item => <article className={`${selectedItemId===item.id?"selected":""} ${recentItemId===item.id?"recent":""}`} key={item.id} onClick={()=>setSelectedItemId(item.id)}><div><small>{item.code}</small><strong>{item.name}</strong><span className="pdv-line-price" title={mayAdjustPrice(item)?"Dê dois cliques para alterar o preço desta venda":undefined} onDoubleClick={()=>openPriceEdit(item)}>{item.price.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})} / {item.unit}</span>{mayAdjustPrice(item)&&<button className="pdv-price-edit-trigger" type="button" title="Alterar preço unitário" aria-label={`Editar preço de ${item.name}`} onClick={()=>openPriceEdit(item)}><Edit3 size={14}/></button>}{item.priceOverride&&<small>Preço ajustado nesta venda</small>}{item.priceOverride&&openSalePrice()&&!canAdjustPrice&&<button type="button" onClick={()=>applyPriceEdit(item,true)}>Usar catálogo</button>}{!item.priceOverride&&resolvePdvUnitPrice(item,item.quantity,priceTable).priceRule!=="Padrão"&&<small className="pdv-price-rule">{resolvePdvUnitPrice(item,item.quantity,priceTable).priceRule}</small>}</div><div className="quantity"><button onClick={event => { event.stopPropagation(); changeQuantity(item.id, -1); }} aria-label="Diminuir quantidade"><Minus size={12}/></button><label><input className="quantity-input" inputMode="decimal" value={quantityDrafts[item.id] ?? formatQuantity(item.quantity)} onClick={event=>event.stopPropagation()} onChange={event => typeQuantity(item.id, event.target.value)} onBlur={() => confirmQuantity(item)} aria-label={`Quantidade de ${item.name}`}/><small>{item.unit}</small></label><button onClick={event => { event.stopPropagation(); changeQuantity(item.id, 1); }} aria-label="Aumentar quantidade"><Plus size={12}/></button></div><b>R$ {(item.price * item.quantity).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</b>{priceEdit?.id===item.id&&mayAdjustPrice(item)&&<div className="pdv-price-editor"><label>Preço unitário desta venda<CurrencyInput autoFocus aria-label={`Preço unitário de ${item.name}`} value={priceEdit.value} onValueChange={value=>setPriceEdit(current=>current?.id===item.id?{...current,value}:current)} maxLength={18} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();applyPriceEdit(item);}if(event.key==="Escape"){event.preventDefault();setPriceEdit(null);}}}/></label><label>Motivo interno do ajuste<input type="text" value={priceEdit.reason} maxLength={240} onChange={event=>setPriceEdit(current=>current?{...current,reason:event.target.value}:current)} placeholder="Ex.: Condição comercial autorizada"/></label><small>Visível apenas no sistema. Não sai no comprovante.</small><div><button type="button" onClick={()=>applyPriceEdit(item)}>Aplicar preço</button><button type="button" onClick={()=>applyPriceEdit(item,true)}>Usar catálogo</button><button type="button" onClick={()=>setPriceEdit(null)}>Cancelar edição</button></div></div>}</article>) : <div className="pdv-empty"><ShoppingCart size={29}/><strong>Carrinho vazio</strong><p>Leia um código ou pesquise um produto para iniciar.</p></div>}</div>
        <div className="pdv-summary"><p><span>Subtotal</span><b>R$ {subtotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</b></p>{discount > 0 && <p className="discount"><span>Desconto</span><b>− R$ {discount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</b></p>}<div className="pdv-customer-totals" data-has-change={Boolean(cart.length&&breakdown.valid&&change>0)}>
          <div className="pdv-amount-tile"><span>TOTAL DA VENDA</span><strong>{total.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></div>
          <div className="pdv-amount-tile pdv-customer-change" aria-live="polite" aria-atomic="true">{cart.length>0&&breakdown.valid&&change>0&&<><span>TROCO EM DINHEIRO</span><strong>{change.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></>}</div>
        </div><small>{customer || "Consumidor final"}{breakdown.net.length>0&&" • "+breakdown.net.map(item=>item.method).join(" + ")}</small>{activeTab!=="pagamento"&&cart.length>0&&<button type="button" className="outline-btn" onClick={openPaymentPanel}><CreditCard size={17}/>Escolher pagamento</button>}{marginNeedsApproval&&<p role="alert" data-status-tone="warning">{canApproveMargin?"Margem abaixo da política: informe o motivo para autorizar.":"Margem abaixo da política: aprovação do gestor necessária."}</p>}<button type="button" className="finish-sale" disabled={!canEdit||!cart.length||!online||saving||!!syncing||Boolean(currentDraft)||marginNeedsApproval&&!canApproveMargin} onClick={()=>void finishSale()}><CheckCircle2 size={17}/>{saving?"Validando…":pdvNeedsReview(editingSale?.status)?"Confirmar após conferência":editingSale?"Atualizar pedido":"Finalizar venda"}</button>{!mobileSale&&!editingSale&&<button type="button" className="outline-btn" disabled={!canEdit||!draftStoreAvailable||!cart.length||saving||!!syncing} onClick={saveLocalDraft}>{currentDraft?"Salvar alterações do rascunho":"Salvar rascunho neste computador"}</button>}</div>
      </aside>
    </div></div>
    {shortcutsOpen && <div className="shortcut-layer" role="dialog" aria-modal="true" aria-label="Atalhos do PDV"><button className="modal-backdrop" onClick={() => setShortcutsOpen(false)} aria-label="Fechar atalhos"/><div className="shortcut-card"><div><span><Keyboard size={19}/></span><div><small>PDV PROAR</small><h3>Atalhos de teclado</h3></div><button onClick={() => setShortcutsOpen(false)} aria-label="Fechar"><X size={16}/></button></div>{[["F1","Selecionar cliente"],["F2","Abrir ou fechar esta ajuda"],["F3 / F10","Mais opções"],["F4 / F7","Pagamento"],["F5","Histórico"],["F6","Pesquisar no catálogo"],["F8","Remover item selecionado"],["F9","Cancelar venda atual (com confirmação)"],["F12","Nova venda"],["ESC","Fechar esta ajuda"]].map(([key,label]) => <p key={key}><kbd>{key}</kbd><span>{label}</span></p>)}</div></div>}
    </>}
    {receivableSale&&receivables&&<PdvReceivables key={receivableSale.id} saleId={receivableSale.id} customer={receivableSale.client} titles={saleReceivables(receivables,receivableSale.id)} accounts={accounts} canSettle={canSettle&&canEdit} online={online} onConfirm={onSettle} onClose={()=>setReceivableSale(null)}/>}
  </section>;
}

const moduleStatuses: Record<string, string[]> = {
  "Compras": ["Rascunho", "Aguardando aprovação", "Aprovada", "Enviada ao fornecedor", "Aguardando entrega", "Recebida parcialmente", "Recebida", "Cancelada", "Devolvida"],
  "Fornecedores": ["Ativo", "Inativo", "Bloqueado"],
  "Financeiro": ["Em aberto", "Aguardando aprovação", "Vencida", "Paga parcialmente", "Paga", "Recebida", "Cancelada"],
  "Funcionários": ["Ativo", "Em férias", "Afastado", "Inativo"],
  "Obras": ["Planejamento", "Em andamento", "Pausada", "Aguardando material", "Concluída", "Cancelada"],
};

const managementTabs: Record<string, string[]> = {
  "Compras": ["Visão geral", "Pedidos", "Aprovação", "Recebimento", "Histórico"],
  "Fornecedores": ["Visão geral", "Cadastro", "Produtos fornecidos", "Compras", "Avaliação"],
  "Financeiro": ["Visão geral", "Contas a pagar", "Contas a receber", "Fluxo de caixa", "Conciliação"],
  "Funcionários": ["Visão geral", "Equipe", "Funções e permissões", "Comissões", "Histórico"],
  "Obras": ["Visão geral", "Planejamento", "Execução", "Perdas", "Financeiro", "Histórico"],
};

const managementFlows: Record<string, { title: string; text: string }[]> = {
  "Compras": [
    { title: "Solicitação", text: "Materiais e quantidades" },
    { title: "Aprovação", text: "Validação da gerência" },
    { title: "Pedido", text: "Envio ao fornecedor" },
    { title: "Recebimento", text: "Conferência e nota fiscal" },
    { title: "Integração", text: "Estoque e conta a pagar" },
  ],
  "Fornecedores": [
    { title: "Cadastro", text: "Dados fiscais e contato" },
    { title: "Catálogo", text: "Produtos e condições" },
    { title: "Cotação", text: "Preço e prazo" },
    { title: "Compras", text: "Pedidos vinculados" },
    { title: "Avaliação", text: "Qualidade e entrega" },
  ],
  "Financeiro": [
    { title: "Previsão", text: "Títulos e vencimentos" },
    { title: "Aprovação", text: "Conferência financeira" },
    { title: "Liquidação", text: "Pagamento ou recebimento" },
    { title: "Caixa", text: "Movimentação por conta" },
    { title: "Conciliação", text: "Comprovantes e diferenças" },
  ],
  "Funcionários": [
    { title: "Cadastro", text: "Dados e função" },
    { title: "Acesso", text: "Usuário e senha" },
    { title: "Permissões", text: "Módulos autorizados" },
    { title: "Operação", text: "OS, vendas e tarefas" },
    { title: "Histórico", text: "Atividades e comissões" },
  ],
  "Obras": [
    { title: "Cadastro", text: "Cliente, endereço e responsáveis" },
    { title: "Planejamento", text: "Prazo, orçamento e equipe" },
    { title: "Execução", text: "Serviços, fotos e progresso" },
    { title: "Controle", text: "Materiais, perdas e ocorrências" },
    { title: "Conclusão", text: "Financeiro, relatório e entrega" },
  ],
};

function downloadCsv(filename: string, rows: string[][]) {
  // Células que começam com = + - @ viram texto no Excel (evita fórmula embutida no arquivo).
  const safe = (cell: unknown) => { const text = String(cell ?? ""); return !/^-?\d+([.,]\d+)?$/.test(text.trim()) && (/^[\s]*[=+\-@]/.test(text) || /^[\t\r]/.test(text)) ? `'${text}` : text; };
  const csv = rows.map(row => row.map(cell => `"${safe(cell).replaceAll('"', '""')}"`).join(";")).join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

function ContextReports({ title, company, columns, rows = [] }: { title: string; company: TenantCompany; columns: string[]; rows?: string[][] }) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const generate = async (option: string, excel = false) => {
    if (!rows.length) {
      setNotice("Não há dados para gerar este relatório com os filtros atuais.");
      return;
    }
    const filename = `${title}-${option}`.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9]+/g,"-").toLowerCase();
    setNotice("");
    try {
      if (excel) downloadCsv(`${filename}.csv`, [["Relatório", option], ["Contexto", title], ["Gerado em", new Date().toLocaleString("pt-BR")], [], ...rows]);
      else {
        const { buildCompanySummaryPdf } = await import("@/lib/company-report-pdf");
        buildCompanySummaryPdf({company, title:`Relação de registros: ${title}`, context:[{label:"Módulo",value:title},{label:"Registros exibidos",value:String(rows.length)}], columns, rows, rowTitle:"Registros em tela"}).save(`registros-${title.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9]+/g,"-").toLowerCase()}.pdf`);
      }
    } catch { setNotice("Não foi possível gerar o relatório. Tente novamente."); }
    setOpen(false);
  };
  return <div className="context-reports"><button className="outline-btn" onClick={()=>setOpen(value=>!value)}><FileChartColumn size={14}/> Relatórios <ChevronDown size={13}/></button>{notice && <small className="context-report-notice">{notice}</small>}{open && <div className="context-report-menu"><b>RELATÓRIOS DOS REGISTROS EM TELA</b><footer><button onClick={()=>void generate("Relação de registros",true)}><ArrowDownRight size={13}/> Exportar CSV (Excel)</button><button onClick={()=>void generate("Relação de registros")}><FileText size={13}/> Relação em PDF</button></footer></div>}</div>;
}

function Reports({ modules, customers, serviceOrders, company }: { modules: Record<string, ModuleRecord[]>; customers: Customer[]; serviceOrders: ServiceOrder[]; company: TenantCompany }) {
  const [workCount,setWorkCount]=useState<number|null>(null);
  const [workCountState,setWorkCountState]=useState<"loading"|"ready"|"unavailable">("loading");
  useEffect(()=>{
    const controller=new AbortController();
    setWorkCount(null);setWorkCountState("loading");
    void fetch(`/api/work-projects?company=${encodeURIComponent(company.id)}&summary=1`,{cache:"no-store",signal:controller.signal})
      .then(async response=>{if(!response.ok)throw Error();const body=await response.json();if(!Number.isSafeInteger(body.projectCount)||body.projectCount<0)throw Error();if(!controller.signal.aborted){setWorkCount(body.projectCount);setWorkCountState("ready");}})
      .catch(()=>{if(!controller.signal.aborted)setWorkCountState("unavailable");});
    return ()=>controller.abort();
  },[company.id]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const reportRangeInvalid=Boolean(startDate&&endDate&&startDate>endDate);
  const [status, setStatus] = useState("Todas");
  const [client, setClient] = useState("Todos");
  const [reportLocation,setReportLocation]=useState<HierarchySelection | null>(null);
  const reportCustomer=customers.find(item=>item.id===reportLocation?.customerId) || customers.find(item=>item.name===client);
  const reportNodes=reportCustomer?customerHierarchy(reportCustomer,modules["Unidades e setores"]||[],customers):[];
  const inLocation=(record:ModuleRecord|ServiceOrder)=>!reportLocation?.structureId || matchesHierarchyLocation(record as unknown as Record<string,unknown>,reportNodes,reportLocation.structureId);
  const [technician, setTechnician] = useState("Todos");
  const [paymentMethod, setPaymentMethod] = useState("Todas");
  const [selectedReport, setSelectedReport] = useState("Visão consolidada");
  const inPeriod = (record: ModuleRecord) => {
    if (!record.date) return !startDate && !endDate;
    return (!startDate || record.date >= startDate) && (!endDate || record.date <= endDate);
  };
  const matchesStatus = (record: ModuleRecord) => status === "Todas" || (record.status || "").toLowerCase().includes(status.toLowerCase());
  const filteredModules = Object.fromEntries(Object.entries(modules).map(([key, records]) => [key, records.filter(record => inPeriod(record) && inLocation(record) && matchesStatus(record) && (client === "Todos" || record.client === client) && (paymentMethod === "Todas" || record.paymentMethod === paymentMethod))]));
  const filteredOrders = serviceOrders.filter(order => inLocation(order) && (client === "Todos" || order.client === client) && (technician === "Todos" || order.tech === technician) && (status === "Todas" || order.status.toLowerCase().includes(status.toLowerCase())) && (!startDate || order.date >= startDate) && (!endDate || order.date <= endDate));
  const financial = filteredModules.Financeiro ?? [];
  // Faturamento e pendência consideram apenas contas a receber: compras e contas a pagar
  // não são faturamento da empresa.
  const isPayableTitle = (record: ModuleRecord) => record.transactionType === "Pagar" || (!record.transactionType && /pagar|compra|fornecedor/i.test(`${record.name || ""} ${record.category || ""}`));
  const receivables = financial.filter(record => !isPayableTitle(record));
  const billed = receivables.filter(record => /Recebida|Paga|aberto|Vencida/i.test(record.status || "")).reduce((sum, record) => sum + (record.value ?? 0), 0);
  const pending = receivables.filter(record => /aberto|Vencida|Pendente|parcial/i.test(record.status || "")).reduce((sum, record) => sum + Math.max(0, (record.value ?? 0) - (record.settledValue ?? 0)), 0);
  const reportGroups = [
    { title: "Compras", icon: ShoppingCart, count: filteredModules["Compras"]?.length ?? 0, items: ["Compras por período", "Compras por fornecedor", "Pedidos pendentes", "Comparação de preços"] },
    { title: "Fornecedores", icon: Store, count: filteredModules["Fornecedores"]?.length ?? 0, items: ["Fornecedores ativos", "Histórico de preços", "Avaliação dos fornecedores", "Total comprado"] },
    { title: "Financeiro", icon: WalletCards, count: filteredModules["Financeiro"]?.length ?? 0, items: ["Contas a pagar", "Contas a receber", "Fluxo de caixa", "Resultado por centro de custo"] },
    { title: "Funcionários", icon: BriefcaseBusiness, count: filteredModules["Funcionários"]?.length ?? 0, items: ["Equipe ativa", "Funções e permissões", "Comissões", "Histórico de atividades"] },
    { title: "Obras", icon: Building2, count: workCount??"—", items: ["Obras em andamento", "Progresso por obra", "Perdas e ocorrências", "Resultado financeiro"] },
    { title: "Serviços", icon: Wrench, count: filteredOrders.length, items: ["Ordens abertas", "Ordens concluídas", "Serviços por cliente", "Produtividade técnica"] },
    { title: "Clientes", icon: UsersRound, count: customers.length, items: ["Clientes ativos", "Histórico de atendimento", "Faturamento por cliente", "Inadimplência"] },
    { title: "Estoque", icon: Warehouse, count: modules["Produtos"]?.length ?? 0, items: ["Estoque atual", "Produtos sem estoque", "Entradas e saídas", "Valor do estoque"] },
  ];
  const [pdfNotice, setPdfNotice] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const downloadSummaryPdf = async (groupTitle?: string) => {
    if(reportRangeInvalid)return;
    setPdfBusy(true); setPdfNotice("");
    try {
      const { buildCompanySummaryPdf } = await import("@/lib/company-report-pdf");
      const dateLabel = (date: string, fallback: string) => date ? date.split("-").reverse().join("/") : fallback;
      const moneyLabel = (value: number) => value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
      const groups = groupTitle ? reportGroups.filter(group => group.title === groupTitle) : reportGroups;
      const baseCounts = ["Clientes", "Estoque","Obras"].filter(name => groups.some(group => group.title === name));
      const context = [
        {label:"Período",value:`${dateLabel(startDate,"Início")} a ${dateLabel(endDate,"Sem data final")}`},
        {label:"Situação",value:status},
        {label:"Cliente",value:client},
        {label:"Técnico (OS)",value:technician},
        {label:"Pagamento",value:paymentMethod},
        ...(reportLocation?.path.length ? [{label:"Local",value:reportLocation.path.join(" / ")}] : []),
        ...(baseCounts.length ? [{label:"Contagem cadastral sem filtros",value:baseCounts.join(", ")}] : []),
      ];
      const metrics = groupTitle ? undefined : [
        {label:"Títulos a receber registrados",value:moneyLabel(billed)}, {label:"A receber pendente",value:moneyLabel(pending)},
        {label:"OS concluídas",value:String(filteredOrders.filter(order => order.status === "Concluída").length)},
        {label:"Registros filtrados",value:String(Object.values(filteredModules).reduce((sum, records) => sum + records.length, 0))},
      ];
      buildCompanySummaryPdf({company, title:groupTitle ? `Resumo de ${groupTitle}` : "Visão consolidada", context, metrics, rows:groups.map(group => [group.title,String(group.count)])}).save(`relatorio-${groupTitle ? groupTitle.toLocaleLowerCase("pt-BR") : "consolidado"}-proar.pdf`);
    } catch { setPdfNotice("Não foi possível gerar o relatório. Tente novamente."); }
    finally { setPdfBusy(false); }
  };
  const exportSummary = () => downloadCsv("relatorio-geral-proar.csv", [["Relatório", selectedReport], ["Período", startDate || "Início", endDate || "Hoje"], ["Situação", status], [], ["Módulo", "Quantidade", "Gerado em"], ...reportGroups.map(group => [group.title, String(group.count), new Date().toLocaleString("pt-BR")])]);
  return <section className="module-page reports-page">
    <div className="management-hero"><div><span className="section-kicker"><FileChartColumn size={12}/> INTELIGÊNCIA GERENCIAL</span><h2>Resumo da operação</h2><p>Indicadores comerciais, operacionais, financeiros e administrativos com dados reais do ProAR.</p></div><div className="management-actions"><button className="outline-btn report-pdf-download" disabled={pdfBusy||reportRangeInvalid} onClick={() => void downloadSummaryPdf()}><FileText size={14}/> Baixar resumo em PDF</button><button className="primary-btn" disabled={reportRangeInvalid} onClick={exportSummary}><ArrowDownRight size={14}/> Exportar resumo</button></div></div>
    {pdfNotice && <p role="alert">{pdfNotice}</p>}
    {!reportRangeInvalid&&<div className="report-kpis"><article data-proar-tone="emerald"><small>TÍTULOS A RECEBER REGISTRADOS</small><strong>R$ {billed.toLocaleString("pt-BR", {minimumFractionDigits:2})}</strong></article><article data-proar-tone="amber"><small>A RECEBER PENDENTE</small><strong>R$ {pending.toLocaleString("pt-BR", {minimumFractionDigits:2})}</strong></article><article data-proar-tone="cyan"><small>OS CONCLUÍDAS</small><strong>{filteredOrders.filter(order => order.status === "Concluída").length}</strong></article><article data-proar-tone="violet"><small>REGISTROS FILTRADOS</small><strong>{Object.values(filteredModules).reduce((sum, records) => sum + records.length, 0)}</strong></article></div>}
    <div className="report-filter-bar"><label>Data inicial<BrazilianScheduleInput kind="date" value={startDate} onValueChange={setStartDate}/></label><label>Data final<BrazilianScheduleInput kind="date" value={endDate} onValueChange={setEndDate}/></label><label>Situação<select aria-label="Situação" value={status} onChange={event => setStatus(event.target.value)}><option>Todas</option><option>Ativo</option><option>Pendente</option><option>Concluído</option><option>Vencida</option><option>Paga</option></select></label><label>Cliente<CustomerSearchSelect customers={customers} value={client} locationId={reportLocation?.structureId} onLocationChange={setReportLocation} emptyValue="Todos" emptyLabel="Todos os clientes" onChange={value => {setClient(value);setReportLocation(null);}} /></label><label>Técnico<select aria-label="Técnico" value={technician} onChange={event => setTechnician(event.target.value)}><option>Todos</option>{[...new Set(serviceOrders.map(order => order.tech).filter(Boolean))].map(name => <option key={name}>{name}</option>)}</select></label><label className="report-payment-filter">Pagamento<select aria-label="Pagamento" value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)}><option>Todas</option><option>Pix</option><option>Boleto</option><option>Cartão de crédito</option><option>Cartão de débito</option><option>Dinheiro</option></select></label><div className="report-active-filter"><Filter size={14}/><span>{selectedReport}</span><button onClick={() => { setStartDate(""); setEndDate(""); setStatus("Todas"); setClient("Todos");setReportLocation(null); setTechnician("Todos"); setPaymentMethod("Todas"); }}>Limpar</button></div></div>
    {reportRangeInvalid?<p role="alert" className="sync-note">A data inicial não pode ser posterior à data final. Corrija o período para gerar relatórios.</p>:<div className="report-grid">{reportGroups.map(({ title, icon: Icon, count, items }) => <article className="report-card" key={title}><div className="report-card-head"><span><Icon size={20}/></span><div><small>MÓDULO</small><h3>{title}</h3></div><b>{count}</b></div>{title==="Obras"&&<p className="report-count-note" role="status">{workCountState==="loading"?"Consultando cadastro de obras…":workCountState==="ready"?"Quantidade de obras cadastradas, sem filtros deste relatório. Consulte o módulo Obras para avanço e medições.":"Cadastro de obras não confirmado nesta consulta."}</p>}<div className="report-links">{items.map(item => <button className={selectedReport === item ? "active" : ""} onClick={() => setSelectedReport(item)} key={item}>{item}<ChevronRight size={13}/></button>)}</div><footer><button disabled={pdfBusy} onClick={() => void downloadSummaryPdf(title)}><FileText size={13}/> PDF</button><button onClick={() => downloadCsv(`relatorio-${title.toLowerCase()}-filtros.csv`, [["Relatório", selectedReport], ["Período", startDate || "Início", endDate || "Hoje"], ["Situação", status], ["Cliente", client], ["Técnico", technician], ["Pagamento", paymentMethod], ["Total", String(count)]])}><ArrowDownRight size={13}/> CSV (Excel)</button><button onClick={() => downloadCsv(`relatorio-${title.toLowerCase()}.csv`, [["Relatório", selectedReport], ["Total", String(count)]])}><ArrowDownRight size={13}/> CSV</button></footer></article>)}</div>}
  </section>;
}

function FinancialModule({ onOpenVisit,planContext,billingDataStatus, customers, company, records, modules, serviceOrders = [], onOpen, onOperation, onIssueInvoice, onSaveCostRate, onSaveOrderCost,onSaveProjectCost }: { onOpenVisit?:(id:string)=>void;planContext?:{companyId:string;stateRevision:number};billingDataStatus?:"synced"|"offline"|"pending"; customers?: Customer[]; company:TenantCompany; records: ModuleRecord[]; modules: Record<string, ModuleRecord[]>; serviceOrders?: ServiceOrder[]; onOpen: (name: string) => void; onOperation: (command: OperationalCommand) => Promise<void>; onIssueInvoice: (record: ModuleRecord, invoiceNumber: string) => Promise<boolean>; onSaveCostRate?:(rate:CostRate)=>Promise<boolean>; onSaveOrderCost?:(entry:OrderCostEntry)=>Promise<boolean>;onSaveProjectCost?:(revision:ProjectCostRevision)=>Promise<boolean> }) {
  return <OperationalFinance onOpenVisit={onOpenVisit} planContext={planContext} billingDataStatus={billingDataStatus} onSaveProjectCost={onSaveProjectCost} onSaveOrderCost={onSaveOrderCost} onSaveCostRate={onSaveCostRate} customers={customers?.map(row => ({ id: row.id, name: row.name, phone: row.phone, whatsapp: row.whatsapp }))} company={company} records={records} modules={modules} serviceOrders={serviceOrders as never} onOpen={onOpen} onOperation={command=>onOperation(command.action==="os-financial-review"?{...command,data:{...command.data,companyId:company.id}}:command)} onIssueInvoice={(record, number) => onIssueInvoice(record as ModuleRecord, number)}/>;
}

function SettingsModule({ companies, activeCompany, onCompaniesChange, onSelectCompany, isAdministrator }: { companies: TenantCompany[]; activeCompany: TenantCompany; onCompaniesChange: (companies: TenantCompany[], alreadyPersisted?: boolean) => void; onSelectCompany: (company: TenantCompany) => void; isAdministrator: boolean }) {
  const [tab, setTab] = useState<"Empresa" | "WhatsApp" | "Google Agenda" | "Fiscal" | "Diagnóstico" | "Inteligência Artificial" | "Segurança">("Empresa");
  const [companyName, setCompanyName] = useState(activeCompany.legalName);
  const [tradeName, setTradeName] = useState(activeCompany.tradeName);
  const [companyDoc, setCompanyDoc] = useState(()=>formatCnpjInput(activeCompany.cnpj));
  const [city, setCity] = useState(activeCompany.city);
  const [state, setState] = useState(activeCompany.state || "SP");
  const [email, setEmail] = useState(activeCompany.email);
  const [address, setAddress] = useState(activeCompany.address);
  const [logo, setLogo] = useState(activeCompany.logo || "");
  const [phoneNumberId, setPhoneNumberId] = useState("473138105880735");
  const [wabaId, setWabaId] = useState("449236708270435");
  const [businessPhone, setBusinessPhone] = useState(activeCompany.phone || "");
  const [token, setToken] = useState("");
  const [whatsAppBusy,setWhatsAppBusy]=useState(false);
  const [whatsAppStatus,setWhatsAppStatus]=useState<{configured:boolean;connected:boolean;tokenPreview?:string;verifiedName?:string;displayPhone?:string}>({configured:false,connected:false});
  const [healthBusy, setHealthBusy] = useState(false);
  const [healthError, setHealthError] = useState("");
  const [healthFiscal, setHealthFiscal] = useState<{taxRegime?:string;serviceCode?:string;serviceSeries?:string;nfceSeries?:string;cscId?:string;cscConfigured?:boolean;certificateStatus?:string;storageProvider?:string}|null>(null);
  const [healthWhatsApp, setHealthWhatsApp] = useState<{configured?:boolean;state?:string;automationEnabled?:boolean;automationAvailable?:boolean}|null>(null);
  const [saved, setSaved] = useState("");
  useEffect(() => {
    if (!saved) return;
    notifyFeedback({ message: saved, tone: inferFeedbackTone(saved), title: "Configurações" });
  }, [saved]);
  const [aiKey, setAiKey] = useState("");
  const [aiStatus, setAiStatus] = useState<{configured:boolean;last4:string|null;source:string;validationStatus?:"pending"|"valid"|"failed"|"testing";validationMessage?:string|null;validatedAt?:string|null}>({configured:false,last4:null,source:"none",validationStatus:"pending"});
  const [aiBusy, setAiBusy] = useState(false);
  const [googleCalendarBusy, setGoogleCalendarBusy] = useState(false);
  const [googleCalendarStatus, setGoogleCalendarStatus] = useState<{connected:boolean;configured?:boolean;email?:string|null;calendarId?:string;connectedAt?:string|null;error?:string}>({connected:false});
  const [fiscalBusy, setFiscalBusy] = useState(false);
  const [fiscalEnvironment, setFiscalEnvironment] = useState("Homologação");
  const [fiscalTaxRegime, setFiscalTaxRegime] = useState("Simples Nacional");
  const [fiscalIe, setFiscalIe] = useState("");
  const [fiscalIm, setFiscalIm] = useState("");
  const [fiscalServiceCode, setFiscalServiceCode] = useState("");
  const [fiscalNbsCode,setFiscalNbsCode]=useState("");
  const [fiscalMunicipalityCode,setFiscalMunicipalityCode]=useState("3530300");
  const [fiscalSpecialTaxRegime,setFiscalSpecialTaxRegime]=useState("");
  const [fiscalIssWithheld,setFiscalIssWithheld]=useState(false);
  const [fiscalServiceDescription,setFiscalServiceDescription]=useState("");
  const [fiscalIssRate, setFiscalIssRate] = useState("");
  const [fiscalRpsSeries, setFiscalRpsSeries] = useState("");
  const [fiscalNfceSeries, setFiscalNfceSeries] = useState("1");
  const [fiscalCscId, setFiscalCscId] = useState("");
  const [fiscalCsc, setFiscalCsc] = useState("");
  const [fiscalCscConfigured, setFiscalCscConfigured] = useState(false);
  const [fiscalCertificate, setFiscalCertificate] = useState<File | null>(null);
  const [fiscalCertificatePassword, setFiscalCertificatePassword] = useState("");
  const [fiscalCertificateInfo, setFiscalCertificateInfo] = useState<{fileName?:string;validTo?:string;status?:string;daysToExpiry?:number;expiryLevel?:string}|null>(null);
  const [fiscalStorageProvider,setFiscalStorageProvider]=useState("");
  useEffect(() => {
    const stored = JSON.parse(localStorage.getItem(companyStorageKey(activeCompany.id, "settings")) || "{}");
    setCompanyName(activeCompany.legalName);
    setTradeName(activeCompany.tradeName);
    setCompanyDoc(formatCnpjInput(activeCompany.cnpj));
    setCity(activeCompany.city);
    setState(activeCompany.state || "SP");
    setEmail(activeCompany.email);
    setAddress(activeCompany.address);
    setLogo(activeCompany.logo || "");
    setPhoneNumberId(stored.phoneNumberId || "473138105880735");
    setWabaId(stored.wabaId || "449236708270435");
    setBusinessPhone(stored.businessPhone || activeCompany.phone || "");
  }, [activeCompany]);
  useEffect(() => {
    if (tab !== "Fiscal") return;
    setFiscalBusy(true);
    fetch("/api/fiscal-config", {cache:"no-store"}).then(async response => {
      const data=await response.json(); if(!response.ok) throw new Error(data.error || "Não foi possível carregar a configuração fiscal.");
      setFiscalEnvironment(String(data.company?.environment || "Homologação"));
      setFiscalTaxRegime(String(data.company?.taxRegime || "Simples Nacional"));
      setFiscalIe(String(data.company?.stateRegistration || ""));
      setFiscalIm(String(data.company?.municipalRegistration || ""));
      setFiscalServiceCode(String(data.nfse?.serviceCode || ""));
      setFiscalNbsCode(String(data.nfse?.nbsCode || ""));
      setFiscalMunicipalityCode(String(data.nfse?.municipalityCode || "3530300"));
      setFiscalSpecialTaxRegime(String(data.nfse?.specialTaxRegime || ""));
      setFiscalIssWithheld(Boolean(data.nfse?.issWithheld));
      setFiscalServiceDescription(String(data.nfse?.defaultServiceDescription || ""));
      setFiscalIssRate(String(data.nfse?.issRate || ""));
      setFiscalRpsSeries(String(data.nfse?.rpsSeries || ""));
      setFiscalNfceSeries(String(data.nfce?.series || "1"));
      setFiscalCscId(String(data.nfce?.cscId || ""));
      setFiscalCscConfigured(Boolean(data.nfce?.cscConfigured));
      setFiscalCsc("");
      setFiscalCertificateInfo(data.certificate || null);
      setFiscalStorageProvider(String(data.storage?.provider || ""));
    }).catch(error=>setSaved(error instanceof Error?error.message:"Não foi possível consultar a configuração fiscal.")).finally(()=>setFiscalBusy(false));
  }, [activeCompany.id, tab]);
  useEffect(() => {
    if(tab!=="WhatsApp")return;
    setWhatsAppBusy(true);
    fetch("/api/whatsapp",{cache:"no-store"}).then(async response=>{
      const data=await response.json(); if(!response.ok)throw new Error(data.error||"Não foi possível carregar a configuração do WhatsApp.");
      setPhoneNumberId(String(data.phoneNumberId||""));
      setWabaId(String(data.wabaId||""));
      setWhatsAppStatus({configured:Boolean(data.tokenConfigured),connected:false,tokenPreview:data.tokenPreview||""});
      setToken("");
    }).catch(error=>setSaved(error instanceof Error?error.message:"Não foi possível carregar a configuração do WhatsApp.")).finally(()=>setWhatsAppBusy(false));
  },[activeCompany.id,tab]);
  useEffect(() => {
    if(tab!=="Diagnóstico")return;
    let active=true;
    setHealthBusy(true);setHealthError("");setHealthFiscal(null);setHealthWhatsApp(null);
    Promise.all([
      fetch("/api/fiscal-config",{cache:"no-store"}),
      fetch("/api/whatsapp/web",{cache:"no-store",headers:{"X-Proar-Company-ID":activeCompany.id}}),
    ]).then(async([fiscalResponse,whatsAppResponse])=>{
      const [fiscal,whatsApp]=await Promise.all([fiscalResponse.json(),whatsAppResponse.json()]);
      if(!fiscalResponse.ok)throw new Error(fiscal.error||"Não foi possível consultar a configuração fiscal.");
      if(!whatsAppResponse.ok)throw new Error(whatsApp.error||"Não foi possível consultar a conexão NexoCloud.");
      if(!active)return;
      setHealthFiscal({
        taxRegime:String(fiscal.company?.taxRegime||""),serviceCode:String(fiscal.nfse?.serviceCode||""),
        serviceSeries:String(fiscal.nfse?.rpsSeries||""),nfceSeries:String(fiscal.nfce?.series||""),cscId:String(fiscal.nfce?.cscId||""),
        cscConfigured:Boolean(fiscal.nfce?.cscConfigured),certificateStatus:String(fiscal.certificate?.status||""),
        storageProvider:String(fiscal.storage?.provider||""),
      });
      setHealthWhatsApp({configured:Boolean(whatsApp.configured),state:String(whatsApp.state||""),automationEnabled:Boolean(whatsApp.automationEnabled),automationAvailable:Boolean(whatsApp.automationAvailable)});
    }).catch(error=>{if(active)setHealthError(error instanceof Error?error.message:"Não foi possível consultar a saúde da configuração.");})
      .finally(()=>{if(active)setHealthBusy(false);});
    return()=>{active=false;};
  },[activeCompany.id,tab]);
  const saveWhatsAppConfiguration=async()=>{
    setWhatsAppBusy(true);
    setSaved("Salvando configuração do WhatsApp...");
    try{
      const response=await fetch("/api/whatsapp",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        active:true,phoneNumberId:phoneNumberId.trim(),wabaId:wabaId.trim(),...(token.trim()?{accessToken:token.trim()}:{})
      })});
      const data=await response.json(); if(!response.ok)throw new Error(data.error||"Não foi possível salvar a configuração do WhatsApp.");
      setWhatsAppStatus({configured:Boolean(data.tokenConfigured),connected:false,tokenPreview:data.tokenPreview||""});
      setToken("");
      setSaved("✓ Configuração do WhatsApp salva no cofre da empresa.");
    }catch(error){setSaved(error instanceof Error?error.message:"Não foi possível salvar a configuração do WhatsApp.");}
    finally{setWhatsAppBusy(false);}
  };
  const testWhatsAppConfiguration=async()=>{
    setWhatsAppBusy(true); setSaved("Testando conexão com a Meta...");
    try{
      const response=await fetch("/api/whatsapp",{method:"POST"}); const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Falha ao testar o WhatsApp.");
      setWhatsAppStatus(current=>({...current,connected:true,verifiedName:data.verified_name||"",displayPhone:data.display_phone_number||""}));
      setSaved(`✓ WhatsApp conectado${data.verified_name?` • ${data.verified_name}`:""}.`);
    }catch(error){setWhatsAppStatus(current=>({...current,connected:false}));setSaved(error instanceof Error?error.message:"Falha no teste do WhatsApp.");}
    finally{setWhatsAppBusy(false);}
  };
  useEffect(() => {
    if (tab !== "Google Agenda") return;
    setGoogleCalendarBusy(true);
    fetch("/api/integrations/google-calendar/status",{cache:"no-store"}).then(async response=>{
      const data=await response.json(); if(!response.ok) throw new Error(data.error||"Não foi possível consultar o Google Agenda.");
      setGoogleCalendarStatus(data);
      const query=new URLSearchParams(window.location.search).get("googleCalendar");
      if(query==="connected") setSaved("✓ Google Agenda conectado com sucesso.");
      else if(query==="denied") setSaved("A conexão com o Google Agenda foi cancelada.");
      else if(query==="error"||query==="invalid") setSaved("Não foi possível concluir a conexão com o Google Agenda.");
    }).catch(error=>setSaved(error instanceof Error?error.message:"Não foi possível consultar o Google Agenda.")).finally(()=>setGoogleCalendarBusy(false));
  },[activeCompany.id,tab]);
  const connectGoogleCalendar = async () => {
    setGoogleCalendarBusy(true);
    try{const response=await fetch("/api/integrations/google-calendar/connect",{cache:"no-store"});const data=await response.json();if(!response.ok)throw new Error(data.error||"Não foi possível iniciar a conexão.");window.location.assign(String(data.authorizationUrl));}
    catch(error){setSaved(error instanceof Error?error.message:"Não foi possível conectar o Google Agenda.");setGoogleCalendarBusy(false);}
  };
  const disconnectGoogleCalendar = async () => {
    if(!window.confirm("Desconectar o Google Agenda deste usuário? Os eventos existentes no Google não serão excluídos."))return;
    setGoogleCalendarBusy(true);
    try{const response=await fetch("/api/integrations/google-calendar/status",{method:"DELETE"});const data=await response.json();if(!response.ok)throw new Error(data.error);setGoogleCalendarStatus(data);setSaved("Google Agenda desconectado deste usuário.");}
    catch(error){setSaved(error instanceof Error?error.message:"Não foi possível desconectar o Google Agenda.");}
    finally{setGoogleCalendarBusy(false);}
  };

  useEffect(() => {
    if (!isAdministrator || !["Inteligência Artificial","Diagnóstico"].includes(tab)) return;
    setAiBusy(true);
    fetch(`/api/ai-credential?company=${encodeURIComponent(activeCompany.id)}`, {cache:"no-store"}).then(async response => {
      const data=await response.json(); if(!response.ok) throw new Error(data.error); setAiStatus(data);
    }).catch(error=>setSaved(error instanceof Error?error.message:"Não foi possível consultar a integração.")).finally(()=>setAiBusy(false));
  }, [activeCompany.id, isAdministrator, tab]);
  const saveAiCredential = async () => {
    if (!aiKey.trim()) { setSaved("Informe a nova chave da OpenAI."); return; }
    setAiBusy(true); setSaved("Salvando credencial protegida...");
    try { const response=await fetch(`/api/ai-credential?company=${encodeURIComponent(activeCompany.id)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({apiKey:aiKey})}); const data=await response.json(); if(!response.ok)throw new Error(data.error); setAiStatus({configured:true,last4:data.last4,source:"company",validationStatus:"pending",validationMessage:"Chave salva. Teste a conexão para validar o acesso.",validatedAt:null}); setAiKey(""); setSaved("✓ Credencial salva de forma criptografada. Agora teste a conexão."); } catch(error){setSaved(error instanceof Error?error.message:"Não foi possível salvar a credencial.");} finally{setAiBusy(false);}
  };
  const testAiCredential = async () => { setAiBusy(true); setAiStatus(previous=>({...previous,validationStatus:"testing",validatedAt:null,validationMessage:"Testando a credencial no servidor..."})); setSaved("Testando conexão..."); try { const response=await fetch(`/api/ai-credential?company=${encodeURIComponent(activeCompany.id)}`,{method:"POST"}); const data=await response.json(); setAiStatus(previous=>({...previous,validationStatus:data.validationStatus|| (response.ok?"valid":"failed"),validatedAt:data.validatedAt||null,validationMessage:data.message||data.error||"Resultado do teste indisponível."})); if(!response.ok)throw new Error(data.error); setSaved(data.message); } catch(error){setAiStatus(previous=>({...previous,validationStatus:"failed",validatedAt:null,validationMessage:error instanceof Error?error.message:"Falha no teste da conexão."}));setSaved(error instanceof Error?error.message:"Falha no teste da conexão.");} finally{setAiBusy(false);} };
  const removeAiCredential = async () => { if(!window.confirm("Remover a credencial de IA desta empresa?"))return; setAiBusy(true); try { const response=await fetch(`/api/ai-credential?company=${encodeURIComponent(activeCompany.id)}`,{method:"DELETE"}); const data=await response.json(); if(!response.ok)throw new Error(data.error); setAiStatus({configured:false,last4:null,source:"none",validationStatus:"pending",validationMessage:"Credencial removida.",validatedAt:null}); setSaved("Credencial da empresa removida."); } catch(error){setSaved(error instanceof Error?error.message:"Não foi possível remover a credencial.");} finally{setAiBusy(false);} };

  const saveFiscalConfiguration = async () => {
    if (fiscalEnvironment === "Produção" && !window.confirm("Confirmar alteração/salvamento da configuração fiscal em PRODUÇÃO? Emissões reais poderão ser transmitidas quando os adaptadores estiverem habilitados.")) return;
    setFiscalBusy(true); setSaved("Salvando configuração fiscal protegida...");
    try {
      const response=await fetch("/api/fiscal-config",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        company:{environment:fiscalEnvironment,taxRegime:fiscalTaxRegime,stateRegistration:fiscalIe,municipalRegistration:fiscalIm},
        nfse:{provider:"SEFIN Nacional",serviceCode:fiscalServiceCode,nbsCode:fiscalNbsCode,municipalityCode:fiscalMunicipalityCode,specialTaxRegime:fiscalSpecialTaxRegime,issWithheld:fiscalIssWithheld,defaultServiceDescription:fiscalServiceDescription,issRate:fiscalIssRate,rpsSeries:fiscalRpsSeries},
        nfce:{series:fiscalNfceSeries,cscId:fiscalCscId,...(fiscalCsc.trim()?{csc:fiscalCsc.trim()}:{})},
      })});
      const data=await response.json(); if(!response.ok)throw new Error(data.error || "Não foi possível salvar a configuração fiscal.");
      if (fiscalCsc.trim()) setFiscalCscConfigured(true); setFiscalCsc(""); setFiscalCertificateInfo(data.certificate || fiscalCertificateInfo); setFiscalStorageProvider(String(data.storage?.provider || fiscalStorageProvider)); setSaved("✓ Configuração fiscal salva no cofre da empresa.");
    } catch(error){setSaved(error instanceof Error?error.message:"Não foi possível salvar a configuração fiscal.");} finally{setFiscalBusy(false);}
  };
  const uploadFiscalCertificate = async () => {
    if(!fiscalCertificate || !fiscalCertificatePassword){setSaved("Selecione o certificado A1 e informe a senha.");return;}
    setFiscalBusy(true); setSaved("Validando e armazenando certificado...");
    try {
      const form=new FormData(); form.set("certificate",fiscalCertificate); form.set("password",fiscalCertificatePassword);
      const response=await fetch("/api/fiscal-config",{method:"POST",body:form}); const data=await response.json(); if(!response.ok)throw new Error(data.error || "Não foi possível importar o certificado.");
      setFiscalCertificateInfo(data.certificate || null); setFiscalStorageProvider(String(data.storage?.provider || fiscalStorageProvider)); setFiscalCertificate(null); setFiscalCertificatePassword(""); setSaved("✓ Certificado A1 validado e armazenado no cofre fiscal.");
    } catch(error){setSaved(error instanceof Error?error.message:"Falha ao importar certificado.");} finally{setFiscalBusy(false);}
  };
  const updateCompany = () => {
    const normalizedDocument = normalizeCnpj(companyDoc);
    const updatedId = !normalizeCnpj(activeCompany.cnpj) && normalizedDocument.length === 14 ? normalizedDocument : activeCompany.id;
    const updated: TenantCompany = { ...activeCompany, id: updatedId, legalName: companyName.trim(), tradeName: tradeName.trim() || companyName.trim(), cnpj: formatCnpj(companyDoc), city: city.trim(), state, email: email.trim(), address: address.trim(), phone: businessPhone };
    if (updatedId !== activeCompany.id) ["settings", "customers", "service-orders", "module-records"].forEach(resource => {
      const previous = localStorage.getItem(companyStorageKey(activeCompany.id, resource));
      if (previous) localStorage.setItem(companyStorageKey(updatedId, resource), previous);
    });
    const next = companies.map(company => company.id === activeCompany.id ? updated : company);
    onCompaniesChange(next, true);
    onSelectCompany(updated);
    return updated;
  };
  const [companySaving, setCompanySaving] = useState(false);
  const [logoSaving,setLogoSaving]=useState(false);
  const logoDirty=logo!==(activeCompany.logo||"");
  const companyProfileDirty=companyName!==activeCompany.legalName||tradeName!==activeCompany.tradeName||normalizeCnpj(companyDoc)!==normalizeCnpj(activeCompany.cnpj)||city!==activeCompany.city||state!==(activeCompany.state||"SP")||email!==activeCompany.email||address!==activeCompany.address;
  const saveReportLogo=async()=>{
    if(logoSaving||companySaving||!logoDirty)return;
    if(companyProfileDirty){
      setSaved("Salve primeiro os demais dados da empresa e depois selecione novamente a logomarca.");return;
    }
    setLogoSaving(true);setSaved("");
    const nextLogo=logo;
    try{
      const response=await fetch(`/api/company-report-logo?company=${encodeURIComponent(activeCompany.id)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({logo:nextLogo})});
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.saved)throw new Error(result.error||"O servidor não confirmou a logomarca.");
      const updated={...activeCompany,logo:nextLogo};
      onCompaniesChange(companies.map(company=>company.id===updated.id?updated:company),true);
      onSelectCompany(updated);
      setSaved(nextLogo?"✓ Logomarca dos relatórios salva no cadastro da empresa.":"✓ Logomarca removida do cadastro da empresa.");
    }catch(error){setSaved(error instanceof Error?"Não foi salvo: "+error.message:"Não foi possível salvar a logomarca.");}
    finally{setLogoSaving(false);}
  };
  const save = async () => {
    if(logoDirty&&!companyProfileDirty){await saveReportLogo();return;}
    if (companySaving) return;
    setCompanySaving(true);
    setSaved("");
    try {
      const proposed = { ...activeCompany, legalName: companyName.trim(), tradeName: tradeName.trim() || companyName.trim(), cnpj: formatCnpj(companyDoc), city: city.trim(), state, email: email.trim(), address: address.trim(), phone: businessPhone };
      const response = await fetch("/api/companies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(proposed) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.saved) throw new Error(result.error || "O servidor não confirmou o salvamento da empresa.");
      const updated = updateCompany();
      localStorage.setItem(companyStorageKey(updated.id, "settings"), JSON.stringify({ companyName, companyDoc, city, state, logo:updated.logo, phoneNumberId, wabaId, businessPhone, tokenConfigured: Boolean(token) }));
      setToken("");
      setSaved(logoDirty?"✓ Dados da empresa salvos. Selecione novamente a logomarca para gravá-la separadamente.":"✓ Cadastro da empresa confirmado no banco de dados.");
    } catch (error) {
      setSaved(error instanceof Error ? "Não foi salvo: " + error.message : "Não foi possível salvar a empresa.");
    } finally {
      setCompanySaving(false);
    }
  };
  const readLogo = (file?: File) => {
    if (!file) return;
    if (file.size > 2_000_000) { setSaved("A logomarca deve ter no máximo 2 MB."); return; }
    if (!["image/png","image/jpeg","image/webp"].includes(file.type)) { setSaved("Selecione uma logomarca PNG, JPG ou WebP."); return; }
    const reader = new FileReader();
    reader.onload = () => setLogo(String(reader.result || ""));
    reader.readAsDataURL(file);
  };
  const createCompany = () => {
    const cnpj = normalizeCnpj(companyDoc);
    if (cnpj.length !== 14) { setSaved("Informe um CNPJ válido com 14 números."); return; }
    if (companies.some(company => normalizeCnpj(company.cnpj) === cnpj && company.id !== activeCompany.id)) { setSaved("Este CNPJ já possui uma empresa cadastrada."); return; }
    const company: TenantCompany = { id: companyIdFromCnpj(cnpj), legalName: companyName.trim() || "Nova empresa", tradeName: tradeName.trim() || companyName.trim() || "Nova empresa", cnpj: formatCnpj(cnpj), city: city.trim(), state, phone: businessPhone, email: email.trim(), address: address.trim(), logo, status: "Ativa", createdAt: new Date().toISOString() };
    onCompaniesChange([...companies, company]);
    onSelectCompany(company);
    setTab("Empresa");
    setSaved("Empresa criada com uma base de dados independente.");
  };
  const toggleCompany = (company: TenantCompany) => {
    const nextStatus = company.status === "Ativa" ? "Bloqueada" : "Ativa";
    const next = companies.map(item => item.id === company.id ? { ...item, status: nextStatus } as TenantCompany : item);
    onCompaniesChange(next);
    if (company.id === activeCompany.id && nextStatus === "Bloqueada") setSaved("Empresa bloqueada. Os usuários deste CNPJ não poderão acessar os dados.");
  };
  const cities = ["Mirassol", "São José do Rio Preto", "Olímpia", "Monte Aprazível", "Bálsamo", "Jaci", "Bady Bassitt", "Neves Paulista", "Barretos"];
  const healthChecks = [
    {label:"Cadastro empresarial",ok:Boolean(activeCompany.legalName&&normalizeCnpj(activeCompany.cnpj).length===14&&activeCompany.phone&&activeCompany.email),detail:"Razão social, CNPJ, telefone e e-mail",tab:"Empresa" as const},
    {label:"Endereço operacional",ok:Boolean(activeCompany.address&&activeCompany.city&&activeCompany.state),detail:"Endereço, município e UF",tab:"Empresa" as const},
    {label:"Identidade visual",ok:Boolean(activeCompany.logo),detail:"Logomarca da empresa para documentos",tab:"Empresa" as const},
    {label:"Dados fiscais",ok:Boolean(healthFiscal?.taxRegime&&healthFiscal.storageProvider),detail:healthFiscal?.storageProvider?`Regime ${healthFiscal.taxRegime} • cofre fiscal disponível`:"Regime e cofre fiscal",tab:"Fiscal" as const},
    {label:"Emissão NFS-e",ok:Boolean(healthFiscal?.serviceCode&&healthFiscal.serviceSeries&&healthFiscal.certificateStatus==="Válido"),detail:"Código de serviço, série DPS/RPS e certificado A1 válido",tab:"Fiscal" as const},
    {label:"Emissão NFC-e",ok:Boolean(healthFiscal?.nfceSeries&&healthFiscal.cscId&&healthFiscal.cscConfigured),detail:"Série e CSC configurados",tab:"Fiscal" as const},
    {label:"Conexão NexoCloud",ok:healthWhatsApp?.state==="open",detail:healthWhatsApp?.configured?healthWhatsApp.state==="open"?"Número pareado para esta empresa":"Servidor pronto; falta parear o número desta empresa":"Endpoint seguro ainda não configurado pela gestão",tab:"WhatsApp" as const},
    {label:"Envios automáticos",ok:Boolean(healthWhatsApp?.automationEnabled&&healthWhatsApp.automationAvailable),detail:healthWhatsApp?.automationAvailable?"Automação geral liberada; ativação vinculada a esta empresa":"Desativados até liberação geral e ativação nesta empresa",tab:"WhatsApp" as const},
    ...(isAdministrator?[{label:"Integração de IA",ok:Boolean((aiStatus.configured||aiStatus.source==="environment")&&aiStatus.validationStatus==="valid"),detail:aiStatus.validationStatus==="valid"?(aiStatus.validatedAt?`Conexão validada em ${new Date(aiStatus.validatedAt).toLocaleString("pt-BR")}`:"Conexão validada"):aiStatus.validationStatus==="failed"?"Teste falhou. Revise a chave, o projeto e a conexão.":aiStatus.configured?"Credencial salva; falta testar a conexão":aiStatus.source==="environment"?"Chave do servidor disponível; falta testar a conexão":"Credencial não configurada",tab:"Inteligência Artificial" as const}]:[]),
  ];
  const healthReady=healthChecks.filter(item=>item.ok).length;
  return <section className="settings-page">
    <div className="management-hero settings-hero"><div><span className="section-kicker"><Settings size={12}/> CENTRAL DE CONFIGURAÇÕES</span><p>Dados empresariais, integrações, emissão fiscal e segurança em uma área centralizada.</p></div><div className="settings-health"><ShieldCheck size={19}/><span><b>Ambiente protegido</b><small>Credenciais sensíveis permanecem mascaradas</small></span></div></div>
    <div className="settings-layout"><nav className="settings-nav">{[{name:"Empresa",icon:Building2,text:"Dados e logomarca"},{name:"Diagnóstico",icon:Stethoscope,text:"Saúde da configuração"},{name:"WhatsApp",icon:MessageCircle,text:"API oficial e NexoCloud"},{name:"Google Agenda",icon:CalendarDays,text:"Sincronização de OS e agenda"},{name:"Fiscal",icon:FileText,text:"NF-e, NFC-e e NFS-e"},...(isAdministrator?[{name:"Inteligência Artificial",icon:Sparkles,text:"Credencial OpenAI protegida"}]:[]),{name:"Segurança",icon:ShieldCheck,text:"Acessos e proteção"}].map(item => <button key={item.name} className={tab === item.name ? "active" : ""} onClick={() => setTab(item.name as typeof tab)}><item.icon size={17}/><span><b>{item.name}</b><small>{item.text}</small></span></button>)}</nav>
      <div className="settings-card"><header><div><small>CONFIGURAÇÃO • {tab.toUpperCase()}</small><h3>{tab === "WhatsApp" ? "WhatsApp Business Platform" : tab === "Google Agenda" ? "Integração com Google Agenda" : tab === "Empresa" ? "Cadastro da empresa" : tab === "Fiscal" ? "Configuração fiscal" : tab === "Diagnóstico" ? "Saúde da configuração" : tab === "Inteligência Artificial" ? "Credencial segura da OpenAI" : "Segurança do sistema"}</h3></div><span className="settings-status"><i/> {tab === "Google Agenda" ? googleCalendarStatus.connected ? `Conectado${googleCalendarStatus.email ? ` • ${googleCalendarStatus.email}` : ""}` : "Não conectado" : tab === "Inteligência Artificial" ? aiStatus.validationStatus==="valid" ? `Conexão validada • final ${aiStatus.last4||"servidor"}` : aiStatus.validationStatus==="failed" ? "Teste de conexão falhou" : aiStatus.configured ? `Salva • não testada • final ${aiStatus.last4}` : aiStatus.source === "environment" ? "Fallback do servidor • não testado" : "Não configurada" : "Configuração disponível"}</span></header>
        {tab === "Empresa" && <div className="settings-form company-settings-form"><label>Razão social / Nome empresarial<input value={companyName} onChange={event => setCompanyName(event.target.value)}/></label><label>Nome fantasia<input value={tradeName} onChange={event => setTradeName(event.target.value)}/></label><label>CNPJ<input value={companyDoc} onChange={event => setCompanyDoc(formatCnpjInput(event.target.value))} placeholder="00.000.000/0000-00" inputMode="numeric" autoComplete="off"/></label><label>Telefone<input type="tel" inputMode="tel" value={formatBrazilPhone(businessPhone)} onChange={event => setBusinessPhone(event.target.value)}/></label><label>E-mail<input type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="contato@empresa.com.br"/></label><label>Cidade<input aria-label="Cidade" list="proar-cities" value={city} onChange={event => setCity(event.target.value)} placeholder="Selecione ou digite a cidade"/><datalist id="proar-cities">{cities.map(item => <option key={item}>{item}</option>)}</datalist></label><label>Estado<select aria-label="Estado" value={state} onChange={event => setState(event.target.value)}>{["SP","MG","PR","RJ","MS","GO","SC","RS"].map(item => <option key={item}>{item}</option>)}</select></label><label className="wide">Endereço completo<input value={address} onChange={event => setAddress(event.target.value)} placeholder="Rua, número e bairro"/></label><div className="wide company-logo-field"><div className="company-logo-preview">{logo ? <img src={logo} alt="Logomarca da empresa"/> : <Building2 size={30}/>}</div><div><b>Logomarca dos relatórios</b><p>Será utilizada nos cabeçalhos de PDF, impressão, orçamentos e ordens de serviço.</p><label className="logo-upload"><ImagePlus size={15}/> Selecionar logomarca<input type="file" accept="image/png,image/jpeg,image/webp" disabled={logoSaving} onChange={event => {readLogo(event.target.files?.[0]);event.currentTarget.value="";}}/></label>{logo && <button className="logo-remove" type="button" disabled={logoSaving} onClick={() => setLogo("")}><Trash2 size={13}/> Remover</button>}{logoDirty&&<button type="button" className="outline-btn" disabled={logoSaving} onClick={()=>void saveReportLogo()}><CheckCircle2 size={14}/> {logoSaving?"Salvando logomarca…":"Salvar logomarca"}</button>}</div></div></div>}
        {tab === "WhatsApp" && <div className="settings-form whatsapp-settings-form"><div className="wide whatsapp-account-status"><MessageCircle size={20}/><div><small>WHATSAPP BUSINESS PLATFORM</small><b>{whatsAppStatus.connected?(whatsAppStatus.verifiedName||"Conta conectada"):whatsAppStatus.configured?"Credencial salva • conexão ainda não testada":"Integração não configurada"}</b><span>{whatsAppStatus.connected?(whatsAppStatus.displayPhone||businessPhone):whatsAppStatus.tokenPreview?`Token ${whatsAppStatus.tokenPreview}`:"Configure os IDs e o token permanente."}</span></div>{whatsAppStatus.connected?<CheckCircle2 size={19}/>:<AlertTriangle size={19}/>}</div><label>Phone Number ID<input value={phoneNumberId} onChange={event => setPhoneNumberId(event.target.value)} inputMode="numeric"/><small>ID do número, diferente do telefone.</small></label><label>WABA ID<input value={wabaId} onChange={event => setWabaId(event.target.value)} inputMode="numeric"/><small>ID da conta WhatsApp Business.</small></label><label className="wide">Token permanente<input type="password" value={token} onChange={event => setToken(event.target.value)} autoComplete="new-password" placeholder="Cole o token gerado pelo Utilizador do Sistema"/><small>Por segurança, o token nunca será mostrado depois de salvo.</small></label><div className="wide settings-security-note"><ShieldCheck size={17}/><span><b>Permissões necessárias</b><small>whatsapp_business_management e whatsapp_business_messaging</small></span></div><div className="wide settings-footer-actions"><button className="primary-btn" disabled={whatsAppBusy||!phoneNumberId.trim()||!wabaId.trim()||(!token.trim()&&!whatsAppStatus.configured)} onClick={()=>void saveWhatsAppConfiguration()}><Save size={14}/>{whatsAppBusy?"Salvando...":"Salvar API WhatsApp"}</button><button className="outline-btn" disabled={whatsAppBusy||!whatsAppStatus.configured} onClick={()=>void testWhatsAppConfiguration()}><Zap size={14}/> Testar conexão</button></div></div>}
        {tab === "WhatsApp" && <><p><a href="/atendimento">Abrir central de atendimento, CRM e assistente local</a></p><WhatsAppWebConnection key={activeCompany.id} companyId={activeCompany.id}/></>}
        {tab === "Diagnóstico" && <div className="settings-form configuration-health-panel"><div className="wide configuration-health-summary"><div><span className="section-kicker"><Stethoscope size={13}/> REVISÃO DA EMPRESA ATIVA</span><h4>{healthBusy?"Verificando configurações…":`${healthReady} de ${healthChecks.length} itens prontos`}</h4><p>Empresa: <b>{activeCompany.tradeName}</b> • identificador {activeCompany.id}</p></div><strong>{healthBusy?"…":`${Math.round(healthReady/healthChecks.length*100)}%`}</strong></div>{healthError&&<p className="wide configuration-health-error" role="alert">{healthError}</p>}{healthChecks.map(item=><article className={`wide configuration-health-item ${item.ok?"ready":"pending"}`} key={item.label}><span>{item.ok?<CheckCircle2 size={18}/>:<AlertTriangle size={18}/>}</span><div><b>{item.label}</b><small>{item.detail}</small></div><button type="button" onClick={()=>setTab(item.tab)}>Revisar <ArrowRight size={13}/></button></article>)}<p className="wide configuration-health-note">Este diagnóstico consulta os dados disponíveis para a empresa ativa. Itens fiscais e conexões externas precisam de conferência no ambiente de homologação antes de emissão ou envio real.</p></div>}
        {tab === "Google Agenda" && <div className="settings-form google-calendar-settings">
          <div className="wide google-calendar-connection-card"><CalendarDays size={24}/><div><small>GOOGLE CALENDAR</small><b>{googleCalendarStatus.connected ? "Agenda conectada" : "Agenda ainda não conectada"}</b><span>{googleCalendarStatus.connected ? (googleCalendarStatus.email || "Conta Google autorizada") : "Conecte sua conta Google para sincronizar os agendamentos das Ordens de Serviço."}</span></div><span className={`integration-state ${googleCalendarStatus.connected?"connected":"disconnected"}`}>{googleCalendarStatus.connected?"Conectado":"Desconectado"}</span></div>
          <div className="wide settings-security-note"><ShieldCheck size={17}/><span><b>Conexão por usuário e empresa</b><small>Os tokens OAuth ficam criptografados no servidor. O ProAR solicita acesso ao Google Calendar e nunca armazena sua senha do Google.</small></span></div>
          <div className="wide google-calendar-capabilities"><article><CheckCircle2 size={16}/><span><b>OS → Google Agenda</b><small>Cria ou atualiza um único evento usando o eventId salvo na OS.</small></span></article><article><RefreshCw size={16}/><span><b>Reagendamento sem duplicidade</b><small>Alterações atualizam o mesmo evento.</small></span></article><article><Bell size={16}/><span><b>Lembretes</b><small>Alertas de 2 horas e 30 minutos antes.</small></span></article></div>
          {googleCalendarStatus.connected && <div className="wide google-calendar-account"><span><b>Conta conectada</b><small>{googleCalendarStatus.email || "Conta Google"} • calendário {googleCalendarStatus.calendarId || "primary"}</small></span>{googleCalendarStatus.connectedAt&&<small>Conectado em {new Date(googleCalendarStatus.connectedAt).toLocaleString("pt-BR")}</small>}</div>}
          {googleCalendarStatus.configured === false && <p className="wide" role="status">A conexão aguarda a configuração das credenciais OAuth do Google no servidor do ProAR.</p>}
          <div className="wide settings-footer-actions">{googleCalendarStatus.connected?<button className="outline-btn" disabled={googleCalendarBusy} onClick={()=>void disconnectGoogleCalendar()}><LogOut size={14}/> Desconectar Google Agenda</button>:<button className="primary-btn" disabled={googleCalendarBusy || googleCalendarStatus.configured !== true} onClick={()=>void connectGoogleCalendar()}><CalendarDays size={14}/>{googleCalendarBusy?"Conectando...":"Conectar Google Agenda"}</button>}</div>
        </div>}
        {tab === "Fiscal" && <div className="settings-form fiscal-settings-form">
          <div className={`wide settings-security-note fiscal-environment-note ${fiscalEnvironment === "Produção" ? "production" : "homologation"}`}><ShieldCheck size={17}/><span><b>{fiscalEnvironment === "Produção" ? "AMBIENTE DE PRODUÇÃO" : "AMBIENTE DE HOMOLOGAÇÃO"}</b><small>{fiscalEnvironment === "Produção" ? "Configuração destinada a documentos fiscais reais. Alterações exigem confirmação." : "Use este ambiente para testes antes de habilitar emissões reais."}</small></span></div>
          <label>Ambiente<select value={fiscalEnvironment} onChange={event=>setFiscalEnvironment(event.target.value)}><option>Homologação</option><option>Produção</option></select></label>
          <label>Regime tributário<select value={fiscalTaxRegime} onChange={event=>setFiscalTaxRegime(event.target.value)}><option>Simples Nacional</option><option>Lucro Presumido</option><option>Lucro Real</option></select></label>
          <label>Inscrição Estadual<input value={fiscalIe} onChange={event=>setFiscalIe(event.target.value)} placeholder="IE da empresa"/></label>
          <label>Inscrição Municipal<input value={fiscalIm} onChange={event=>setFiscalIm(event.target.value)} placeholder="IM da empresa"/></label>
          <label>Município emissor • código IBGE<input inputMode="numeric" maxLength={7} value={fiscalMunicipalityCode} onChange={event=>setFiscalMunicipalityCode(event.target.value.replace(/\D/g,"").slice(0,7))} placeholder="7 dígitos"/></label>
          <label>Código do serviço (LC 116 / município)<input value={fiscalServiceCode} onChange={event=>setFiscalServiceCode(event.target.value)} placeholder="Conforme cadastro fiscal municipal"/></label>
          <label>Código NBS do serviço<input value={fiscalNbsCode} onChange={event=>setFiscalNbsCode(event.target.value)} placeholder="Conforme lista NBS vigente"/></label>
          <label>ISS padrão (%)<input type="number" min="0" step="0.01" value={fiscalIssRate} onChange={event=>setFiscalIssRate(event.target.value)} placeholder="0,00"/></label>
          <label>Regime especial de tributação<input value={fiscalSpecialTaxRegime} onChange={event=>setFiscalSpecialTaxRegime(event.target.value)} placeholder="Somente se aplicável"/></label>
          <label>Descrição padrão do serviço<input value={fiscalServiceDescription} onChange={event=>setFiscalServiceDescription(event.target.value)} placeholder="Texto usado como sugestão na DPS"/></label>
          <label className="fiscal-checkbox-field"><input type="checkbox" checked={fiscalIssWithheld} onChange={event=>setFiscalIssWithheld(event.target.checked)}/> ISS retido pelo tomador</label>
          <label>Série RPS / DPS<input value={fiscalRpsSeries} onChange={event=>setFiscalRpsSeries(event.target.value)} placeholder="Série configurada"/></label>
          <label>Série NFC-e<input value={fiscalNfceSeries} onChange={event=>setFiscalNfceSeries(event.target.value)} placeholder="1"/></label>
          <label>ID CSC<input value={fiscalCscId} onChange={event=>setFiscalCscId(event.target.value)} placeholder="Identificador do CSC"/></label>
          <label>CSC<input type="password" autoComplete="new-password" value={fiscalCsc} onChange={event=>setFiscalCsc(event.target.value)} placeholder="Preencha somente para cadastrar/trocar"/><small>O valor não é exibido novamente.</small></label>
          <div className="wide fiscal-certificate-card"><div><LockKeyhole size={18}/><span><b>Certificado digital A1</b><small>{fiscalCertificateInfo ? `${fiscalCertificateInfo.fileName || "Certificado"} • ${fiscalCertificateInfo.status || "Status indisponível"}${typeof fiscalCertificateInfo.daysToExpiry === "number" ? ` • ${fiscalCertificateInfo.daysToExpiry} dia(s)` : ""}` : "Nenhum certificado disponível para esta empresa."}</small></span></div><div className="fiscal-certificate-inputs"><label>Arquivo<input type="file" accept=".pfx,.p12" onChange={event=>setFiscalCertificate(event.target.files?.[0] || null)}/></label><label>Senha<input type="password" autoComplete="new-password" value={fiscalCertificatePassword} onChange={event=>setFiscalCertificatePassword(event.target.value)} placeholder="Senha do A1"/></label><button type="button" className="outline-btn" disabled={fiscalBusy||!fiscalCertificate||!fiscalCertificatePassword} onClick={()=>void uploadFiscalCertificate()}><LockKeyhole size={14}/> Importar certificado</button></div></div>
          <div className="wide fiscal-diagnostics"><span><CheckCircle2 size={14}/> Empresa identificada</span><span className={fiscalStorageProvider?"ok":"pending"}>{fiscalStorageProvider?"✓":"!"} Cofre fiscal {fiscalStorageProvider==="database"?"• banco principal":fiscalStorageProvider?"• redundante":"• indisponível"}</span><span className={fiscalCertificateInfo?.status === "Válido" ? "ok" : "pending"}>{fiscalCertificateInfo?.status === "Válido" ? "✓" : "!"} Certificado A1</span><span className={fiscalServiceCode ? "ok" : "pending"}>{fiscalServiceCode ? "✓" : "!"} NFS-e</span><span className={fiscalCscId && fiscalCscConfigured ? "ok" : "pending"}>{fiscalCscId && fiscalCscConfigured ? "✓" : "!"} CSC NFC-e</span><span className={fiscalEnvironment === "Produção" ? "production" : "homologation"}>{fiscalEnvironment}</span></div>
        </div>}
        {tab === "Inteligência Artificial" && isAdministrator && <div className="settings-form"><div className="wide settings-security-note"><ShieldCheck size={17}/><span><b>A chave nunca volta ao navegador</b><small>O servidor armazena a credencial criptografada e informa apenas os quatro últimos caracteres.</small></span></div><label className="wide">{aiStatus.configured ? "Trocar chave da OpenAI" : "Chave da OpenAI"}<input type="password" autoComplete="new-password" value={aiKey} onChange={event=>setAiKey(event.target.value)} placeholder={aiStatus.configured?`Configurada • final ${aiStatus.last4}`:"sk-proj-..."}/></label><div className="wide settings-footer-actions"><button className="primary-btn" disabled={aiBusy||!aiKey.trim()} onClick={()=>void saveAiCredential()}><LockKeyhole size={14}/>{aiStatus.configured?"Trocar chave":"Salvar chave"}</button><button className="outline-btn" disabled={aiBusy||(!aiStatus.configured&&aiStatus.source==="none")} onClick={()=>void testAiCredential()}><Zap size={14}/> Testar conexão</button>{aiStatus.configured&&<button className="outline-btn" disabled={aiBusy} onClick={()=>void removeAiCredential()}><Trash2 size={14}/> Remover chave</button>}</div><p className="wide configuration-health-note" role="status">{aiStatus.validationMessage||"Salve a credencial e teste a conexão para confirmar o acesso à OpenAI."}{aiStatus.validationStatus==="valid"&&aiStatus.validatedAt?` Última validação: ${new Date(aiStatus.validatedAt).toLocaleString("pt-BR")}.`:""}</p></div>}
        {tab === "Segurança" && <div className="settings-form"><label className="wide settings-switch"><span><b>Exigir autenticação individual</b><small>Somente funcionários ativos podem entrar.</small></span><input type="checkbox" defaultChecked/></label><label className="wide settings-switch"><span><b>Encerrar sessão por inatividade</b><small>Protege o sistema em computadores compartilhados.</small></span><input type="checkbox" defaultChecked/></label></div>}
        <footer><small>Empresa ativa: {activeCompany.tradeName} • base {activeCompany.id}</small>{tab !== "Inteligência Artificial" && tab !== "Google Agenda" && tab !== "WhatsApp" && tab !== "Diagnóstico" && <div className="settings-footer-actions">{tab === "Empresa" && normalizeCnpj(companyDoc) !== normalizeCnpj(activeCompany.cnpj) && <button className="outline-btn" onClick={createCompany}><Plus size={15}/> Criar como nova empresa</button>}<button className="primary-btn" disabled={(tab === "Fiscal" && fiscalBusy) || (tab === "Empresa" && companySaving)} onClick={tab === "Fiscal" ? ()=>void saveFiscalConfiguration() : ()=>void save()}><CheckCircle2 size={15}/> {tab === "Fiscal" ? "Salvar configuração fiscal" : "Salvar configurações"}</button></div>}</footer>
      </div></div>
  </section>;
}

function HousesWorkModule({ companyId, company, responsibleUser = "Usuário do ProAR", canViewProjectCost=false,projectCosts=[],onSaveProjectCost,catalogProducts=[],sourceProducts=[],sourcePurchases=[],sourceWorks=[],sourceLedger=[],purchaseSourceStatus,canCreateRequisitions=false,canReviewRequisitions=false,canViewWorkInventory=false,canPostWorkStock=false,operationalRevision=0,onPostWorkStock,actorUsername="" }: { companyId: string; company: TenantCompany; responsibleUser?: string;canViewProjectCost?:boolean;projectCosts?:ModuleRecord[];onSaveProjectCost?:(revision:ProjectCostRevision)=>Promise<boolean>;catalogProducts?:ModuleRecord[];sourceProducts?:ModuleRecord[];sourcePurchases?:ModuleRecord[];sourceWorks?:ModuleRecord[];sourceLedger?:ModuleRecord[];purchaseSourceStatus?:"synced"|"offline"|"pending";canCreateRequisitions?:boolean;canReviewRequisitions?:boolean;canViewWorkInventory?:boolean;canPostWorkStock?:boolean;operationalRevision?:number;onPostWorkStock?:(body:Record<string,unknown>)=>Promise<boolean>;actorUsername?:string }) {
  const projectsKey = companyStorageKey(companyId, "obras-cadastradas");
  const selectedProjectKey = companyStorageKey(companyId, "obra-selecionada");
  const [projects, setProjects] = useState<WorkProject[]>([RESERVA_IMPERIAL]);
  const [activeProjectId, setActiveProjectId] = useState(RESERVA_IMPERIAL.id);
  const [projectsReady, setProjectsReady] = useState(false);
  const activeProject = projects.find(project => project.id === activeProjectId) ?? projects[0] ?? RESERVA_IMPERIAL;
  const storageKey = activeProject.id === RESERVA_IMPERIAL.id ? companyStorageKey(companyId, "obra-142-casas") : companyStorageKey(companyId, `obra-${activeProject.id}-itens`);
  const shareKey = activeProject.id === RESERVA_IMPERIAL.id ? companyStorageKey(companyId, "obra-142-public-token") : companyStorageKey(companyId, `obra-${activeProject.id}-public-token`);
  const createHouses = (project = activeProject) => [...project.blocks.flatMap(({ block, houses }) => Array.from({ length: houses }, (_, index): HouseWorkItem => ({ id: `${block}-${String(index + 1).padStart(2, "0")}`, block, lot: index + 1, kind: "house", status: "INÍCIO DE OBRA", history: [] }))), ...project.commonAreas.map((name,index): HouseWorkItem => ({ id:`common-${String(index + 1).padStart(2,"0")}`, block:"Áreas Comuns", lot:index + 1, kind:"common", name, status:"INÍCIO DE OBRA", history:[] }))];
  const [houses, setHouses] = useState<HouseWorkItem[]>([]);
  const [mapLoading, setMapLoading] = useState(true);
  const [blockFilter, setBlockFilter] = useState("Todas");
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [workPriorityFilter,setWorkPriorityFilter]=useState<WorkPriorityFilter>("all");
  const [query, setQuery] = useState("");
  // Quadras recolhidas por padrão: 147 cartões abertos ocupavam ~10 mil px (50 mil no celular).
  const [openBlocks, setOpenBlocks] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<HouseWorkItem | null>(null);
  const [nextStatus, setNextStatus] = useState<HouseWorkStatus>("INÍCIO DE OBRA");
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [houseModalTab, setHouseModalTab] = useState<"Etapa" | "Perdas e Roubos">("Etapa");
  const [incidentType, setIncidentType] = useState<"Perda" | "Roubo">("Perda");
  const [incidentNote, setIncidentNote] = useState("");
  const [incidentPhoto, setIncidentPhoto] = useState("");
  const [historyHouse, setHistoryHouse] = useState<HouseWorkItem | null>(null);
  const [historyUpdate, setHistoryUpdate] = useState<HouseWorkUpdate | null>(null);
  const [reportNotice, setReportNotice] = useState("");
  useEffect(() => {
    if (!reportNotice) return;
    notifyFeedback({ message: reportNotice, tone: inferFeedbackTone(reportNotice), title: "Obras" });
  }, [reportNotice]);
  const [shareToken, setShareToken] = useState("");
  const [serverRevision, setServerRevision] = useState(0);
  const [mapOnline, setMapOnline] = useState(true);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState("");
  const [workManagerOpen, setWorkManagerOpen] = useState(false);
  const [renameWork,setRenameWork]=useState<{id:string;original:string;name:string;revision:number}|null>(null);
  const [renameBusy,setRenameBusy]=useState(false);
  const [newWorkName, setNewWorkName] = useState("");
  const [newBlocks, setNewBlocks] = useState<WorkBlock[]>([{block:"A",houses:1}]);
  const [newCommonAreas, setNewCommonAreas] = useState<string[]>([]);
  const [projectsRevision, setProjectsRevision] = useState(0);
  const [accessManagerOpen, setAccessManagerOpen] = useState(false);
  const [newAccessName, setNewAccessName] = useState("");
  const [newAccessRole, setNewAccessRole] = useState<WorkExternalAccess["role"]>("Engenheiro");
  const [newAccessUsername, setNewAccessUsername] = useState("");
  const [newAccessPassword, setNewAccessPassword] = useState("");
  const [accessSaving, setAccessSaving] = useState(false);
  const [accessNotice, setAccessNotice] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  useEffect(() => {
    const normalizeProjects = (items: WorkProject[]) => {
      const normalized = items.length ? items.map(project => project.id === RESERVA_IMPERIAL.id ? {...project,name:project.name?.trim()||"Reserva Imperial",commonAreas:Array.from(new Set([...(project.commonAreas ?? []),...RESERVA_IMPERIAL.commonAreas])),materialPlanning:project.materialPlanning ?? RESERVA_IMPERIAL.materialPlanning} : project) : [RESERVA_IMPERIAL];
      if (!normalized.some(project => project.id === RESERVA_IMPERIAL.id)) normalized.unshift(RESERVA_IMPERIAL);
      return normalized;
    };
    const loadProjects = async () => {
      let local: WorkProject[] = [RESERVA_IMPERIAL];
      try { local = normalizeProjects(JSON.parse(localStorage.getItem(projectsKey) || "[]") as WorkProject[]); } catch {}
      if (!navigator.onLine) { setProjects(local); setProjectsReady(true); return; }
      try {
        const response = await fetch(`/api/work-projects?company=${encodeURIComponent(companyId)}&refresh=${Date.now()}`, {cache:"no-store"});
        const result = await response.json();
        if (!response.ok) throw new Error();
        if (result.state?.projects?.length) {
          const authoritative = normalizeProjects(result.state.projects as WorkProject[]);
          setProjects(authoritative); setProjectsRevision(Number(result.state.revision||0)); localStorage.setItem(projectsKey,JSON.stringify(authoritative));
          const selected=localStorage.getItem(selectedProjectKey); if(selected&&authoritative.some(project=>project.id===selected))setActiveProjectId(selected);
        } else {
          const seed = normalizeProjects(local);
          const save = await fetch('/api/work-projects',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({companyId,projects:seed,baseRevision:0})});
          const saved = await save.json().catch(()=>({}));
          if((save.status===409||save.ok&&saved.saved===true)&&Array.isArray(saved.state?.projects)){
            const authoritative=normalizeProjects(saved.state.projects as WorkProject[]);
            setProjects(authoritative);setProjectsRevision(Number(saved.state.revision||0));localStorage.setItem(projectsKey,JSON.stringify(authoritative));
            if(save.status===409)setReportNotice("Outro aparelho inicializou as obras. A versão online foi carregada.");
          }else throw new Error("Não foi possível confirmar o cadastro inicial de obras.");
        }
      } catch { setProjects(local); setReportNotice("Obras online indisponíveis. Exibindo a cópia local deste aparelho somente para consulta."); }
      finally { setProjectsReady(true); }
    };
    void loadProjects();
  },[projectsKey,selectedProjectKey,companyId]);

  useEffect(() => {
    if (!projectsReady || !activeProject.id || typeof navigator === "undefined" || !navigator.onLine) return;
    let cancelled = false;
    const loadExternalAccess = async () => {
      try {
        const response = await fetch(
          `/api/work-external-access?company=${encodeURIComponent(companyId)}&workId=${encodeURIComponent(activeProject.id)}&refresh=${Date.now()}`,
          { cache:"no-store" },
        );
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || `Falha ao consultar acessos (HTTP ${response.status}).`);
        if (cancelled) return;
        const externalAccess = Array.isArray(result.externalAccess) ? result.externalAccess as WorkExternalAccess[] : [];
        setProjects(current => {
          const next = current.map(project => project.id === activeProject.id ? { ...project, externalAccess } : project);
          localStorage.setItem(projectsKey, JSON.stringify(next));
          return next;
        });
      } catch (error) {
        if (!cancelled) {
          setAccessNotice({
            tone:"error",
            text:error instanceof Error ? error.message : "Não foi possível carregar os acessos externos desta obra.",
          });
        }
      }
    };
    void loadExternalAccess();
    return () => { cancelled = true; };
  },[projectsReady,activeProject.id,companyId,projectsKey]);

  const mergeWorkRows = (rows: HouseWorkItem[]) => { const byId=new Map(rows.map(item=>[item.id,item])); return createHouses().map(item=>byId.get(item.id)??item); };
  const applyServerMap = (map: { houses?: HouseWorkItem[]; token?: string; revision?: number }) => { const authoritative=mergeWorkRows(map.houses??[]); setHouses(authoritative); localStorage.setItem(storageKey,JSON.stringify(authoritative)); setServerRevision(Number(map.revision||0)); setMapOnline(true); setMapLoading(false); if(map.token){setShareToken(map.token);localStorage.setItem(shareKey,map.token);} return authoritative; };
  const fetchServerMap = async (options:{signal?:AbortSignal;apply?:boolean}={}) => { if(!navigator.onLine) throw new Error("offline"); const response=await fetch(`/api/public-work-map?company=${encodeURIComponent(companyId)}&work=${encodeURIComponent(activeProject.id)}&refresh=${Date.now()}`,{cache:"no-store",signal:options.signal}); const result=await response.json(); if(!response.ok) throw new Error(result.error||"Falha no banco online"); if(options.apply!==false&&result.map?.houses?.length) applyServerMap(result.map); return result.map as {houses?:HouseWorkItem[];token?:string;revision?:number}|null; };
  const publishPublicMap = async (next: HouseWorkItem[], revision = serverRevision, accessList = activeProject.externalAccess ?? []) => {
    if(!navigator.onLine){localStorage.setItem(`${shareKey}:pending`,"1");setMapOnline(false);throw new Error("Dispositivo sem internet.");}
    const response=await fetch("/api/public-work-map",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({companyId,workId:activeProject.id,workName:activeProject.name,title:`Acompanhamento da obra — ${activeProject.name}`,houses:next,externalAccess:accessList,baseRevision:revision})});
    const result=await response.json();
    if(response.status===409&&result.map){applyServerMap(result.map);localStorage.removeItem(`${shareKey}:pending`);throw new Error("O banco online tinha uma versão mais recente e foi mantido como principal.");}
    if(!response.ok){localStorage.setItem(`${shareKey}:pending`,"1");throw new Error(result.error||"Não foi possível atualizar o banco online.");}
    const confirmed=result.map as {houses?:HouseWorkItem[];revision?:number;token?:string};
    if(!confirmed?.houses?.length) throw new Error("O banco não confirmou a atualização da etapa.");
    setServerRevision(Number(confirmed.revision||serverRevision+1));setMapOnline(true);setMapLoading(false);setShareToken(result.token);localStorage.setItem(shareKey,result.token);localStorage.removeItem(`${shareKey}:pending`);return confirmed;
  };
  useEffect(() => {
    if(!projectsReady)return;
    setShareToken(localStorage.getItem(shareKey)||"");setServerRevision(0);
    const stored=localStorage.getItem(storageKey);const localHouses=(()=>{if(!stored)return createHouses();try{return mergeWorkRows(JSON.parse(stored) as HouseWorkItem[]);}catch{return createHouses();}})();
    if(!navigator.onLine){setHouses(localHouses);setMapOnline(false);setMapLoading(false);setReportNotice("Modo offline: mostrando a cópia deste aparelho.");return;}
    setHouses([]);setMapOnline(true);setMapLoading(true);
    // A carga inicial nunca pode deixar a tela presa em "Carregando":
    // - resposta de outra obra (troca rápida de obra) é descartada;
    // - mapa salvo sem casas é tratado como mapa novo e publicado a partir da cópia local;
    // - sem resposta em 20 s, ou com erro, mostra a cópia deste aparelho para consulta.
    let cancelled=false;
    const controller=new AbortController();
    const timer=window.setTimeout(()=>controller.abort(),20000);
    const fallback=()=>{if(cancelled)return;setHouses(localHouses);setMapOnline(false);setMapLoading(false);setReportNotice("Obras online indisponíveis. Exibindo a cópia local deste aparelho somente para consulta.");};
    void fetchServerMap({signal:controller.signal,apply:false}).then(async map=>{
      if(cancelled)return;
      if(map?.houses?.length){applyServerMap(map);return;}
      await publishPublicMap(localHouses,Number(map?.revision||0));
      if(!cancelled){setHouses(localHouses);setMapLoading(false);}
    }).catch(fallback).finally(()=>window.clearTimeout(timer));
    return()=>{cancelled=true;window.clearTimeout(timer);controller.abort();};
  },[storageKey,companyId,projectsReady,activeProject.id]);
  const persist = async (next: HouseWorkItem[]) => {
    if (!navigator.onLine) { const message="Não foi possível salvar a alteração. Tente novamente."; setSaveState("error"); setSaveError(message); setMapOnline(false); setReportNotice(message); return false; }
    setSaveError(""); setSaveState("saving");
    try {
      const confirmed=await publishPublicMap(next);
      const authoritative=mergeWorkRows(confirmed.houses??[]);
      const requested=next.find(item=>item.id===editing?.id); const returned=authoritative.find(item=>item.id===editing?.id);
      if(requested && normalizeHouseStatus(requested.status)==="AG. EXAUSTOR" && normalizeHouseStatus(returned?.status||"")!=="AG. EXAUSTOR") throw new Error("O banco não confirmou AG. EXAUSTOR.");
      setHouses(authoritative); localStorage.setItem(storageKey,JSON.stringify(authoritative));
      setSaveState("saved"); setReportNotice("✓ ALTERAÇÃO EFETUADA");
      window.setTimeout(()=>setSaveState("idle"),1800); return true;
    } catch (error) {
      const message = error instanceof Error && /versão mais recente|conflito/i.test(error.message)
        ? "Este registro foi alterado por outro usuário. Atualize os dados antes de continuar."
        : "Não foi possível salvar a alteração. Verifique os dados e tente novamente.";
      setSaveState("error"); setSaveError(message); setReportNotice(message);
      window.setTimeout(()=>setSaveState("idle"),3000);
      return false;
    }
  };
  useEffect(() => {
    const synchronize=()=>{if(!navigator.onLine){setMapOnline(false);return;}if(localStorage.getItem(`${shareKey}:pending`))void publishPublicMap(houses).catch(error=>setReportNotice(error.message));else void fetchServerMap().catch(()=>setMapOnline(false));};
    const timer=window.setInterval(()=>{if(navigator.onLine&&!localStorage.getItem(`${shareKey}:pending`))void fetchServerMap().catch(()=>setMapOnline(false));},20000);
    window.addEventListener("online",synchronize);window.addEventListener("offline",synchronize);return()=>{window.clearInterval(timer);window.removeEventListener("online",synchronize);window.removeEventListener("offline",synchronize);};
  },[shareKey,houses,serverRevision,activeProject.id]);
  const sharePublicMap = async () => {
    setReportNotice("A publicar o mapa da obra...");
    try {
      const savedMap = shareToken ? null : await publishPublicMap(houses); const token = shareToken || savedMap?.token || ""; if (!token) throw new Error("O banco não confirmou o link da obra."); const url = `${window.location.origin}/obra/${token}`;
      if (navigator.share) await navigator.share({ title: "Acompanhamento da obra — PolarTech", text: "Acompanhe em tempo real o andamento de cada casa da obra.", url });
      else { await navigator.clipboard.writeText(url); setReportNotice("Link copiado. Pode enviá-lo ao cliente pelo WhatsApp."); window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(`Acompanhe em tempo real o andamento da obra: ${url}`)}`, "_blank", "noopener,noreferrer"); }
    } catch (error) { if ((error as Error)?.name !== "AbortError") setReportNotice((error as Error)?.message || "Não foi possível compartilhar o mapa."); }
    window.setTimeout(() => setReportNotice(""), 5000);
  };
  const refreshWorkMap = async () => {
    setReportNotice("A atualizar o mapa pelo banco principal...");
    try { await fetchServerMap();localStorage.removeItem(`${shareKey}:pending`);setReportNotice("Banco online carregado. Esta é a versão principal."); }
    catch { setReportNotice(navigator.onLine?"Obras online indisponíveis. Nenhuma alteração local foi enviada.":"Dispositivo sem internet. A cópia offline foi mantida."); }
    window.setTimeout(()=>setReportNotice(""),4500);
  };
  const sendWorkMap = async () => { setReportNotice("A sincronizar com o banco principal..."); try { await fetchServerMap();setReportNotice("Sincronização concluída. O banco online permaneceu como fonte principal."); } catch(error){setReportNotice((error as Error).message);} window.setTimeout(()=>setReportNotice(""),4500); };
  const createWorkProject = () => {
    const name = newWorkName.trim(); const blocks = newBlocks.filter(item => item.block.trim() && item.houses > 0).map(item => ({block:item.block.trim().toUpperCase(),houses:Math.max(1,Math.floor(item.houses))}));
    if (!name || !blocks.length) { setReportNotice("Informe o nome da obra e pelo menos uma quadra."); return; }
    const id = `${name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}-${Date.now().toString(36)}`;
    const project: WorkProject = {id,name,blocks,commonAreas:newCommonAreas.map(item=>item.trim()).filter(Boolean),createdAt:new Date().toISOString()};
    const next = [...projects,project];
    if (!navigator.onLine) { setReportNotice("Cadastros de novas obras exigem internet para evitar divergência entre aparelhos."); return; }
    void fetch('/api/work-projects',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({companyId,projects:next,baseRevision:projectsRevision})}).then(async response=>{const result=await response.json();if(response.status===409&&result.state){const authoritative=result.state.projects as WorkProject[];setProjects(authoritative);setProjectsRevision(Number(result.state.revision||0));localStorage.setItem(projectsKey,JSON.stringify(authoritative));throw new Error("Outro aparelho atualizou a lista de obras. A versão online foi mantida; tente cadastrar novamente.");}if(!response.ok)throw new Error(result.error||"Falha ao salvar obra");setProjects(next);setProjectsRevision(Number(result.state?.revision||projectsRevision+1));localStorage.setItem(projectsKey,JSON.stringify(next));localStorage.setItem(selectedProjectKey,id);setActiveProjectId(id);setBlockFilter("Todas");setStatusFilter("Todos");setWorkPriorityFilter("all");setQuery("");setWorkManagerOpen(false);setNewWorkName("");setNewBlocks([{block:"A",houses:1}]);setNewCommonAreas([]);setReportNotice(`Obra ${name} cadastrada com sucesso e disponível em todos os aparelhos.`);}).catch(error=>setReportNotice(error.message));
  };
  const selectWorkProject = (id:string) => { setActiveProjectId(id); localStorage.setItem(selectedProjectKey,id); setBlockFilter("Todas"); setStatusFilter("Todos"); setWorkPriorityFilter("all"); setQuery(""); };
  const saveProjectsList=async(next:WorkProject[],message:string,nextActiveId?:string)=>{
    if(!navigator.onLine){setReportNotice("Alterações no cadastro da obra exigem conexão com a base principal.");return false;}
    try{
      const response=await fetch("/api/work-projects",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({companyId,projects:next,baseRevision:projectsRevision})});
      const result=await response.json().catch(()=>({}));
      if(response.status===409&&result.state?.projects){
        const authoritative=result.state.projects as WorkProject[];
        setProjects(authoritative);setProjectsRevision(Number(result.state.revision||projectsRevision));localStorage.setItem(projectsKey,JSON.stringify(authoritative));
        throw new Error("Outro aparelho atualizou a lista de obras. A versão mais recente foi carregada.");
      }
      if(!response.ok||result.saved!==true)throw new Error(result.error||"Não foi possível confirmar o salvamento da obra.");
      const confirmed=Array.isArray(result.state?.projects)?result.state.projects as WorkProject[]:next;
      setProjects(confirmed);setProjectsRevision(Number(result.state?.revision||projectsRevision+1));
      // Cache do aparelho não deve transformar uma gravação confirmada em erro.
      try { localStorage.setItem(projectsKey,JSON.stringify(confirmed)); } catch {}
      if(nextActiveId){setActiveProjectId(nextActiveId);try { localStorage.setItem(selectedProjectKey,nextActiveId); } catch {}}
      setReportNotice(message);return true;
    }catch(error){setReportNotice(error instanceof Error?error.message:"Não foi possível salvar a alteração da obra.");return false;}
  };
  const mutateRequisition=async(body:Record<string,unknown>)=>{
    if(!navigator.onLine){setReportNotice("Requisições precisam de conexão para confirmar o saldo e a revisão.");return false;}
    try{
      const response=await fetch("/api/work-projects",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...body,companyId,workId:activeProject.id,baseRevision:projectsRevision})});
      const result=await response.json().catch(()=>({}));
      if(Array.isArray(result.state?.projects)&&(result.saved===true||response.status===409)){
        const confirmed=result.state.projects as WorkProject[];setProjects(confirmed);setProjectsRevision(Number(result.state.revision||projectsRevision));try { localStorage.setItem(projectsKey,JSON.stringify(confirmed)); } catch {}
      }
      if(!response.ok||result.saved!==true)throw new Error(result.error||"Não foi possível confirmar a requisição.");
      setReportNotice(body.action==="requisition_create"?"Requisição registrada com sucesso.": "Decisão registrada com sucesso.");return true;
    }catch(error){setReportNotice(error instanceof Error?error.message:"Não foi possível confirmar a requisição.");return false;}
  };
  const renameActiveProject=async()=>{
    if(!renameWork||renameBusy||!projectsReady)return;
    const name=renameWork.name.trim();
    if(!name||name===renameWork.original||renameWork.id!==activeProject.id||renameWork.revision!==projectsRevision){setReportNotice("Os dados da obra foram atualizados. Feche a edição e confira a versão atual.");return;}
    const next=projects.map(project=>project.id===renameWork.id?{...project,name}:project);
    setRenameBusy(true);try{if(await saveProjectsList(next,`Obra alterada para “${name}”.`))setRenameWork(null);}finally{setRenameBusy(false);}
  };
  const deleteActiveProject=async()=>{
    if(activeProject.id===RESERVA_IMPERIAL.id){setReportNotice("A obra-base Reserva Imperial está protegida e não pode ser excluída por esta ação.");return;}
    if(!window.confirm(`Excluir a obra “${activeProject.name}” da lista de obras? Os históricos já registrados não serão reutilizados automaticamente.`))return;
    const next=projects.filter(project=>project.id!==activeProject.id);
    const fallback=next[0]?.id||RESERVA_IMPERIAL.id;
    await saveProjectsList(next,`Obra “${activeProject.name}” removida da lista.`,fallback);
  };

  const syncExternalAccessMap = async (externalAccess: WorkExternalAccess[]) => {
    // Alterações de login externo não devem reenviar as 142 casas, fotos e históricos.
    // O mapa público já persistido permanece intacto; atualizamos apenas a lista de acessos.
    const response = await fetch("/api/public-work-map", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyId,
        workId: activeProject.id,
        workName: activeProject.name,
        title: `Acompanhamento da obra — ${activeProject.name}`,
        externalAccess,
        externalAccessOnly: true,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Não foi possível sincronizar o acesso externo (HTTP ${response.status}).`);
    if (result.map?.revision !== undefined) setServerRevision(Number(result.map.revision));
    if (result.token) {
      setShareToken(String(result.token));
      localStorage.setItem(shareKey, String(result.token));
    }
  };
  const loadLatestProjectsForExternalAccess = async () => {
    const response = await fetch(`/api/work-projects?company=${encodeURIComponent(companyId)}`, { cache:"no-store" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = result.error || `Não foi possível recarregar as obras (HTTP ${response.status}).`;
      throw new Error(result.code ? `${message} (${result.code})` : message);
    }
    const authoritative = Array.isArray(result.state?.projects) ? result.state.projects as WorkProject[] : [];
    const revision = Number(result.state?.revision || 0);
    if (!authoritative.some(project => project.id === activeProject.id)) {
      throw new Error("A obra ativa não foi localizada na versão mais recente da base.");
    }
    setProjects(authoritative);
    setProjectsRevision(revision);
    localStorage.setItem(projectsKey, JSON.stringify(authoritative));
    return { projects: authoritative, revision };
  };

  const applyExternalAccessState = (baseProjects: WorkProject[], externalAccess: WorkExternalAccess[], revision: number) => {
    const next = baseProjects.map(project => project.id === activeProject.id ? { ...project, externalAccess } : project);
    setProjects(next);
    setProjectsRevision(revision);
    localStorage.setItem(projectsKey, JSON.stringify(next));
    return next;
  };

  const persistExternalAccessChange = async (
    payload:
      | { action:"external_access_add"; workId:string; access:WorkExternalAccess }
      | { action:"external_access_toggle"; workId:string; accessId:string; active:boolean },
  ) => {
    const response = await fetch("/api/work-external-access", {
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({ companyId, ...payload }),
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      const message = result.error || `Não foi possível salvar o acesso externo (HTTP ${response.status}).`;
      throw new Error(result.code ? `${message} • ${result.code}` : message);
    }

    const externalAccess = Array.isArray(result.externalAccess)
      ? result.externalAccess as WorkExternalAccess[]
      : [];

    const next = projects.map(project =>
      project.id === activeProject.id ? { ...project, externalAccess } : project,
    );
    setProjects(next);
    localStorage.setItem(projectsKey, JSON.stringify(next));
    return { externalAccess, revision:Number(result.revision || 0) };
  };

  const saveExternalAccess = async () => {
    if (accessSaving) return;
    const name = newAccessName.trim();
    const username = newAccessUsername.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/\s+/g, ".");
    if (!name || !username || newAccessPassword.length < 6) {
      setAccessNotice({ tone:"error", text:"Informe nome, usuário e senha com pelo menos 6 caracteres." });
      return;
    }
    if (!/^[a-z0-9._-]{3,60}$/i.test(username)) {
      setAccessNotice({ tone:"error", text:"Use um usuário com 3 a 60 caracteres, contendo apenas letras, números, ponto, hífen ou sublinhado." });
      return;
    }
    if ((activeProject.externalAccess ?? []).some(item => item.username.toLocaleLowerCase("pt-BR") === username)) {
      setAccessNotice({ tone:"error", text:"Este usuário já possui acesso cadastrado nesta obra." });
      return;
    }
    if (!navigator.onLine) {
      setAccessNotice({ tone:"error", text:"A gestão de acessos externos exige conexão com a base principal." });
      return;
    }

    setAccessSaving(true);
    setAccessNotice({ tone:"info", text:"Criando acesso na obra..." });
    try {
      const access: WorkExternalAccess = {
        id: `obra-access-${Date.now()}-${crypto.randomUUID().slice(0,8)}`,
        name,
        role: newAccessRole,
        username,
        passwordHash: await passwordHash(newAccessPassword),
        active: true,
        createdAt: new Date().toISOString(),
      };

      const persisted = await persistExternalAccessChange({
        action:"external_access_add",
        workId:activeProject.id,
        access,
      });

      setAccessNotice({ tone:"info", text:"Acesso salvo. Ativando no portal externo..." });
      try {
        if (shareToken) await syncExternalAccessMap(persisted.externalAccess);
        else await publishPublicMap(houses, serverRevision, persisted.externalAccess);
      } catch (syncError) {
        setNewAccessName("");
        setNewAccessUsername("");
        setNewAccessPassword("");
        setAccessNotice({
          tone:"error",
          text:`O acesso foi salvo na obra, mas o portal externo ainda não foi sincronizado: ${syncError instanceof Error ? syncError.message : "falha de sincronização"}`,
        });
        setReportNotice("Cadastro salvo; falta sincronizar o portal externo.");
        return;
      }

      setNewAccessName("");
      setNewAccessUsername("");
      setNewAccessPassword("");
      setAccessNotice({ tone:"success", text:`Acesso de ${name} criado e ativado com sucesso.` });
      setReportNotice("Acesso externo criado e sincronizado com a obra.");
    } catch (error) {
      setAccessNotice({
        tone:"error",
        text:error instanceof Error ? error.message : "Não foi possível salvar o acesso. Tente novamente.",
      });
    } finally {
      setAccessSaving(false);
    }
  };

  const toggleExternalAccess = async (accessId: string) => {
    if (accessSaving) return;
    const target = (activeProject.externalAccess ?? []).find(access => access.id === accessId);
    if (!target) {
      setAccessNotice({ tone:"error", text:"Acesso externo não localizado na obra." });
      return;
    }
    if (!navigator.onLine) {
      setAccessNotice({ tone:"error", text:"A gestão de acessos externos exige conexão com a base principal." });
      return;
    }

    setAccessSaving(true);
    setAccessNotice({ tone:"info", text:target.active ? "Inativando acesso..." : "Ativando acesso..." });
    try {
      const persisted = await persistExternalAccessChange({
        action:"external_access_toggle",
        workId:activeProject.id,
        accessId,
        active:!target.active,
      });
      await syncExternalAccessMap(persisted.externalAccess);
      setAccessNotice({ tone:"success", text:`Acesso ${target.active ? "inativado" : "ativado"} com sucesso.` });
      setReportNotice(`Acesso externo ${target.active ? "inativado" : "ativado"} e sincronizado.`);
    } catch (error) {
      setAccessNotice({
        tone:"error",
        text:error instanceof Error ? error.message : "Não foi possível atualizar o acesso.",
      });
    } finally {
      setAccessSaving(false);
    }
  };
  const openUpdate = (house: HouseWorkItem) => { const normalized=normalizeHouseStatus(house.status); setEditing(house); setNextStatus(normalized === "STATUS NÃO IDENTIFICADO" ? "INÍCIO DE OBRA" : normalized); setNote(house.note ?? ""); setPhotos({}); setSaveError(""); setHouseModalTab("Etapa"); setIncidentType("Perda"); setIncidentNote(""); setIncidentPhoto(""); };
  const readStagePhoto = async (label: string, file?: File) => {
    if (!file) return;
    const encoded = await imageFileToDataUrl(file);
    setPhotos(current => ({ ...current, [label]: encoded }));
  };
  const readIncidentPhoto = async (file?: File) => { if (file) setIncidentPhoto(await imageFileToDataUrl(file)); };
  const replaceHistoryPhoto = async (label: string, file?: File) => {
    if (!file || !historyHouse || !historyUpdate) return;
    const url = await imageFileToDataUrl(file);
    const nextUpdate: HouseWorkUpdate = {...historyUpdate,photos:normalizeStagePhotos(historyUpdate.photos,historyUpdate.photo,historyUpdate.status).map(photo=>photo.label===label?{...photo,url}:photo)};
    const nextHouse: HouseWorkItem = {...historyHouse,updatedAt:new Date().toISOString(),history:(historyHouse.history??[]).map(update=>update.id===historyUpdate.id?nextUpdate:update)};
    const next=houses.map(item=>item.id===nextHouse.id?nextHouse:item);
    if (await persist(next)) { setHistoryHouse(nextHouse); setHistoryUpdate(nextUpdate); }
  };
  const replaceIncidentPhoto = async (incidentId: string, file?: File) => {
    if (!file || !editing) return;
    const photo=await imageFileToDataUrl(file);const updatedAt=new Date().toISOString();
    const nextHouse: HouseWorkItem={...editing,updatedAt,incidents:(editing.incidents??[]).map(incident=>incident.id===incidentId?{...incident,photo}:incident)};
    const next=houses.map(item=>item.id===editing.id?nextHouse:item);
    if (await persist(next)) setEditing(nextHouse);
  };
  const saveIncident = async () => {
    if (saveState === "saving") return;
    if (!editing) return;
    if (!incidentPhoto) { setReportNotice("Anexe uma foto da perda ou do roubo."); return; }
    const createdAt = new Date().toISOString();
    const incident: HouseIncident = {id:`incident-${editing.id}-${Date.now()}`,type:incidentType,note:incidentNote.trim(),photo:incidentPhoto,responsible:responsibleUser,createdAt};
    const next=houses.map(item=>item.id===editing.id?{...item,updatedAt:createdAt,incidents:[incident,...(item.incidents??[])]}:item);
    if (await persist(next)) { setEditing(next.find(item=>item.id===editing.id)??null); setIncidentNote(""); setIncidentPhoto(""); }
  };
  const saveUpdate = async () => {
    if (saveState === "saving") return;
    if (!editing) return;
    const photoLabels = HOUSE_STAGE_PHOTOS[nextStatus];
    if (nextStatus === "SERVIÇO CONCLUÍDO" && !window.confirm("Confirma a conclusão desta casa? A data, o horário e o responsável serão registrados.")) return;
    const createdAt = new Date().toISOString();
    const observationChanged = note.trim() !== (editing.note ?? "").trim();
    const statusChanged = nextStatus !== normalizeHouseStatus(editing.status);
    const stagePhotos = photoLabels.filter(label => photos[label]).map(label => ({ label, url: photos[label] }));
    const previousStatus = normalizeHouseStatus(editing.status);
    const storedStatus: HouseWorkItem["status"] = nextStatus === "AG. EXAUSTOR" ? "ag_exaustor" : nextStatus;
    const update: HouseWorkUpdate = { id: `${editing.id}-${Date.now()}`, status: storedStatus, previousStatus, note: note.trim(), responsible: responsibleUser, photos: stagePhotos.length ? stagePhotos : undefined, createdAt, completedAt: nextStatus === "SERVIÇO CONCLUÍDO" ? createdAt : undefined, origin: typeof navigator === "undefined" ? "web" : navigator.userAgent };
    const next = houses.map(item => item.id === editing.id ? { ...item, status: storedStatus, note: note.trim() || item.note, photo: stagePhotos[0]?.url || item.photo, photos: stagePhotos.length ? stagePhotos : item.photos, updatedAt: createdAt, history: [update, ...(item.history ?? [])] } : item);
    if (!observationChanged && !statusChanged && !stagePhotos.length) { setSaveError("Nenhuma alteração realizada."); return; }
    if (await persist(next)) setEditing(null);
  };
  const stageDirty = !!editing && (
    nextStatus !== normalizeHouseStatus(editing.status)
    || note.trim() !== (editing.note ?? "").trim()
    || Object.keys(photos).length > 0
  );
  if (mapLoading) return <section className="houses-app"><div className="work-online-loading" role="status"><RefreshCw size={24} aria-hidden="true"/><div><b>Carregando {activeProject.name}</b><span>Consultando a base principal online. Nenhum valor local provisório será exibido.</span></div></div></section>;
  const workClock=Date.now();
  const visible = houses.filter(house => workMatchesPriority(house,workPriorityFilter,workClock) && (blockFilter === "Todas" || house.block === blockFilter) && (statusFilter === "Todos" || normalizeHouseStatus(house.status) === statusFilter) && `${house.block} ${house.lot} ${house.id} ${house.name ?? ""}`.toLowerCase().includes(query.toLowerCase()));
  const completed = houses.filter(house => normalizeHouseStatus(house.status) === "SERVIÇO CONCLUÍDO").length;
  const completion = houses.length ? Math.round(houses.reduce((sum, house) => sum + getWorkProgress(house.status), 0) / houses.length) : 0;
  const blockProgress = (block: string) => {
    const entries = houses.filter(house => house.block === block);
    const progress = entries.length ? Math.round(entries.reduce((sum, house) => sum + getWorkProgress(house.status), 0) / entries.length) : 0;
    return { entries, progress, done: entries.filter(house => normalizeHouseStatus(house.status) === "SERVIÇO CONCLUÍDO").length, working: entries.filter(house => !["INÍCIO DE OBRA", "SERVIÇO CONCLUÍDO"].includes(normalizeHouseStatus(house.status))).length };
  };
  const filteringHouses = workPriorityFilter !== "all" || statusFilter !== "Todos" || blockFilter !== "Todas" || Boolean(query.trim());
  const blockExpanded = (block: string) => filteringHouses || openBlocks.has(block);
  const toggleBlock = (block: string) => setOpenBlocks(current => { const next = new Set(current); if (next.has(block)) next.delete(block); else next.add(block); return next; });
  const grouped = [...activeProject.blocks.map(({ block }) => ({ block, houses: visible.filter(house => house.block === block) })),{block:"Áreas Comuns",houses:visible.filter(house=>house.kind === "common")}].filter(group => group.houses.length);
  const todaySummary=buildWorkTodaySummary(houses, status => getWorkProgress(status),workClock);
  const priorityGroups=workPriorityGroups(houses,workClock);
  const selectWorkPriority=(priority:WorkPriorityFilter,block="Todas",status="Todos")=>{setWorkPriorityFilter(priority);setBlockFilter(block);setStatusFilter(status);setQuery("");};
  const todayLog=workDailyLog(houses);
  const statusColor = (status: HouseWorkStatus | LegacyHouseWorkStatus) => getWorkStatusColor(status);
  const houseProgress = (status: HouseWorkStatus | LegacyHouseWorkStatus) => getWorkProgress(status);
  const createWorkReport = async (selectedHouses: HouseWorkItem[], reportTitle: string) => {
    const [{ jsPDF }, { drawCompanyReportHeader, finishCompanyReportPdf }] = await Promise.all([import("jspdf"), import("@/lib/company-report-pdf")]);
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    let y = 0;
    const header = () => {
      y = drawCompanyReportHeader(pdf, company, "Relatório de obra", reportTitle);
      pdf.setFont("helvetica","bold"); pdf.setFontSize(11); pdf.setTextColor(17,40,70);
      const titleLines = pdf.splitTextToSize(reportTitle, pageWidth - 28) as string[];
      pdf.text(titleLines,14,y); y += titleLines.length * 4.5 + 2;
      pdf.setFont("helvetica","normal"); pdf.setFontSize(8);
      pdf.text(`Gerado em ${new Date().toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} (Brasília)`,14,y);
      y += 8;
    };
    const ensureSpace = (height: number) => { if (y + height > pageHeight - 18) { pdf.addPage(); header(); } };
    header();
    for (const house of selectedHouses) {
      ensureSpace(24);
      pdf.setFillColor(238, 246, 255); pdf.roundedRect(12, y, pageWidth - 24, 16, 2, 2, "F");
      pdf.setFont("helvetica", "bold"); pdf.setFontSize(11); pdf.setTextColor(16, 91, 178); pdf.text(`QUADRA ${house.block} • CASA / LOTE ${String(house.lot).padStart(2, "0")}`, 16, y + 7);
      pdf.setFontSize(8); pdf.setTextColor(50, 70, 92); pdf.text(`Situação atual: ${normalizeHouseStatus(house.status)}`, 16, y + 12); y += 21;
      const history = [...(house.history ?? [])].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      if (!history.length) { pdf.setFont("helvetica", "italic"); pdf.setFontSize(8); pdf.setTextColor(115, 130, 145); pdf.text("Nenhuma alteração registrada para esta casa.", 16, y); y += 9; }
      for (const [index, update] of history.entries()) {
        const photos = normalizeStagePhotos(update.photos, update.photo, update.status);
        ensureSpace(photos.length ? 67 : 27);
        pdf.setDrawColor(216, 228, 239); pdf.line(16, y, pageWidth - 16, y); y += 6;
        pdf.setFont("helvetica", "bold"); pdf.setFontSize(9); pdf.setTextColor(37, 61, 86); pdf.text(`${String(index + 1).padStart(2, "0")} • ${normalizeHouseStatus(update.status)}`, 16, y);
        pdf.setFont("helvetica", "normal"); pdf.setFontSize(7.5); pdf.setTextColor(105, 122, 140); pdf.text(new Date(update.createdAt).toLocaleString("pt-BR"), pageWidth - 16, y, { align: "right" }); y += 6;
        if (update.responsible) { pdf.setTextColor(55, 73, 93); pdf.text(`Responsável: ${update.responsible}`, 16, y); y += 5; }
        if (update.note) { pdf.setTextColor(55, 73, 93); const lines = pdf.splitTextToSize(`Observações: ${update.note}`, pageWidth - 32) as string[]; pdf.text(lines, 16, y); y += lines.length * 4 + 3; }
        else { pdf.setTextColor(125, 139, 153); pdf.text("Sem observações.", 16, y); y += 6; }
        for (let photoIndex = 0; photoIndex < photos.length; photoIndex += 2) {
          ensureSpace(45);
          photos.slice(photoIndex, photoIndex + 2).forEach((photo, column) => { try { pdf.setFontSize(7); pdf.setTextColor(65, 83, 103); pdf.text(photo.label, 16 + column * 89, y); pdf.addImage(photo.url, photo.url.startsWith("data:image/png") ? "PNG" : "JPEG", 16 + column * 89, y + 3, 84, 40, undefined, "FAST"); } catch {} });
          y += 44;
        }
        y += 3;
      }
      if (house.incidents?.length) {
        ensureSpace(18); pdf.setFillColor(255,244,244); pdf.roundedRect(14,y,pageWidth-28,10,2,2,"F"); pdf.setFont("helvetica","bold"); pdf.setFontSize(9); pdf.setTextColor(180,55,55); pdf.text("PERDAS E ROUBOS",18,y+6.5); y+=15;
        for (const incident of [...house.incidents].reverse()) { ensureSpace(55); pdf.setFont("helvetica","bold"); pdf.setFontSize(8.5); pdf.setTextColor(130,45,45); pdf.text(`${incident.type} • ${new Date(incident.createdAt).toLocaleString("pt-BR")}`,16,y); y+=5; pdf.setFont("helvetica","normal"); pdf.setFontSize(7.5); pdf.setTextColor(65,78,92); pdf.text(`Responsável: ${incident.responsible}`,16,y); y+=5; if(incident.note){const lines=pdf.splitTextToSize(incident.note,pageWidth-32) as string[];pdf.text(lines,16,y);y+=lines.length*4+2;} try{pdf.addImage(incident.photo,incident.photo.startsWith("data:image/png")?"PNG":"JPEG",16,y,84,40,undefined,"FAST");y+=44;}catch{} }
      }
      y += 3;
    }
    finishCompanyReportPdf(pdf, "ProAR | Relatório de obra");
    const safeTitle = reportTitle.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
    return { pdf, filename: `relatorio-${safeTitle}.pdf` };
  };
  const issueWorkReport = async (selectedHouses: HouseWorkItem[], reportTitle: string, share = false) => {
    setReportNotice("A gerar relatório com fotos e histórico...");
    try {
      const { pdf, filename } = await createWorkReport(selectedHouses, reportTitle);
      if (share) {
        const file = new File([pdf.output("blob")], filename, { type: "application/pdf" });
        if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) { await navigator.share({ title: reportTitle, text: `Segue o ${reportTitle} da ${company.tradeName}.`, files: [file] }); setReportNotice("Relatório compartilhado com sucesso."); }
        else { pdf.save(filename); window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(`Segue o ${reportTitle} da ${company.tradeName}. O PDF foi baixado e deve ser anexado a esta conversa.`)}`, "_blank", "noopener,noreferrer"); setReportNotice("PDF baixado. Anexe o arquivo na conversa aberta do WhatsApp."); }
      } else { pdf.save(filename); setReportNotice("Relatório PDF gerado com sucesso."); }
    } catch (error) { if ((error as Error)?.name !== "AbortError") setReportNotice("Não foi possível gerar o relatório. Tente novamente."); }
    window.setTimeout(() => setReportNotice(""), 5000);
  };
  return <section className="houses-app">
    {saveState !== "idle" && <div className={`work-save-bar ${saveState}`} role="status"><i/><span>{saveState === "saving" ? "Salvando..." : saveState === "saved" ? "✓ ALTERAÇÃO EFETUADA" : "Não foi possível salvar a alteração"}</span></div>}
    <div className="work-manager-bar"><div><span><Building2 size={17}/></span><label>Obra ativa<select value={activeProject.id} onChange={event=>selectWorkProject(event.target.value)}>{projects.map(project=><option key={project.id} value={project.id}>{project.name}</option>)}</select></label><small>{activeProject.blocks.length} quadra(s) • {activeProject.blocks.reduce((total,item)=>total+item.houses,0)} casas • {activeProject.commonAreas.length} áreas comuns</small></div><div className="work-manager-actions"><button className="outline-btn" disabled={!projectsReady} onClick={()=>{setReportNotice("");setRenameWork({id:activeProject.id,original:activeProject.name,name:activeProject.name,revision:projectsRevision});}}><Edit3 size={15}/> Alterar obra</button>{activeProject.id!==RESERVA_IMPERIAL.id&&<button className="outline-btn danger" onClick={()=>void deleteActiveProject()}><Trash2 size={15}/> Excluir obra</button>}<button className="outline-btn" onClick={()=>setAccessManagerOpen(true)}><ShieldCheck size={15}/> Engenheiros e Fiscais / Acesso Externo</button><button className="primary-btn" onClick={()=>setWorkManagerOpen(true)}><Plus size={15}/> Cadastrar obra</button></div></div>
    <nav className="work-section-nav" aria-label="Atalhos da obra"><a href="#obra-execucao">Execução</a><a href="#obra-materiais">Materiais</a>{projectsReady&&<a href="#obra-medicao">Medição</a>}{canViewProjectCost&&projectsReady&&<a href="#obra-financeiro">Financeiro</a>}<a href="#obra-unidades">Unidades</a></nav>
    <div className="houses-hero"><div><span className="section-kicker"><House size={12}/> CONTROLE DE EXECUÇÃO</span><h2>{activeProject.name}</h2><p>Acompanhamento individual das casas e áreas comuns, com evidências e histórico de execução.</p></div><div className="houses-public-share"><span><MapPin size={18}/></span><div><small>ACESSO DO CLIENTE</small><b>{shareToken ? "Mapa público ativo" : "Criar link de acompanhamento"}</b><em>{shareToken ? "Atualização automática em tempo real" : "O cliente verá somente o andamento da obra"}</em></div><button onClick={refreshWorkMap}><ArrowDownRight size={14}/> Atualizar</button><button onClick={sendWorkMap}><ArrowUpRight size={14}/> Enviar</button><button onClick={sharePublicMap}><MessageCircle size={14}/>{shareToken ? "Link" : "Criar link"}</button>{shareToken && <a href={`/obra/${shareToken}`} target="_blank" rel="noreferrer"><Eye size={14}/> Visualizar</a>}</div><div className="houses-progress"><div><small>AVANÇO MÉDIO DAS ETAPAS</small><strong>{completion}%</strong></div><i><b style={{ width: `${completion}%` }}/></i><span>{completed} de {houses.length} unidades concluídas ({houses.length?Math.round(completed/houses.length*100):0}%)</span><span>A conclusão das unidades é distinta do avanço médio. Não representa medição financeira.</span></div></div>
    {reportNotice && <div className="work-report-notice"><FileText size={15}/>{reportNotice}</div>}
    <section className="work-today-panel"><header><div><span>PAINEL HOJE</span><h3>Operação da obra</h3></div><b>{todaySummary.completed}/{todaySummary.total} concluídas</b></header>
    <div className="work-today-kpis">
      <button type="button" aria-pressed={workPriorityFilter==="inProgress"} onClick={()=>selectWorkPriority("inProgress")}><small>EM ANDAMENTO</small><strong>{todaySummary.inProgress}</strong></button>
      <button type="button" aria-pressed={workPriorityFilter==="notStarted"} onClick={()=>selectWorkPriority("notStarted")}><small>NÃO INICIADAS</small><strong>{todaySummary.notStarted}</strong></button>
      <button type="button" aria-pressed={workPriorityFilter==="incidents"} className={todaySummary.incidents?"warning":""} onClick={()=>selectWorkPriority("incidents")} title="Exibe unidades com ocorrências registradas"><small>OCORRÊNCIAS REGISTRADAS</small><strong>{todaySummary.incidents}</strong></button>
      <button type="button" aria-pressed={workPriorityFilter==="stale"} className={todaySummary.stale?"warning":""} onClick={()=>selectWorkPriority("stale")}><small>SEM ATUALIZAÇÃO +7 DIAS</small><strong>{todaySummary.stale}</strong></button>
      <button type="button" aria-pressed={workPriorityFilter==="missingDate"} className={todaySummary.missingDate?"warning":""} onClick={()=>selectWorkPriority("missingDate")}><small>SEM DATA VÁLIDA</small><strong>{todaySummary.missingDate}</strong></button>
      {todaySummary.unknown>0&&<button type="button" className="warning" onClick={()=>selectWorkPriority("all","Todas","STATUS NÃO IDENTIFICADO")}><small>ETAPA A CONFERIR</small><strong>{todaySummary.unknown}</strong></button>}
    </div>
    <div className="work-next-actions"><b>Próximas etapas</b>{todaySummary.nextActions.map(item=><button type="button" key={item.status} aria-pressed={statusFilter===item.status&&workPriorityFilter==="all"} onClick={()=>selectWorkPriority("all","Todas",item.status)}><span>{item.status}</span><strong>{item.count}</strong><ChevronRight size={14}/></button>)}</div>
    {priorityGroups.length>0&&<details className="work-collapsible work-priority-groups" open><summary><span>PRIORIDADES POR QUADRA E ETAPA</span><b>{priorityGroups.length} grupo(s) para revisar</b></summary><p>Sem atualização registrada não comprova atraso contratual. As unidades sem data válida aparecem separadamente.</p><div className="work-priority-list">{priorityGroups.map(group=><article key={JSON.stringify([group.block,group.status])}><div><b>{group.block==="Áreas Comuns"?group.block:`Quadra ${group.block}`}</b><small>{group.status}</small></div>{group.stale>0&&<button className="outline-btn" type="button" onClick={()=>selectWorkPriority("stale",group.block,group.status)}>{group.stale} sem atualização</button>}{group.missingDate>0&&<button className="outline-btn" type="button" onClick={()=>selectWorkPriority("missingDate",group.block,group.status)}>{group.missingDate} sem data válida</button>}</article>)}</div></details>}
    <footer><span><History size={13}/> {todayLog.length} atualização(ões) registrada(s) hoje</span><button onClick={()=>issueWorkReport(houses, `Diário de obra — ${activeProject.name}`)}><FileText size={13}/> Diário da obra</button></footer></section>
    <div className="work-block-overview"><div className="work-block-overview-head"><div><span>PROGRESSO POR QUADRA</span><h3>Visão rápida da execução</h3></div><small>Clique em uma quadra para filtrar as unidades abaixo.</small></div><div className="work-block-summary">{activeProject.blocks.map(({block})=>{const stat=blockProgress(block);return <button key={block} style={{"--block-progress":`${stat.progress}%`} as React.CSSProperties} className={blockFilter===block?"active":""} onClick={()=>setBlockFilter(block)}><div><b>Quadra {block}</b><span>{stat.progress}%</span></div><i><em style={{width:`${stat.progress}%`}}/></i><small>{stat.entries.length} casas • {stat.done} concluídas • {stat.working} em andamento</small></button>})}</div></div>
    <div className="houses-kpis"><article><span><House size={18}/></span><div><small>UNIDADES CADASTRADAS</small><strong>{houses.length}</strong><em>{activeProject.blocks.length} quadras • {activeProject.commonAreas.length} áreas comuns</em></div></article>{HOUSE_STATUSES.map(status => { const total = houses.filter(house => normalizeHouseStatus(house.status) === status.name).length; return <article key={status.name}><i style={{background:status.color}}/><div><small>{status.name}</small><strong>{total}</strong><em>{houses.length ? Math.round(total / houses.length * 100) : 0}% da obra</em></div></article>; })}</div>
    <details id="obra-execucao" className="work-collapsible"><summary><span>CRONOGRAMA DE EXECUÇÃO</span><b>Capacidade e previsão por etapa</b></summary>
    <WorkStageSchedulePanel key={JSON.stringify([companyId,activeProject.id])} entries={houses.map(house=>({id:house.id,status:normalizeHouseStatus(house.status),common:house.kind==="common"||house.block==="Áreas Comuns"}))} stages={WORK_STATUSES} completed="SERVIÇO CONCLUÍDO" mapOnline={mapOnline} onOpenStage={stage=>selectWorkPriority("all","Todas",stage)}/>
    </details>
    <details id="obra-materiais" className="work-collapsible"><summary><span>PLANEJAMENTO DE MATERIAIS</span><b>Consumo, preços e custo projetado para concluir a obra</b></summary>
    {projectsReady&&<WorkMaterialPlanningPanel key={JSON.stringify([companyId,responsibleUser,activeProject.id])} catalogProducts={catalogProducts} sourceProducts={sourceProducts} sourcePurchases={sourcePurchases} sourceWorks={sourceWorks} sourceLedger={sourceLedger} purchaseSourceStatus={purchaseSourceStatus} planning={activeProject.materialPlanning} history={activeProject.materialPlanningHistory??[]} unitIds={workCompositionHouseIds(activeProject.blocks)} totalHouses={activeProject.blocks.reduce((total,item)=>total+item.houses,0)} onSave={async materialPlanning=>{const next=projects.map(project=>project.id===activeProject.id?{...project,materialPlanning}:project);return await saveProjectsList(next,"Planejamento de materiais salvo na obra.");}}/>}
    </details>
    {projectsReady&&<details className="work-collapsible"><summary><span>REQUISIÇÕES DE MATERIAIS</span><b>Solicitação e revisão interna</b></summary><WorkMaterialRequisitionPanel key={JSON.stringify([companyId,activeProject.id,actorUsername])} plan={activeProject.materialPlanning} totalHouses={activeProject.blocks.reduce((total,item)=>total+item.houses,0)} records={activeProject.materialRequisitions??[]} houses={houses.filter(h=>h.kind!=="common"&&h.block!=="Áreas Comuns").map(h=>({id:h.id,block:h.block,lot:h.lot}))} canCreate={canCreateRequisitions} canReview={canReviewRequisitions} actor={actorUsername} onMutate={mutateRequisition}/></details>}
    {projectsReady&&purchaseSourceStatus&&<details className="work-collapsible"><summary><span>MAPA DE COTAÇÃO</span><b>Conferência de requisições aprovadas</b></summary><WorkQuoteMapPanel key={JSON.stringify([companyId,activeProject.id,actorUsername])} companyId={companyId} workId={activeProject.id} revision={projectsRevision} workName={activeProject.name} plan={activeProject.materialPlanning} totalHouses={activeProject.blocks.reduce((sum,item)=>sum+item.houses,0)} records={activeProject.materialRequisitions??[]} products={sourceProducts} purchases={sourcePurchases} sourceStatus={purchaseSourceStatus}/></details>}
    {projectsReady&&canViewWorkInventory&&<details className="work-collapsible"><summary><span>INVENTÁRIO FÍSICO</span><b>Conferência por localização de estoque</b></summary><WorkInventoryPanel key={JSON.stringify([companyId,activeProject.id,actorUsername])} companyId={companyId} workId={activeProject.id} canCount={canCreateRequisitions}/></details>}
    {projectsReady&&<details id="obra-medicao" className="work-collapsible"><summary><span>MEDIÇÃO POR UNIDADE</span><b>Conferência interna de casas concluídas</b></summary><WorkMeasurementPanel key={JSON.stringify([companyId,activeProject.id,actorUsername])} companyId={companyId} workId={activeProject.id} canEdit={canCreateRequisitions}/></details>}
    {projectsReady&&purchaseSourceStatus&&<details className="work-collapsible"><summary><span>CONSUMO POR ETAPA</span><b>Preparação da baixa por casa e serviço realizado</b></summary><WorkStageConsumptionPanel key={JSON.stringify([companyId,activeProject.id,actorUsername])} project={activeProject} houses={houses} products={sourceProducts} works={sourceWorks} ledger={sourceLedger} synced={mapOnline&&!mapLoading&&purchaseSourceStatus==="synced"} canPost={canPostWorkStock} onPost={async body=>{if(!onPostWorkStock)return false;return onPostWorkStock({...body,companyId,workId:activeProject.id,mapRevision:serverRevision,workRevision:projectsRevision,operationalRevision});}}/></details>}
    {projectsReady&&purchaseSourceStatus&&Boolean(activeProject.materialPlanning?.stageCompositions?.length)&&<details className="work-collapsible"><summary><span>PREVISÃO CONSOLIDADA DE COMPRAS</span><b>Fichas personalizadas e materiais padrão remanescentes</b></summary><WorkCompositionPurchasePanel key={JSON.stringify([companyId,activeProject.id,actorUsername])} companyId={companyId} workId={activeProject.id} project={activeProject} projectRevision={projectsRevision} mapRevision={serverRevision} products={sourceProducts} works={sourceWorks} ledger={sourceLedger} synced={mapOnline&&!mapLoading&&purchaseSourceStatus==="synced"} canSeeCost={canViewProjectCost}/></details>}
    {canViewProjectCost&&projectsReady&&<div id="obra-financeiro"><ProjectCostControl key={activeProject.id} scope="work" remainingMaterials={activeProject.materialPlanning?.stageCompositions?.length?null:activeProject.materialPlanning?estimateWorkMaterials(activeProject.materialPlanning,activeProject.blocks.reduce((sum,block)=>sum+block.houses,0)).total:null} projectId={activeProject.id} projectName={activeProject.name} rows={projectCosts} onSave={onSaveProjectCost}/></div>}
    <details className="work-collapsible"><summary><span>ACESSO EXTERNO</span><b>Engenheiros e fiscais com acesso a apontamentos</b></summary>
    <div className="work-external-access-card"><div><span><ShieldCheck size={19}/></span><div><b>Acessos externos da obra</b><small>{(activeProject.externalAccess ?? []).length ? `${(activeProject.externalAccess ?? []).length} acesso(s) cadastrado(s)` : "Nenhum engenheiro ou fiscal cadastrado"} • permissões restritas a apontamentos</small></div></div><button className="primary-btn" onClick={()=>setAccessManagerOpen(true)}><Plus size={14}/> Adicionar engenheiro ou fiscal</button></div>
    </details>
    <div id="obra-unidades" className="houses-toolbar"><label><Search size={15}/><input value={query} onChange={event => setQuery(event.target.value)} aria-label="Buscar unidade da obra" placeholder="Buscar quadra, casa ou área comum..."/></label><select aria-label="Filtrar por quadra" value={blockFilter} onChange={event => setBlockFilter(event.target.value)}><option>Todas</option>{activeProject.blocks.map(item => <option key={item.block}>{item.block}</option>)}{activeProject.commonAreas.length > 0 && <option>Áreas Comuns</option>}</select><select aria-label="Filtrar por etapa" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option>Todos</option>{HOUSE_STATUSES.map(item => <option key={item.name}>{item.name}</option>)}{todaySummary.unknown>0&&<option>STATUS NÃO IDENTIFICADO</option>}</select><select aria-label="Filtrar por prioridade" value={workPriorityFilter} onChange={event=>setWorkPriorityFilter(event.target.value as WorkPriorityFilter)}><option value="all">Todas as prioridades</option><option value="inProgress">Em andamento</option><option value="notStarted">Não iniciadas</option><option value="incidents">Com ocorrências</option><option value="stale">Sem atualização +7 dias</option><option value="missingDate">Sem data válida</option></select><span>{visible.length} unidade(s) exibida(s)</span>{filteringHouses&&<button type="button" className="outline-btn" onClick={()=>selectWorkPriority("all")}>Limpar filtros</button>}</div>
    <div className="houses-legend">{HOUSE_STATUSES.map(status => <span key={status.name}><i style={{background:status.color}}/>{status.name}</span>)}</div>
    <div className="block-list">{grouped.map(group => { const completeBlock = houses.filter(house => house.block === group.block); return <section className={`block-section${blockExpanded(group.block)?"":" is-collapsed"}`} key={group.block}><header><button type="button" className="block-toggle" aria-expanded={blockExpanded(group.block)} onClick={() => toggleBlock(group.block)}><span>{group.block === "Áreas Comuns" ? "ÁREA" : "QUADRA"}</span><strong>{group.block}</strong><em>{blockExpanded(group.block) ? "Recolher" : "Ver unidades"}</em></button><p>{group.houses.length} unidade(s) exibida(s)</p><b>{completeBlock.filter(house => normalizeHouseStatus(house.status) === "SERVIÇO CONCLUÍDO").length}/{completeBlock.length} concluídas</b><div className="block-report-actions"><button onClick={() => issueWorkReport(completeBlock, `Relatório completo da Quadra ${group.block}`)}><FileText size={13}/> PDF da quadra</button><button onClick={() => issueWorkReport(completeBlock, `Relatório completo da Quadra ${group.block}`, true)}><MessageCircle size={13}/> WhatsApp</button></div></header>{blockExpanded(group.block) && <div className="house-grid">{group.houses.map(house => <article key={house.id} style={{"--house-color":statusColor(house.status)} as React.CSSProperties} onDoubleClick={() => openUpdate(house)}><div className="house-card-top"><span><House size={15}/></span><div><small>{house.kind === "common" ? "ÁREA COMUM" : `QUADRA ${house.block}`}</small><h3>{house.kind === "common" ? house.name : `Lote ${String(house.lot).padStart(2,"0")}`}</h3></div>{house.photo && <img src={house.photo} alt={`Casa ${house.id}`}/>}</div>
<div className="house-status"><i/><span>{normalizeHouseStatus(house.status)}</span></div><div className="house-mini-progress"><i><b style={{width:`${houseProgress(house.status)}%`}}/></i><small>{houseProgress(house.status)}%</small></div>
{house.note && <p>{house.note}</p>}<small className="house-date">{house.updatedAt ? `Atualizado em ${new Date(house.updatedAt).toLocaleString("pt-BR")}` : "Sem alterações registradas"}</small><footer><button onClick={() => openUpdate(house)} title="Alterar status"><Edit3 size={13}/></button><button disabled={!house.history?.length} onClick={() => setHistoryHouse(house)} title="Histórico"><History size={13}/></button><button onClick={() => issueWorkReport([house], `Relatório da Quadra ${house.block} — Casa ${String(house.lot).padStart(2, "0")}`)} title="Gerar PDF"><FileText size={13}/></button><button onClick={() => issueWorkReport([house], `Relatório da Quadra ${house.block} — Casa ${String(house.lot).padStart(2, "0")}`, true)} title="Enviar pelo WhatsApp"><MessageCircle size={13}/></button></footer></article>)}</div>}</section>; })}</div>
    {!visible.length && <div className="linked-empty"><Search size={22}/><h4>Nenhuma casa encontrada</h4><p>Altere os filtros para visualizar outros lotes.</p></div>}
    {accessManagerOpen && <ModalPortal className="modal-layer" role="dialog" aria-modal="true"><button className="modal-backdrop" onClick={()=>setAccessManagerOpen(false)} aria-label="Fechar"/><div className="modal work-register-modal external-access-modal"><div className="modal-head"><div><span>ACESSO EXTERNO DA OBRA</span><h2>Engenheiros e Fiscais</h2><p>O acesso externo permite somente registrar apontamentos com descrição e fotos. Status, progresso, etapas, custos e histórico interno permanecem protegidos.</p></div><button onClick={()=>setAccessManagerOpen(false)}><X size={18}/></button></div><div className="work-register-body"><section className="work-config-section"><header><div><b>Adicionar acesso</b><small>Crie quantos acessos forem necessários para esta obra.</small></div></header><form className="work-config-row external-access-form" onSubmit={event=>{event.preventDefault();void saveExternalAccess();}}><label>Nome<input required value={newAccessName} onChange={event=>setNewAccessName(event.target.value)} placeholder="Nome do engenheiro ou fiscal"/></label><label>Função<select value={newAccessRole} onChange={event=>setNewAccessRole(event.target.value as WorkExternalAccess["role"])}><option>Engenheiro</option><option>Fiscal</option></select></label><label>Usuário de acesso<input required value={newAccessUsername} onChange={event=>setNewAccessUsername(event.target.value)} placeholder="usuario.externo" autoComplete="username"/></label><label>Senha de acesso<input required minLength={6} type="password" value={newAccessPassword} onChange={event=>setNewAccessPassword(event.target.value)} placeholder="mínimo 6 caracteres" autoComplete="new-password"/></label><button type="submit" className="primary-btn external-access-submit" disabled={accessSaving}><Plus size={14}/> {accessSaving?"Salvando...":"Adicionar acesso"}</button>{accessNotice&&<div className={`external-access-notice ${accessNotice.tone}`} role="status">{accessNotice.text}</div>}</form></section><section className="work-config-section"><header><div><b>Acessos cadastrados</b><small>{(activeProject.externalAccess ?? []).length} pessoa(s) • somente apontamentos externos</small></div></header>{activeProject.externalAccess?.length ? <div className="external-access-list">{activeProject.externalAccess.map(access=><article key={access.id}><div><b>{access.name}</b><small>{access.role} • <code>{access.username}</code></small></div><span className={access.active ? "active" : "inactive"}>{access.active ? "Ativo" : "Inativo"}</span><button type="button" className="outline-btn" disabled={accessSaving} onClick={()=>void toggleExternalAccess(access.id)}>{access.active ? "Inativar" : "Ativar"}</button></article>)}</div> : <p className="work-config-empty">Nenhum acesso externo cadastrado nesta obra.</p>}</section></div><div className="modal-actions"><button className="primary-btn" onClick={()=>setAccessManagerOpen(false)}>Concluir</button></div></div></ModalPortal>}
    {renameWork && <ModalPortal className="modal-layer" role="dialog" aria-modal="true" aria-label="Alterar nome da obra"><button className="modal-backdrop" disabled={renameBusy} onClick={()=>setRenameWork(null)} aria-label="Fechar edição"/><div className="modal work-register-modal"><div className="modal-head"><div><span>GERENCIADOR DE OBRAS</span><h2>Alterar nome da obra</h2><p>Altere somente a identificação. A estrutura e o histórico permanecem vinculados.</p></div><button disabled={renameBusy} onClick={()=>setRenameWork(null)} aria-label="Fechar"><X size={18}/></button></div><div className="work-register-body"><label>Nome da obra<input autoFocus value={renameWork.name} disabled={renameBusy} onChange={event=>setRenameWork(current=>current?{...current,name:event.target.value}:null)}/></label>{reportNotice&&<p role="status">{reportNotice}</p>}</div><div className="modal-actions"><button className="outline-btn" disabled={renameBusy} onClick={()=>setRenameWork(null)}>Cancelar</button><button className="primary-btn" disabled={renameBusy||!renameWork.name.trim()||renameWork.name.trim()===renameWork.original} onClick={()=>void renameActiveProject()}>{renameBusy?"Salvando…":"Salvar nome"}</button></div></div></ModalPortal>}
    {workManagerOpen && <ModalPortal className="modal-layer" role="dialog" aria-modal="true"><button className="modal-backdrop" onClick={()=>setWorkManagerOpen(false)} aria-label="Fechar"/><div className="modal work-register-modal"><div className="modal-head"><div><span>GERENCIADOR DE OBRAS</span><h2>Cadastrar nova obra</h2><p>Defina as quadras, a quantidade de casas e as áreas comuns.</p></div><button onClick={()=>setWorkManagerOpen(false)}><X size={18}/></button></div><div className="work-register-body"><label className="wide">Nome da obra<input value={newWorkName} onChange={event=>setNewWorkName(event.target.value)} placeholder="Ex.: Residencial Primavera"/></label><section className="work-config-section"><header><div><b>Quadras e casas</b><small>Informe a identificação e a quantidade de casas de cada quadra.</small></div><button type="button" onClick={()=>setNewBlocks(current=>[...current,{block:String.fromCharCode(65+current.length),houses:1}])}><Plus size={13}/> Quadra</button></header>{newBlocks.map((item,index)=><div className="work-config-row" key={index}><label>Quadra<input value={item.block} onChange={event=>setNewBlocks(current=>current.map((block,i)=>i===index?{...block,block:event.target.value}:block))}/></label><label>Quantidade de casas<input type="number" min="1" value={item.houses} onChange={event=>setNewBlocks(current=>current.map((block,i)=>i===index?{...block,houses:Math.max(1,Number(event.target.value)||1)}:block))}/></label><button type="button" disabled={newBlocks.length===1} onClick={()=>setNewBlocks(current=>current.filter((_,i)=>i!==index))}><Trash2 size={14}/></button></div>)}</section><section className="work-config-section"><header><div><b>Áreas comuns</b><small>Adicione a quantidade necessária e dê um nome para cada área.</small></div><button type="button" onClick={()=>setNewCommonAreas(current=>[...current,""])}><Plus size={13}/> Área comum</button></header>{newCommonAreas.length===0?<p className="work-config-empty">Nenhuma área comum adicionada.</p>:newCommonAreas.map((name,index)=><div className="work-config-row common" key={index}><label>Nome da área comum<input value={name} onChange={event=>setNewCommonAreas(current=>current.map((area,i)=>i===index?event.target.value:area))} placeholder="Ex.: Academia, salão de festas..."/></label><button type="button" onClick={()=>setNewCommonAreas(current=>current.filter((_,i)=>i!==index))}><Trash2 size={14}/></button></div>)}</section></div><div className="modal-actions"><button className="outline-btn" onClick={()=>setWorkManagerOpen(false)}>Cancelar</button><button className="primary-btn" onClick={createWorkProject}><CheckCircle2 size={15}/> Cadastrar obra</button></div></div></ModalPortal>}
    {editing && <ModalPortal className="modal-layer" role="dialog" aria-modal="true"><button className="modal-backdrop" onClick={() => setEditing(null)} aria-label="Fechar"/><div className="modal house-update-modal"><div className="modal-head"><div><span>ATUALIZAÇÃO DA OBRA</span><h2>Quadra {editing.block} • Casa {String(editing.lot).padStart(2,"0")}</h2><p>Status atual: {normalizeHouseStatus(editing.status)} • Responsável: {responsibleUser}</p></div><button onClick={() => setEditing(null)}><X size={18}/></button></div><div className="house-modal-tabs"><button className={houseModalTab === "Etapa" ? "active" : ""} onClick={()=>setHouseModalTab("Etapa")}><CheckCircle2 size={14}/> Etapa da obra</button><button className={houseModalTab === "Perdas e Roubos" ? "active warning" : ""} onClick={()=>setHouseModalTab("Perdas e Roubos")}><AlertTriangle size={14}/> Perdas e Roubos {editing.incidents?.length ? <span>{editing.incidents.length}</span> : null}</button></div>{houseModalTab === "Etapa" ? <><div className="house-stage-progress">{HOUSE_STATUSES.map((stage,index) => { const activeIndex = HOUSE_STATUSES.findIndex(item => item.name === nextStatus); return <div key={stage.name} className={index <= activeIndex ? "active" : ""}><i>{index < activeIndex ? <CheckCircle2 size={12}/> : index + 1}</i><span>{stage.name}</span></div>; })}</div><div className="house-update-body"><label>Novo status<select value={nextStatus} onChange={event => { setNextStatus(event.target.value as HouseWorkStatus); setPhotos({}); setSaveError(""); }}>{HOUSE_STATUSES.map(status => <option key={status.name}>{status.name}</option>)}</select></label><div className="status-preview" style={{"--preview-color":statusColor(nextStatus)} as React.CSSProperties}><i/><span>{nextStatus}</span></div>{HOUSE_STAGE_PHOTOS[nextStatus].length > 0 && <div className="stage-photo-slots wide">{HOUSE_STAGE_PHOTOS[nextStatus].map(label => <label className={photos[label] ? "filled" : ""} key={label}>{photos[label] ? <img src={photos[label]} alt={label}/> : <ImageIcon size={22}/>}<b>{label}</b><small>{photos[label] ? "Foto pronta • toque para substituir" : HOUSE_STAGE_OPTIONAL_PHOTOS.includes(nextStatus) ? "Foto opcional" : "Foto obrigatória"}</small><input type="file" accept="image/*" capture="environment" onChange={event => void readStagePhoto(label,event.target.files?.[0])}/>{photos[label] && <button type="button" onClick={event => { event.preventDefault(); setPhotos(current => { const next = {...current}; delete next[label]; return next; }); }}><X size={12}/> Remover</button>}</label>)}</div>}<label className="wide">Observação da etapa<textarea value={note} onChange={event => { setNote(event.target.value); setSaveError(""); }} placeholder={nextStatus === "AG. TUBULAÇÃO FORÇADA" ? "Informe os detalhes da tubulação forçada..." : "Descreva o serviço executado, pendências ou materiais utilizados..."}/><small>A observação poderá ser consultada no histórico permanente da casa.</small></label>{nextStatus === "SERVIÇO CONCLUÍDO" && <div className="completion-warning wide"><CheckCircle2 size={19}/><span><b>Finalização da casa</b><small>Ao confirmar, o sistema registrará automaticamente data, horário e {responsibleUser} como responsável.</small></span></div>}</div><div className="modal-actions"><button className="outline-btn" onClick={() => setEditing(null)}>Cancelar</button><button className="primary-btn" disabled={!stageDirty || saveState === "saving"} onClick={() => void saveUpdate()}>{saveState === "saving" ? <RefreshCw size={15}/> : <CheckCircle2 size={15}/>} {saveState === "saving" ? "Salvando..." : "Salvar alterações"}</button></div></> : <><div className="incident-register-body"><div className="incident-form"><label>Tipo da ocorrência<select value={incidentType} onChange={event=>setIncidentType(event.target.value as "Perda" | "Roubo")}><option>Perda</option><option>Roubo</option></select></label><label className="incident-photo-upload">{incidentPhoto ? <img src={incidentPhoto} alt="Foto da ocorrência"/> : <><Camera size={25}/><b>Anexar foto da ocorrência</b><small>Câmera ou galeria • foto obrigatória</small></>}<input type="file" accept="image/*" capture="environment" onChange={event=>void readIncidentPhoto(event.target.files?.[0])}/></label><label className="wide">Observação<textarea value={incidentNote} onChange={event=>setIncidentNote(event.target.value)} placeholder="Descreva o item perdido ou roubado e os detalhes da ocorrência..."/></label></div><section className="incident-history"><header><b>Registros desta unidade</b><small>{editing.incidents?.length ?? 0} ocorrência(s)</small></header>{editing.incidents?.length ? editing.incidents.map(incident=>
<article key={incident.id}><label className="replaceable-photo"><img src={incident.photo} alt={incident.type}/><span>Alterar foto</span><input type="file" accept="image/*" capture="environment" onChange={event=>void replaceIncidentPhoto(incident.id,event.target.files?.[0])}/></label>
<div><strong>{incident.type}</strong><time>{new Date(incident.createdAt).toLocaleString("pt-BR")}</time><p>{incident.note || "Sem observação."}</p><small>Responsável: {incident.responsible}</small></div></article>) : <div className="incident-empty"><AlertTriangle size={20}/><span>Nenhuma perda ou roubo registrado nesta unidade.</span></div>}</section></div><div className="modal-actions"><button className="outline-btn" onClick={() => setEditing(null)}>Fechar</button><button className="danger-primary-btn" onClick={saveIncident}><Camera size={15}/> Registrar {incidentType.toLowerCase()}</button></div></>}</div></ModalPortal>}
    {editing && saveError && <div role="alert" style={{position:"fixed",right:20,bottom:20,zIndex:1000,maxWidth:360,padding:"12px 15px",borderRadius:10,background:"#fff1f2",border:"1px solid #fda4af",color:"#9f1239",boxShadow:"0 12px 30px rgba(15,23,42,.22)",fontWeight:700}}>{saveError}</div>}
    {editing && !saveError && houseModalTab === "Etapa" && <div style={{position:"fixed",right:20,bottom:20,zIndex:999,maxWidth:360,padding:"10px 14px",borderRadius:10,background:"#0f172a",color:"#e2e8f0",boxShadow:"0 12px 30px rgba(15,23,42,.28)",fontSize:13}}>{saveState === "saving" ? "Salvando..." : stageDirty ? "Alterações não salvas" : "Nenhuma alteração realizada."}</div>}
    {historyHouse && <ModalPortal className="modal-layer" role="dialog" aria-modal="true"><button className="modal-backdrop" onClick={() => setHistoryHouse(null)} aria-label="Fechar"/><div className="modal house-history-modal"><div className="modal-head"><div><span>HISTÓRICO DA CASA</span><h2>Quadra {historyHouse.block} • Casa {String(historyHouse.lot).padStart(2,"0")}</h2><p>{historyHouse.history.length} alteração(ões) permanente(s) • clique numa etapa para ver os detalhes</p></div><button onClick={() => setHistoryHouse(null)}><X size={18}/></button></div><div className="house-timeline">{historyHouse.history.map(item => { const itemPhotos = normalizeStagePhotos(item.photos,item.photo,item.status); return <article key={item.id} onClick={() => setHistoryUpdate(item)} tabIndex={0} role="button" onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setHistoryUpdate(item);}}}><i style={{background:statusColor(item.status)}}/><div><header><strong>{normalizeHouseStatus(item.status)} — Concluído</strong><time>{new Date(item.createdAt).toLocaleString("pt-BR")}</time></header><p>Responsável: {item.responsible || "Não informado no registro antigo"}</p><small>{itemPhotos.length} foto(s) anexada(s){item.note ? " • com observação" : ""}</small></div></article>; })}</div><div className="modal-actions"><button className="outline-btn" onClick={() => issueWorkReport([historyHouse], `Relatório da Quadra ${historyHouse.block} — Casa ${String(historyHouse.lot).padStart(2,"0")}`)}><FileText size={14}/> Relatório completo</button><button className="primary-btn" onClick={() => setHistoryHouse(null)}>Fechar histórico</button></div></div></ModalPortal>}
    {historyUpdate && <div className="modal-layer house-history-detail-layer" role="dialog" aria-modal="true"><button className="modal-backdrop" onClick={() => setHistoryUpdate(null)} aria-label="Fechar"/><div className="modal house-history-detail"><div className="modal-head"><div><span>DETALHES DA ETAPA</span><h2>{normalizeHouseStatus(historyUpdate.status)}</h2><p>{new Date(historyUpdate.createdAt).toLocaleString("pt-BR")} • {historyUpdate.responsible || "Responsável não informado"}</p></div><button onClick={() => setHistoryUpdate(null)}><X size={18}/></button></div><div className="history-detail-body">{normalizeStagePhotos(historyUpdate.photos,historyUpdate.photo,historyUpdate.status).map(photo =>
<figure key={photo.label}><img src={photo.url} alt={photo.label}/><figcaption>{photo.label}</figcaption><label className="replace-history-photo"><Edit3 size={12}/> Alterar foto<input type="file" accept="image/*" capture="environment" onChange={event=>void replaceHistoryPhoto(photo.label,event.target.files?.[0])}/></label></figure>
)}{!normalizeStagePhotos(historyUpdate.photos,historyUpdate.photo,historyUpdate.status).length && <div className="no-stage-photos"><ImageIcon size={22}/><span>Nenhuma foto exigida ou anexada nesta etapa.</span></div>}<div className="history-detail-note"><b>Observações da etapa</b><p>{historyUpdate.note || "Nenhuma observação registrada."}</p></div></div><div className="modal-actions"><button className="primary-btn" onClick={() => setHistoryUpdate(null)}>Fechar detalhes</button></div></div></div>}
  </section>;
}

function EmployeesWorkspace({ records, serviceOrders, onOpen, onUpdate, onDelete, canEdit, canManageLogin }: { records: ModuleRecord[]; serviceOrders: ServiceOrder[]; onOpen: (name:string)=>void; onUpdate:(moduleName:string,record:ModuleRecord)=>Promise<boolean>; onDelete:(moduleName:string,record:ModuleRecord)=>void; canEdit:boolean; canManageLogin:boolean }) {
  const [query,setQuery]=useState(""); const [selected,setSelected]=useState<ModuleRecord|null>(null); const [draft,setDraft]=useState<ModuleRecord|null>(null); const [tab,setTab]=useState("Dados Gerais");
  const filtered=records.filter(r=>`${r.id} ${r.name} ${employeeJobTitle(r)||""} ${r.phone||""} ${r.email||""}`.toLowerCase().includes(query.toLowerCase()));
  const employeeOrders=(employee:ModuleRecord)=>serviceOrders.filter(o=>o.tech===employee.name);
  const [saving,setSaving]=useState(false),[signatureBusy,setSignatureBusy]=useState(false),[saveNotice,setSaveNotice]=useState("");
  const [loginPassword,setLoginPassword]=useState(""),[loginConfirmation,setLoginConfirmation]=useState("");
  const [saveError,setSaveError]=useState(false);
  const passwordInput=useRef<HTMLInputElement>(null),confirmationInput=useRef<HTMLInputElement>(null);
  const passwordIssue=employeePasswordIssue(loginPassword,loginConfirmation);
  const passwordErrorId="employee-password-error-"+(selected?.id||"");
  const showSaveError=(message:string)=>{setSaveError(true);setSaveNotice("Não foi salvo. "+message);};
  const save=async()=>{
    if(!draft||saving||signatureBusy||!canEdit)return;
    const username=String(draft.employeeUsername||"").trim().toLocaleLowerCase("pt-BR");
    const loginChanged=username!==String(selected?.employeeUsername||"").trim().toLocaleLowerCase("pt-BR")||Boolean(loginPassword);
    if(loginChanged&&!canManageLogin){showSaveError("Somente administradores podem alterar o login.");return;}
    if(loginChanged&&!/^[a-z0-9._@+-]{3,120}$/.test(username)){showSaveError("Informe um usuário de 3 a 120 caracteres, sem espaços.");return;}
    if(loginChanged&&records.some(r=>r.id!==draft.id&&String(r.employeeUsername||"").trim().toLocaleLowerCase("pt-BR")===username)){showSaveError("Este usuário já pertence a outro funcionário.");return;}
    if(passwordIssue){
      showSaveError(passwordIssue.message);setTab("Permissões de Acesso");
      requestAnimationFrame(()=>{const input=passwordIssue.field==="password"?passwordInput.current:confirmationInput.current;input?.focus();input?.scrollIntoView({block:"center",behavior:"smooth"});});
      return;
    }
    setSaving(true);setSaveError(false);setSaveNotice("");
    try{
      const updated=loginChanged?{...draft,employeeUsername:username,...(loginPassword?{employeePasswordHash:await passwordHash(loginPassword)}:{})}:draft;
      if(await onUpdate("Funcionários",updated)){setSelected(updated);setDraft({...updated});setLoginPassword("");setLoginConfirmation("");setSaveNotice("Cadastro salvo com sucesso. Alterações de login valem no próximo acesso.");}
      else showSaveError("Gravação não confirmada. Revise o aviso do sistema e tente novamente.");
    }catch{showSaveError("Falha ao salvar. O cadastro permanece em edição.");}
    finally{setSaving(false);}
  };
  const field=(key:keyof ModuleRecord,label:string,type="text")=><label>{label}<input type={type} value={String(draft?.[key]??"")} onChange={e=>setDraft(d=>d?{...d,[key]:type==="number"?Number(e.target.value):e.target.value}:d)}/></label>;
  const open=(r:ModuleRecord)=>{setSelected(r);setDraft({...r});setLoginPassword("");setLoginConfirmation("");setSaveNotice("");setTab("Dados Gerais");};
  const permissionModules=EMPLOYEE_ACCESS_MODULES;
  const permissionActions=["Visualizar","Criar","Editar","Excluir"] as const;
  const applyAccessProfile=(profile:string)=>{
    if(!canManageLogin||saving)return;
    setDraft(d=>d?{...d,employeeJobTitle:employeeJobTitle(d),accessProfile:profile,employeeRole:employeeAccessRole(profile),employeePermissions:employeeAccessPreset(profile)}:d);
    setSaveError(false);setSaveNotice("Perfil aplicado à matriz. Clique em Salvar para confirmar. O funcionário deve entrar novamente para atualizar os acessos.");
  };
  const togglePermission=(module:string,action:typeof permissionActions[number])=>setDraft(d=>{if(!d)return d;const current=d.employeePermissions?.[module]??[];const next=current.includes(action)?current.filter(a=>a!==action):[...current,action];return {...d,accessProfile:"Personalizado",employeePermissions:{...(d.employeePermissions??{}),[module]:next}};});
  return <section className="employees-workspace">
    {!selected ? <><div className="management-hero employee-list-hero"><div><span className="section-kicker"><BriefcaseBusiness size={12}/> EQUIPE PROAR</span><p>Equipe, acessos, atividade de campo e histórico operacional.</p></div><button className="primary-btn" onClick={()=>onOpen("Novo registro • Funcionários")}><Plus size={15}/> Novo funcionário</button></div>
    <div className="employee-list-toolbar"><label className="list-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar por nome, código, cargo, telefone ou e-mail"/></label><span>{filtered.length} funcionário(s)</span></div>
    <div className="panel employee-table" data-proar-standard-list="true"><div className="table-wrap"><table><thead><tr><th>CÓDIGO</th><th>NOME & CARGO</th><th>TELEFONE / E-MAIL</th><th>PERFIL DE ACESSO</th><th>STATUS GPS</th><th>SITUAÇÃO</th><th>AÇÕES</th></tr></thead><tbody>{filtered.map(r=><tr key={r.id}><td><b className="order-id">{r.id}</b></td><td><strong>{r.name}</strong><small>{employeeJobTitle(r)||"Função não informada"}</small></td><td><strong>{r.phone||"—"}</strong><small>{r.email||"—"}</small></td><td><span className="employee-access-profile">{r.accessProfile || (r.employeePermissions && Object.keys(r.employeePermissions).length ? "Personalizado" : "Não configurado")}</span></td><td><span className="gps-state offline"><i/>Consultar ficha</span></td><td><span className={`workflow-status ${/^ativ[oa]$/i.test(r.status||"")?"done":/^inativ[oa]$/i.test(r.status||"")?"blocked":""}`} data-proar-tone={employeeStatusTone(r.status||"")}>{r.status||"Não informado"}</span></td><td><div className="record-actions"><button title="Editar ficha" onClick={()=>open(r)}><Edit3 size={14}/></button><button title="Acompanhamento da jornada" onClick={()=>{open(r);setTab("Acompanhamento");}}><MapPin size={14}/></button><button className="danger" title="Desativar / excluir" onClick={()=>onDelete("Funcionários",r)}><Trash2 size={14}/></button></div></td></tr>)}</tbody></table></div></div></>:
    <div className="employee-profile">
      <header className="employee-sticky-header"><button className="employee-back" disabled={saving} onClick={()=>{setSelected(null);setLoginPassword("");setLoginConfirmation("");}}><ArrowLeft size={15}/> Equipe</button><div className="employee-avatar">{selected.name.split(" ").map(x=>x[0]).slice(0,2).join("").toUpperCase()}</div><div className="employee-identity"><h2>{selected.name}</h2><p>{selected.id} <span>{employeeJobTitle(selected)||"Cargo não informado"}</span> <b data-proar-tone={employeeStatusTone(selected.status||"")}>{selected.status||"Não informado"}</b></p></div><div className="employee-gps-live"><i/><span>JORNADA</span><small>Consulte Acompanhamento</small></div><div className="employee-header-actions"><button className="outline-btn" disabled={saving} onClick={()=>{setDraft({...selected});setLoginPassword("");setLoginConfirmation("");setSaveNotice("");}}>Descartar</button><button className="primary-btn" disabled={!canEdit||saving||signatureBusy} onClick={()=>void save()}><Save size={14}/> {saving?"Salvando…":"Salvar"}</button><button className="outline-btn" title="Mais ações"><MoreHorizontal size={16}/></button></div></header>
      {saveNotice&&<p role={saveError?"alert":"status"} className="permission-profile-note" style={saveError?{color:"#991b1b",background:"#fef2f2",border:"1px solid #f87171",padding:12,fontWeight:600}:undefined}>{saveNotice}</p>}
      <nav className="employee-tabs"><button className={tab==="Assinatura"?"active":""} onClick={()=>setTab("Assinatura")}><PenTool size={14}/>Assinatura padrão</button><button className={tab==="Dados Gerais"?"active":""} onClick={()=>setTab("Dados Gerais")}><UserRound size={14}/>Dados Gerais</button><button className={tab==="Permissões de Acesso"?"active":""} onClick={()=>setTab("Permissões de Acesso")}><LockKeyhole size={14}/>Permissões de Acesso</button><button className={tab==="Acompanhamento"?"active":""} onClick={()=>setTab("Acompanhamento")}><MapPin size={14}/>Acompanhamento</button><button className={tab==="Ponto Digital"?"active":""} onClick={()=>setTab("Ponto Digital")}><Clock3 size={14}/>Ponto Digital</button><button className={tab==="Comissões & Histórico"?"active":""} onClick={()=>setTab("Comissões & Histórico")}><BriefcaseBusiness size={14}/>Comissões & Histórico</button><button className={tab==="Regras da Jornada"?"active":""} onClick={()=>setTab("Regras da Jornada")}><ShieldCheck size={14}/>Regras da Jornada</button><button className={tab==="Documentos & EPI"?"active":""} onClick={()=>setTab("Documentos & EPI")}><FileText size={14}/>Documentos & EPI</button></nav>
      {tab==="Assinatura"&&<div className="employee-pane"><EmployeeSignatureEditor value={draft?.employeeSignature} onChange={value=>setDraft(current=>current?{...current,employeeSignature:value}:current)} onProcessing={setSignatureBusy} disabled={!canEdit||saving}/><p className="permission-profile-note">A assinatura acompanha o técnico atribuído à OS, sem substituir a assinatura do cliente. Salve o cadastro para aplicar aos próximos fechamentos.</p></div>}
      {tab==="Dados Gerais"&&<div className="employee-pane"><article className="employee-card"><h3>Identificação Pessoal</h3><div className="employee-grid personal">{field("name","Nome Completo")}{field("doc","CPF")}{field("stateRegistration","RG")}{field("email","E-mail Corporativo","email")}{field("phone","Telefone / WhatsApp")}{field("date","Data de Nascimento","date")}</div></article><article className="employee-card"><h3>Dados Profissionais & Vínculo</h3><div className="employee-grid professional"><label>Cargo / Função<input value={draft?.employeeJobTitle??employeeJobTitle(draft)} maxLength={70} disabled={!canEdit||saving} onChange={e=>setDraft(d=>d?{...d,employeeJobTitle:e.target.value}:d)} placeholder="Ex.: Técnico de Campo, Gerente comercial"/><small>Exibido na assinatura do atendimento. Não altera o perfil de acesso.</small></label><label>Tipo de Contrato<select value={draft?.category||""} onChange={e=>setDraft(d=>d?{...d,category:e.target.value}:d)}><option>CLT</option><option>PJ</option><option>Prestador</option></select></label>{field("createdAt","Data de Admissão")}{field("cost","Custo / Base","number")}</div></article><article className="employee-card"><h3>Competências de serviço</h3><p className="permission-profile-note">Selecione os tipos de atendimento que o responsável técnico confirmou para este funcionário. O cadastro orienta a agenda; não certifica habilitação legal, NR10, NR35 ou autorização de trabalho.</p><div className="employee-grid professional">{FIELD_SERVICE_TYPES.map(skill=><label key={skill}><span><input type="checkbox" disabled={!canEdit||saving} checked={Array.isArray(draft?.serviceCompetencies)&&draft.serviceCompetencies.includes(skill)} onChange={e=>setDraft(d=>d?{...d,serviceCompetencies:FIELD_SERVICE_TYPES.filter(s=>s===skill?e.target.checked:Array.isArray(d.serviceCompetencies)&&d.serviceCompetencies.includes(s))}:d)}/> {skill}</span></label>)}</div><p>Clique em Salvar para registrar. Sem competências confirmadas, o técnico não será sugerido por especialidade.</p></article><article className="employee-card"><h3>Endereço Residencial</h3><div className="employee-address-grid">{field("zipCode","CEP")}{field("street","Rua")}{field("addressNumber","Número")}{field("neighborhood","Bairro")}{field("city","Cidade")}{field("state","UF")}</div></article></div>}
      {tab==="Permissões de Acesso"&&<div className="employee-pane"><article className="employee-card"><h3>Usuário e senha de login</h3><p className="permission-profile-note">O mesmo acesso é utilizado no sistema completo e no ProAR Mobile. Deixe a nova senha em branco para manter a atual. A senha existente nunca é exibida.</p><div className="employee-grid professional"><label>Usuário de login<input autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={!canManageLogin||saving} value={draft?.employeeUsername||""} onChange={e=>setDraft(d=>d?{...d,employeeUsername:e.target.value}:d)}/></label><label>Nova senha<input ref={passwordInput} type="password" autoComplete="new-password" aria-invalid={passwordIssue?.field==="password"} aria-describedby={passwordIssue?.field==="password"?passwordErrorId:undefined} disabled={!canManageLogin||saving} value={loginPassword} onChange={e=>{setLoginPassword(e.target.value);setSaveNotice("");}}/><small>Mínimo de 10 caracteres, maiúscula, minúscula e número.</small></label><label>Confirmar nova senha<input ref={confirmationInput} type="password" autoComplete="new-password" aria-invalid={passwordIssue?.field==="confirmation"} aria-describedby={passwordIssue?.field==="confirmation"?passwordErrorId:undefined} disabled={!canManageLogin||saving} value={loginConfirmation} onChange={e=>{setLoginConfirmation(e.target.value);setSaveNotice("");}}/></label>{passwordIssue&&<p id={passwordErrorId} role="alert" style={{color:"#991b1b",background:"#fef2f2",border:"1px solid #f87171",padding:12}}>{passwordIssue.message} Nenhuma alteração será salva enquanto este erro existir.</p>}</div>{!canManageLogin&&<p>Somente administradores podem alterar o usuário e a senha.</p>}</article><article className="employee-card"><h3>Perfil de Acesso</h3><div className="role-pills">{[...EMPLOYEE_ACCESS_PROFILES,"Personalizado"].map(profile=><button disabled={!canManageLogin||saving} key={profile} className={draft?.accessProfile===profile?"active":""} onClick={()=>profile==="Personalizado"?setDraft(d=>d?{...d,accessProfile:profile}:d):applyAccessProfile(profile)}>{profile}</button>)}</div><p className="permission-profile-note">Selecione um perfil pronto e ajuste apenas as exceções necessárias. O perfil define o nível de acesso de login. Ajustes manuais identificam a matriz como Personalizado; administradores mantêm acesso total.</p></article><article className="employee-card permission-card"><h3>Matriz de Permissões</h3><div className="permission-table"><table><thead><tr><th>MÓDULO</th>{permissionActions.map(a=><th key={a}>{a}</th>)}</tr></thead><tbody>{permissionModules.map(m=><tr key={m}><td><b>{m}</b></td>{permissionActions.map(a=><td key={a}><button disabled={!canManageLogin||saving} className={draft?.employeePermissions?.[m]?.includes(a)?"permission-toggle on":"permission-toggle"} onClick={()=>togglePermission(m,a)} aria-label={`${a} em ${m}`}><i/></button></td>)}</tr>)}</tbody></table></div></article><article className="employee-card security-rules"><h3>Segurança do Acesso</h3><div className="security-rule-list"><label><span><b>Acesso ao App Mobile</b><small>Autoriza este funcionário a usar os recursos de campo e rotas.</small></span><input type="checkbox" checked={draft?.mobileAccessEnabled!==false} onChange={e=>setDraft(d=>d?{...d,mobileAccessEnabled:e.target.checked}:d)}/></label><label><span><b>Login somente no horário de expediente</b><small>O servidor bloqueia novas autenticações fora da janela configurada.</small></span><input type="checkbox" checked={draft?.restrictLoginToWorkHours===true} onChange={e=>setDraft(d=>d?{...d,restrictLoginToWorkHours:e.target.checked}:d)}/></label>{draft?.restrictLoginToWorkHours&&<div className="work-hours"><label>Início<input type="time" value={draft.workdayStart||"07:00"} onChange={e=>setDraft(d=>d?{...d,workdayStart:e.target.value}:d)}/></label><label>Fim<input type="time" value={draft.workdayEnd||"18:00"} onChange={e=>setDraft(d=>d?{...d,workdayEnd:e.target.value}:d)}/></label></div>}<label><span><b>Exigir GPS ativo para abrir/fechar OS</b><small>Check-in e saída exigem posição recente com precisão validada pelo backend.</small></span><input type="checkbox" checked={draft?.requireGpsForOs===true} onChange={e=>setDraft(d=>d?{...d,requireGpsForOs:e.target.checked}:d)}/></label></div></article></div>}
      {tab==="Acompanhamento"&&<div className="employee-pane gps-pane"><EmployeeRoutesTab employeeId={selected.id} employeeName={selected.name} plannedOrders={employeeOrders(selected).map(o=>({id:o.id,client:o.client,date:o.date,time:o.time}))}/></div>}{tab==="Ponto Digital"&&<div className="employee-pane gps-pane"><EmployeeRoutesTab employeeId={selected.id} employeeName={selected.name} plannedOrders={employeeOrders(selected).map(o=>({id:o.id,client:o.client,date:o.date,time:o.time}))}/></div>}{tab==="Regras da Jornada"&&<div className="employee-pane"><article className="employee-card"><h3>Regras de jornada e conferência</h3><div className="employee-grid professional"><label>Início previsto<input type="time" value={draft?.workdayStart||"07:00"} onChange={e=>setDraft(d=>d?{...d,workdayStart:e.target.value}:d)}/></label><label>Fim previsto<input type="time" value={draft?.workdayEnd||"18:00"} onChange={e=>setDraft(d=>d?{...d,workdayEnd:e.target.value}:d)}/></label><label>Tolerância de atraso (min)<input type="number" min="0" max="120" value={draft?.workdayToleranceMinutes??10} onChange={e=>setDraft(d=>d?{...d,workdayToleranceMinutes:Number(e.target.value)||0}:d)}/></label><label>Meta mensal (horas)<input type="number" min="0" max="300" value={draft?.monthlyHourTarget??220} onChange={e=>setDraft(d=>d?{...d,monthlyHourTarget:Number(e.target.value)||0}:d)}/></label></div><div className="security-rule-list"><label><span><b>Hora extra exige aprovação</b><small>Marcações continuam registradas, mas a classificação como hora extra fica pendente de validação do gestor.</small></span><input type="checkbox" checked={draft?.overtimeRequiresApproval!==false} onChange={e=>setDraft(d=>d?{...d,overtimeRequiresApproval:e.target.checked}:d)}/></label></div><label>Justificativa de ajuste<textarea value={draft?.attendanceAdjustmentReason||""} onChange={e=>setDraft(d=>d?{...d,attendanceAdjustmentReason:e.target.value}:d)} placeholder="Informe o motivo somente quando houver correção manual de jornada."/></label><p className="permission-profile-note">Correções devem preservar a marcação original e gerar auditoria; o ajuste não deve apagar evidências anteriores.</p></article></div>}
      {tab==="Documentos & EPI"&&<div className="employee-pane">{draft&&<EmployeeComplianceEditor draft={draft as never} setDraft={next=>setDraft(next as ModuleRecord)} canEdit={canEdit}/>}<article className="employee-card"><h3>Documentos, NRs e saúde ocupacional</h3><p className="permission-profile-note">Controle NR10, NR35, ASO, CNH e certificados com vencimento. Documentos vencidos ou próximos do vencimento devem gerar pendência gerencial.</p><div className="employee-kpis"><article><small>DOCUMENTOS</small><strong>{draft?.employeeDocuments?.length||0}</strong></article><article><small>PRÓXIMOS DO VENCIMENTO</small><strong>{(draft?.employeeDocuments||[]).filter(d=>d.expiresAt&&Date.parse(d.expiresAt)<=Date.now()+30*86400000).length}</strong></article><article><small>ITENS SOB RESPONSABILIDADE</small><strong>{(draft?.employeeAssets||[]).filter(a=>!a.returnedAt).length}</strong></article></div></article><article className="employee-card"><h3>EPI, ferramentas, veículo e equipamentos</h3><p className="permission-profile-note">Cada entrega permanece vinculada ao funcionário até a devolução, preservando série, condição e datas para auditoria.</p><div className="entity-history-list">{(draft?.employeeAssets||[]).map(a=><article key={a.id}><span><b>{a.kind} • {a.name}</b><small>{a.serial||"Sem série"} • {a.condition||"Condição não informada"}</small></span><time>{a.returnedAt?"Devolvido":"Em posse"}</time></article>)}{!(draft?.employeeAssets||[]).length&&<div className="entity-empty">Nenhum item entregue ao funcionário.</div>}</div></article></div>}{tab==="Comissões & Histórico"&&<div className="employee-pane"><div className="employee-kpis"><article><small>OS VINCULADAS</small><strong>{employeeOrders(selected).length}</strong></article><article><small>CONCLUÍDAS</small><strong>{employeeOrders(selected).filter(o=>/conclu/i.test(o.status)).length}</strong></article><article><small>COMISSÃO CADASTRADA</small><strong>{selected.commission?selected.commission.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}):"—"}</strong></article></div><label className="employee-commission-percent">Comissão sobre OS e vendas (%)<input type="number" min={0} max={50} step={0.5} disabled={!canEdit} value={Number(draft?.commissionPercent??0)} onChange={event=>draft&&setDraft({...draft,commissionPercent:Math.max(0,Math.min(50,Number(event.target.value)||0))})}/><small>Usada no quadro Comissões do mês (Financeiro &gt; Gestão). Salve a ficha para gravar.</small></label><label className="employee-commission-percent">Limite de desconto sem aprovação (%)<input type="number" min={0} max={100} step={0.01} disabled={!canEdit||!canManageLogin} value={draft?.employeeDiscountLimitPercent??""} placeholder="Padrão 10%" onChange={event=>draft&&setDraft({...draft,employeeDiscountLimitPercent:event.target.value===""?undefined:Number(event.target.value)})}/><small>Em branco, usa 10%. Preços abaixo do ponto de equilíbrio continuam sujeitos à aprovação do gestor. Aplicado na conta do operador que registra ou modifica preços do orçamento.</small></label><div className="panel employee-history-table"><div className="table-wrap"><table><thead><tr><th>OS</th><th>CLIENTE</th><th>SERVIÇO</th><th>DATA</th><th>STATUS</th></tr></thead><tbody>{employeeOrders(selected).map(o=><tr key={o.id}><td><b>{o.id}</b></td><td>{o.client}</td><td>{o.service}</td><td>{/^\d{4}-\d{2}-\d{2}$/.test(o.date||"")?o.date.split("-").reverse().join("/"):o.date||"—"}</td><td>{o.status}</td></tr>)}</tbody></table></div></div></div>}
    </div>}
  </section>;
}

function ProductPriceTableFields({prices,valueChanged}:{prices?:ProductTablePrices;valueChanged:(next:ProductTablePrices)=>void}) {
  return <fieldset className="wide" style={{minWidth:0,padding:12,border:"1px solid currentColor",borderRadius:8}}>
    <legend>Tabelas comerciais de preço</legend>
    <p className="field-hint">Preencha só as tabelas que terão um preço diferente. Em branco, usa o preço padrão do cadastro. A regra de atacado por quantidade continua valendo nas tabelas Padrão e Atacado, quando não houver preço fixo para Atacado.</p>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(120px,1fr))",gap:8}}>
      {PRODUCT_PRICE_TABLES.map(table=><label key={table}>Preço {table}<input type="number" min="0.01" max="10000000" step="0.01" value={prices?.[table]??""} placeholder="Opcional" onChange={event=>{
        const next={...prices};
        if(event.target.value==="")delete next[table];else next[table]=Number(event.target.value);
        valueChanged(next);
      }}/></label>)}
    </div>
    {!validProductTablePrices(prices)&&<p className="field-hint" role="alert">Informe preços positivos com até duas casas decimais.</p>}
  </fieldset>;
}

function LastPurchaseCost({product,purchases,canEdit,onApply}:{product:ModuleRecord;purchases:ModuleRecord[];canEdit:boolean;onApply:(cost:number)=>Promise<boolean>}){
  const last=lastPurchaseCost(product as never,purchases as never);
  if(!last)return null;
  const current=Number(product.cost)||0;
  const same=Math.abs(current-last.cost)<0.005;
  return <div className="last-purchase-cost"><small>ÚLTIMA COMPRA RECEBIDA</small><b>{last.cost.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</b><span>{last.purchaseId}{last.date?` • ${last.date.slice(0,10).split("-").reverse().join("/")}`:""}{!same&&current>0?` • ${last.cost>current?"+":""}${((last.cost/current-1)*100).toLocaleString("pt-BR",{maximumFractionDigits:1})}% sobre o custo atual`:""}</span>{canEdit&&!same&&<button type="button" className="outline-btn compact" onClick={()=>{if(window.confirm(`Atualizar o preço de custo de ${product.name} para ${last.cost.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}?`))void onApply(last.cost);}}>Usar como preço de custo</button>}</div>;
}

function BulkPriceAdjustment({moduleName,records,onApply}:{moduleName:string;records:ModuleRecord[];onApply:(moduleName:string,changed:ModuleRecord[],detail:string)=>Promise<boolean>}){
  const [percent,setPercent]=useState("");
  const [ending,setEnding]=useState("");
  const [reason,setReason]=useState("");
  const [busy,setBusy]=useState(false);
  const pct=Number(String(percent).replace(",","."));
  const plan=priceAdjustmentPlan(records as never[],pct,reason.trim()||"Reajuste em lote",new Date().toISOString(),ending===""?undefined:Number(ending)) as unknown as {before:ModuleRecord;after:ModuleRecord}[];
  const money=(value:unknown)=>(Number(value)||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
  const apply=async()=>{
    if(!plan.length||!reason.trim())return;
    if(!window.confirm(`Reajustar ${pct>0?"+":""}${pct.toLocaleString("pt-BR")}% o preço de venda de ${plan.length} ${moduleName.toLowerCase()}? Motivo: ${reason.trim()}`))return;
    setBusy(true);
    const ok=await onApply(moduleName,plan.map(item=>item.after),`Reajuste de ${pct.toLocaleString("pt-BR")}% em ${plan.length} preço(s) • ${reason.trim()}`);
    setBusy(false);
    if(ok){setPercent("");setReason("");}
  };
  return <details className="bulk-price-adjustment panel"><summary><b>Reajuste de preços em lote</b> <small>vale para os {records.length} registro(s) da lista filtrada</small></summary>
    <div className="bulk-price-fields"><label>Percentual<input inputMode="decimal" value={percent} onChange={event=>setPercent(event.target.value)} placeholder="Ex.: 8 ou -5"/></label><label>Arredondar<select value={ending} onChange={event=>setEnding(event.target.value)}><option value="">Centavos exatos</option><option value="0.9">Terminar em ,90</option><option value="0">Real inteiro</option></select></label><label className="wide">Motivo<input value={reason} onChange={event=>setReason(event.target.value)} placeholder="Ex.: reajuste do fornecedor de janeiro"/></label></div>
    {Number.isFinite(pct)&&pct!==0&&<p>{plan.length?`${plan.length} preço(s) mudam.`:"Nenhum preço muda (só entram itens ativos com preço de venda)."}{plan.length>0&&` Exemplos: ${plan.slice(0,3).map(item=>`${item.before.name}: ${money(item.before.value)} → ${money(item.after.value)}`).join(" • ")}`}</p>}
    <button type="button" className="primary-btn" disabled={busy||!plan.length||!reason.trim()} onClick={()=>void apply()}>{busy?"Salvando…":"Aplicar reajuste"}</button>
  </details>;
}

function GenericModule({ name, company, onOpen, onDelete, onUpdate, onBulkUpdate, onConvert, companyCnpj, canEdit, records, allModules, serviceOrders }: { onBulkUpdate?: (moduleName: string, changed: ModuleRecord[], detail: string) => Promise<boolean>; name: string; company: TenantCompany; onOpen: (name: string) => void; onDelete: (moduleName: string, record: ModuleRecord) => void; onUpdate: (moduleName: string, record: ModuleRecord) => Promise<boolean>; onConvert?: (record: ModuleRecord, target: "Pedido" | "Ordem de serviço") => void; companyCnpj?: string; canEdit: boolean; records: ModuleRecord[]; allModules?: Record<string, ModuleRecord[]>; serviceOrders?: ServiceOrder[] }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Todas");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [responsibleFilter, setResponsibleFilter] = useState("");
  const [unitFilter, setUnitFilter] = useState("");
  const [savedFilters, setSavedFilters] = useState<Array<{id:string;name:string;query:string;status:string;dateFrom:string;dateTo:string;responsible:string;unit:string}>>([]);
  const [selectedSavedFilter, setSelectedSavedFilter] = useState("");
  const savedFilterStorageKey = `proar.saved-filters.${String(companyCnpj || "empresa").replace(/\D/g,"")}.${encodeURIComponent(name)}`;
  useEffect(() => { try { const parsed=JSON.parse(window.localStorage.getItem(savedFilterStorageKey)||"[]"); setSavedFilters(Array.isArray(parsed)?parsed.filter((item:any)=>item&&typeof item.name==="string"&&typeof item.id==="string").slice(0,20).map((item:any)=>({id:String(item.id),name:String(item.name).slice(0,60),query:String(item.query||""),status:String(item.status||"Todas"),dateFrom:String(item.dateFrom||""),dateTo:String(item.dateTo||""),responsible:String(item.responsible||""),unit:String(item.unit||"")})):[]); } catch { setSavedFilters([]); } setSelectedSavedFilter(""); setQuery(""); setStatusFilter("Todas"); setDateFrom(""); setDateTo(""); setResponsibleFilter(""); setUnitFilter(""); },[savedFilterStorageKey]);
  const [activeView, setActiveView] = useState("Visão geral");
  const [editingCatalogRecord, setEditingCatalogRecord] = useState<ModuleRecord | null>(null);
  // Listas longas (ex.: 148 serviços) mostram 25 por vez.
  const [genericVisible, setGenericVisible] = useState(25);
  const [editingCatalogInitial, setEditingCatalogInitial] = useState<ModuleRecord | null>(null);
  const [historyCatalogRecord, setHistoryCatalogRecord] = useState<ModuleRecord | null>(null);
  const [detailRecord, setDetailRecord] = useState<ModuleRecord | null>(null);
  const [detailTab, setDetailTab] = useState("Dados gerais");
  const [employeePasswordReset, setEmployeePasswordReset] = useState("");
  const [nfeStatus, setNfeStatus] = useState("");
  const [catalogImageBusy,setCatalogImageBusy]=useState(false);
  const [catalogImageError,setCatalogImageError]=useState("");
  const uploadEditingCatalogImage=async(file?:File)=>{
    if(!file||!editingCatalogRecord)return;
    setCatalogImageBusy(true);setCatalogImageError("");
    try{
      const prepared=await prepareCatalogImage(file);
      setEditingCatalogRecord(record=>record?{...record,catalogImage:prepared.dataUrl,catalogImageName:prepared.name,catalogImageUpdatedAt:new Date().toISOString()}:record);
    }catch(error){setCatalogImageError(error instanceof Error?error.message:"Não foi possível carregar a foto.");}
    finally{setCatalogImageBusy(false);}
  };
  const catalogDirty=Boolean(editingCatalogRecord&&editingCatalogInitial&&JSON.stringify(editingCatalogRecord)!==JSON.stringify(editingCatalogInitial));
  const openCatalogEditor=(record:ModuleRecord)=>{setEditingCatalogRecord({...record});setEditingCatalogInitial({...record});};
  const closeCatalogEditor=()=>{if(catalogDirty&&!window.confirm("Existem alterações não salvas neste registro. Deseja sair e descartar as alterações?"))return;setEditingCatalogRecord(null);setEditingCatalogInitial(null);setEmployeePasswordReset("");};
  useEffect(()=>{const beforeUnload=(event:BeforeUnloadEvent)=>{if(!catalogDirty)return;event.preventDefault();event.returnValue=""};window.addEventListener("beforeunload",beforeUnload);return()=>window.removeEventListener("beforeunload",beforeUnload)},[catalogDirty]);
  useEffect(() => {
    const handler=(event:Event)=>{
      const detail=(event as CustomEvent<{module?:string;recordId?:string}>).detail;
      if(detail?.module!==name || !detail.recordId) return;
      const record=records.find(item=>item.id===detail.recordId);
      if(record){setDetailRecord(record);setDetailTab("Dados gerais");}
    };
    window.addEventListener("proar:focus-record",handler);
    return()=>window.removeEventListener("proar:focus-record",handler);
  },[name,records]);
  const catalogEditable = canEdit;
  const isPriceCatalog=name==="Produtos"||name==="Serviços";
  const listFirst=isPriceCatalog||name==="Compras";
  const [missingCostOnly,setMissingCostOnly]=useState(false);
  const hasKnownCost=(record:ModuleRecord)=>typeof record.cost==="number"&&Number.isFinite(record.cost)&&record.cost>0;
  const descriptions: Record<string,string> = {
    "Equipamentos": "Acompanhe o parque de equipamentos, histórico técnico, garantias e próximas manutenções.",
    "Ordens de serviço": "Planeje atendimentos, distribua equipes e acompanhe cada serviço até a assinatura.",
    "Estoque": "Controle entradas, saídas, reservas, inventários, perdas e alertas de reposição.",
    "Compras": "Solicitações, aprovações, recebimentos, estoque e contas a pagar integrados.",
    "Fornecedores": "Cadastro, produtos fornecidos, compras, financeiro, documentos e avaliação.",
    "Financeiro": "Contas a pagar e receber, caixa, bancos, conciliação e centros de custo.",
    "Obras": "Planeje e acompanhe obras, responsáveis, prazos, execução, perdas, materiais e resultado financeiro.",
  };
  const statuses = moduleStatuses[name] ?? ["Ativo", "Pendente", "Concluído", "Inativo"];
  const tabs = managementTabs[name] ?? ["Visão geral", "Cadastros", "Histórico"];
  const viewMatches = (record: ModuleRecord) => {
    if (activeView === "Visão geral" || activeView === "Histórico" || activeView === "Cadastro" || activeView === "Equipe") return true;
    if (activeView === "Planejamento") return /Planejamento/i.test(record.status || "");
    if (activeView === "Execução") return /Em andamento|Pausada|Aguardando material/i.test(record.status || "");
    if (activeView === "Perdas") return /perda|avaria|ocorrência/i.test(`${record.category} ${record.description}`);
    if (activeView === "Pedidos") return !/Recebida|Cancelada|Devolvida/i.test(record.status || "");
    if (activeView === "Aprovação") return /Aguardando aprovação|Aprovada/i.test(record.status || "");
    if (activeView === "Recebimento") return /Aguardando entrega|Recebida/i.test(record.status || "");
    if (activeView === "Contas a pagar") return /pagar|compra|fornecedor/i.test(`${record.name} ${record.category} ${record.description}`);
    if (activeView === "Contas a receber") return /receber|venda|cliente|serviço/i.test(`${record.name} ${record.category} ${record.description}`);
    if (activeView === "Fluxo de caixa") return /Paga|Recebida/i.test(record.status || "");
    if (activeView === "Produtos fornecidos") return Boolean(record.description || record.category);
    if (activeView === "Funções e permissões") return Boolean(record.category || record.description);
    if (activeView === "Comissões") return /comissão/i.test(`${record.category} ${record.description}`);
    return true;
  };
  const dateKey = (record:ModuleRecord) => { const fields=record as unknown as Record<string,unknown>; const raw=String(record.date||fields.dueDate||record.createdAt||"").trim(); const iso=raw.match(/^(\d{4}-\d{2}-\d{2})/); if(iso)return iso[1]; const br=raw.match(/^(\d{2})\/(\d{2})\/(\d{4})/); return br?`${br[3]}-${br[2]}-${br[1]}`:""; };
  const responsibleOf = (record:ModuleRecord) => { const fields=record as unknown as Record<string,unknown>; return String(fields.technician||fields.responsible||fields.engineer||fields.tech||"").trim(); };
  const unitOf = (record:ModuleRecord) => { const fields=record as unknown as Record<string,unknown>; return String(fields.unit||fields.equipmentUnit||fields.branch||"").trim(); };
  const responsibleOptions = Array.from(new Set(records.map(responsibleOf).filter(Boolean))).sort((a,b)=>a.localeCompare(b,"pt-BR"));
  const unitOptions = Array.from(new Set(records.map(unitOf).filter(Boolean))).sort((a,b)=>a.localeCompare(b,"pt-BR"));
  const filtered = records.filter(record => { const fields = record as unknown as Record<string, unknown>; const searchText = (name === "Produtos" || name === "Serviços" ? `${record.id} ${record.name} ${record.description || ""} ${record.productGroup || ""} ${record.category || ""}` : `${record.id} ${record.name} ${record.client} ${record.description} ${fields.phone || ""} ${fields.whatsapp || ""} ${fields.contactPhone || ""}`).toLowerCase(); const date=dateKey(record), responsible=responsibleOf(record), unit=unitOf(record); return searchText.includes(query.toLowerCase()) && (statusFilter === "Todas" || (record.status || statuses[0]) === statusFilter) && viewMatches(record) && (!(isPriceCatalog&&catalogEditable&&missingCostOnly)||!hasKnownCost(record)) && (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo) && (!responsibleFilter || responsible===responsibleFilter) && (!unitFilter || unit===unitFilter); });
  const totalValue = records.reduce((total, record) => total + (record.value ?? 0), 0);
  const openValue = records.filter(record => /Rascunho|Aguardando|aberto|Vencida|Pendente/i.test(record.status || "")).reduce((total, record) => total + (record.value ?? 0), 0);
  const exportRecords = () => downloadCsv(`${name.toLowerCase()}-proar.csv`, [["Código", "Nome", "Responsável", "Situação", "Valor", "Data"], ...filtered.map(record => [record.id, record.name, record.client, record.status || statuses[0], String(record.value ?? 0), record.date || record.createdAt])]);
  const saveCurrentFilter = () => { const label=window.prompt("Nome deste filtro:"); if(!label?.trim())return; const nameValue=label.trim().slice(0,60); const existing=savedFilters.find(item=>item.name.toLocaleLowerCase("pt-BR")===nameValue.toLocaleLowerCase("pt-BR")); if(existing&&!window.confirm(`O filtro “${nameValue}” já existe. Substituir?`))return; const item={id:existing?.id||crypto.randomUUID(),name:nameValue,query,status:statusFilter,dateFrom,dateTo,responsible:responsibleFilter,unit:unitFilter}; const next=[item,...savedFilters.filter(saved=>saved.id!==item.id)].slice(0,20); try{window.localStorage.setItem(savedFilterStorageKey,JSON.stringify(next));setSavedFilters(next);setSelectedSavedFilter(item.id);}catch{window.alert("Não foi possível salvar o filtro neste navegador.");} };
  const applySavedFilter = (id:string) => { setSelectedSavedFilter(id); const item=savedFilters.find(saved=>saved.id===id); if(!item)return; setQuery(item.query);setStatusFilter(item.status);setDateFrom(item.dateFrom);setDateTo(item.dateTo);setResponsibleFilter(item.responsible);setUnitFilter(item.unit);setMissingCostOnly(false); };
  const removeSavedFilter = () => { const next=savedFilters.filter(item=>item.id!==selectedSavedFilter); try{window.localStorage.setItem(savedFilterStorageKey,JSON.stringify(next));setSavedFilters(next);setSelectedSavedFilter("");}catch{window.alert("Não foi possível remover o filtro salvo.");} };
  const advance = (record: ModuleRecord) => {
    const currentIndex = statuses.indexOf(record.status || statuses[0]);
    onUpdate(name, { ...record, status: statuses[Math.min(currentIndex + 1, statuses.length - 1)] });
  };
  const duplicate = (record: ModuleRecord) => onUpdate(name, { ...record, receiptHistory: undefined, settlementHistory: undefined, purchaseId: undefined, invoiceNumber: undefined, id: `${name.slice(0,3).toUpperCase()}-${Date.now().toString().slice(-6)}`, name: `${record.name} (cópia)`, status: statuses[0], createdAt: new Date().toLocaleString("pt-BR") });
  const searchDestinedNfe = async () => {
    setNfeStatus("Consultando o Ambiente Nacional da NF-e...");
    try { const response = await fetch("/api/nfe/distribution",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({cnpj:companyCnpj})}); const result = await response.json(); setNfeStatus(response.ok ? `${result.count ?? 0} nota(s) nova(s) localizada(s).` : result.error || "Não foi possível consultar as notas."); }
    catch { setNfeStatus("Consulta indisponível. Verifique o certificado A1 nas Configurações Fiscais."); }
  };
  const openDetail = (record: ModuleRecord) => { setDetailRecord(record); setDetailTab("Dados gerais"); };
  const detailTabsFor = (moduleName: string) => moduleName === "Funcionários" ? ["Dados gerais", "Rotas & Localização", "Histórico"] : moduleName === "Fornecedores"
    ? ["Dados gerais", "Compras", "Produtos fornecidos", "Financeiro", "Documentos", "Histórico"]
    : moduleName === "Equipamentos"
      ? ["Dados gerais", "Dados técnicos", "Ordens de serviço", "Manutenções", "Garantias", "Histórico"]
      : moduleName === "Compras"
        ? ["Dados gerais", "Itens", "Pagamento", "Financeiro", "Documentos", "Histórico"]
        : moduleName === "Produtos"
          ? ["Dados gerais", "Estoque", "Fiscal", "Compras", "Clientes", "Histórico"]
          : moduleName === "Serviços"
            ? ["Dados gerais", "Execução", "Fiscal", "Clientes", "Ordens de serviço", "Orçamentos", "Histórico"]
            : ["Dados gerais", "Histórico"];
  const supplierMatches = (candidate: ModuleRecord, supplier: ModuleRecord) => {
    const values = [supplier.name, supplier.tradeName, supplier.legalName].filter(Boolean).map(value => String(value).trim().toLowerCase());
    return values.some(value => String(candidate.client || candidate.supplier || "").trim().toLowerCase() === value);
  };
  const appliedFilters = [
    ["Busca", query.trim()],
    ["Situação", statusFilter === "Todas" ? "" : statusFilter],
    ["De", dateFrom ? formatBrazilDate(dateFrom, dateFrom) : ""],
    ["Até", dateTo ? formatBrazilDate(dateTo, dateTo) : ""],
    ["Responsável", responsibleFilter],
    ["Unidade", unitFilter],
    ["Custo", isPriceCatalog&&catalogEditable&&missingCostOnly?"Zero ou não informado":""],
  ].filter(([, value]) => value);

  return <section className={`module-page management-module${isPriceCatalog?" catalog-directory":""}`} data-proar-list-first={listFirst?true:undefined}>
    <div className="management-hero premium-module-intro"><div><span className="section-kicker"><LayoutDashboard size={14}/> GESTÃO E OPERAÇÃO</span><p>{descriptions[name] || `Consulte, cadastre e acompanhe todas as informações de ${name.toLowerCase()} em um só lugar.`}</p>{name === "Compras" && nfeStatus && <small className="nfe-search-status">{nfeStatus}</small>}</div><div className="management-actions">{name === "Compras" && <button className="outline-btn" onClick={searchDestinedNfe}><Search size={14}/> Buscar NF-e destinadas</button>}<ContextReports title={name} company={company} columns={["Código","Registro","Situação","Valor"]} rows={filtered.map(record=>[record.id,record.name,record.status || "",String(record.value ?? "")])}/><button className="outline-btn" onClick={() => window.print()}><FileText size={14}/> Imprimir</button><button className="outline-btn" onClick={exportRecords}><ArrowDownRight size={14}/> Exportar</button><button className="primary-btn" onClick={() => onOpen(`Novo registro • ${name}`)}><Plus size={16}/> {name === "Compras" ? "Nova compra" : name === "Fornecedores" ? "Novo fornecedor" : name === "Financeiro" ? "Novo lançamento" : name === "Obras" ? "Nova obra" : "Novo registro"}</button></div></div>
    <div className="management-stats"><article data-indicator="records" data-proar-tone="cyan"><span><ClipboardList size={18}/></span><div><small>TOTAL DE REGISTROS</small><strong>{records.length}</strong></div></article><article data-indicator="pending" data-proar-tone="amber"><span><Clock3 size={18}/></span><div><small>PENDENTES / EM ABERTO</small><strong>{records.filter(record => /Rascunho|Aguardando|aberto|Vencida|Pendente/i.test(record.status || "")).length}</strong></div></article><article data-indicator="amount" data-proar-tone="emerald"><span><CircleDollarSign size={18}/></span><div><small>{name === "Produtos" || name === "Serviços" ? "SOMA DOS PREÇOS CADASTRADOS" : "VALOR REGISTRADO"}</small><strong>R$ {totalValue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</strong></div></article></div>
    {!listFirst&&managementFlows[name] && <div className="management-flow">{managementFlows[name].map((step, index) => <article key={step.title}><span>{String(index + 1).padStart(2, "0")}</span><div><b>{step.title}</b><small>{step.text}</small></div>{index < managementFlows[name].length - 1 && <ChevronRight size={14}/>}</article>)}</div>}
    <nav className="management-tabs" aria-label={`Áreas de ${name}`}>{tabs.map(tab => <button key={tab} className={activeView === tab ? "active" : ""} aria-current={activeView === tab ? "true" : undefined} onClick={() => setActiveView(tab)}>{tab}</button>)}</nav>
    {name === "Financeiro" && <div className="finance-control-strip"><article><span className="money-icon red"><ArrowDownRight size={17}/></span><div><small>COMPROMISSOS EM ABERTO</small><strong>R$ {openValue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</strong></div></article><article><span className="money-icon green"><ArrowUpRight size={17}/></span><div><small>MOVIMENTAÇÃO REALIZADA</small><strong>R$ {records.filter(record => /Paga|Recebida/i.test(record.status || "")).reduce((sum, record) => sum + (record.value ?? 0), 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</strong></div></article><article><span><Landmark size={17}/></span><div><small>CONCILIAÇÃO</small><strong>{records.filter(record => /Paga|Recebida/i.test(record.status || "")).length} movimento(s)</strong></div></article></div>}
    <div className="management-toolbar"><label className="list-search"><Search size={15}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder={isPriceCatalog ? "Buscar por código, nome ou grupo..." : `Pesquisar em ${name.toLowerCase()}...`}/></label><label className="status-filter"><Filter size={14}/><select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option>Todas</option>{statuses.map(status => <option key={status}>{status}</option>)}</select></label>{isPriceCatalog&&catalogEditable&&<button type="button" className="outline-btn catalog-missing-cost-filter" data-proar-tone="amber" aria-pressed={missingCostOnly} onClick={()=>setMissingCostOnly(value=>!value)}><AlertTriangle size={14}/> Revisar custos <b>{records.filter(record=>!hasKnownCost(record)).length}</b></button>}</div>
    <nav className="premium-status-tabs" aria-label={`Situação dos registros de ${name}`}>{["Todas",...new Set(statuses.filter(status=>status!=="Todas"))].map(status=><button key={status} type="button" aria-pressed={statusFilter===status} data-proar-tone={status==="Todas"?"neutral":orderVisualTone(status)} onClick={()=>setStatusFilter(status)}>{status}<span>{status==="Todas"?records.length:records.filter(record=>(record.status||statuses[0])===status).length}</span></button>)}</nav>
    <OperationalFilterChips count={filtered.length} chips={appliedFilters.map(([label,value])=>({label,value,clear:()=>{setSelectedSavedFilter("");switch(label){case "Busca":setQuery("");break;case "Situação":setStatusFilter("Todas");break;case "De":setDateFrom("");break;case "Até":setDateTo("");break;case "Responsável":setResponsibleFilter("");break;case "Unidade":setUnitFilter("");break;case "Custo":setMissingCostOnly(false);break;}}}))}/>
    <div className="management-filter-row">
      <details className="management-advanced-filters management-saved-filters">
        <summary>Filtros salvos</summary>
        <div className="management-saved-controls"><label><span>Neste navegador</span><select aria-label="Aplicar filtro salvo" value={selectedSavedFilter} onChange={event=>applySavedFilter(event.target.value)}><option value="">Selecionar filtro</option>{savedFilters.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><button className="outline-btn" type="button" disabled={isPriceCatalog&&missingCostOnly} title={isPriceCatalog&&missingCostOnly?"O filtro rápido de custos é temporário; desmarque antes de salvar.":undefined} onClick={saveCurrentFilter}>Salvar filtro atual</button><button className="outline-btn" type="button" disabled={!selectedSavedFilter} onClick={removeSavedFilter}>Excluir filtro</button></div>
      </details>
      <details className="management-advanced-filters"><summary>Período, responsável e unidade</summary><div className="management-advanced-grid"><label>De<input type="date" value={dateFrom} onChange={event=>setDateFrom(event.target.value)}/></label><label>Até<input type="date" value={dateTo} onChange={event=>setDateTo(event.target.value)}/></label><label>Responsável<select value={responsibleFilter} onChange={event=>setResponsibleFilter(event.target.value)}><option value="">Todos</option>{responsibleOptions.map(value=><option key={value}>{value}</option>)}</select></label><label>Unidade<select value={unitFilter} onChange={event=>setUnitFilter(event.target.value)}><option value="">Todas</option>{unitOptions.map(value=><option key={value}>{value}</option>)}</select></label><button className="outline-btn" type="button" onClick={()=>{setDateFrom("");setDateTo("");setResponsibleFilter("");setUnitFilter("");setQuery("");setStatusFilter("Todas");setMissingCostOnly(false);setSelectedSavedFilter("");}}>Limpar filtros</button></div></details></div>
    {name === "Orçamentos" && filtered.length > 0 && <div className="budget-conversion-strip"><div><FileText size={17}/><span><b>Conversão rápida de orçamento</b><small>Transforme um orçamento sem digitar novamente os dados.</small></span></div>{filtered.map(record => <article key={`convert-${record.id}`}><span><b>{record.name}</b><small>{record.client} • R$ {(record.value ?? 0).toLocaleString("pt-BR",{minimumFractionDigits:2})}</small></span><button disabled={!canEdit} onClick={() => onConvert?.(record,"Pedido")}><ShoppingBag size={13}/> Transformar em pedido</button><button disabled={!canEdit} onClick={() => onConvert?.(record,"Ordem de serviço")}><ClipboardList size={13}/> Transformar em OS</button></article>)}</div>}
    {listFirst&&(managementFlows[name]||(isPriceCatalog&&catalogEditable)||(isPriceCatalog&&canEdit&&onBulkUpdate))&&<details className="catalog-list-tools"><summary><span><Filter size={16} aria-hidden="true"/> {isPriceCatalog?"Análises de preços e ações em lote":"Fluxo da compra"}</span><small>Ferramentas avançadas</small><ChevronDown size={16} aria-hidden="true"/></summary><div className="catalog-list-tools-body">{managementFlows[name] && <div className="management-flow">{managementFlows[name].map((step, index) => <article key={step.title}><span>{String(index + 1).padStart(2, "0")}</span><div><b>{step.title}</b><small>{step.text}</small></div>{index < managementFlows[name].length - 1 && <ChevronRight size={14}/>}</article>)}</div>}{(name==="Produtos"||name==="Serviços")&&catalogEditable&&<><CatalogMarginOverview key={name} records={filtered} onOpen={openCatalogEditor}/><CommercialPriceIntelligence key={name+"-intelligence"} records={filtered} products={allModules?.Produtos||[]} onOpen={openCatalogEditor}/></>}{(name === "Produtos" || name === "Serviços") && canEdit && onBulkUpdate && <BulkPriceAdjustment moduleName={name} records={filtered} onApply={onBulkUpdate}/>}</div></details>}
    {records.length ? <div className="panel customer-panel" data-proar-standard-list="true"><div className="panel-head"><div><span className="section-kicker"><ClipboardList size={12}/> {activeView.toUpperCase()}</span><h2>{activeView} de {name.toLowerCase()}</h2><p>{filtered.length} de {records.length} registro(s){catalogEditable ? " • Clique duas vezes para editar" : ""}</p></div></div>{name === "Obras" && <div className="works-grid">{filtered.map(record => <article key={record.id}><header><span><Building2 size={18}/></span><div><small>{record.id}</small><h3>{record.name}</h3></div><em className={`workflow-status ${record.status === "Concluída" ? "done" : record.status === "Cancelada" ? "blocked" : ""}`} data-proar-tone={orderVisualTone(record.status||"")}>{record.status}</em></header><p><MapPin size={13}/>{record.address || "Endereço não informado"}</p><div className="work-meta"><span><small>CLIENTE</small><b>{record.client || "—"}</b></span><span><small>RESPONSÁVEL</small><b>{record.engineer || "—"}</b></span><span><small>QUADRA / LOTE</small><b>{record.blockLot || "—"}</b></span><span><small>ORÇAMENTO</small><b>R$ {(record.value ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</b></span></div><div className="work-progress"><span><b>Progresso da obra</b><strong>{record.progress ?? 0}%</strong></span><i><b style={{width:`${Math.min(100, Math.max(0, record.progress ?? 0))}%`}}/></i></div><footer><button onClick={() => advance(record)}><CheckCircle2 size={14}/> Avançar etapa</button><button onClick={() => window.print()}><FileText size={14}/> Relatório</button><button className="danger" onClick={() => onDelete(name, record)}><Trash2 size={14}/></button></footer></article>)}</div>} {name !== "Obras" && <div className={`table-wrap${isPriceCatalog?" catalog-directory-table":""}`}><table>{isPriceCatalog&&<colgroup><col className="catalog-col-code"/><col className="catalog-col-name"/><col className="catalog-col-group"/><col className="catalog-col-status"/><col className="catalog-col-price"/><col className="catalog-col-date"/><col className="catalog-col-actions"/></colgroup>}<thead><tr><th>CÓDIGO</th><th>NOME / IDENTIFICAÇÃO</th><th>{name === "Produtos" || name === "Serviços" ? "GRUPO / CATEGORIA" : "FORNECEDOR / RESPONSÁVEL"}</th><th>SITUAÇÃO</th><th>{name === "Produtos" || name === "Serviços" ? "PREÇO UNITÁRIO" : "VALOR"}</th><th>DATA</th><th>AÇÕES</th></tr></thead><tbody>{filtered.slice(0, genericVisible).map(record => <tr key={record.id} className={catalogEditable ? "editable-row" : ""} title={catalogEditable ? "Clique duas vezes para editar" : undefined} onDoubleClick={() => (["Fornecedores","Equipamentos","Compras","Produtos","Serviços"].includes(name) ? openDetail(record) : catalogEditable && openCatalogEditor(record))}><td><b className="order-id">{record.id}</b></td><td className={name==="Produtos"||name==="Serviços"?"product-catalog-title":undefined}>{(name==="Produtos"||name==="Serviços")&&<ProductCatalogImage record={{...record,kind:name==="Serviços"?"Serviço":"Produto"}}/>}<strong>{record.name}</strong><small className="table-description">{name === "Compras" ? `${record.purchaseItems?.length ?? 0} item(ns) • ${record.paymentType ?? "Pagamento não informado"}${record.installments && record.installments > 1 ? ` • ${record.installments}x` : ""}` : isPriceCatalog ? record.description || record.kind || "Cadastro" : record.description || "Sem observações"}</small></td><td>{name === "Produtos" || name === "Serviços" ? record.productGroup || record.category || "Sem grupo" : record.client || "—"}</td><td><span className={`workflow-status ${/Recebida|Paga|Ativo|Concluído/i.test(record.status || "") ? "done" : /Cancelada|Inativo|Bloqueado|Devolvida/i.test(record.status || "") ? "blocked" : ""}`} data-proar-tone={orderVisualTone(record.status||statuses[0])}>{record.status || statuses[0]}</span></td><td><b>R$ {(record.value ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</b>{isPriceCatalog&&catalogEditable&&<small className="catalog-cost-indicator" data-proar-tone={hasKnownCost(record)?"neutral":"amber"}>{hasKnownCost(record)?`Custo: ${(record.cost??0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}`:"Custo zero ou não informado"}</small>}</td><td>{record.date ? new Date(`${record.date}T12:00:00`).toLocaleDateString("pt-BR") : record.createdAt}</td><td><div className="record-actions">{["Fornecedores","Equipamentos","Compras","Produtos","Serviços"].includes(name) && <button title="Abrir ficha completa" onClick={() => openDetail(record)}><Eye size={14}/></button>}{catalogEditable && <button title="Editar cadastro" onClick={() => openCatalogEditor(record)}><Edit3 size={14}/></button>}<OperationalRowMenu label={`Ações de ${record.name}`}>{(name === "Produtos" || name === "Serviços") && <button title="Histórico do cadastro" onClick={() => setHistoryCatalogRecord(record)}><History size={14}/> Histórico</button>}<button title="Avançar situação" onClick={() => advance(record)}><CheckCircle2 size={14}/> Avançar situação</button>{name === "Compras" && <button title="Duplicar compra" onClick={() => duplicate(record)}><FileText size={14}/> Duplicar compra</button>}<button title="Imprimir" onClick={() => window.print()}><ReceiptText size={14}/> Imprimir</button><button className="danger" title="Excluir" onClick={() => onDelete(name, record)}><Trash2 size={14}/> Excluir</button></OperationalRowMenu></div></td></tr>)}</tbody></table>{filtered.length > genericVisible && <div className="list-more"><span>Mostrando {genericVisible} de {filtered.length}</span><button type="button" className="outline-btn" onClick={()=>setGenericVisible(count=>count+25)}>Mostrar mais {Math.min(25, filtered.length-genericVisible)}</button></div>}</div>}{!filtered.length && <div className="linked-empty"><Search size={22}/><h4>Nenhum registro encontrado</h4><p>Ajuste a pesquisa ou o filtro de situação.</p></div>}</div> :
    <div className="empty-grid">{[{t:"Visão geral",i:LayoutDashboard},{t:"Registros recentes",i:Clock3},{t:"Indicadores",i:TrendingUp}].map(({t,i:Icon})=><article className="panel" key={t}><span><Icon size={19}/></span><h3>{t}</h3><p>Use “Novo registro” para adicionar o primeiro cadastro deste módulo.</p><button onClick={() => onOpen(`Novo registro • ${name}`)}>Cadastrar agora <ArrowRight size={12}/></button></article>)}</div>}
    {detailRecord && (() => {
      const tabs = detailTabsFor(name);
      const relatedPurchases = name === "Fornecedores" ? (allModules?.Compras ?? []).filter(item => supplierMatches(item, detailRecord)) : name === "Produtos" ? (allModules?.Compras ?? []).filter(item => item.purchaseItems?.some(p => p.productId === detailRecord.id || p.description.trim().toLowerCase() === detailRecord.name.trim().toLowerCase())) : [];
      const relatedSales = (allModules?.Vendas ?? []).filter(item => item.purchaseItems?.some(p => p.productId === detailRecord.id || p.description.trim().toLowerCase() === detailRecord.name.trim().toLowerCase()));
      const relatedBudgets = (allModules?.Orçamentos ?? []).filter(item => item.purchaseItems?.some(p => p.productId === detailRecord.id || p.description.trim().toLowerCase() === detailRecord.name.trim().toLowerCase()));
      const relatedOrders = name === "Equipamentos" ? equipmentLinkedOrders(detailRecord as unknown as Record<string,unknown>,(serviceOrders??[]) as unknown as Record<string,unknown>[],records as unknown as Record<string,unknown>[]) as unknown as ServiceOrder[] : (serviceOrders ?? []).filter(order => order.catalogItems?.some(item => item.id === detailRecord.id || item.name.trim().toLowerCase() === detailRecord.name.trim().toLowerCase()));
      const supplierProducts = name === "Fornecedores" ? (allModules?.Produtos ?? []).filter(item => String(item.supplier || "").trim().toLowerCase() === detailRecord.name.trim().toLowerCase()) : [];
      const supplierFinance = name === "Fornecedores" ? (allModules?.Financeiro ?? []).filter(item => supplierMatches(item, detailRecord)) : name === "Compras" ? (allModules?.Financeiro ?? []).filter(item => item.purchaseId === detailRecord.id) : [];
      const clients = Array.from(new Set([...relatedSales.map(item=>item.client), ...relatedBudgets.map(item=>item.client), ...relatedOrders.map(item=>item.client)].filter(Boolean)));
      const auditTrail=(allModules?.Auditoria??[]).filter(item=>auditMatches(item as unknown as Record<string,unknown>,name,detailRecord.id,detailRecord.name));
      const field = (label: string, value: unknown) => <div className="entity-field"><small>{label}</small><strong>{value === undefined || value === null || value === "" ? "—" : String(value)}</strong></div>;
      const money = (value?: number) => `R$ ${(value ?? 0).toLocaleString("pt-BR", {minimumFractionDigits:2})}`;
      const list = (items: {id:string; name?:string; client?:string; date?:string; createdAt?:string; status?:string; value?:number}[], empty: string) => items.length ? <div className="entity-history-list">{items.map(item => <article key={item.id}><span><b>{item.id} • {item.name || item.client || "Registro"}</b><small>{item.client || item.status || "—"}</small></span><time>{item.date || item.createdAt || "—"}</time>{item.value !== undefined && <strong>{money(item.value)}</strong>}</article>)}</div> : <div className="entity-empty"><History size={20}/><span>{empty}</span></div>;
      let content: any = null;
      if (detailTab === "Dados gerais" && name === "Produtos") content = <div className="entity-fields-grid">{field("Código", detailRecord.id)}{field("Produto", detailRecord.name)}{field("Grupo do produto", detailRecord.productGroup)}{field("SKU", detailRecord.sku)}{field("Código de barras", detailRecord.barcode)}{field("Categoria", detailRecord.category)}{field("Marca", detailRecord.brand)}{field("Modelo", detailRecord.model)}{field("Fornecedor principal", detailRecord.supplier)}{field("Unidade de medida", detailRecord.unitOfMeasure || "un")}{field("Garantia", detailRecord.warrantyMonths ? `${detailRecord.warrantyMonths} meses` : "—")}{field("Preço de custo", detailRecord.cost === undefined ? "Não informado" : money(detailRecord.cost))}<LastPurchaseCost product={detailRecord} purchases={allModules?.Compras ?? []} canEdit={canEdit} onApply={cost=>onUpdate("Produtos",{...detailRecord,cost,priceHistory:[{at:new Date().toISOString(),field:"cost",from:Number(detailRecord.cost)||0,to:cost,reason:"Custo da última compra recebida"},...((detailRecord as unknown as {priceHistory?:PriceChange[]}).priceHistory||[])].slice(0,20)} as ModuleRecord)}/>{field("Preço de venda", detailRecord.value === undefined ? "Não informado" : money(detailRecord.value))}{field("Situação", detailRecord.status || "Ativo")}<div className="entity-field wide"><small>Descrição do produto</small><strong>{detailRecord.description || "Sem descrição cadastrada."}</strong></div></div>;
      else if (detailTab === "Dados gerais" && name === "Serviços") content = <div className="entity-fields-grid">{field("Código", detailRecord.id)}{field("Serviço", detailRecord.name)}{field("Categoria", detailRecord.category)}{field("Unidade de medida", detailRecord.unitOfMeasure || "serviço")}{field("Tempo estimado", detailRecord.estimatedMinutes ? `${detailRecord.estimatedMinutes} min` : "—")}{field("Garantia", detailRecord.warrantyMonths ? `${detailRecord.warrantyMonths} meses` : "—")}{field("Custo previsto", detailRecord.cost === undefined ? "Não informado" : money(detailRecord.cost))}{field("Preço de venda", detailRecord.value === undefined ? "Não informado" : money(detailRecord.value))}{field("Situação", detailRecord.status || "Ativo")}<div className="entity-field wide"><small>Descrição técnica</small><strong>{detailRecord.description || "Sem descrição cadastrada."}</strong></div></div>;
      else if (detailTab === "Dados gerais") content = <div className="entity-fields-grid">{field("Código", detailRecord.id)}{field("Nome / fantasia", detailRecord.name)}{field("Razão social", detailRecord.legalName)}{field("CPF / CNPJ", detailRecord.doc)}{field("Responsável", detailRecord.contact || detailRecord.client)}{field("Telefone", detailRecord.phone)}{field("E-mail", detailRecord.email)}{field("Categoria", detailRecord.category)}{field("Situação", detailRecord.status || "Ativo")}{field("Endereço", detailRecord.address || [detailRecord.street,detailRecord.addressNumber,detailRecord.neighborhood,detailRecord.city,detailRecord.state].filter(Boolean).join(", "))}<div className="entity-field wide"><small>Observações</small><strong>{detailRecord.description || "Sem observações cadastradas."}</strong></div></div>;
      else if (detailTab === "Rotas & Localização") content = <EmployeeRoutesTab employeeId={detailRecord.id} employeeName={detailRecord.name} />;
      else if (detailTab === "Compras") content = name === "Fornecedores" ? <><div className="entity-fields-grid">{field("Compras registradas", relatedPurchases.length)}{field("Valor comprado", money(relatedPurchases.reduce((sum,item)=>sum+Number(item.value||0),0)))}{field("Última compra", relatedPurchases.slice().sort((a,b)=>String(b.date||b.createdAt).localeCompare(String(a.date||a.createdAt)))[0]?.date || "—")}{field("Pedidos pendentes", relatedPurchases.filter(item=>!/Recebida|Cancelada/i.test(item.status||"")).length)}</div>{list(relatedPurchases, "Nenhuma compra vinculada a este cadastro.")}</> : list(relatedPurchases, "Nenhuma compra vinculada a este cadastro.");
      else if (detailTab === "Produtos fornecidos") content = list(supplierProducts, "Nenhum produto vinculado a este fornecedor.");
      else if (detailTab === "Financeiro") content = list(supplierFinance, "Nenhum lançamento financeiro vinculado.");
      else if (detailTab === "Itens") content = detailRecord.purchaseItems?.length ? <div className="entity-items-table"><table><thead><tr><th>ITEM</th><th>QTD.</th><th>UNITÁRIO</th><th>TOTAL</th></tr></thead><tbody>{detailRecord.purchaseItems.map((item,index)=><tr key={`${item.description}-${index}`}><td><b>{item.description}</b></td><td>{item.quantity}</td><td>{money(item.unitValue)}</td><td>{money(item.quantity*item.unitValue)}</td></tr>)}</tbody></table></div> : <div className="entity-empty">Nenhum item informado.</div>;
      else if (detailTab === "Pagamento") content = <div className="entity-fields-grid">{field("Tipo", detailRecord.paymentType)}{field("Forma", detailRecord.paymentMethod)}{field("Parcelas", detailRecord.installments)}{field("Primeiro vencimento", detailRecord.firstDueDate)}{field("Valor total", money(detailRecord.value))}</div>;
      else if (detailTab === "Dados técnicos") content = <><div className="entity-fields-grid">{field("Tipo de equipamento", detailRecord.equipmentType)}{field("Marca", detailRecord.brand)}{field("Modelo", detailRecord.model)}{field("Capacidade", detailRecord.capacityBtus ? `${detailRecord.capacityBtus.toLocaleString("pt-BR")} BTUs` : "—")}{field("Número de série", detailRecord.serialNumber)}{field("Tensão", detailRecord.voltage)}{field("Frequência", detailRecord.frequency)}{field("Corrente", detailRecord.current)}{field("Potência", detailRecord.power)}{field("Fluido refrigerante", detailRecord.refrigerant)}{field("Carga de refrigerante", detailRecord.refrigerantCharge)}{field("Fabricação", detailRecord.manufactureDate)}{field("Referência fabricante", detailRecord.manufacturerCode)}{field("Local de instalação", detailRecord.installationLocation)}{field("Unidade / setor", detailRecord.equipmentUnit)}</div>{detailRecord.equipmentLabelImage && <section className="equipment-label-history"><header><div><span>ETIQUETA VINCULADA</span><h3>Foto técnica original</h3></div><button className="outline-btn" onClick={() => onOpen("Novo • Equipamentos")}><Sparkles size={14}/> Ler nova etiqueta com IA</button></header><img src={detailRecord.equipmentLabelImage} alt={detailRecord.equipmentLabelImageName || "Etiqueta técnica"}/><small>{detailRecord.equipmentLabelHistory?.[0] || "Etiqueta cadastrada"}</small></section>}</>;
      else if (detailTab === "Ordens de serviço" || detailTab === "Manutenções") content = relatedOrders.length ? <div className="entity-history-list">{relatedOrders.map(order=><article key={order.id}><span><b>{order.id} • {order.service}</b><small>{order.client} • {order.unit}</small></span><time>{order.date}</time><strong>{order.status}</strong></article>)}</div> : <div className="entity-empty">Nenhuma ordem de serviço vinculada.</div>;
      else if (detailTab === "Garantias") content = <div className="entity-fields-grid">{field("Garantia", detailRecord.warrantyMonths ? `${detailRecord.warrantyMonths} meses` : "—")}{field("Data de instalação", detailRecord.installationDate)}{field("Próxima preventiva", detailRecord.nextMaintenanceDate)}</div>;
      else if (detailTab === "Estoque") content = <div className="entity-fields-grid">{field("Estoque atual", detailRecord.stockCurrent)}{field("Estoque mínimo", detailRecord.stockMin)}{field("Estoque máximo", detailRecord.stockMax)}{field("Localização", detailRecord.stockLocation)}{field("Custo", money(detailRecord.cost))}{field("Preço de venda", money(detailRecord.value))}</div>;
      else if (detailTab === "Execução") content = <div className="entity-fields-grid">{field("Tempo estimado", detailRecord.estimatedMinutes ? `${detailRecord.estimatedMinutes} min` : "—")}{field("Garantia", detailRecord.warrantyMonths ? `${detailRecord.warrantyMonths} meses` : "—")}{field("Unidade de medida", detailRecord.unitOfMeasure)}{field("Custo previsto", money(detailRecord.cost))}{field("Preço de venda", money(detailRecord.value))}<div className="entity-field wide"><small>Descrição técnica</small><strong>{detailRecord.description || "Sem descrição técnica."}</strong></div></div>;
      else if (detailTab === "Fiscal") content = name === "Produtos" ? <div className="entity-fields-grid">{field("NCM", detailRecord.ncm)}{field("CEST", detailRecord.cest)}{field("CFOP padrão", detailRecord.cfop)}{field("CST", detailRecord.cst)}{field("CSOSN", detailRecord.csosn)}{field("Origem", detailRecord.taxOrigin)}</div> : <div className="entity-fields-grid">{field("Código do serviço", detailRecord.serviceCode)}{field("ISS padrão", detailRecord.issRate !== undefined ? `${detailRecord.issRate}%` : "—")}</div>;
      else if (detailTab === "Clientes") content = clients.length ? <div className="history-chip-list">{clients.map(client=><span key={client}><UserRound size={13}/>{client}</span>)}</div> : <div className="entity-empty">Nenhum cliente vinculado.</div>;
      else if (detailTab === "Orçamentos") content = list(relatedBudgets, "Nenhum orçamento vinculado.");
      else if (detailTab === "Documentos") content = <div className="entity-document-grid"><article><FileText size={20}/><b>Documentos do cadastro</b><small>Área preparada para contratos, notas, certificados e anexos.</small><button onClick={()=>window.print()}>Imprimir ficha</button></article></div>;
      else if (detailTab === "Histórico") content = auditTrail.length ? <div className="record-audit-list">{auditTrail.map(item=><article key={item.id}><span><History size={14}/></span><div><header><b>{item.name}</b><time>{item.createdAt}</time></header><p>{item.auditDetail||item.description}</p><small>{item.auditUser||item.client||"Sistema"}</small>{item.auditChanges?.length?<div className="record-audit-changes">{item.auditChanges.map((change,index)=><em key={index}><b>{change.field}</b> {change.before} → <strong>{change.after}</strong></em>)}</div>:null}</div></article>)}</div> : <div className="entity-empty"><History size={20}/><span>Nenhuma alteração auditada para este registro ainda.</span></div>;
      else content = list([...(relatedPurchases as ModuleRecord[]), ...(relatedSales as ModuleRecord[]), ...(relatedBudgets as ModuleRecord[])].sort((a,b)=>String(b.date||b.createdAt).localeCompare(String(a.date||a.createdAt))), "Nenhum histórico registrado ainda.");
      return <div className="modal-layer entity-detail-layer" role="dialog" aria-modal="true"><button className="modal-backdrop" aria-label="Fechar ficha" onClick={()=>setDetailRecord(null)}/><div className="modal entity-detail-modal"><div className="entity-detail-head"><div className="entity-avatar">{detailRecord.name.split(" ").map(x=>x[0]).slice(0,2).join("").toUpperCase()}</div><div><span>FICHA COMPLETA • {name.toUpperCase()}</span><h2>{detailRecord.name}</h2><p>{detailRecord.id} • {detailRecord.status || "Ativo"}</p></div><div className="entity-detail-actions"><button className="outline-btn" onClick={()=>openCatalogEditor(detailRecord)}><Edit3 size={14}/> Editar</button><button onClick={()=>setDetailRecord(null)}><X size={18}/></button></div></div><nav className="entity-detail-tabs">{tabs.map(tab=><button key={tab} className={detailTab===tab?"active":""} onClick={()=>setDetailTab(tab)}>{tab}</button>)}</nav><div className="entity-detail-body">{content}</div><div className="modal-actions"><button className="outline-btn" onClick={()=>window.print()}><FileText size={14}/> Imprimir ficha</button><button className="primary-btn" onClick={()=>setDetailRecord(null)}>Fechar</button></div></div></div>;
    })()}
    {editingCatalogRecord && <div className="modal-layer catalog-edit-layer" role="dialog" aria-modal="true" aria-label={`Editar ${editingCatalogRecord.name}`}><button className="modal-backdrop" aria-label="Fechar edição" onClick={closeCatalogEditor}/><div className="modal catalog-edit-modal"><div className="modal-head"><div><span>EDIÇÃO RÁPIDA • {name.toUpperCase()}</span><h2>{editingCatalogRecord.name}</h2><p>{name === "Funcionários" ? "Altere o acesso, perfil e dados do funcionário." : "Altere nome, preço e custo do cadastro."}</p></div><button onClick={closeCatalogEditor} aria-label="Fechar"><X size={18}/></button></div><div className="catalog-edit-form">{(name === "Produtos" || name === "Serviços") && <><CatalogBidSimulator key={`bid-${editingCatalogRecord.id}`} baseCost={editingCatalogRecord.cost ?? 0}/><CatalogAdvancedSimulators key={`sim-${editingCatalogRecord.id}`} baseCost={editingCatalogRecord.cost ?? 0}/><CatalogCostComposer key={editingCatalogRecord.id} initialLines={editingCatalogRecord.costLines} initialTax={editingCatalogRecord.costTaxPercent} initialMargin={editingCatalogRecord.costMarginPercent} initialFee={editingCatalogRecord.costCardFeePercent} initialExpense={editingCatalogRecord.costExpensePercent} baseCost={editingCatalogRecord.cost??0} currentPrice={editingCatalogRecord.value??0} kind={name==="Produtos"?"Produto":"Serviço"} costRates={allModules?.[COST_RATE_MODULE]||[]} technicalSheet={editingCatalogRecord.technicalSheet||[]} products={(allModules?.Produtos||[]).map(product=>({...product,kind:"Produto"}))} currentId={editingCatalogRecord.id} estimatedMinutes={editingCatalogRecord.estimatedMinutes} onCompositionChange={(lines,tax,margin,fee,expense)=>setEditingCatalogRecord(record=>record?{...record,costLines:lines,costTaxPercent:tax,costMarginPercent:margin,costCardFeePercent:fee,costExpensePercent:expense}:record)} onApply={(cost,price)=>setEditingCatalogRecord(record=>record?{...record,cost,value:price}:record)}/></>}<label className="wide">Nome / identificação<input autoFocus value={editingCatalogRecord.name} onChange={event => setEditingCatalogRecord(record => record ? { ...record, name: event.target.value } : record)}/></label>{name === "Funcionários" ? <><label>Nome de usuário<input value={editingCatalogRecord.employeeUsername ?? ""} onChange={event => setEditingCatalogRecord(record => record ? { ...record, employeeUsername: event.target.value.toLocaleLowerCase("pt-BR").replace(/\s+/g, "."), client: event.target.value.toLocaleLowerCase("pt-BR").replace(/\s+/g, ".") } : record)} placeholder="nome.sobrenome"/></label><label>Nova senha<input type="password" autoComplete="new-password" value={employeePasswordReset} onChange={event => setEmployeePasswordReset(event.target.value)} placeholder="Deixe vazio para manter a atual"/><small>Use 10 ou mais caracteres, com maiúscula, minúscula e número.</small></label><label>Cargo / Função<input value={editingCatalogRecord.employeeJobTitle??employeeJobTitle(editingCatalogRecord)} maxLength={70} onChange={event=>setEditingCatalogRecord(record=>record?{...record,employeeJobTitle:event.target.value}:record)}/></label><label>Perfil<select value={editingCatalogRecord.employeeRole ?? "Atendimento"} onChange={event => setEditingCatalogRecord(record => record ? { ...record, employeeJobTitle:employeeJobTitle(record), employeeRole: event.target.value } : record)}><option>Administrador</option><option>Financeiro</option><option>Técnico de Campo</option><option>Atendimento</option></select></label></> : <><label>Preço de venda<input type="number" min="0" step="0.01" value={editingCatalogRecord.value ?? ""} onChange={event => setEditingCatalogRecord(record => record ? { ...record, value: Number(event.target.value) || 0 } : record)}/></label><label>Preço de custo<input type="number" min="0" step="0.01" value={editingCatalogRecord.cost ?? ""} onChange={event => setEditingCatalogRecord(record => record ? { ...record, cost: Number(event.target.value) || 0 } : record)}/></label>{name === "Produtos" && <><label>Preço de atacado por quantidade<input type="number" min="0" step="0.01" value={editingCatalogRecord.wholesalePrice ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,wholesalePrice:event.target.value===""?undefined:Number(event.target.value)}:record)}/></label><label>Quantidade mínima para atacado<input type="number" min="0.001" step="0.001" value={editingCatalogRecord.wholesaleMinimumQuantity ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,wholesaleMinimumQuantity:Number(event.target.value)||0}:record)}/></label></>}{(name === "Produtos" || name === "Serviços") && <><label>Código interno / SKU<input value={editingCatalogRecord.sku ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,sku:event.target.value}:record)}/></label><label>Código de barras<input value={editingCatalogRecord.barcode ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,barcode:event.target.value}:record)}/></label><label>Marca<input value={editingCatalogRecord.brand ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,brand:event.target.value}:record)}/></label><label>Modelo<input value={editingCatalogRecord.model ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,model:event.target.value}:record)}/></label><label>Fornecedor principal<input value={editingCatalogRecord.supplier ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,supplier:event.target.value}:record)}/></label>{name === "Produtos" ? <><label>Estoque atual<input type="number" min="0" step="0.001" value={editingCatalogRecord.stockCurrent ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,stockCurrent:Number(event.target.value)||0}:record)}/></label><label>Estoque mínimo<input type="number" min="0" step="0.001" value={editingCatalogRecord.stockMin ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,stockMin:Number(event.target.value)||0}:record)}/></label><label>Estoque máximo<input type="number" min="0" step="0.001" value={editingCatalogRecord.stockMax ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,stockMax:Number(event.target.value)||0}:record)}/></label><label>Localização<input value={editingCatalogRecord.stockLocation ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,stockLocation:event.target.value}:record)}/></label></> : <label>Tempo estimado (min)<input type="number" min="0" value={editingCatalogRecord.estimatedMinutes ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,estimatedMinutes:Number(event.target.value)||0}:record)}/></label>}{name === "Produtos" ? <><label>NCM<input value={editingCatalogRecord.ncm ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,ncm:event.target.value.replace(/\D/g,"").slice(0,8)}:record)}/></label><label>CEST<input value={editingCatalogRecord.cest ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,cest:event.target.value.replace(/\D/g,"").slice(0,7)}:record)}/></label><label>CFOP padrão<input value={editingCatalogRecord.cfop ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,cfop:event.target.value.replace(/\D/g,"").slice(0,4)}:record)}/></label><label>CST / CSOSN<input value={editingCatalogRecord.csosn || editingCatalogRecord.cst || ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,csosn:event.target.value}:record)}/></label></> : name === "Serviços" ? <><label>Código do serviço<input value={editingCatalogRecord.serviceCode ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,serviceCode:event.target.value}:record)}/></label><label>ISS padrão (%)<input type="number" min="0" step="0.01" value={editingCatalogRecord.issRate ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,issRate:Number(event.target.value)||0}:record)}/></label></> : null}<label>Garantia (meses)<input type="number" min="0" value={editingCatalogRecord.warrantyMonths ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,warrantyMonths:Number(event.target.value)||0}:record)}/></label><label>Unidade de medida<select value={editingCatalogRecord.unitOfMeasure ?? (name === "Serviços" ? "serviço" : "un")} onChange={event=>setEditingCatalogRecord(record=>record?{...record,unitOfMeasure:event.target.value}:record)}><option>un</option><option>serviço</option><option>m</option><option>m²</option><option>kg</option><option>l</option><option>h</option><option>kit</option></select></label><CatalogTechnicalSheetEditor value={editingCatalogRecord.technicalSheet||[]} options={(allModules?.Produtos||[]).map(item=>({...item,kind:"Produto"}))} onChange={technicalSheet=>setEditingCatalogRecord(record=>record?{...record,technicalSheet}:record)}/></>}</>}{(name==="Produtos"||name==="Serviços")&&<div className="wide catalog-image-editor">
  <div className="catalog-image-preview has-image"><ProductCatalogImage record={{...editingCatalogRecord,kind:name==="Serviços"?"Serviço":"Produto"}} preview/></div>
  <div><b>Foto do {name==="Produtos"?"produto":"serviço"}</b><small>{name==="Produtos"?"Quando houver uma foto de referência para a categoria, ela aparece até você cadastrar uma foto própria.":"A imagem é otimizada automaticamente."}</small>
  <div className="catalog-image-actions"><label className="outline-btn"><ImagePlus size={14}/>{catalogImageBusy?"Processando...":editingCatalogRecord.catalogImage?"Trocar foto":"Adicionar foto"}<input type="file" accept="image/*" disabled={catalogImageBusy} onChange={event=>void uploadEditingCatalogImage(event.target.files?.[0])}/></label>{editingCatalogRecord.catalogImage&&<button type="button" className="outline-btn danger" onClick={()=>setEditingCatalogRecord(record=>record?{...record,catalogImage:undefined,catalogImageName:undefined,catalogImageUpdatedAt:new Date().toISOString()}:record)}><Trash2 size={14}/> Remover</button>}</div>{catalogImageError&&<em>{catalogImageError}</em>}</div>
</div>}
{name==="Produtos"&&<label>Grupo do produto<input value={editingCatalogRecord.productGroup ?? ""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,productGroup:event.target.value}:record)} placeholder="Ex.: Tubulação e conexões"/></label>}{(name==="Produtos"||name==="Serviços")&&<ProductPriceTableFields prices={editingCatalogRecord.tablePrices} valueChanged={tablePrices=>setEditingCatalogRecord(record=>record?{...record,tablePrices}:record)}/>}
{name==="Produtos"&&<label className="wide">Descrição do produto<textarea value={editingCatalogRecord.description??""} onChange={event=>setEditingCatalogRecord(record=>record?{...record,description:event.target.value}:record)} placeholder="Ex.: tubo de cobre para refrigeração"/></label>}<label>Categoria<input value={editingCatalogRecord.category ?? ""} onChange={event => setEditingCatalogRecord(record => record ? { ...record, category: event.target.value } : record)}/></label><label>Situação{(()=>{const current=editingCatalogRecord.status ?? (moduleStatuses[name]?.[0] ?? "Ativo");const options=Array.from(new Set([current,...(moduleStatuses[name] ?? ["Ativo","Inativo","Pendente"])]));
          // Compras mudam de situação pelo fluxo (aprovação, envio, recebimento); editar o cadastro não pode pular etapas.
          return name==="Compras"?<><select value={current} disabled aria-describedby="purchase-status-hint"><option>{current}</option></select><small id="purchase-status-hint">A situação da compra muda pelo fluxo: aprovação, envio e recebimento.</small></>:<select value={current} onChange={event => setEditingCatalogRecord(record => record ? { ...record, status: event.target.value } : record)}>{options.map(option=><option key={option}>{option}</option>)}</select>;})()}</label><label className="wide">Descrição / observações<textarea value={editingCatalogRecord.description ?? ""} onChange={event => setEditingCatalogRecord(record => record ? { ...record, description: event.target.value } : record)}/></label>{name !== "Funcionários" && <div className="wide catalog-margin-preview"><span><CircleDollarSign size={18}/><div><small>MARGEM BRUTA ESTIMADA</small><b>R$ {Math.max(0, (editingCatalogRecord.value ?? 0) - (editingCatalogRecord.cost ?? 0)).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</b></div></span><strong>{editingCatalogRecord.value ? `${Math.max(0, (((editingCatalogRecord.value ?? 0) - (editingCatalogRecord.cost ?? 0)) / editingCatalogRecord.value) * 100).toFixed(1)}%` : "0%"}</strong></div>}</div><div className="modal-actions">{catalogDirty&&<span className="unsaved-indicator"><AlertTriangle size={13}/> Alterações não salvas</span>}<button className="outline-btn" onClick={closeCatalogEditor}>Cancelar</button><button className="primary-btn" disabled={!editingCatalogRecord.name.trim() || (name === "Funcionários" && (!editingCatalogRecord.employeeUsername?.trim() || Boolean(employeePasswordIssue(employeePasswordReset,employeePasswordReset))))} onClick={async () => { const updated = name === "Funcionários" && employeePasswordReset ? { ...editingCatalogRecord, employeePasswordHash: await passwordHash(employeePasswordReset) } : editingCatalogRecord; void onUpdate(name,updated).then(saved=>{if(saved){setEditingCatalogRecord(null);setEditingCatalogInitial(null);setEmployeePasswordReset("");}}); }}><CheckCircle2 size={15}/> Salvar alterações</button></div></div></div>}
    {historyCatalogRecord && (()=>{const key=historyCatalogRecord.id;const norm=historyCatalogRecord.name.trim().toLowerCase();const matches=(item:PurchaseItem)=>item.productId===key||item.description.trim().toLowerCase()===norm;const sales=(allModules?.Vendas??[]).filter(record=>record.purchaseItems?.some(matches));const budgets=(allModules?.Orçamentos??[]).filter(record=>record.purchaseItems?.some(matches));const purchases=(allModules?.Compras??[]).filter(record=>record.purchaseItems?.some(matches)).sort((a,b)=>String(b.date||b.createdAt).localeCompare(String(a.date||a.createdAt)));const orders=(serviceOrders??[]).filter(order=>order.catalogItems?.some(item=>item.id===key||item.name.trim().toLowerCase()===norm));const clients=Array.from(new Set([...sales.map(item=>item.client),...budgets.map(item=>item.client),...orders.map(item=>item.client)].filter(Boolean)));const lastPurchase=purchases[0];const lastItem=lastPurchase?.purchaseItems?.find(matches);return <div className="modal-layer catalog-history-layer" role="dialog" aria-modal="true"><button className="modal-backdrop" aria-label="Fechar histórico" onClick={()=>setHistoryCatalogRecord(null)}/><div className="modal catalog-history-modal"><div className="modal-head"><div><span>HISTÓRICO • {name.toUpperCase()}</span><h2>{historyCatalogRecord.name}</h2><p>Consumo por cliente, compras e utilização operacional deste cadastro.</p></div><button onClick={()=>setHistoryCatalogRecord(null)}><X size={18}/></button></div><div className="catalog-history-summary"><article><small>CLIENTES QUE CONSUMIRAM</small><b>{clients.length}</b></article><article><small>VENDAS</small><b>{sales.length}</b></article><article><small>ORÇAMENTOS</small><b>{budgets.length}</b></article><article><small>OS / UTILIZAÇÕES</small><b>{orders.length}</b></article>{name==="Produtos"&&<article><small>ÚLTIMA COMPRA</small><b>{lastPurchase?.date?new Date(`${lastPurchase.date}T12:00:00`).toLocaleDateString("pt-BR"):lastPurchase?.createdAt||"—"}</b><em>{lastItem?`R$ ${lastItem.unitValue.toLocaleString("pt-BR",{minimumFractionDigits:2})} • ${lastPurchase?.client||"Fornecedor"}`:"Sem compra registrada"}</em></article>}</div><div className="catalog-history-tabs"><section><h3>Clientes que consumiram</h3>{clients.length?<div className="history-chip-list">{clients.map(client=><span key={client}><UserRound size={13}/>{client}</span>)}</div>:<p>Nenhum consumo vinculado a cliente até o momento.</p>}</section><section><h3>Movimentações</h3><div className="catalog-movement-list">{[...sales.map(item=>({type:"Venda",id:item.id,client:item.client,date:item.date||item.createdAt,value:item.value})),...purchases.map(item=>({type:"Compra",id:item.id,client:item.client,date:item.date||item.createdAt,value:item.value})),...orders.map(item=>({type:"OS",id:item.id,client:item.client,date:item.date,value:0}))].sort((a,b)=>String(b.date).localeCompare(String(a.date))).map((item,index)=><article key={`${item.type}-${item.id}-${index}`}><span><b>{item.type} • {item.id}</b><small>{item.client||"—"}</small></span><time>{item.date||"—"}</time>{item.value? <strong>R$ {item.value.toLocaleString("pt-BR",{minimumFractionDigits:2})}</strong>:null}</article>)}</div></section></div><div className="modal-actions"><button className="primary-btn" onClick={()=>setHistoryCatalogRecord(null)}>Fechar histórico</button></div></div></div>})()}
  </section>;
}

type ModalSave = {
  transactionType?: "Pagar" | "Receber";
  creationRequestId?: string;
  inlineCustomer?:InlineOrderCustomerDraft;
  structureId?: string; unitId?: string; sectorId?: string; roomId?: string;
  title: string;
  customerId?: string;
  name: string;
  client: string;
  doc: string;
  contact: string;
  phone: string;
  personType?: "PF" | "PJ";
  organizationType?: Customer["organizationType"];
  legalName?: string;
  tradeName?: string;
  email?: string;
  zipCode?: string;
  street?: string;
  addressNumber?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  stateRegistration?: string;
  municipalRegistration?: string;
  cnaeMain?: string;
  taxStatus?: string;
  creditLimit?: number;
  balancePosted?: number;
  financialStatus?: Customer["financialStatus"];
  address: string;
  unit: string;
  tech: string;
  date: string;
  time: string;
  description: string;
  communicationDraft?: ServiceOrder["communicationDraft"];
  status: string;
  value: number;
  category: string;
  productGroup?: string;
  kind: "Serviço" | "Produto";
  catalogItems: { id: string; name: string; kind: "Serviço" | "Produto"; quantity?: number }[];
  purchaseItems: PurchaseItem[];
  paymentType: "À vista" | "A prazo";
  paymentMethod: string;
  installments: number;
  firstDueDate: string;
  paymentInstallments: PurchaseInstallment[];
  xmlImported: boolean;
  invoiceNumber?: string;
  invoiceSeries?: string;
  supplierDoc: string;
  supplierId: string;
  registerSupplier: boolean;
  engineer: string;
  workAddress: string;
  blockLot: string;
  endDate: string;
  progress: number;
  commission: number;
  cost: number;
  costLines?: CostLine[];
  costTaxPercent?: number;
  costMarginPercent?: number;
  costCardFeePercent?: number;
  costExpensePercent?: number;
  sku: string;
  barcode: string;
  brand: string;
  model: string;
  supplier: string;
  stockCurrent: number;
  stockMin: number;
  stockMax: number;
  stockLocation: string;
  warrantyMonths: number;
  estimatedMinutes: number;
  unitOfMeasure: string;
  ncm?: string;
  cest?: string;
  cfop?: string;
  cst?: string;
  csosn?: string;
  taxOrigin?: string;
  serviceCode?: string;
  issRate?: number;
  tablePrices?: ProductTablePrices;
  wholesalePrice?: number;
  wholesaleMinimumQuantity?: number;
  technicalSheet?: TechnicalSheetLine[];
  employeeJobTitle?: string;
  employeeRole: string;
  employeePermissions: Record<string, ("Visualizar" | "Criar" | "Editar" | "Excluir")[]>;
  employeeSignature?:string;
  employeeSignatureUpdatedAt?:string;
  employeeSignatureUpdatedBy?:string;
  employeeUsername?: string;
  employeePassword?: string;
  equipmentType?: string;
  capacityBtus?: number;
  serialNumber?: string;
  voltage?: string;
  refrigerant?: string;
  installationLocation?: string;
  installationDate?: string;
  nextMaintenanceDate?: string;
  equipmentUnit?: string;
  parentId?: string;
  parentUnit?: string;
  hierarchyLevel?: "Cliente" | "Secretaria" | "Unidade" | "Filial" | "Setor" | "Sala" | "Ambiente";
  environmentType?: string;
  roomNumber?: string;
  floor?: string;
  block?: string;
  localResponsible?: string;
  extension?: string;
  criticality?: string;
  priorityAttendance?: boolean;
  sector?: string;
  room?: string;
  frequency?: string;
  current?: string;
  power?: string;
  refrigerantCharge?: string;
  manufactureDate?: string;
  manufacturerCode?: string;
  equipmentLabelImage?: string;
  equipmentLabelImageName?: string;
  equipmentLabelHistory?: string[];
  catalogImage?: string;
  catalogImageName?: string;
  catalogImageUpdatedAt?: string;
  priority?: ServiceOrder["priority"];
  serviceType?: string;
  checklist?: string;
  tag?: string;
  externalCode?: string;
  checkInRequirement?: string;
  estimatedDurationMinutes?: number;
  pmocRepeatEnabled?: boolean;
  npsEnabled?: boolean;
  whatsappUpdatesEnabled?: boolean;
  whatsappAppointmentReminderEnabled?: boolean;
  whatsappStatusUpdatesEnabled?: boolean;
  appointmentReminderHours?: number;
  equipmentIds?: string[];
  discount?: number;
  servicesTotal?: number;
  productsTotal?: number;
  copyVisitAddressToCustomer?: boolean;
};

type AuthenticatedUser = { username: string; displayName: string; role?: string; permissions?: string[]; companyId?: string; companySlug?: string; trialExpiresAt?: string; entitledModules?: string[] };

const navigationModuleNames = () => navGroups.flatMap(group => group.items.map(item => item.name));
function isPrimaryPolartechClient(user?: AuthenticatedUser | null) {
  const host = typeof window !== "undefined" ? window.location.hostname.trim().toLowerCase() : "";
  return user?.companyId === "polartech-principal" || String(user?.companySlug || "").trim().toLowerCase() === "polartech" || host === "polartech.proar.online";
}

async function passwordHash(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function LoginScreen({ onLogin }: { onLogin: (user: AuthenticatedUser) => void }) {  const tenant = typeof window !== "undefined" ? (() => { const host=window.location.hostname.toLowerCase(); const root=(process.env.NEXT_PUBLIC_PROAR_ROOT_DOMAIN || "proar.online").toLowerCase(); if(host.endsWith(`.${root}`)){ const sub=host.slice(0,-(`.${root}`.length)); if(sub && !["www","manager","teste","api","admin","docs","status"].includes(sub)) return sub; } return new URLSearchParams(window.location.search).get("tenant") || ""; })() : "";
  const [tenantCompany, setTenantCompany] = useState<{trade_name?: string; legal_name?: string; logo_path?: string; status?: string; brand_config?: {logo?: string; systemName?: string; tagline?: string; primaryColor?: string}; daysRemaining?: number; expired?: boolean} | null>(null);
  const [blockedMessage, setBlockedMessage] = useState("");
  useEffect(() => { if (!tenant) return; fetch(`/api/trial/company?slug=${encodeURIComponent(tenant)}`, {cache:"no-store"}).then(async r => r.ok ? (await r.json()).company : null).then(company => { setTenantCompany(company); setBlockedMessage(company && company.status !== "active" ? "Sistema bloqueado. Entre em contato com a equipe da ProAR." : ""); if (company?.trade_name) document.title = `${company.trade_name} | ProAR Gestão de Serviços`; }).catch(()=>{}); }, [tenant]);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, tenant, remember }),
      });
      const raw = await response.text();
      let result: Record<string, unknown> = {};
      if (raw) {
        try { result = JSON.parse(raw) as Record<string, unknown>; }
        catch {
          throw new Error(response.ok
            ? "A autenticação retornou uma resposta inválida."
            : `O servidor de autenticação respondeu com erro HTTP ${response.status}.`);
        }
      }
      if (!response.ok) {
        if (result.code === "SYSTEM_BLOCKED" || result.blocked === true) setBlockedMessage("Sistema bloqueado. Entre em contato com a equipe da ProAR.");
        throw new Error(typeof result.error === "string" ? result.error : `Não foi possível entrar (HTTP ${response.status}).`);
      }
      if (result.authenticated !== true) throw new Error("A autenticação não foi confirmada pelo servidor.");
      if (result.mustChangePassword && tenant) { window.location.href = `/trocar-senha`; return; }
      onLogin({
        username:String(result.username || ""),
        displayName:String(result.displayName || result.username || ""),
        role:typeof result.role === "string" ? result.role : undefined,
        permissions:Array.isArray(result.permissions) ? result.permissions as string[] : undefined,
        companyId:typeof result.companyId === "string" ? result.companyId : undefined,
        companySlug:typeof result.companySlug === "string" ? result.companySlug : undefined,
        trialExpiresAt:typeof result.trialExpiresAt === "string" ? result.trialExpiresAt : undefined,
        entitledModules:Array.isArray(result.entitledModules) ? result.entitledModules as string[] : undefined,
      });
    } catch (loginError) {
      setError(friendlyErrorMessage(loginError, { fallback:"Não foi possível entrar. Verifique os dados e tente novamente." }));
    } finally {
      setLoading(false);
    }
  };
  if (blockedMessage) return <main className="login-page login-blocked-page">
    <section className="login-panel login-blocked-panel">
      <div className="login-blocked-icon"><LockKeyhole size={34}/></div>
      <span className="login-blocked-kicker">PROAR MANAGER</span>
      <h2>Sistema bloqueado</h2>
      <p>{blockedMessage}</p>
      <div className="login-blocked-company">{tenantCompany?.trade_name || tenantCompany?.legal_name || tenant || "Empresa"}</div>
      <small>Entre em contato com a equipe da ProAR para regularizar o acesso ao sistema.</small>
    </section>
    <span className="login-copyright">ProAR © {new Date().getFullYear()}</span>
  </main>;
  return <main className="login-page">
    <section className="login-panel">
      <form onSubmit={submit}>
        <header className="login-form-heading"><h2>Acessar o ProAR</h2><p>Entre com suas credenciais</p></header>
        <i className="login-heading-line"/>
        <label>E-mail ou Usuário<div className="login-input"><UserRound size={19}/><input autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} placeholder="Digite seu e-mail ou usuário" required aria-required="true"/></div></label>
        <label>Senha<div className="password-field login-input"><LockKeyhole size={19}/><input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Digite sua senha" required aria-required="true"/><button type="button" aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}</button></div></label>
        <div className="login-options"><label><input type="checkbox" checked={remember} onChange={event=>setRemember(event.target.checked)}/> <span>Lembrar de mim neste dispositivo</span></label><a href="/recuperar-senha">Esqueci minha senha</a></div>
        {error && <div className="login-error" role="alert"><AlertTriangle size={15}/>{error}</div>}
        <button className="login-submit" disabled={loading || !username || !password}>{loading ? "Verificando..." : <><LogIn size={20}/> Entrar no sistema</>}</button>
        {tenantCompany?.daysRemaining != null && <div className="login-trial"><Clock3 size={16}/>{tenantCompany.expired ? "Período de teste encerrado" : `${tenantCompany.daysRemaining} dia(s) restantes no período de teste`}</div>}
        <footer className="login-form-security"><ShieldCheck size={18}/> Seus dados estão protegidos com segurança</footer>
      </form>
    </section>
    <span className="login-copyright">ProAR © {new Date().getFullYear()}</span>
  </main>;
}

function Modal({ title, orderDraftScope="", offlineOrderDraft=false, initialOrderSeed, initialEquipmentSeed, customers, structures, costRates=[], catalogRecords, supplierRecords, employeeRecords, equipmentRecords, serviceOrders, close, onSave, onCreateCustomer, canCreateCustomer, canEditCustomerAddress, onUpdateCustomerAddress, onCreateStructure }: { title: string; orderDraftScope?:string; offlineOrderDraft?:boolean; initialOrderSeed?:OrderScheduleSeed; initialEquipmentSeed?:EquipmentSeed; customers: Customer[]; structures: ModuleRecord[]; costRates?:ModuleRecord[]; catalogRecords: ModuleRecord[]; supplierRecords: ModuleRecord[]; employeeRecords: ModuleRecord[]; equipmentRecords: ModuleRecord[]; serviceOrders:ServiceOrder[]; close: () => void; onSave: (data: ModalSave) => void | Promise<void>; canCreateCustomer:boolean; canEditCustomerAddress:boolean; onUpdateCustomerAddress:(id:string,patch:CustomerAddress & Partial<Pick<Customer,"name"|"legalName"|"tradeName"|"doc"|"contact"|"phone"|"email">>)=>Promise<boolean>; onCreateCustomer:(draft:CustomerDraft & {address:string;organizationType:Customer["organizationType"]})=>Promise<Customer|null>; onCreateStructure: (draft: StructureDraft & { client: string }) => Promise<ModuleRecord|null> | Promise<ModuleRecord | null> }) {
  const isLinkedStructure = title.startsWith("Nova unidade, filial ou setor") || title.startsWith("Novo setor") || title.startsWith("Nova sala") || title.startsWith("Nova sala ou ambiente");
  const isNewOrder = title === "Nova ordem de serviço";
  // Revalidate the confirmed location against this customer before seeding the OS.
  const seedCustomer=isNewOrder&&initialOrderSeed?.customerId?customers.find(customer=>customer.id===initialOrderSeed.customerId&&customer.status!=="Inativo"):undefined;
  const seedNodes=seedCustomer&&initialOrderSeed?.structureId?customerHierarchy(seedCustomer,structures,customers):[];
  const seedNode=seedNodes.find(node=>node.id===initialOrderSeed?.structureId&&!node.issue&&node.record.customerId===seedCustomer?.id&&(node.kind==="unit"||node.kind==="sector"));
  const seedLocation=seedCustomer&&seedNode?hierarchySelection(seedCustomer,seedNodes,seedNode.id):null;
  const requestedSite=isNewOrder?initialOrderSeed?.requestedLocationName||"":"";
  const isNewCustomer = title === "Novo cliente";
  const isCatalogRegistration = title.includes("Serviços") || title.includes("Produtos");
  const isEquipmentRegistration = title.includes("Equipamentos");
  const [formDirty,setFormDirty]=useState(false);
  const [formSaving,setFormSaving]=useState(false);
  const [selectedClient, setSelectedClient] = useState(isNewOrder?initialOrderSeed?.customerName||"":"");
  const [selectedClientId, setSelectedClientId] = useState(isNewOrder?initialOrderSeed?.customerId||"":"");
  const [quickCustomerOpen,setQuickCustomerOpen]=useState(Boolean(isNewOrder&&initialOrderSeed?.newCustomer));
  const [quickCustomerBusy,setQuickCustomerBusy]=useState(false);
  const [quickCustomerError,setQuickCustomerError]=useState("");
  const quickCustomerLock=useRef(false);
  const [quickCustomerDraft,setQuickCustomerDraft]=useState<CustomerDraft & {address:string;organizationType:Customer["organizationType"]}>({name:initialOrderSeed?.newCustomer?.name||"",legalName:initialOrderSeed?.newCustomer?.legalName||initialOrderSeed?.newCustomer?.name||"",tradeName:initialOrderSeed?.newCustomer?.tradeName||initialOrderSeed?.newCustomer?.name||"",doc:"",phone:initialOrderSeed?.newCustomer?.phone||"",email:"",city:initialOrderSeed?.newCustomer?.city||"",state:initialOrderSeed?.newCustomer?.state||"SP",address:initialOrderSeed?.newCustomer?.address||"",street:initialOrderSeed?.newCustomer?.street||"",addressNumber:initialOrderSeed?.newCustomer?.addressNumber||"",neighborhood:initialOrderSeed?.newCustomer?.neighborhood||"",complement:initialOrderSeed?.newCustomer?.complement||"",zipCode:initialOrderSeed?.newCustomer?.zipCode||"",organizationType:(initialOrderSeed?.newCustomer?.organizationType as Customer["organizationType"])||(initialOrderSeed?.quickSchedule?"Pessoa Física":"Empresa")});

  const [unit, setUnit] = useState(seedLocation?.unit||"");
  const [sector, setSector] = useState(seedLocation?.sector||"");
  const [tech, setTech] = useState(isNewOrder&&employeeRecords.some(item=>item.name===initialOrderSeed?.tech&&!/inativ/i.test(item.status||""))?initialOrderSeed?.tech||"":"");
  const [time, setTime] = useState(isNewOrder?initialOrderSeed?.time||"":"");
  const [recordName, setRecordName] = useState(initialEquipmentSeed?.name || "");
  const [recordClient, setRecordClient] = useState(initialEquipmentSeed?.client || "");
  const [financeTransactionType,setFinanceTransactionType]=useState<""|"Pagar"|"Receber">("");
  const [hierarchyLocation,setHierarchyLocation]=useState<HierarchySelection | null>(initialEquipmentSeed?.location||seedLocation||null);
  const [orderAddressOverride,setOrderAddressOverride]=useState<string|null>(initialOrderSeed?.address?.trim()||(requestedSite?String(seedNode?.record.address||"").trim():initialOrderSeed?.addressUnconfirmed?"":null));
  const [copyVisitAddressToCustomer,setCopyVisitAddressToCustomer]=useState(false);
  const [customerAddressEditor,setCustomerAddressEditor]=useState<{id:string;fields:CustomerAddress & Partial<Pick<Customer,"name"|"legalName"|"tradeName"|"doc"|"contact"|"phone"|"email">>;useForVisit:boolean}|null>(null);
  const [customerProfileTab,setCustomerProfileTab]=useState<"Endereço"|"Cadastro"|"Contato"|"Estrutura"|"Financeiro">("Endereço");
  const [customerAddressBusy,setCustomerAddressBusy]=useState(false);
  const [customerAddressNotice,setCustomerAddressNotice]=useState("");
  const customerAddressLock=useRef(false);
  const [doc, setDoc] = useState("");
  const [contact, setContact] = useState("");
  const [phone, setPhone] = useState("");
  const [personType, setPersonType] = useState<"PF" | "PJ">("PF");
  const [organizationType, setOrganizationType] = useState<Customer["organizationType"]>("Pessoa Física");
  useEffect(() => setOrganizationType(current => personType === "PJ" && current === "Pessoa Física" ? "Empresa" : personType === "PF" && current === "Empresa" ? "Pessoa Física" : current), [personType]);
  const [legalName, setLegalName] = useState("");
  const [tradeName, setTradeName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [street, setStreet] = useState("");
  const [addressNumber, setAddressNumber] = useState("");
  const [complement, setComplement] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [customerCity, setCustomerCity] = useState("");
  const [customerState, setCustomerState] = useState("");
  const [stateRegistration, setStateRegistration] = useState("");
  const [municipalRegistration, setMunicipalRegistration] = useState("");
  const [cnaeMain, setCnaeMain] = useState("");
  const [taxStatus, setTaxStatus] = useState("");
  const [documentLookup, setDocumentLookup] = useState<{loading:boolean;message:string;kind:""|"ok"|"error"}>({loading:false,message:"",kind:""});
  const [creditLimit, setCreditLimit] = useState(0);
  const [balancePosted, setBalancePosted] = useState(0);
  const [financialStatus, setFinancialStatus] = useState<Customer["financialStatus"]>("Liberado");
  const [address, setAddress] = useState("");
  const [addressValidated, setAddressValidated] = useState(false);
  const [showAddressMap, setShowAddressMap] = useState(false);
  const [date, setDate] = useState(isNewOrder?initialOrderSeed?.date||"":"");
  const [description, setDescription] = useState(isNewOrder?initialOrderSeed?.description||"":"");
  const [orderObservations, setOrderObservations] = useState("");
  const requestedModule = title.includes("•") ? title.split("•").pop()!.trim() : title.replace(/^Novo(a)?\s+/i, "");
  const [recordStatus, setRecordStatus] = useState(moduleStatuses[requestedModule]?.[0] ?? "Ativo");
  const [recordValue, setRecordValue] = useState("");
  const [recordCost, setRecordCost] = useState("");
  const [catalogCostComposition,setCatalogCostComposition]=useState<{costLines:CostLine[];costTaxPercent:number;costMarginPercent:number;costCardFeePercent:number;costExpensePercent:number}|undefined>(undefined);
  const [catalogSku, setCatalogSku] = useState("");
  const [catalogBarcode, setCatalogBarcode] = useState("");
  const [catalogBrand, setCatalogBrand] = useState("");
  const [catalogProductGroup, setCatalogProductGroup] = useState("");
  const [catalogModel, setCatalogModel] = useState("");
  const [catalogSupplier, setCatalogSupplier] = useState("");
  const [catalogStockCurrent, setCatalogStockCurrent] = useState("");
  const [catalogStockMin, setCatalogStockMin] = useState("");
  const [catalogStockMax, setCatalogStockMax] = useState("");
  const [catalogStockLocation, setCatalogStockLocation] = useState("");
  const [catalogWarranty, setCatalogWarranty] = useState("");
  const [catalogEstimatedMinutes, setCatalogEstimatedMinutes] = useState("");
  const [catalogUnit, setCatalogUnit] = useState(title.includes("Serviços") ? "serviço" : "un");
  const [catalogNcm, setCatalogNcm] = useState("");
  const [catalogCest, setCatalogCest] = useState("");
  const [catalogCfop, setCatalogCfop] = useState("");
  const [catalogCst, setCatalogCst] = useState("");
  const [catalogCsosn, setCatalogCsosn] = useState("");
  const [catalogTaxOrigin, setCatalogTaxOrigin] = useState("0 - Nacional");
  const [catalogServiceCode, setCatalogServiceCode] = useState("");
  const [catalogIssRate, setCatalogIssRate] = useState("");
  const [catalogWholesalePrice,setCatalogWholesalePrice]=useState("");
  const [catalogTablePrices,setCatalogTablePrices]=useState<ProductTablePrices>({});
  const [catalogWholesaleMinimumQuantity,setCatalogWholesaleMinimumQuantity]=useState("");
  const [catalogTechnicalSheet,setCatalogTechnicalSheet]=useState<TechnicalSheetLine[]>([]);
  const [catalogImage,setCatalogImage]=useState<{dataUrl:string;name:string}|null>(null);
  const [catalogImageBusy,setCatalogImageBusy]=useState(false);
  const [catalogImageError,setCatalogImageError]=useState("");
  const uploadNewCatalogImage=async(file?:File)=>{
    if(!file)return;
    setCatalogImageBusy(true);setCatalogImageError("");
    try{setCatalogImage(await prepareCatalogImage(file));}
    catch(error){setCatalogImageError(error instanceof Error?error.message:"Não foi possível carregar a foto.");}
    finally{setCatalogImageBusy(false);}
  };
  const [equipmentType, setEquipmentType] = useState("");
  const [capacityBtus, setCapacityBtus] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [voltage, setVoltage] = useState("");
  const [refrigerant, setRefrigerant] = useState("");
  const [installationLocation, setInstallationLocation] = useState("");
  const [installationDate, setInstallationDate] = useState("");
  const [nextMaintenanceDate, setNextMaintenanceDate] = useState("");
  const [equipmentUnit, setEquipmentUnit] = useState(initialEquipmentSeed?.unit || "");
  const [frequency, setFrequency] = useState("");
  const [currentDraw, setCurrentDraw] = useState("");
  const [power, setPower] = useState("");
  const [refrigerantCharge, setRefrigerantCharge] = useState("");
  const [manufactureDate, setManufactureDate] = useState("");
  const [manufacturerCode, setManufacturerCode] = useState("");
  const [equipmentLabel, setEquipmentLabel] = useState<{ name: string; dataUrl: string } | null>(null);
  const [labelReading, setLabelReading] = useState(false);
  const [labelError, setLabelError] = useState("");
  const [labelReview, setLabelReview] = useState<Record<string, string> | null>(null);
  const labelFileRef = useRef<HTMLInputElement>(null);
  const cameraFileRef = useRef<HTMLInputElement>(null);
  const [recordCategory, setRecordCategory] = useState(title.toLocaleLowerCase("pt-BR").includes("sala") ? "Sala" : title.toLocaleLowerCase("pt-BR").includes("setor") ? "Setor" : "");
  const [parentStructureId, setParentStructureId] = useState("");
  const [room, setRoom] = useState(seedLocation?.room||"");
  const [environmentType, setEnvironmentType] = useState("Sala");
  const [roomNumber, setRoomNumber] = useState("");
  const [floor, setFloor] = useState("");
  const [block, setBlock] = useState("");
  const [localResponsible, setLocalResponsible] = useState("");
  const [extension, setExtension] = useState("");
  const [criticality, setCriticality] = useState("Normal");
  const [priorityAttendance, setPriorityAttendance] = useState(false);
  const [quickSectorOpen, setQuickSectorOpen] = useState(Boolean(seedCustomer&&requestedSite&&!seedLocation));
  const [quickSectorName, setQuickSectorName] = useState(seedLocation?"":requestedSite);
  const [quickUnitAddress,setQuickUnitAddress]=useState<CustomerAddress>({});
  const [quickStructureKind,setQuickStructureKind]=useState<"Setor"|"Unidade">(requestedSite?"Unidade":"Setor");
  const [quickSectorFeedback, setQuickSectorFeedback] = useState("");
  const [compactOrderForm,setCompactOrderForm]=useState(true);
  useEffect(()=>{try{setCompactOrderForm(localStorage.getItem("proar:os-create-compact") !== "0");}catch{}},[]);
  const [orderTab, setOrderTab] = useState<"Geral" | "Serviços e produtos" | "Equipamentos" | "Valores" | "Anexos" | "Configurações">("Geral");
  const [orderPriority, setOrderPriority] = useState<ServiceOrder["priority"]>(isNewOrder?initialOrderSeed?.priority||"Normal":"Normal");
  const [orderServiceType, setOrderServiceType] = useState(isNewOrder?initialOrderSeed?.serviceType||"Manutenção corretiva":"Manutenção corretiva");
  const [orderChecklist, setOrderChecklist] = useState("Diagnóstico corretivo");
  const [orderTag, setOrderTag] = useState("");
  const [orderExternalCode, setOrderExternalCode] = useState("");
  const [orderCheckInRequirement, setOrderCheckInRequirement] = useState("Obrigatório por GPS no local");
  const [orderEstimatedDuration, setOrderEstimatedDuration] = useState("02:00");
  const [orderPmocRepeat, setOrderPmocRepeat] = useState(false);
  const [orderNpsEnabled, setOrderNpsEnabled] = useState(!initialOrderSeed?.suppressCommunication);
  const [orderWhatsappEnabled, setOrderWhatsappEnabled] = useState(!initialOrderSeed?.suppressCommunication);
  const [orderWhatsappReminderEnabled, setOrderWhatsappReminderEnabled] = useState(!initialOrderSeed?.suppressCommunication);
  const [orderWhatsappStatusEnabled, setOrderWhatsappStatusEnabled] = useState(!initialOrderSeed?.suppressCommunication);
  const [orderReminderHours, setOrderReminderHours] = useState(24);
  const [selectedEquipmentIds, setSelectedEquipmentIds] = useState<string[]>([]);
  const [catalogQuantities, setCatalogQuantities] = useState<Record<string, number>>({});
  const [orderDiscount, setOrderDiscount] = useState(0);
  const [recordKind, setRecordKind] = useState<"Serviço" | "Produto">(title.includes("Produtos") ? "Produto" : "Serviço");
  const [selectedCatalogIds, setSelectedCatalogIds] = useState<string[]>([]);
  const [servicePickerOpen, setServicePickerOpen] = useState(false);
  const [serviceSearch, setServiceSearch] = useState("");
   const [productSearch,setProductSearch]=useState("");
   const [productPickerOpen,setProductPickerOpen]=useState(false);
  const [servicePickerIds, setServicePickerIds] = useState<string[]>([]);
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([{ id: `ITEM-${Date.now()}`, description: "", quantity: 1, unitValue: 0 }]);
  const [paymentType, setPaymentType] = useState<"À vista" | "A prazo">("À vista");
  const [paymentMethod, setPaymentMethod] = useState("PIX");
  const [installments, setInstallments] = useState(1);
  const [firstDueDate, setFirstDueDate] = useState("");
  const [paymentInstallments, setPaymentInstallments] = useState<PurchaseInstallment[]>([]);
  const [xmlImportStatus, setXmlImportStatus] = useState("");
  const [xmlInvoiceNumber, setXmlInvoiceNumber] = useState("");
  const [xmlInvoiceSeries, setXmlInvoiceSeries] = useState("");
  const [xmlImported, setXmlImported] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [supplierDoc, setSupplierDoc] = useState("");
  const [engineer, setEngineer] = useState("");
  const [workAddress, setWorkAddress] = useState("");
  const [blockLot, setBlockLot] = useState("");
  const [endDate, setEndDate] = useState("");
  const [progress, setProgress] = useState(0);
  const [commission, setCommission] = useState(0);
  const [employeeRole, setEmployeeRole] = useState("Atendimento");
  const [newEmployeeJobTitle,setNewEmployeeJobTitle]=useState("");
  const [employeeSignature,setEmployeeSignature]=useState(""),[employeeSignatureBusy,setEmployeeSignatureBusy]=useState(false);
  const [employeeUsername, setEmployeeUsername] = useState("");
  const [employeePassword, setEmployeePassword] = useState("");
  const permissionModules = [...navGroups.flatMap(group => group.items.map(item => item.name)), "Rotas"];
  const permissionActions = ["Visualizar", "Criar", "Editar", "Excluir"] as const;
  const [employeePermissions, setEmployeePermissions] = useState<Record<string, (typeof permissionActions)[number][]>>(()=>employeeAccessPreset("Atendimento"));
  const applyEmployeeRole = (role: string) => { setEmployeeRole(role); setEmployeePermissions(employeeAccessPreset(role)); setRecordCategory(role); };
  const togglePermission = (module: string, action: (typeof permissionActions)[number]) => setEmployeePermissions(current => ({ ...current, [module]: current[module]?.includes(action) ? current[module].filter(item => item !== action) : [...(current[module] ?? []), action] }));
  const purchaseTotal = purchaseItems.reduce((total, item) => total + item.quantity * item.unitValue, 0);
  const updatePurchaseItem = (id: string, changes: Partial<PurchaseItem>) => setPurchaseItems(items => items.map(item => item.id === id ? { ...item, ...changes } : item));
  const addPurchaseItem = () => setPurchaseItems(items => [...items, { id: `ITEM-${Date.now()}-${items.length}`, description: "", quantity: 1, unitValue: 0 }]);
  const removePurchaseItem = (id: string) => setPurchaseItems(items => items.length === 1 ? items : items.filter(item => item.id !== id));
  const readEquipmentLabel = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setLabelError("Selecione uma imagem da etiqueta do equipamento."); return; }
    if (file.size > 8 * 1024 * 1024) { setLabelError("A imagem deve ter no máximo 8 MB."); return; }
    const reader = new FileReader();
    reader.onload = () => { setEquipmentLabel({ name: file.name, dataUrl: String(reader.result) }); setLabelError(""); setLabelReview(null); };
    reader.readAsDataURL(file);
  };
  const analyseEquipmentLabel = async () => {
    if (!equipmentLabel) { setLabelError("Tire uma foto ou anexe a etiqueta antes de usar a IA."); return; }
    setLabelReading(true); setLabelError("");
    try {
      const response = await fetch("/api/equipment-label", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image: equipmentLabel.dataUrl }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível analisar a etiqueta.");
      setLabelReview(result.fields || {});
    } catch (error) { setLabelError(error instanceof Error ? error.message : "Não foi possível analisar a etiqueta."); }
    finally { setLabelReading(false); }
  };
  const applyLabelReading = () => {
    if (!labelReview) return;
    const value = (key: string) => labelReview[key] || "";
    if (value("brand")) setCatalogBrand(value("brand")); if (value("model")) setCatalogModel(value("model"));
    if (value("equipmentType")) setEquipmentType(value("equipmentType")); if (value("capacityBtus")) setCapacityBtus(value("capacityBtus").replace(/\D/g, ""));
    if (value("serialNumber")) setSerialNumber(value("serialNumber")); if (value("voltage")) setVoltage(value("voltage"));
    if (value("refrigerant")) setRefrigerant(value("refrigerant")); if (value("frequency")) setFrequency(value("frequency"));
    if (value("current")) setCurrentDraw(value("current")); if (value("power")) setPower(value("power"));
    if (value("refrigerantCharge")) setRefrigerantCharge(value("refrigerantCharge")); if (value("manufactureDate")) setManufactureDate(value("manufactureDate"));
    if (value("manufacturerCode")) setManufacturerCode(value("manufacturerCode"));
    if (!recordName && (value("model") || value("brand"))) setRecordName([value("brand"), value("model")].filter(Boolean).join(" "));
    setLabelReview(null);
  };
  const normalizeKey = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  const importPurchaseXml = async (file?: File) => {
    if (!file) return;
    setXmlImportStatus("A processar o XML...");
    try {
      const xml = new DOMParser().parseFromString(await file.text(), "application/xml");
      if (xml.querySelector("parsererror")) throw new Error("XML inválido");
      const byTag = (root: ParentNode, tag: string) => {
        const scoped = root as XMLDocument | Element;
        return scoped.getElementsByTagNameNS?.("*", tag)?.[0]?.textContent?.trim() || scoped.getElementsByTagName?.(tag)?.[0]?.textContent?.trim() || "";
      };
      const elements = (tag: string) => Array.from(xml.getElementsByTagNameNS("*", tag).length ? xml.getElementsByTagNameNS("*", tag) : xml.getElementsByTagName(tag));
      const emit = elements("emit")[0];
      const ide = elements("ide")[0];
      const supplier = emit ? byTag(emit, "xNome") : "";
      const supplierDoc = emit ? byTag(emit, "CNPJ") || byTag(emit, "CPF") : "";
      const invoiceNumber = ide ? byTag(ide, "nNF") : "";
      const invoiceSeries = ide ? byTag(ide, "serie") : "";
      const issueDate = ide ? byTag(ide, "dhEmi") || byTag(ide, "dEmi") : "";
      const importedItems = elements("det").map((det, index) => {
        const product = Array.from(det.getElementsByTagNameNS("*", "prod"))[0] || det.getElementsByTagName("prod")[0];
        const description = byTag(product || det, "xProd") || `Item ${index + 1}`;
        const existingProduct = catalogRecords.find(item => (item.kind || "Serviço") === "Produto" && normalizeKey(item.name) === normalizeKey(description));
        return { id: `XML-${Date.now()}-${index}`, description, quantity: Number(byTag(product || det, "qCom")) || 1, unitValue: Number(byTag(product || det, "vUnCom")) || Number(byTag(product || det, "vProd")) || 0, productId: existingProduct?.id || "", registerProduct: !existingProduct };
      }).filter(item => item.description && item.quantity > 0);
      if (!importedItems.length) throw new Error("Nenhum item de compra encontrado");
      const importedInstallments = elements("dup").map((dup, index) => ({ number: byTag(dup, "nDup") || String(index + 1), dueDate: byTag(dup, "dVenc"), value: Number(byTag(dup, "vDup")) || 0 })).filter(item => item.dueDate || item.value > 0);
      const paymentCode = elements("detPag")[0] ? byTag(elements("detPag")[0], "tPag") : "";
      const paymentNames: Record<string, string> = { "01": "Dinheiro", "03": "Cartão de crédito", "04": "Cartão de débito", "15": "Boleto", "16": "Depósito bancário", "17": "PIX", "18": "Transferência bancária", "90": "Sem pagamento", "99": "Outros" };
      setPurchaseItems(importedItems);
      setXmlInvoiceNumber(invoiceNumber);
      setXmlInvoiceSeries(invoiceSeries);
      setRecordName(`NF-e ${invoiceNumber || file.name.replace(/\.xml$/i, "")}`);
      setRecordClient(supplier || "Fornecedor do XML");
      setDoc(supplierDoc);
      setSupplierDoc(supplierDoc);
      const existingSupplier = supplierRecords.find(item => normalizeKey(item.name) === normalizeKey(supplier));
      setSupplierId(existingSupplier?.id || "");
      if (existingSupplier) setRecordClient(existingSupplier.name);
      setDate(issueDate ? issueDate.slice(0, 10) : "");
      setRecordCategory("Compra importada por XML");
      setDescription(`NF-e ${invoiceNumber || "sem número"}${supplierDoc ? ` • CNPJ/CPF ${supplierDoc}` : ""} • Arquivo ${file.name}`);
      setPaymentMethod(paymentNames[paymentCode] || (importedInstallments.length ? "Boleto" : "Outros"));
      setPaymentInstallments(importedInstallments);
      setXmlImported(true);
      setPaymentType(importedInstallments.length ? "A prazo" : "À vista");
      setInstallments(Math.max(1, importedInstallments.length));
      setFirstDueDate(importedInstallments[0]?.dueDate || "");
      setXmlImportStatus(`XML importado: ${importedItems.length} item(ns)${importedInstallments.length ? ` e ${importedInstallments.length} parcela(s)` : ""}. Revise os dados antes de salvar.`);
    } catch (error) {
      setXmlImportStatus(error instanceof Error ? `Não foi possível importar: ${error.message}.` : "Não foi possível importar este XML.");
    }
  };
  const formatCpfCnpj = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 14);
    if (digits.length <= 11) return digits.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
    return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{0,2}).*/, "$1.$2.$3/$4-$5");
  };
  const composeCustomerAddress = (parts?: Partial<{street:string;addressNumber:string;complement:string;neighborhood:string;city:string;state:string;zipCode:string}>) => {
    const p = {street,addressNumber,complement,neighborhood,city:customerCity,state:customerState,zipCode,...parts};
    return [p.street, p.addressNumber, p.complement, p.neighborhood, p.city && p.state ? `${p.city}/${p.state}` : p.city || p.state, p.zipCode ? `CEP ${p.zipCode}` : ""].filter(Boolean).join(", ");
  };
  const lookupCustomerDocument = async (raw: string) => {
    const digits = raw.replace(/\D/g, "");
    setPersonType(digits.length > 11 ? "PJ" : "PF");
    setDoc(formatCpfCnpj(raw));
    if (digits.length !== 14) { setDocumentLookup({loading:false,message:digits.length===11?"CPF reconhecido. Preencha os dados do cliente.":"",kind:""}); return; }
    setDocumentLookup({loading:true,message:"Consultando CNPJ...",kind:""});
    try {
      const response = await fetch(`/api/cnpj/${digits}`, {cache:"no-store"});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "CNPJ não encontrado");
      setPersonType("PJ");
      setLegalName(result.legalName || "");
      setTradeName(result.tradeName || result.legalName || "");
      setRecordName(result.tradeName || result.legalName || recordName);
      setCustomerEmail(result.email || "");
      setPhone(result.phone || phone);
      setZipCode(result.zipCode || ""); setStreet(result.street || ""); setComplement(result.complement || "");
      setNeighborhood(result.neighborhood || ""); setCustomerCity(result.city || ""); setCustomerState(result.state || "");
      setStateRegistration(result.stateRegistration || ""); setCnaeMain(result.cnaeMain || ""); setTaxStatus(result.taxStatus || "");
      const fullAddress=composeCustomerAddress({street:result.street||"",addressNumber:"",complement:result.complement||"",neighborhood:result.neighborhood||"",city:result.city||"",state:result.state||"",zipCode:result.zipCode||""});
      setAddress(fullAddress); setAddressValidated(false); setShowAddressMap(false);
      setDocumentLookup({loading:false,message:"CNPJ localizado. Confira e altere qualquer dado antes de salvar.",kind:"ok"});
    } catch (error) { setDocumentLookup({loading:false,message:error instanceof Error ? error.message : "Não foi possível consultar o CNPJ.",kind:"error"}); }
  };
  const parentCustomer = isLinkedStructure ? title.split("•")[1]?.trim() : "";
  const parentStructures = isLinkedStructure ? customerStructures(parentCustomer, customers, structures) : [];
  const parentCandidates = parentStructures.filter(item => item.id !== parentStructureId);
  const pendingNewCustomer=Boolean(isNewOrder&&quickCustomerOpen&&!selectedClientId);
  const orderClientName=pendingNewCustomer?quickCustomerDraft.name.trim():selectedClient;
  const quickCustomerMatches=pendingNewCustomer?inlineOrderCustomerMatches(quickCustomerDraft,customers):[];
  const selectedClientData=isNewOrder&&selectedClientId?customers.find(customer=>customer.id===selectedClientId):pendingNewCustomer||isNewOrder&&initialOrderSeed?.newCustomer&&!selectedClientId?undefined:findUniqueRegistrationName(customers,selectedClient);
  useEffect(() => { if (!isNewOrder || !selectedClientId) return; const selected = customers.find(customer => customer.id === selectedClientId); if (selected && selected.name !== selectedClient) setSelectedClient(selected.name); }, [customers, isNewOrder, selectedClient, selectedClientId]);
  const orderLocations=selectedClientData?orderSectorLocationOptions(selectedClientData,structures,customers,hierarchyLocation?.sectorId||"",hierarchyLocation?.unitId||""):null;
  const orderParentLocation=orderLocations?.nodes.find(node=>node.id===hierarchyLocation?.structureId);
  const orderParentId=orderParentLocation?.path.slice().reverse().find(id=>orderLocations?.nodes.some(node=>node.id===id&&(node.kind==="unit"||node.kind==="sector")))||"";
  const orderParentOptions=orderLocations?.nodes.filter(node=>node.kind==="unit"||node.kind==="sector")||[];
  const availableRooms = isNewOrder?(orderLocations?.rooms.map(node=>node.record as ModuleRecord)||[]):selectedClient ? customerStructures(selectedClient, customers, structures).filter(item => /sala|ambiente|consult|labor|farm|uti|recep|almox|audit|cozinha|cpd|quarto/i.test(`${item.name} ${item.category ?? ""} ${item.environmentType ?? ""}`)) : [];
  const serviceRecords = catalogRecords.filter(item => (item.kind || "Serviço") === "Serviço");
  const productRecords = catalogRecords.filter(item => item.kind === "Produto");
  const selectedServices = serviceRecords.filter(item => selectedCatalogIds.includes(item.id));
  const selectedProducts = productRecords.filter(item => selectedCatalogIds.includes(item.id));
   const visibleProductOptions=productSearch.trim().length>=2?filterOrderCatalog(productRecords,productSearch).slice(0,20):[];
  const selectedOrderItems = catalogRecords.filter(item => selectedCatalogIds.includes(item.id));
  const orderServicesTotal = selectedServices.reduce((sum, item) => sum + (Number(item.value) || 0) * (catalogQuantities[item.id] || 1), 0);
  const orderProductsTotal = selectedProducts.reduce((sum, item) => sum + (Number(item.value) || 0) * (catalogQuantities[item.id] || 1), 0);
  const orderTotal = Math.max(0, orderServicesTotal + orderProductsTotal - orderDiscount);
  const matchedServiceOptions=filterOrderCatalog(serviceRecords,serviceSearch);
  const visibleServiceOptions=isNewOrder?matchedServiceOptions.slice(0,serviceSearch.trim()?30:12):matchedServiceOptions;
  const locations = isNewOrder?{units:orderLocations?.units.map(node=>node.record as ModuleRecord)||[],sectors:orderLocations?.sectors.map(node=>node.record as ModuleRecord)||[],unlinkedSectors:orderLocations?.sectors.map(node=>node.record as ModuleRecord)||[]}:selectedClient ? customerLocations(selectedClient, customers, structures, unit) : { units: [], sectors: [], unlinkedSectors: [] };
  const availableUnits = locations.units.map(item => ({ id:item.id, icon: Building2, name:item.name, type:item.category || "Unidade", doc:item.doc || "", responsible:item.contact || "", phone:item.phone || "", address:item.address || "", orders:0 }));
  const availableSectors = unit ? locations.sectors : locations.unlinkedSectors;
  const orderEquipmentOptions = selectedClient ? equipmentRecords.filter(item => {
    const sameCustomer = item.customerId && selectedClientData?.id ? item.customerId === selectedClientData.id : normalizeRelation(item.client) === normalizeRelation(selectedClient);
    if (!sameCustomer) return false;
    if (!unit) return true;
    return !item.equipmentUnit || normalizeRelation(item.equipmentUnit) === normalizeRelation(unit) || normalizeRelation(item.installationLocation).includes(normalizeRelation(unit));
  }) : [];
  const durationMinutes = (() => {
    const [hours, minutes] = orderEstimatedDuration.split(":").map(Number);
    return Math.max(0, (Number.isFinite(hours) ? hours : 0) * 60 + (Number.isFinite(minutes) ? minutes : 0));
  })();
  const orderAddress = orderAddressOverride ?? (pendingNewCustomer?inlineOrderCustomerAddress(quickCustomerDraft):hierarchyLocation?.structureId ? hierarchyLocation.address?.trim() || "" : selectedClientData?.address || "");
  const orderContact=orderContactPlan({phone:pendingNewCustomer?quickCustomerDraft.phone:selectedClientData?.phone,whatsapp:pendingNewCustomer?undefined:selectedClientData?.whatsapp,updates:orderWhatsappEnabled,reminder:orderWhatsappReminderEnabled,statusUpdates:orderWhatsappStatusEnabled,nps:orderNpsEnabled});
  const openCustomerAddressEditor=(contactOnly=false)=>{
    if(!selectedClientData||customerAddressLock.current)return;
    const {address,zipCode,street,addressNumber,complement,neighborhood,city,state,name,legalName,tradeName,doc,contact,phone,email}=selectedClientData;
    setCustomerProfileTab(contactOnly?"Contato":address?.trim()?"Cadastro":"Endereço");
    setCustomerAddressNotice("");
    setCustomerAddressEditor({id:selectedClientData.id,fields:{address:address||(!contactOnly&&!unit&&!sector&&!room?orderAddress:""),zipCode,street,addressNumber,complement,neighborhood,city,state,name,legalName,tradeName,doc,contact,phone,email},useForVisit:!contactOnly&&!unit&&!sector&&!room});
  };
  const saveCustomerAddressFromOrder=async()=>{
    const editor=customerAddressEditor;
    if(!editor||editor.id!==selectedClientData?.id||customerAddressLock.current||!canEditCustomerAddress)return;
    const address=editor.fields.address?.trim();
    if(!editor.fields.name?.trim()){setCustomerAddressNotice("Informe o nome do cliente.");return;}
    if(editor.useForVisit&&!address){setCustomerProfileTab("Endereço");setCustomerAddressNotice("Informe o endereço completo do cliente ou desmarque o uso nesta OS.");return;}
    customerAddressLock.current=true;setCustomerAddressBusy(true);setCustomerAddressNotice("");
    try{
      const saved=await onUpdateCustomerAddress(editor.id,{...editor.fields,address:address||""});
      if(!saved)throw new Error("O cadastro não foi confirmado. Confira a conexão ou as permissões e tente novamente.");
      if(editor.useForVisit&&address)setOrderAddressOverride(address);
      setCopyVisitAddressToCustomer(false);setCustomerAddressEditor(null);setCustomerAddressNotice("Cadastro do cliente atualizado"+(editor.useForVisit?" e endereço aplicado nesta OS.":"."));
    }catch(error){setCustomerAddressNotice(error instanceof Error?error.message:"Não foi possível salvar o endereço.");}
    finally{customerAddressLock.current=false;setCustomerAddressBusy(false);}
  };
  const canCopyVisitAddress=Boolean(initialOrderSeed?.quickSchedule&&selectedClientData&&!selectedClientData.address?.trim()&&!selectedClientData.street?.trim()&&!unit&&!sector&&!room&&orderAddress.trim()&&!offlineOrderDraft);
  const toggleOrderCatalogItem = (id: string) => {
    setSelectedCatalogIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
    setCatalogQuantities(current => ({ ...current, [id]: current[id] || 1 }));
  };
  const setOrderItemQuantity = (id: string, value: number) => setCatalogQuantities(current => ({ ...current, [id]: Math.max(0.001, value || 1) }));
  const chooseModalLocation = (selection:HierarchySelection) => {
    setHierarchyLocation(selection);setUnit(selection.unit);setSector(selection.sector);setRoom(selection.room);setCopyVisitAddressToCustomer(false);setOrderAddressOverride(current=>{if(requestedSite){const chosen=structures.find(row=>row.id===selection.structureId&&row.customerId===selection.customerId);return chosen?String(chosen.address||"").trim():selection.structureId&&selection.address&&selection.address!==selectedClientData?.address?selection.address:"";}return initialOrderSeed?.quickSchedule&&!selection.unit&&!selection.sector&&!selection.room&&(selection.customerId===selectedClientId||(!selectedClientId&&!selectedClient))?current:null;});
    setSelectedEquipmentIds([]);
  };
  const [orderSaveBusy,setOrderSaveBusy]=useState(false),[orderSaveError,setOrderSaveError]=useState("");
  const [orderProblem,setOrderProblem]=useState<OrderCreateProblem|null>(null);
  const [orderScrolled,setOrderScrolled]=useState(false),[scheduleEditing,setScheduleEditing]=useState(false);
  const orderFormRef=useRef<HTMLElement>(null);
  const scheduleSummary=shortOrderSchedule(date,time);
  const editOrderSchedule=(open:boolean)=>{
    setScheduleEditing(open);
    window.requestAnimationFrame(()=>orderFormRef.current?.querySelector<HTMLElement>(open?"#os-create-date":".os-create-schedule-summary button")?.focus({preventScroll:true}));
  };
  const scheduleCollapsed=Boolean(scheduleSummary&&(orderScrolled||quickCustomerOpen)&&!scheduleEditing&&orderProblem?.field!=="date"&&orderProblem?.field!=="time"&&orderProblem?.field!=="technician"&&tech.trim());
  const clearOrderProblem=(field:OrderCreateField)=>setOrderProblem(current=>current?.field===field?null:current);
  const inputProblem=(field:OrderCreateField)=>orderProblem?.field===field?{"aria-invalid":true,"aria-describedby":`os-create-error-${field}`}:undefined;
  const fieldProblem=(field:OrderCreateField)=>orderProblem?.field===field?<p role="alert" className="os-create-inline-error" id={`os-create-error-${field}`}>{orderProblem.message}</p>:null;
  useEffect(()=>{
    if(!orderProblem||orderTab!=="Geral")return;
    const frame=window.requestAnimationFrame(()=>{
      const field=orderFormRef.current?.querySelector<HTMLElement>(`[data-os-field="${orderProblem.field}"]`);
      const input=field?.querySelector<HTMLElement>("input,textarea,select");
      if(!field||!input)return;
      for(let section=field.closest("details");section;section=section.parentElement?.closest("details")??null)section.open=true;
      field.scrollIntoView({block:"center",inline:"nearest"});
      input.focus({preventScroll:true});
    });
    return()=>window.cancelAnimationFrame(frame);
  },[orderProblem,orderTab]);

  const [reviewStatus,setReviewStatus]=useState<"Agendada"|"Rascunho"|null>(null);
  const orderSaveLock=useRef(false);
  const newOrderRequestId=useRef<string|null>(initialOrderSeed?.creationRequestId||null);
  const orderFormDraft: OrderCreateFields = {
    selectedClient, selectedClientId, unit, sector, room, hierarchyLocation, orderAddressOverride, tech, date, time, description,
    orderObservations,
    ...(pendingNewCustomer?{pendingCustomer:quickCustomerDraft}:{}),
    orderPriority:orderPriority||"Normal", orderServiceType, orderChecklist, orderTag, orderExternalCode, orderCheckInRequirement,
    orderEstimatedDuration, orderPmocRepeat, orderNpsEnabled, orderWhatsappEnabled, orderWhatsappReminderEnabled, orderWhatsappStatusEnabled,
    orderReminderHours, orderDiscount, selectedEquipmentIds, selectedCatalogIds, catalogQuantities,
  };
  const orderFormSnapshot=isNewOrder?JSON.stringify(orderFormDraft):"";
  const orderInitialSnapshot=useRef(orderFormSnapshot);
  const orderDraftKey=orderCreateDraftKey(isNewOrder?orderDraftScope:"");
  const orderDraftStore=useMemo(()=>orderCreateDraftStorage(()=>window.localStorage,()=>window.sessionStorage),[orderDraftKey]);
  const [initialDraft]=useState(()=>{
    if(!orderDraftKey||typeof window==="undefined")return {raw:null,draft:null,error:false};
    let raw:string|null=null;
    try{raw=orderDraftStore.getItem(orderDraftKey);return {raw,draft:raw?parseOrderCreateDraft(raw):null,error:false};}
    catch{return {raw,draft:null,error:true};}
  });
  const orderDraftRaw=useRef(initialDraft.raw);
  const orderDraftLastSnapshot=useRef("");
  const [awaitingDraftChoice,setAwaitingDraftChoice]=useState(Boolean(initialDraft.draft||initialDraft.raw));
  const [draftNotice,setDraftNotice]=useState<"saved"|"error"|null>(initialDraft.error?"error":null);
  const [draftTemporary,setDraftTemporary]=useState(()=>orderDraftStore.isTemporary());
  const [draftFailure,setDraftFailure]=useState(initialDraft.error?"Não foi possível recuperar o rascunho neste aparelho.":"");
  const draftFailureRef=useRef(draftFailure);
  const keepOrderDraft=useCallback((force=false)=>{
    if(!isNewOrder||awaitingDraftChoice||!orderDraftKey)return false;
    if(!force&&orderDraftLastSnapshot.current===orderFormSnapshot)return Boolean(orderDraftRaw.current);
    if(!force&&!orderDraftRaw.current&&orderFormSnapshot===orderInitialSnapshot.current)return false;
    try{
      const id=(newOrderRequestId.current ??= crypto.randomUUID());
      orderDraftRaw.current=writeOrderCreateDraft(orderDraftStore,orderDraftKey,orderDraftRaw.current,id,JSON.parse(orderFormSnapshot) as OrderCreateFields);
      setDraftTemporary(orderDraftStore.isTemporary());
      draftFailureRef.current="";setDraftFailure("");
      orderDraftLastSnapshot.current=orderFormSnapshot;
      setDraftNotice("saved");
      return true;
    }catch(error){
      const message=orderDraftFailureMessage(error);draftFailureRef.current=message;setDraftFailure(message);
      setDraftNotice("error");
      return false;
    }
  },[isNewOrder,awaitingDraftChoice,orderDraftKey,orderDraftStore,orderFormSnapshot]);
  useEffect(()=>{keepOrderDraft();},[keepOrderDraft]);
  const restoreOrderDraft=()=>{
    const draft=initialDraft.draft;
    if(!draft)return;
    if(serviceOrders.some(order=>order.creationRequestId===draft.id)){
      // The response to a previous submission may have been lost.
      if(orderDraftRaw.current)try{clearOrderCreateDraft(orderDraftStore,orderDraftKey,orderDraftRaw.current);}catch{}
      close();
      return;
    }
    const field=draft.fields;
    newOrderRequestId.current=draft.id;
    orderDraftLastSnapshot.current=JSON.stringify(field);
    setSelectedClient(field.selectedClient);
    setSelectedClientId(field.selectedClientId);
    setUnit(field.unit);
    setSector(field.sector);
    setRoom(field.room);
    setHierarchyLocation(field.hierarchyLocation);
    setOrderAddressOverride(field.orderAddressOverride);
    setTech(field.tech);
    setDate(field.date);
    setTime(field.time);
    setDescription(field.description);
    setOrderObservations(field.orderObservations || "");
    setOrderPriority(field.orderPriority);
    setOrderServiceType(field.orderServiceType);
    setOrderChecklist(field.orderChecklist);
    setOrderTag(field.orderTag);
    setOrderExternalCode(field.orderExternalCode);
    setOrderCheckInRequirement(field.orderCheckInRequirement);
    setOrderEstimatedDuration(field.orderEstimatedDuration);
    setOrderPmocRepeat(field.orderPmocRepeat);
    setOrderNpsEnabled(field.orderNpsEnabled);
    setOrderWhatsappEnabled(field.orderWhatsappEnabled);
    setOrderWhatsappReminderEnabled(field.orderWhatsappReminderEnabled);
    setOrderWhatsappStatusEnabled(field.orderWhatsappStatusEnabled);
    setOrderReminderHours(field.orderReminderHours);
    setOrderDiscount(field.orderDiscount);
    setSelectedEquipmentIds(field.selectedEquipmentIds);
    setSelectedCatalogIds(field.selectedCatalogIds);
    setCatalogQuantities(field.catalogQuantities);

    if(field.pendingCustomer){setQuickCustomerDraft({...field.pendingCustomer,organizationType:field.pendingCustomer.organizationType});setQuickCustomerOpen(true);}else setQuickCustomerOpen(false);
    setAwaitingDraftChoice(false);setDraftNotice("saved");
  };
  const discardOrderFormDraft=()=>{
    let pending=Boolean(initialDraft.draft);
    try{pending=Boolean(initialDraft.draft&&localStorage.getItem(desktopOsQueuePrefix(orderDraftScope)+initialDraft.draft.id));}catch{}
    if(!window.confirm(pending?"Descartar este formulário? O pedido em Ordens guardadas neste aparelho continua na fila. Confira antes de criar outra OS.":"Descartar o rascunho não enviado neste aparelho?"))return;
    try{
      if(!orderDraftRaw.current||!clearOrderCreateDraft(orderDraftStore,orderDraftKey,orderDraftRaw.current))throw new Error();
      orderDraftRaw.current=null;setDraftNotice(null);setAwaitingDraftChoice(false);
    }catch{setDraftNotice("error");}
  };

  const currentScheduleStaff=employeeRecords.filter(employee=>normalizeRelation(employee.name)===normalizeRelation(tech));
  const workdayWarning=tech&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)?employeeScheduleProblem(currentScheduleStaff.length===1?currentScheduleStaff[0]:undefined,date,time,durationMinutes,true):null;
  const firmWorkdayProblem=currentScheduleStaff.length===1&&time&&date?employeeScheduleProblem(currentScheduleStaff[0],date,time,durationMinutes):null;
  const getScheduleWarnings=()=>{
    const [hours,minutes]=time.split(":").map(Number),start=hours*60+minutes,end=start+durationMinutes;
    const appointments=serviceOrders.filter(item=>item.date===date&&normalizeRelation(item.tech)===normalizeRelation(tech)&&tech.trim()&&!/cancelad|conclu[ií]d|finalizad/i.test(item.status));
    const timed=appointments.flatMap(item=>{const match=String(item.time||"").match(/^([01]\d|2[0-3]):([0-5]\d)$/);if(!match)return[];const itemStart=Number(match[1])*60+Number(match[2]),itemDuration=Number(item.estimatedDurationMinutes)||120;return[{item,start:itemStart,end:itemStart+itemDuration}];});
    const {overlaps,nextTime}=exploreOrderSchedule(serviceOrders,employeeRecords,{date,time,tech,durationMinutes,creationRequestId:newOrderRequestId.current??undefined});
    return {overlaps,nextTime,travel:timed.filter(row=>{const gap=start>=row.end?start-row.end:row.start>=end?row.start-end:-1;return gap>=0&&gap<30&&orderAddress.trim()&&row.item.address?.trim()&&normalizeRelation(orderAddress)!==normalizeRelation(row.item.address);})};
  };
  const saveNewOrder = async (status: "Agendada" | "Rascunho",confirmed=false) => {
    if(orderSaveLock.current||quickSectorBusy||quickCustomerLock.current||customerAddressLock.current)return;
    const confirmedOrder=newOrderRequestId.current?serviceOrders.find(order=>order.creationRequestId===newOrderRequestId.current):undefined;
    if(confirmedOrder){if(orderDraftRaw.current)try{clearOrderCreateDraft(orderDraftStore,orderDraftKey,orderDraftRaw.current);}catch{}setReviewStatus(null);setOrderSaveError("A OS "+confirmedOrder.id+" já foi registrada. Abra a ordem na agenda; nenhuma cópia será criada.");return;}
    if(customerAddressEditor){const message="Feche ou salve o cadastro do cliente antes de salvar a OS.";setCustomerAddressNotice(message);setOrderSaveError(message);setOrderTab("Geral");return;}
    if(pendingNewCustomer){
      if(!canCreateCustomer){setOrderSaveError("Seu perfil não permite cadastrar clientes. Selecione um cadastro existente.");return;}
      if(offlineOrderDraft||status==="Rascunho"){if(keepOrderDraft(true)){setOrderSaveError("");setReviewStatus(null);setOrderTab("Geral");}else setOrderSaveError(draftFailureRef.current||"Não foi possível guardar o cadastro e a OS neste aparelho.");return;}
      const customerIssue=inlineCustomerProblem(quickCustomerDraft,customers);
      if(customerIssue){setQuickCustomerError(customerIssue);setOrderSaveError(customerIssue);setReviewStatus(null);setOrderTab("Geral");return;}
      if(unit||sector||room||selectedEquipmentIds.length){setOrderSaveError("Para o novo cliente, remova vínculos de outra empresa e confirme o endereço da visita.");return;}
    }else if(!selectedClientData||selectedClientData.status==="Inativo"){setOrderProblem({field:"customer",message:"Selecione um cadastro ativo ou abra a opção Cadastrar cliente."});setReviewStatus(null);setOrderTab("Geral");return;}
    const issue=orderCreationProblem({client:orderClientName,date,financialStatus:selectedClientData?.financialStatus,draft:status==="Rascunho"})
      ?? (status==="Agendada"?orderScheduleProblem({time,tech,description,catalogCount:selectedOrderItems.length})||(firmWorkdayProblem?{field:"time" as const,message:firmWorkdayProblem}:null):null);
    setOrderSaveError("");
    if(issue){
      setReviewStatus(null);setOrderProblem(issue);setOrderTab("Geral");
      if(issue.field==="date"||issue.field==="time")setScheduleEditing(true);
      return;
    }
    setOrderProblem(null);
    if(requestedSite&&status==="Agendada"&&!hierarchyLocation?.structureId){setReviewStatus(null);setOrderTab("Geral");setOrderSaveError("Selecione ou cadastre a unidade/local informado dentro do cliente antes de agendar: "+requestedSite);return;}
    if((initialOrderSeed?.quickSchedule||pendingNewCustomer)&&status==="Agendada"&&!orderAddress.trim()){
      setReviewStatus(null);setOrderTab("Geral");setOrderSaveError("Informe o endereço da visita para agendar, ou guarde como rascunho.");
      window.requestAnimationFrame(()=>{const details=orderFormRef.current?.querySelector<HTMLElement>(".os-create-visit-address");if(details){const address=details.querySelector<HTMLInputElement>('input[placeholder="Rua, número e cidade"]');address?.scrollIntoView({block:"center"});address?.focus({preventScroll:true});}});return;
    }
    if(!confirmed){setReviewStatus(status);return;}
    if(status==="Agendada"&&getScheduleWarnings().overlaps.length){setReviewStatus(status);return;}
    if(orderDraftKey&&!keepOrderDraft(true)){
      setOrderSaveError(draftFailureRef.current||"Não foi possível guardar a identificação do envio neste aparelho. Os campos foram mantidos.");
      return;
    }
    orderSaveLock.current=true;setOrderSaveBusy(true);setOrderSaveError("");
    try{await onSave({
      creationRequestId:(newOrderRequestId.current ??= crypto.randomUUID()),
      title, name: "", client: orderClientName, doc: "", contact: selectedClientData?.contact ?? "", phone: orderContact.phone,
      ...(pendingNewCustomer?{inlineCustomer:quickCustomerDraft}:{}),
      unit, tech, date, time, description, status, value: orderTotal, category: orderServiceType, kind: "Serviço",
      communicationDraft:orderObservations.trim()?{internalNote:orderObservations.trim()}:undefined,
      catalogItems: selectedOrderItems.map(item => ({ id:item.id, name:item.name, kind:item.kind || "Serviço", quantity:catalogQuantities[item.id] || 1 })),
      purchaseItems: [], paymentType:"À vista", paymentMethod:"PIX", installments:1, firstDueDate:"", paymentInstallments:[], xmlImported:false, supplierDoc:"", supplierId:"", registerSupplier:false,
      engineer:"", workAddress:"", blockLot:"", endDate:"", progress:0, commission:0, cost:0, sku:"", barcode:"", brand:"", model:"", supplier:"", stockCurrent:0, stockMin:0, stockMax:0, stockLocation:"", warrantyMonths:0, estimatedMinutes:0, unitOfMeasure:"serviço",
      employeeRole:"", employeePermissions:{}, equipmentType:"", capacityBtus:0, serialNumber:"", voltage:"", refrigerant:"", installationLocation:"", installationDate:"", nextMaintenanceDate:"", equipmentUnit:"",
      parentId:undefined, parentUnit:undefined, hierarchyLevel:undefined, environmentType:"", roomNumber:"", floor:"", block:"", localResponsible:"", extension:"", criticality:"Normal", priorityAttendance:orderPriority === "Urgente",
      sector, room,
      structureId: room ? availableRooms.find(item => item.name === room)?.id : sector ? availableSectors.find(item => item.name === sector)?.id : unit ? availableUnits.find(item => item.name === unit)?.id : undefined,
      unitId: unit ? availableUnits.find(item => item.name === unit)?.id : undefined,
      sectorId: sector ? availableSectors.find(item => item.name === sector)?.id : undefined,
      roomId: room ? availableRooms.find(item => item.name === room)?.id : undefined,
      priority:orderPriority, serviceType:orderServiceType, checklist:orderChecklist, tag:orderTag, externalCode:orderExternalCode, checkInRequirement:orderCheckInRequirement,
      estimatedDurationMinutes:durationMinutes, pmocRepeatEnabled:orderPmocRepeat, npsEnabled:orderContact.npsEnabled,
      whatsappUpdatesEnabled:orderContact.whatsappUpdatesEnabled, whatsappAppointmentReminderEnabled:orderContact.whatsappAppointmentReminderEnabled, whatsappStatusUpdatesEnabled:orderContact.whatsappStatusUpdatesEnabled,
      appointmentReminderHours:orderReminderHours, equipmentIds:selectedEquipmentIds, discount:orderDiscount, servicesTotal:orderServicesTotal, productsTotal:orderProductsTotal,
      ...(hierarchyLocation || {}),
      customerId:pendingNewCustomer?undefined:selectedClientData?.id,
      address:orderAddress,
      copyVisitAddressToCustomer:canCopyVisitAddress&&copyVisitAddressToCustomer,
    });
    if(orderDraftRaw.current)try{clearOrderCreateDraft(orderDraftStore,orderDraftKey,orderDraftRaw.current);}catch{/* Reopening checks the creation token. */}
    }catch(error){setOrderSaveError(error instanceof Error?error.message:"Não foi possível salvar. Os campos preenchidos foram mantidos.");}
    finally{orderSaveLock.current=false;setOrderSaveBusy(false);}
  };
  const [quickSectorBusy,setQuickSectorBusy]=useState(false);
  const quickStructureLock=useRef(false);
  const createSectorFromOrder = async () => {
    if(quickStructureLock.current||orderSaveLock.current||quickCustomerLock.current)return;
    const name=quickSectorName.trim(),kind=isNewOrder?quickStructureKind:"Setor";
    if(!selectedClient){setQuickSectorFeedback("Selecione o cliente principal.");return;}
    if(!name){setQuickSectorFeedback(`Informe o nome ${kind==="Unidade"?"da unidade":"do setor"}.`);return;}
    const options=kind==="Unidade"?availableUnits:availableSectors;
    const duplicate=options.find(item=>normalizeRelation(item.name)===normalizeRelation(name));
    if(duplicate&&selectedClientData&&orderLocations){
      chooseModalLocation(kind==="Unidade"&&hierarchyLocation?.sectorId?orderSectorUnitSelection(selectedClientData,orderLocations.nodes,hierarchyLocation.sectorId,duplicate.id):hierarchySelection(selectedClientData,orderLocations.nodes,duplicate.id));
      if(kind==="Unidade"&&quickUnitAddress.address?.trim())setOrderAddressOverride(quickUnitAddress.address.trim());
      setQuickSectorFeedback("Registro já cadastrado e selecionado.");setQuickSectorName("");setQuickUnitAddress({});setQuickSectorOpen(false);return;
    }
    quickStructureLock.current=true;setQuickSectorBusy(true);setQuickSectorFeedback("Salvando no cadastro do cliente…");
    try{
      const created=await onCreateStructure({kind,name,parentId:kind==="Unidade"?hierarchyLocation?.sectorId||"":isNewOrder?"":hierarchyLocation?.unitId||"",environmentType:"",roomNumber:"",description:"Cadastrado diretamente pela Ordem de Serviço",...(kind==="Unidade"?quickUnitAddress:{}),client:selectedClient});
      if(!created)throw new Error("O servidor não confirmou o cadastro. Tente novamente.");
      if(selectedClientData){const nodes=customerHierarchy(selectedClientData,[created,...structures],customers);chooseModalLocation(hierarchySelection(selectedClientData,nodes,created.id));}
      setQuickSectorName("");setQuickUnitAddress({});setQuickSectorFeedback(`${kind} cadastrada(o) e selecionada(o).`);setQuickSectorOpen(false);
    }catch(error){setQuickSectorFeedback(error instanceof Error?error.message:"Falha ao cadastrar. Os campos foram mantidos.");}
    finally{quickStructureLock.current=false;setQuickSectorBusy(false);}
  };
  useEffect(() => {
    if (!isNewOrder && selectedClient && !availableUnits.some(item => item.name === unit)) setUnit(availableUnits[0]?.name ?? "");
  }, [selectedClient, availableUnits, unit]);
  useEffect(() => { if (!isNewOrder && sector && !availableSectors.some(item => item.name === sector)) setSector(""); }, [unit, selectedClient, structures]);

  const createCustomerFromOrder=async()=>{
    if(quickCustomerLock.current||orderSaveLock.current||quickStructureLock.current)return;
    quickCustomerLock.current=true;setQuickCustomerBusy(true);setQuickCustomerError("");
    try{
      const created=await onCreateCustomer({...quickCustomerDraft,legalName:quickCustomerDraft.name,tradeName:quickCustomerDraft.name});
      if(!created)throw new Error("O servidor não confirmou o cadastro.");
      setSelectedClientId(created.id);setSelectedClient(created.name);chooseModalLocation(hierarchySelection(created,[]));clearOrderProblem("customer");
      setQuickSectorOpen(false);setQuickSectorName("");setQuickSectorFeedback("");
      setQuickCustomerOpen(false);
      setQuickCustomerDraft({name:"",legalName:"",tradeName:"",doc:"",phone:"",email:"",city:"",state:"SP",address:"",organizationType:"Empresa"});
    }catch(error){setQuickCustomerError(error instanceof Error?error.message:"Não foi possível cadastrar. Os campos foram mantidos.");}
    finally{quickCustomerLock.current=false;setQuickCustomerBusy(false);}
  };
  const requestClose = () => {
    if(formSaving||orderSaveBusy||quickSectorBusy||quickCustomerBusy||customerAddressBusy)return;
    if(isNewOrder&&customerAddressEditor&&!window.confirm("O endereço em edição ainda não foi salvo no cadastro. Deseja fechar?"))return;
    if(isNewOrder){
      const hasChanges=orderFormSnapshot!==orderInitialSnapshot.current || Boolean(orderDraftRaw.current);
      if(!awaitingDraftChoice){
        const saved=hasChanges&&keepOrderDraft(true);
        if(((quickCustomerOpen&&!pendingNewCustomer)||quickSectorOpen)&&formDirty&&!window.confirm("O cadastro rápido não confirmado não será guardado. Deseja fechar?"))return;
        if(hasChanges&&!saved&&!window.confirm("Não foi possível guardar o formulário neste aparelho. Deseja fechar mesmo assim?"))return;
      }
    }else if(formDirty&&!window.confirm("Você tem dados não salvos. Deseja realmente sair sem salvar?"))return;
    setFormDirty(false);
    close();
  };
  const submitModalRecord = async (payload:ModalSave) => {
    if(formSaving)return;
    if(requestedModule==="Funcionários"&&(!employeePassword||employeePasswordIssue(employeePassword,employeePassword)))return;
    if(isNewCustomer){
      const duplicates=findDuplicateCustomers({name:payload.name,legalName:payload.legalName,tradeName:payload.tradeName,doc:payload.doc,email:payload.email,phone:payload.phone},customers);
      const sameDocument=duplicates.find(item=>item.sameDocument);
      if(sameDocument){window.alert(`Já existe o cliente ${sameDocument.name} com este CPF/CNPJ. Use o cadastro existente ou corrija o documento.`);return;}
      if(duplicates.length&&!window.confirm(`Possível cadastro duplicado: ${duplicates.map(item=>`${item.name} (${[item.sameDocument?"mesmo CPF/CNPJ":"",item.sameEmail?"mesmo e-mail":"",item.samePhone?"mesmo telefone":""].filter(Boolean).join(", ")})`).join("; ")}. Deseja criar mesmo assim?`))return;
    }
    if(isCatalogRegistration){
      if(payload.kind==="Produto"&&!validProductTablePrices(payload.tablePrices))return;
      const normalizedName=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]/g,"");
      const duplicates=catalogRecords.filter(item=>(item.kind||"Serviço")===payload.kind&&(
        normalizedName(item.name)===normalizedName(payload.name)||Boolean(payload.sku&&item.sku&&String(item.sku).trim().toLowerCase()===payload.sku.trim().toLowerCase())||Boolean(payload.barcode&&item.barcode&&String(item.barcode).replace(/\D/g,"")===payload.barcode.replace(/\D/g,""))
      ));
      if(duplicates.length&&!window.confirm(`Já existe cadastro semelhante: ${duplicates.map(item=>item.name).join(", ")}. Deseja continuar com o novo registro?`))return;
    }
    setFormSaving(true);
    try{await onSave(isNewCustomer ? normalizeRegistration(payload, CUSTOMER_NAME_FIELDS) : isCatalogRegistration && payload.kind === "Produto" ? normalizeRegistration(payload, PRODUCT_TEXT_FIELDS) : payload);}finally{setFormSaving(false);}
  };
  useEffect(()=>{
    if(!formDirty||(isNewOrder&&draftNotice==="saved"&&!draftTemporary&&!quickCustomerOpen&&!quickSectorOpen))return;
    const beforeUnload=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
    window.addEventListener("beforeunload",beforeUnload);
    return()=>window.removeEventListener("beforeunload",beforeUnload);
  },[formDirty,isNewOrder,draftNotice,draftTemporary,quickCustomerOpen,quickSectorOpen]);
  const savedDraftOrder=awaitingDraftChoice&&initialDraft.draft?serviceOrders.find(order=>order.creationRequestId===initialDraft.draft?.id):undefined;
  if(isNewOrder&&awaitingDraftChoice&&typeof document!=="undefined")return createPortal(
    <div className="modal-layer os-create-layer" role="dialog" aria-modal="true" aria-labelledby="os-create-resume-title">
      <button className="modal-backdrop" onClick={requestClose} aria-label="Fechar janela"/>
      <section className="modal os-review-card os-create-resume">
        <span className="os-review-resume-kicker"><FileText size={20}/> NOVA ORDEM DE SERVIÇO</span>
        <h2 id="os-create-resume-title">{savedDraftOrder?"Esta OS já foi registrada":initialDraft.draft?"Retomar rascunho neste aparelho?":"Não foi possível recuperar o rascunho"}</h2>
        <p>{savedDraftOrder?`A OS ${savedDraftOrder.id} já está na lista. Não é necessário criar outra.`:initialDraft.draft?`${initialDraft.draft.fields.selectedClient||"Cliente ainda não selecionado"}. Este formulário não reserva horário nem cria uma OS por si só.`:"Você pode fechar esta tela ou descartar o arquivo local e começar de novo."}</p>
        {draftNotice==="error"&&initialDraft.draft&&<p className="os-create-inline-error" role="alert">O rascunho pode ter mudado em outra aba. Feche e reabra para atualizar.</p>}
        <div className="os-review-actions">
          <button type="button" className="outline-btn" onClick={requestClose}>Fechar</button>
          {!savedDraftOrder&&<button type="button" className="outline-btn" onClick={discardOrderFormDraft}>Descartar rascunho</button>}
          {initialDraft.draft&&<button type="button" autoFocus className="primary-btn" onClick={restoreOrderDraft}>{savedDraftOrder?"Entendi":"Continuar rascunho"}</button>}
        </div>
      </section>
    </div>,document.body);
  const renderOrderItemRows=(items:typeof selectedOrderItems)=><div className="os-catalog-value-list os-quick-item-list">{items.map(item=><div key={item.id} className="selected" data-item-kind={item.kind||"Serviço"}><label><span><b>{item.name}</b><small><span className="os-item-category">{item.category||item.kind||"Serviço"}</span> • R$ {(Number(item.value)||0).toLocaleString("pt-BR",{minimumFractionDigits:2})} / un.</small></span></label><input aria-label={`Quantidade de ${item.name}`} type="number" min="0.001" step="0.001" value={catalogQuantities[item.id]||1} onChange={event=>setOrderItemQuantity(item.id,Number(event.target.value))}/><strong>R$ {orderCatalogSubtotal(item.value,catalogQuantities[item.id]).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})}</strong><button type="button" aria-label={`Remover ${item.name}`} onClick={()=>toggleOrderCatalogItem(item.id)}><X size={14}/></button></div>)}</div>;
  const renderOrderProductPicker=()=>(productPickerOpen&&<div className="os-product-picker">
                <label className="os-product-picker-search">Buscar produto no catálogo<input type="search" value={productSearch} maxLength={120} onChange={event=>setProductSearch(event.target.value)} placeholder="Digite nome, código ou categoria" autoComplete="off"/></label>
                {productSearch.trim().length<2?<p className="os-product-picker-hint">Digite pelo menos 2 caracteres para localizar um produto.</p>:visibleProductOptions.length?<><p className="os-product-picker-hint">{visibleProductOptions.length===20?"Mostrando até 20 resultados. Refine a busca.":`${visibleProductOptions.length} produto(s) encontrado(s).`}</p><div className="os-product-picker-results">{visibleProductOptions.map(item=>{const checked=selectedCatalogIds.includes(item.id);return <label key={item.id} className={`os-product-picker-row ${checked?"selected":""}`}><input type="checkbox" checked={checked} onChange={()=>toggleOrderCatalogItem(item.id)}/><span><b>{item.name}</b><small>{[item.sku,item.category,item.unitOfMeasure].filter(Boolean).join(" • ")||"Produto cadastrado"}</small></span><strong>R$ {(Number(item.value)||0).toLocaleString("pt-BR",{minimumFractionDigits:2})}</strong></label>})}</div></>:<p className="os-product-picker-hint">Nenhum produto encontrado. Confira o nome ou código digitado.</p>}
              </div>);
  if (isNewOrder) return typeof document === "undefined" ? null : createPortal(<>
    <div className="modal-layer os-create-layer" role="dialog" aria-modal="true" aria-label="Cadastrar nova ordem de serviço" onChange={()=>setFormDirty(true)} onInput={event=>{if(event.target instanceof HTMLElement&&event.target.isContentEditable)setFormDirty(true);}}>
      <button className="modal-backdrop" onClick={requestClose} aria-label="Fechar janela"/>
      <section ref={orderFormRef} className={`modal os-create-modal os-create-premium${compactOrderForm?" os-create-modal-compact":""}`}>
        <div className="os-create-breadcrumb" aria-hidden="true"><CalendarDays size={15}/><span>ProAR</span><ChevronRight size={13}/><span>Ordens de serviço</span><ChevronRight size={13}/><strong>Nova ordem de serviço</strong></div>
        <header className="os-create-header">
          <div className="os-create-title"><span className="os-create-icon"><Wrench size={24}/></span><div><div><h2>Nova ordem de serviço</h2><em>OS • NOVA</em></div><p>Cliente, local, serviço, equipamentos, valores e equipe de campo em um único fluxo.</p></div></div>
          <div className="os-create-head-actions"><button type="button" className="os-adjustments-link" aria-pressed={orderTab==="Configurações"} onClick={()=>setOrderTab("Configurações")}><Settings size={15}/> Ajustes</button><button type="button" className="os-compact-toggle" aria-pressed={compactOrderForm} onClick={()=>setCompactOrderForm(value=>{const next=!value;try{localStorage.setItem("proar:os-create-compact",next?"1":"0");}catch{}return next;})}><LayoutDashboard size={15}/>{compactOrderForm?"Modo padrão":"Modo compacto"}</button><button type="button" className="os-ai-action" aria-label="Sugerir com IA" onClick={() => setDescription(improveTechnicalText(description))}><Sparkles size={14}/><span className="os-ai-label">Sugerir com IA</span></button><button type="button" className="icon-only" onClick={requestClose} aria-label="Fechar"><X size={17}/></button></div>
        </header>

        <nav inert={orderSaveBusy} className="os-create-tabs" aria-label="Etapas da nova ordem">
          <button type="button" className={orderTab === "Geral" ? "active" : ""} aria-pressed={orderTab === "Geral"} onClick={() => setOrderTab("Geral")}><FileText size={14}/><span className="os-tab-full">Básico</span><span className="os-tab-short">Básico</span></button>
          <button type="button" className={orderTab === "Serviços e produtos" ? "active" : ""} aria-pressed={orderTab === "Serviços e produtos"} onClick={() => setOrderTab("Serviços e produtos")}><Wrench size={14}/><span className="os-tab-full">Serviços e produtos</span><span className="os-tab-short">Serviços</span></button>
          <button type="button" className={orderTab === "Equipamentos" ? "active" : ""} aria-pressed={orderTab === "Equipamentos"} onClick={() => setOrderTab("Equipamentos")}><Boxes size={14}/><span className="os-tab-full">Equipamentos ({selectedEquipmentIds.length})</span><span className="os-tab-short">Equip.</span></button>
          <button type="button" className={orderTab === "Valores" ? "active" : ""} aria-pressed={orderTab === "Valores"} onClick={() => setOrderTab("Valores")}><CircleDollarSign size={14}/><span className="os-tab-full">Valores</span><span className="os-tab-short">Valores</span></button>
          <button type="button" className={orderTab === "Anexos" ? "active" : ""} aria-pressed={orderTab === "Anexos"} onClick={() => setOrderTab("Anexos")}><ImagePlus size={14}/><span className="os-tab-full">Anexos</span><span className="os-tab-short">Anexos</span></button>
        </nav>

        <div inert={orderSaveBusy} className="os-create-body" onScroll={event=>{
          const top=event.currentTarget.scrollTop;
          if(top>64)setOrderScrolled(true);
          else if(top<20)setOrderScrolled(false);
        }}>
          {orderTab === "Geral" && <div className="os-create-general">

              <article className="os-create-card os-create-customer">
                <div className="os-create-card-head"><span><UserRound size={15}/> Cliente</span><em>* Obrigatório</em></div>
                <div className="os-create-identity-row" aria-label="Cliente, unidade e ambiente">
                <label data-os-field="customer">Cliente<CustomerLocationSearch invalid={orderProblem?.field==="customer"} errorId={orderProblem?.field==="customer"?"os-create-error-customer":undefined} disabled={orderSaveBusy||quickSectorBusy||quickCustomerBusy||customerAddressBusy} customers={customers} structures={structures} onCreateWithPhone={canCreateCustomer&&!selectedClientId?phone=>{setQuickCustomerDraft(current=>({...current,phone}));setQuickCustomerError("");setQuickCustomerOpen(true);}:undefined} value={selectedClient} showCustomerName onClear={()=>{setSelectedClientId("");setSelectedClient("");setHierarchyLocation(null);setUnit("");setSector("");setRoom("");setCopyVisitAddressToCustomer(false);setOrderAddressOverride(null);setSelectedEquipmentIds([]);setQuickSectorOpen(false);setQuickSectorFeedback("");setCustomerAddressEditor(null);setCustomerAddressNotice("");}} onSelect={(customer,selection)=>{setCustomerAddressEditor(null);setCustomerAddressNotice("");clearOrderProblem("customer");setSelectedClientId(customer.id);setSelectedClient(customer.name);chooseModalLocation(selection);setQuickSectorOpen(false);setQuickSectorFeedback("");}} /></label>
                  <label className="os-dependent-select">Unidade / setor<select value={orderParentId} onChange={event=>{if(selectedClientData&&orderLocations){chooseModalLocation(hierarchySelection(selectedClientData,orderLocations.nodes,event.target.value));setQuickSectorOpen(false);setQuickSectorName("");setQuickSectorFeedback("");}}} disabled={!selectedClientData||orderSaveBusy||quickSectorBusy}><option value="">{selectedClientData?"Selecione a unidade de execução":"Selecione primeiro o cliente"}</option>{orderParentOptions.map(node=><option key={node.id} value={node.id}>{node.path.map(id=>orderLocations?.nodes.find(item=>item.id===id)?.name).filter(Boolean).join(" / ")} • {node.kind==="unit"?"Unidade":"Setor"}</option>)}</select></label>
                  <label className="os-dependent-select">Sala / ambiente<select value={hierarchyLocation?.roomId||""} onChange={event=>{if(selectedClientData&&orderLocations)chooseModalLocation(hierarchySelection(selectedClientData,orderLocations.nodes,event.target.value||orderParentId));}} disabled={!selectedClientData||orderSaveBusy||quickSectorBusy||!availableRooms.length}><option value="">{selectedClientData?(availableRooms.length?"Selecione a sala/ambiente":"Nenhuma sala cadastrada"):"Selecione primeiro o cliente"}</option>{availableRooms.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                </div>
                <div className="os-create-location-trail" aria-live="polite"><MapPin size={14}/><span>{[selectedClient||"Cliente não selecionado",hierarchyLocation?.sector,hierarchyLocation?.unit].filter(Boolean).join(" › ")}{!orderParentId&&orderParentOptions.length?" › Escolha a unidade, se aplicável":""}</span>{availableRooms.length>0&&<><ChevronRight size={13}/><span>{hierarchyLocation?.room||"Sala/ambiente opcional"}</span></>}</div>
                {selectedClientData&&<div className="os-create-location-actions"><button type="button" className="inline-create-link" disabled={orderSaveBusy||quickSectorBusy||quickCustomerBusy} onClick={()=>{setQuickStructureKind("Setor");setQuickSectorName("");setQuickSectorFeedback("");setQuickSectorOpen(true);}}><Plus size={12}/> Cadastrar setor</button><button type="button" className="inline-create-link" disabled={orderSaveBusy||quickSectorBusy||quickCustomerBusy} onClick={()=>{setQuickStructureKind("Unidade");setQuickSectorName("");setQuickUnitAddress({});setQuickSectorFeedback("");setQuickSectorOpen(true);}}><Plus size={12}/> Cadastrar unidade</button></div>}
                {quickSectorOpen&&<div className="order-sector-quick-create os-inline-sector"><div><span>CADASTRO DIRETO</span><b>{quickStructureKind==="Unidade"?"Nova unidade":"Novo setor"}</b><small>{quickStructureKind==="Unidade"?`Cliente: ${selectedClient} • ${sector?`Setor: ${sector}`:"vinculada diretamente ao cliente"}`:`Vinculado ao cliente principal: ${selectedClient}`}</small></div><label>Nome {quickStructureKind==="Unidade"?"da unidade":"do setor"}<input autoFocus disabled={quickSectorBusy} value={quickSectorName} onChange={event=>setQuickSectorName(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();void createSectorFromOrder();}}} placeholder={quickStructureKind==="Unidade"?"Ex.: UBS Central":"Ex.: Saúde"}/></label>{quickStructureKind==="Unidade"&&<div className="os-inline-unit-address"><CustomerAddressFields value={quickUnitAddress} onChange={patch=>setQuickUnitAddress(current=>({...current,...patch}))}/></div>}<div className="order-sector-quick-actions"><button type="button" className="outline-btn" disabled={quickSectorBusy} onClick={()=>setQuickSectorOpen(false)}>Cancelar</button><button type="button" className="primary-btn" disabled={quickSectorBusy} onClick={()=>void createSectorFromOrder()}>{quickSectorBusy?"Salvando…":"Cadastrar e selecionar"}</button></div></div>}
                {quickSectorFeedback && <div className="field-hint order-sector-feedback"><CheckCircle2 size={13}/>{quickSectorFeedback}</div>}
                {fieldProblem("customer")}
                {selectedClientData&&<div className="os-inline-customer-address os-client-summary"><span className="os-client-summary-identity"><b>{selectedClientData.name.toLocaleUpperCase("pt-BR")}</b><small>Telefone: {orderContact.phone||"Não informado"}</small></span><small>Endereço cadastrado: {selectedClientData.address?.trim()||"Não informado"}</small><button type="button" className="outline-btn" aria-expanded={Boolean(customerAddressEditor)} disabled={orderSaveBusy||customerAddressBusy||quickCustomerBusy||quickSectorBusy} onClick={()=>customerAddressEditor?(setCustomerAddressEditor(null),setCustomerAddressNotice("")):openCustomerAddressEditor()}><UserRound size={15}/> Abrir cadastro</button>{!orderContact.available&&canEditCustomerAddress&&!offlineOrderDraft&&<button type="button" className="outline-btn" disabled={orderSaveBusy||customerAddressBusy||quickCustomerBusy||quickSectorBusy} onClick={()=>openCustomerAddressEditor(true)}>Cadastrar telefone</button>}</div>}
                {customerAddressEditor&&customerAddressEditor.id===selectedClientData?.id&&<section className="os-inline-customer" aria-label="Cadastro do cliente" aria-busy={customerAddressBusy}><div><b>{selectedClientData?.name} • Cadastro do cliente</b><p>{canEditCustomerAddress&&!offlineOrderDraft?"Confira e atualize os dados sem sair da OS.":"Consulta do cadastro • edição indisponível neste momento."}</p></div><div className="os-inline-customer-actions" role="group" aria-label="Seções do cadastro" style={{display:"flex",flexWrap:"wrap",gap:6}}>{(["Cadastro","Contato","Endereço","Estrutura","Financeiro"] as const).map(tab=><button key={tab} type="button" className={customerProfileTab===tab?"primary-btn":"outline-btn"} aria-pressed={customerProfileTab===tab} onClick={()=>setCustomerProfileTab(tab)}>{tab}</button>)}</div><fieldset disabled={customerAddressBusy||!canEditCustomerAddress||offlineOrderDraft}><div className="os-create-location-grid">{customerProfileTab==="Cadastro"&&([["name","Nome"],["legalName","Razão social"],["tradeName","Nome fantasia"],["doc","CPF / CNPJ"]] as const).map(([key,label])=><label key={key}>{label}<input value={customerAddressEditor.fields[key]||""} onChange={event=>setCustomerAddressEditor(current=>current?{...current,fields:{...current.fields,[key]:event.target.value}}:null)}/></label>)}{customerProfileTab==="Contato"&&([["contact","Responsável"],["phone","Telefone"],["email","E-mail"]] as const).map(([key,label])=><label key={key}>{label}<input value={customerAddressEditor.fields[key]||""} onChange={event=>setCustomerAddressEditor(current=>current?{...current,fields:{...current.fields,[key]:event.target.value}}:null)}/></label>)}{customerProfileTab==="Endereço"&&<CustomerAddressFields value={customerAddressEditor.fields} onChange={patch=>setCustomerAddressEditor(current=>current?{...current,fields:{...current.fields,...patch}}:null)}/>}</div>{customerProfileTab==="Endereço"&&<label><input type="checkbox" checked={customerAddressEditor.useForVisit} onChange={event=>setCustomerAddressEditor(current=>current?{...current,useForVisit:event.target.checked}:null)}/> Usar este endereço no atendimento desta OS</label>}</fieldset>{customerProfileTab==="Estrutura"&&<div>{orderLocations?.nodes.length?orderLocations.nodes.map(node=><p key={node.id}>{node.name}</p>):<p>Nenhuma unidade ou setor cadastrado.</p>}<small>Para cadastrar locais, utilize Local e equipe na OS.</small></div>}{customerProfileTab==="Financeiro"&&<div><p>Situação: {selectedClientData?.financialStatus||"Liberado"}</p><small>Consulta da situação financeira. Alterações no módulo Clientes.</small></div>}<div className="os-inline-customer-actions"><button type="button" className="outline-btn" disabled={customerAddressBusy} onClick={()=>{setCustomerAddressEditor(null);setCustomerAddressNotice("");}}>Fechar cadastro</button>{canEditCustomerAddress&&!offlineOrderDraft&&<button type="button" className="primary-btn" disabled={customerAddressBusy||orderSaveBusy} onClick={()=>void saveCustomerAddressFromOrder()}>{customerAddressBusy?"Salvando…":"Salvar cadastro"}</button>}</div></section>}
                {customerAddressNotice&&<p role="status" className="field-hint">{customerAddressNotice}</p>}
                <button type="button" aria-expanded={quickCustomerOpen} className="inline-create-link" disabled={!canCreateCustomer||orderSaveBusy||quickSectorBusy||quickCustomerBusy} title={canCreateCustomer?"Cadastrar sem sair da OS":"Seu perfil não permite cadastrar clientes"} onClick={()=>{setQuickCustomerError("");setQuickCustomerOpen(value=>!value);}}><Plus size={13}/> Cadastrar cliente</button>
                {quickCustomerOpen&&<section className="os-inline-customer" aria-label="Cadastrar cliente diretamente na OS" aria-busy={quickCustomerBusy}>
                  <div><b>Novo cliente principal</b><p>Os dados da OS serão mantidos. Salve o cliente para selecioná-lo.</p></div>
                  <fieldset disabled={quickCustomerBusy}><div className="os-create-location-grid">
                    <label>Nome / Razão social • obrigatório<input autoComplete="name" value={quickCustomerDraft.name} placeholder="Nome completo ou razão social" onChange={event=>{const name=event.target.value;setQuickCustomerError("");setQuickCustomerDraft(current=>({...current,name,legalName:name,tradeName:name}));}}/></label>
                    <label>Tipo de cliente<select value={quickCustomerDraft.organizationType} onChange={event=>setQuickCustomerDraft(current=>({...current,organizationType:event.target.value as Customer["organizationType"]}))}><option>Empresa</option><option>Pessoa Física</option><option>Prefeitura</option><option>Órgão Público</option><option>Outro</option></select></label>
                    <label>CPF / CNPJ • opcional<input inputMode="numeric" value={quickCustomerDraft.doc} onChange={event=>setQuickCustomerDraft(current=>({...current,doc:event.target.value}))} placeholder="Somente números"/></label>
                    <label>Telefone<input type="tel" value={quickCustomerDraft.phone} onChange={event=>setQuickCustomerDraft(current=>({...current,phone:event.target.value}))}/></label>
                    <label>E-mail<input type="email" value={quickCustomerDraft.email} onChange={event=>setQuickCustomerDraft(current=>({...current,email:event.target.value}))}/></label>
                    <CustomerAddressFields value={quickCustomerDraft} onChange={patch=>{setQuickCustomerDraft(current=>({...current,...patch}));if(pendingNewCustomer)setOrderAddressOverride(null);}}/>
                  </div></fieldset>
                  {pendingNewCustomer&&quickCustomerMatches.length>0&&<div className="os-inline-customer-actions"><small>Encontramos possíveis cadastros existentes. Confira antes de criar:</small>{quickCustomerMatches.slice(0,8).map(item=><button type="button" key={item.id} className="outline-btn" disabled={item.status==="Inativo"||quickCustomerBusy} onClick={()=>{setSelectedClientId(item.id);setSelectedClient(item.name);chooseModalLocation(hierarchySelection(item,[]));setQuickCustomerOpen(false);setQuickCustomerError("");setOrderSaveError("");clearOrderProblem("customer");}}>{item.name} · {item.phone||item.email||"Conferir cadastro"}{item.status==="Inativo"?" · Inativo":""}</button>)}</div>}
                  {pendingNewCustomer&&<small>O cadastro será salvo junto com a OS na confirmação final. CPF/CNPJ e telefone são opcionais.</small>}
                  {quickCustomerError&&<p role="alert" className="os-inline-customer-error">{quickCustomerError}</p>}
                  <div className="os-inline-customer-actions"><button type="button" className="outline-btn" disabled={quickCustomerBusy} onClick={()=>setQuickCustomerOpen(false)}>Cancelar cadastro</button><button type="button" className="primary-btn" disabled={quickCustomerBusy||orderSaveBusy||quickSectorBusy} onClick={()=>void createCustomerFromOrder()}>{quickCustomerBusy?"Salvando cliente…":"Salvar cliente e selecionar"}</button></div>
                </section>}

              </article>
            <div className="os-create-left">
              <article className="os-create-card os-create-visit-address" aria-label="Endereço do atendimento"><div className="os-create-card-head"><span><MapPin size={15}/> Endereço do atendimento</span></div><label>Endereço do atendimento<input value={orderAddress} onChange={event=>{setOrderAddressOverride(event.target.value);setCopyVisitAddressToCustomer(false);}} placeholder="Rua, número e cidade"/>{orderAddress&&<a className="os-open-map-link" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(orderAddress)}`} target="_blank" rel="noreferrer"><MapPin size={12}/> Ver rota no Google Maps</a>}</label>{canCopyVisitAddress&&<label><input type="checkbox" checked={copyVisitAddressToCustomer} onChange={event=>setCopyVisitAddressToCustomer(event.target.checked)}/> Salvar também como endereço principal do cliente (cadastro sem endereço)</label>}</article>
              <article className="os-create-card os-create-service" data-os-field="service">
                <div className="os-create-card-head"><span><MessageCircle size={15}/> Relato do cliente</span><button type="button" className="os-create-ai" onClick={() => setDescription(improveTechnicalText(description))}><Sparkles size={13}/> Melhorar com IA</button></div>
                <label htmlFor="os-create-service-text">O que o cliente informou?</label>
                <textarea id="os-create-service-text" className="os-create-description" value={description} {...inputProblem("service")} onInput={event=>{setDescription(event.currentTarget.value);if(event.currentTarget.value.trim())clearOrderProblem("service");}} onChange={event=>setDescription(event.target.value)} placeholder="Ex.: ar-condicionado não está gelando."/>
                {fieldProblem("service")}
              </article>
        <section className="os-create-card os-create-schedule" aria-label="Data e horário do atendimento" data-compact={scheduleCollapsed}>
          <div className="os-create-schedule-summary"><span><CalendarDays size={15} aria-hidden="true"/><b>{scheduleSummary} • {tech||"Técnico a definir"}</b></span><button type="button" onClick={()=>editOrderSchedule(true)} aria-controls="os-create-schedule-fields" aria-expanded={false}>Editar data e horário</button></div>
          <div id="os-create-schedule-fields" className="os-create-schedule-fields">
            <div className="os-create-card-head"><span><CalendarDays size={15}/> Data e horário do atendimento</span>{scheduleEditing&&scheduleSummary&&orderScrolled&&<button type="button" className="os-create-schedule-close" onClick={()=>editOrderSchedule(false)}>Recolher</button>}</div>
            <div className="os-create-location-grid">
              <label data-os-field="date">Data<BrazilianScheduleInput id="os-create-date" kind="date" value={date} disabled={orderSaveBusy} {...inputProblem("date")} onValueChange={value=>{setDate(value);clearOrderProblem("date");}}/>{fieldProblem("date")}{holidayName(date)&&<small className="holiday-note" role="note">Feriado: {holidayName(date)}</small>}{tech&&technicianAbsence(employeeRecords,tech,date)&&<small className="holiday-note" role="alert">{technicianAbsence(employeeRecords,tech,date)}</small>}</label>
              <label data-os-field="time">Horário<BrazilianScheduleInput id="os-create-time" kind="time" value={time} disabled={orderSaveBusy} {...inputProblem("time")} onValueChange={value=>{setTime(value);clearOrderProblem("time");}}/>{fieldProblem("time")}{workdayWarning&&!firmWorkdayProblem&&<small className="holiday-note" role="note">{workdayWarning} Confira manualmente; o sistema não oferecerá o horário automaticamente.</small>}{firmWorkdayProblem&&<small className="holiday-note" role="alert">{firmWorkdayProblem}</small>}</label>
              <label data-os-field="technician">Técnico responsável (obrigatório para agendar)<select value={tech} {...inputProblem("technician")} onChange={event=>{setTech(event.target.value);clearOrderProblem("technician");}}><option value="">Sem técnico atribuído • salvar como rascunho</option>{employeeRecords.filter(employee => !/inativ|desligad/i.test(employee.status || "") && Boolean(employee.name?.trim())).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).map(employee => <option key={employee.id} value={employee.name}>{employee.name}{employee.employeeRole ? ` • ${employee.employeeRole}` : ""}</option>)}</select>{fieldProblem("technician")}</label>
              <label>Tipo de serviço<select value={orderServiceType} onChange={event=>setOrderServiceType(event.target.value)}><option>Manutenção preventiva (PMOC)</option><option>Manutenção corretiva</option><option>Instalação / infraestrutura</option><option>Higienização</option><option>Vistoria / orçamento</option><option>Atendimento técnico</option></select></label>
            </div>
          </div>
        </section>
              <section className="os-create-step-actions" aria-label="Serviços e produtos">
                <div className="os-create-step-actions-copy"><Boxes size={19}/><span><b>Serviços e produtos</b><small>{selectedServices.length} serviço(s) • {selectedProducts.length} produto(s)</small></span></div>
                <div className="os-create-step-actions-buttons">
                  <button type="button" onClick={()=>{setServicePickerIds(selectedCatalogIds.filter(id=>serviceRecords.some(item=>item.id===id)));setServiceSearch("");setServicePickerOpen(true);}}><Plus size={14}/> Adicionar serviço</button>
                  <button type="button" disabled={!productRecords.length} onClick={()=>{setProductPickerOpen(value=>!value);setProductSearch("");}}><Package size={14}/> {productPickerOpen?"Fechar seleção":"Adicionar produto"}</button>
                </div>
                {selectedOrderItems.length>0&&renderOrderItemRows(selectedOrderItems)}
                {renderOrderProductPicker()}
              </section>


              <details className="os-create-optional os-create-context">
                <summary><MapPin size={15} aria-hidden="true"/> Detalhes do cadastro e crédito</summary>
              <article className="os-create-card os-create-location">
                <div className="os-create-card-head"><span><MapPin size={15}/> Local e endereço do atendimento</span></div>
                {selectedClientData && <div className="os-location-lineage" aria-live="polite"><div><small>CLIENTE / PAGADOR</small><strong>{selectedClientData.name}</strong></div><div><small>SECRETARIA / ÓRGÃO</small><strong>{hierarchyLocation?.sector||"Não informado"}</strong></div><div><small>LOCAL DE EXECUÇÃO</small><strong>{hierarchyLocation?.unit||hierarchyLocation?.room||selectedClientData.address||"Endereço principal"}</strong></div></div>}
                {selectedClientData && <div className="os-client-confirm"><div><span>{selectedClientData.doc || "Documento não informado"}</span><strong className={selectedClientData.financialStatus === "Bloqueado" ? "blocked" : ""}>{selectedClientData.financialStatus || "Liberado"}</strong></div><b>{orderAddress || "Endereço principal não informado"}</b><small>{selectedClientData.contact || "Responsável não informado"} • {orderContact.phone || "Sem telefone válido • agendamento manual"}</small></div>}
                {selectedClientData && <div className={`os-credit-strip ${selectedClientData.financialStatus === "Bloqueado" ? "blocked" : ""}`}><CircleDollarSign size={16}/><span><b>Crédito</b><small>Limite R$ {(selectedClientData.creditLimit ?? 0).toLocaleString("pt-BR",{minimumFractionDigits:2})} • Lançado R$ {(selectedClientData.balancePosted ?? 0).toLocaleString("pt-BR",{minimumFractionDigits:2})}</small></span><strong>{selectedClientData.financialStatus ?? "Liberado"}</strong></div>}
              </article>

              </details>
              <details className="os-create-card os-create-optional os-create-observations">
                <summary><MessageCircle size={15} aria-hidden="true"/> Observações (opcional)</summary>
                <label className="os-create-observations-field">
                  <span>Informações complementares</span>
                  <textarea value={orderObservations} onChange={event=>setOrderObservations(event.target.value)} placeholder="Inclua detalhes úteis para o atendimento, acesso ao local ou orientação ao técnico." rows={3}/>
                </label>
              </details>
            </div>
          </div>}

          {orderTab === "Configurações" && <div className="os-create-tab-panel">
              <details className="os-create-card os-create-optional">
                <summary><Bell size={15} aria-hidden="true"/> Duração, lembretes e recorrência</summary>
                <div className="os-create-location-grid">
                  <label>Duração estimada<input type="time" value={orderEstimatedDuration} onChange={event=>setOrderEstimatedDuration(event.target.value)}/></label>
                  <label>Lembrete WhatsApp<select value={orderReminderHours} onChange={event=>setOrderReminderHours(Number(event.target.value))}><option value={2}>2 horas antes</option><option value={6}>6 horas antes</option><option value={12}>12 horas antes</option><option value={24}>24 horas antes</option><option value={48}>48 horas antes</option></select></label>
                </div>
                <label className="os-switch-row"><input type="checkbox" checked={orderPmocRepeat} onChange={event=>setOrderPmocRepeat(event.target.checked)}/><span><b>Repetir tarefa / revisão PMOC</b><small>Mantém o vínculo com a rotina periódica já existente na OS.</small></span></label>
              </details>
              <article className="os-create-card">
                <div className="os-create-card-head"><span><Tag size={15}/> Classificação do Atendimento</span></div>
                <div className="os-classification-grid">
                  <label>Tipo de serviço<select value={orderServiceType} onChange={event => setOrderServiceType(event.target.value)}><option>Manutenção preventiva (PMOC)</option><option>Manutenção corretiva</option><option>Instalação / infraestrutura</option><option>Higienização</option><option>Vistoria / orçamento</option><option>Atendimento técnico</option></select></label>
                  <label>Prioridade<select value={orderPriority} onChange={event => setOrderPriority(event.target.value as ServiceOrder["priority"])}><option>Baixa</option><option>Normal</option><option>Alta</option><option>Urgente</option></select></label>
                  <label>Checklist aplicado<select value={orderChecklist} onChange={event => setOrderChecklist(event.target.value)}><option>Diagnóstico corretivo</option><option>PMOC mensal climatização</option><option>Checklist de instalação</option><option>Higienização completa</option><option>Sem checklist inicial</option></select></label>
                  <label>Palavra-chave / Tag<input value={orderTag} onChange={event => setOrderTag(event.target.value)} placeholder="Ex.: PMOC-MUNICIPAL"/></label>
                  <label>Código externo / Nº empenho<input value={orderExternalCode} onChange={event => setOrderExternalCode(event.target.value)} placeholder="Pedido, contrato ou empenho"/></label>
                  <label>Exigência de check-in<select value={orderCheckInRequirement} onChange={event => setOrderCheckInRequirement(event.target.value)}><option>Obrigatório por GPS no local</option><option>Check-in por QR Code</option><option>Padrão do colaborador</option><option>Sem exigência adicional</option></select></label>
                </div>
              </article><article className="os-create-card">
                <div className="os-create-card-head"><span><Bell size={15}/> Automações & Notificações</span></div>
                <div className="os-automation-grid">
                  <label className="os-switch-row"><input type="checkbox" checked={orderWhatsappEnabled} onChange={event => setOrderWhatsappEnabled(event.target.checked)}/><span><b>Envio automático por WhatsApp</b><small>Ativa comunicação vinculada à OS.</small></span></label>
                  <label className="os-switch-row"><input type="checkbox" checked={orderWhatsappReminderEnabled} onChange={event => setOrderWhatsappReminderEnabled(event.target.checked)}/><span><b>Lembrete do agendamento</b><small>Usa a antecedência selecionada.</small></span></label>
                  <label className="os-switch-row"><input type="checkbox" checked={orderWhatsappStatusEnabled} onChange={event => setOrderWhatsappStatusEnabled(event.target.checked)}/><span><b>Atualizações de status</b><small>Início, andamento e conclusão.</small></span></label>
                  <label className="os-switch-row"><input type="checkbox" checked={orderNpsEnabled} onChange={event => setOrderNpsEnabled(event.target.checked)}/><span><b>Pesquisa de satisfação NPS</b><small>Disponível após conclusão e assinatura.</small></span></label>
                </div>
              </article></div>}
          {orderTab === "Equipamentos" && <div className="os-create-tab-panel">
            <article className="os-create-card">
              <div className="os-create-card-head"><span><Boxes size={15}/> Equipamentos do Atendimento</span><em>{selectedEquipmentIds.length} selecionado(s)</em></div>
              <p className="os-create-helper">São exibidos os equipamentos cadastrados para o cliente e, quando possível, filtrados pela unidade selecionada.</p>
              {orderEquipmentOptions.length ? <div className="os-equipment-picker">{orderEquipmentOptions.map(item => { const checked=selectedEquipmentIds.includes(item.id); return <label key={item.id} className={checked ? "selected" : ""}><input type="checkbox" checked={checked} onChange={() => setSelectedEquipmentIds(current => checked ? current.filter(id => id !== item.id) : [...current,item.id])}/><span className="os-equipment-picker-icon"><Wrench size={17}/></span><div><b>{item.name || item.model || "Equipamento"}</b><small>{[item.brand,item.model,item.capacityBtus ? `${item.capacityBtus} BTUs` : "",item.serialNumber ? `Série ${item.serialNumber}` : ""].filter(Boolean).join(" • ") || "Dados técnicos não informados"}</small><em>{item.installationLocation || item.equipmentUnit || unit || "Local não informado"}</em></div><CheckCircle2 size={17}/></label>})}</div> : <div className="os-create-empty"><Boxes size={22}/><b>Nenhum equipamento cadastrado para este cliente.</b><span>A OS pode ser criada normalmente e o equipamento pode ser vinculado depois na área de trabalho da ordem.</span></div>}
            </article>
          </div>}

          {orderTab === "Serviços e produtos" && <div className="os-create-tab-panel os-values-layout"><div><article className="os-create-card"><div className="os-create-card-head"><span><Wrench size={15}/> Serviços da OS</span><button type="button" className="os-create-ai" onClick={()=>{setServicePickerIds(selectedCatalogIds.filter(id=>serviceRecords.some(item=>item.id===id)));setServiceSearch("");setServicePickerOpen(true);}}><Plus size={13}/> Selecionar serviços</button></div>{selectedServices.length?renderOrderItemRows(selectedServices):<div className="os-create-empty">Use Selecionar serviços para carregar os itens cadastrados. Itens do catálogo e equipamentos são opcionais.</div>}</article>
            <article className="os-create-card os-product-selection-card">
              <div className="os-create-card-head"><span><Package size={15}/> Peças / Produtos</span><div className="os-product-picker-actions"><em>{selectedProducts.length} selecionado(s)</em><button type="button" className="os-create-ai" aria-expanded={productPickerOpen} onClick={()=>{setProductPickerOpen(value=>!value);setProductSearch("");}} disabled={!productRecords.length}><Plus size={13}/>{productPickerOpen?"Fechar seleção":"Selecionar produtos"}</button></div></div>
              {selectedProducts.length?renderOrderItemRows(selectedProducts):<div className="os-create-empty">Nenhum produto selecionado. Escolha somente as peças e materiais desta OS.</div>}
              {!productRecords.length&&<div className="os-create-empty">Nenhum produto cadastrado no catálogo.</div>}
              {renderOrderProductPicker()}
            </article></div>
          </div>}

          {orderTab === "Valores" && <div className="os-create-tab-panel os-values-summary-only">
                        <article className="os-create-card">
              <div className="os-create-card-head"><span><CircleDollarSign size={15}/> Resumo de Valores</span></div>
              <div className="os-value-summary"><span>Serviços <b>R$ {orderServicesTotal.toLocaleString("pt-BR",{minimumFractionDigits:2})}</b></span><span>Produtos / materiais <b>R$ {orderProductsTotal.toLocaleString("pt-BR",{minimumFractionDigits:2})}</b></span><label>Desconto<CurrencyInput aria-label="Desconto em reais" value={orderDiscount} onValueChange={setOrderDiscount}/></label><strong>Total da OS <b>R$ {orderTotal.toLocaleString("pt-BR",{minimumFractionDigits:2})}</b></strong></div>
              <div className="os-selected-items">{selectedOrderItems.map(item => <div key={item.id}><span><b>{item.name}</b><small>{item.kind || "Serviço"} • Qtd. {catalogQuantities[item.id] || 1}</small></span><strong>R$ {((Number(item.value)||0)*(catalogQuantities[item.id]||1)).toLocaleString("pt-BR",{minimumFractionDigits:2})}</strong></div>)}</div>
            </article>
          </div>}

          {orderTab === "Anexos" && <div className="os-create-tab-panel">
            <article className="os-create-card">
              <div className="os-create-card-head"><span><ImagePlus size={15}/> Anexos, Fotos & Evidências</span></div>
              <div className="os-execution-features"><div><Camera size={19}/><span><b>Fotos antes, durante e depois</b><small>Disponíveis na área de trabalho da OS após a criação, vinculadas ao atendimento.</small></span></div><div><MapPin size={19}/><span><b>Check-in / Check-out</b><small>{orderCheckInRequirement}. Os registros ficam associados à execução.</small></span></div><div><PenTool size={19}/><span><b>Assinaturas do cliente e técnico</b><small>Coleta disponível durante a execução da ordem.</small></span></div><div><FileText size={19}/><span><b>Documentos e relatório técnico</b><small>Após salvar, a OS poderá gerar o documento operacional e receber os registros complementares.</small></span></div></div>
              <div className="execution-notice"><ShieldCheck size={18}/><div><b>Sem perda dos campos existentes</b><small>Check-in, check-out, fotos, assinaturas, NFS-e, histórico, assistência e PMOC continuam disponíveis na área de trabalho da OS depois de salvar.</small></div></div>
            </article>
          </div>}
        </div>

        {draftNotice&&<p role="status" className={draftNotice==="error"?"os-create-local-state os-create-inline-error":"os-create-local-state"}>{draftNotice==="saved"?(draftTemporary?"Rascunho temporário nesta aba • não feche a aba antes de confirmar a OS":pendingNewCustomer?"Rascunho salvo neste aparelho • cliente e OS ainda não confirmados":"Rascunho neste aparelho • OS ainda não confirmada"):(draftFailure||"Rascunho não atualizado. Confira o armazenamento.")}</p>}
        {orderProblem&&<p role="alert" className="os-create-inline-error os-create-save-error"><strong>OS ainda não agendada.</strong> {orderProblem.message}</p>}
        {orderSaveError&&<p role="alert" className="os-create-inline-error os-create-save-error"><strong>Envio sem confirmação.</strong> {orderSaveError}</p>}
        <footer className="os-create-footer">
          <div className="os-create-footer-secondary"><button type="button" className="outline-btn os-create-cancel" onClick={requestClose}><X size={15}/>{draftNotice==="saved"?"Fechar":"Cancelar"}</button><button type="button" className="outline-btn os-create-draft-action" disabled={orderSaveBusy||quickSectorBusy||quickCustomerBusy} onClick={() => void saveNewOrder("Rascunho",true)} aria-label={offlineOrderDraft?"Guardar rascunho neste aparelho":"Salvar rascunho"}><FileText size={15}/>{orderSaveBusy?"Salvando…":offlineOrderDraft||pendingNewCustomer?"Guardar rascunho":"Salvar rascunho"}</button></div>
          <div className="os-create-footer-summary"><span className="os-create-item-count">{selectedOrderItems.length} item(ns) • {selectedEquipmentIds.length} equipamento(s)</span><strong>R$ {orderTotal.toLocaleString("pt-BR",{minimumFractionDigits:2})}</strong><button type="button" className="primary-btn os-create-schedule-action" disabled={orderSaveBusy||quickSectorBusy||quickCustomerBusy} onClick={() => void saveNewOrder("Agendada")}>{orderSaveBusy ? <><svg className="h-4 w-4 animate-spin shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg>Salvando...</> : <><CheckCircle2 size={15}/>{offlineOrderDraft?"Revisar e guardar pedido":pendingNewCustomer?"Revisar cliente e agendar":"Revisar e agendar OS"}</>}</button></div>
        </footer>
      </section>
        {reviewStatus&&<div className="os-review-overlay" role="dialog" aria-modal="true" aria-labelledby="os-review-title"><section className="os-review-card os-premium-confirmation"><header className="os-review-heading"><span className="os-review-heading-icon"><ClipboardList size={25} aria-hidden="true"/></span><div><span>CONFERÊNCIA FINAL • ORDEM DE SERVIÇO</span><h2 id="os-review-title">Confira os dados antes de salvar</h2><p>Revise as informações do atendimento antes de confirmar.</p></div></header><div className="os-review-grid"><div><small><UserRound size={17} aria-hidden="true"/> CLIENTE</small><strong>{orderClientName||"Não informado"}{pendingNewCustomer?" · novo cadastro":""}</strong></div><div><small><Building2 size={17} aria-hidden="true"/> UNIDADE / SETOR</small><strong>{[unit,sector,room].filter(Boolean).join(" • ")||"Endereço do cliente"}</strong></div><div className="wide"><small><MapPin size={17} aria-hidden="true"/> ENDEREÇO DO ATENDIMENTO</small><strong>{orderAddress||"Não informado"}</strong></div><div><small><CalendarDays size={17} aria-hidden="true"/> DATA E HORÁRIO</small><strong>{date?new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR"):"Não definida"}{reviewStatus==="Agendada"?` • ${time||"Sem horário"}`:" • Rascunho"}</strong></div><div><small><Wrench size={17} aria-hidden="true"/> TÉCNICO</small><strong>{tech||"A definir"}</strong></div><div className="wide"><small><ClipboardList size={17} aria-hidden="true"/> SERVIÇO</small><strong>{description||selectedOrderItems.map(item=>item.name).join(", ")||"Não informado"}</strong></div><div><small><Boxes size={17} aria-hidden="true"/> ITENS E EQUIPAMENTOS</small><strong>{selectedOrderItems.length} item(ns) • {selectedEquipmentIds.length} equipamento(s)</strong></div><div className="os-review-total"><small><CircleDollarSign size={17} aria-hidden="true"/> VALOR ESTIMADO</small><strong>R$ {orderTotal.toLocaleString("pt-BR",{minimumFractionDigits:2})}</strong></div></div>{reviewStatus==="Agendada"&&!orderContact.available&&<div className="os-review-warning"><b><AlertTriangle size={16}/> Agendamento sem telefone</b><small>É possível registrar a visita normalmente. O WhatsApp, lembretes e a pesquisa de satisfação ficam desativados nesta OS. Confirme o atendimento por outro meio ou volte para cadastrar o telefone.</small></div>}{reviewStatus==="Agendada"&&(()=>{const warnings=getScheduleWarnings();return <>{warnings.overlaps.length>0&&<div className="os-review-warning"><b><AlertTriangle size={16}/> Conflito de agenda</b>{warnings.overlaps.map(item=><small key={item.id}>O técnico já tem a OS {item.id} às {item.time} • {item.address||item.client}.</small>)}{!offlineOrderDraft&&warnings.nextTime?<><button type="button" className="outline-btn" onClick={()=>{if(warnings.nextTime){setTime(warnings.nextTime);setOrderSaveError("");}}}>Usar {warnings.nextTime}</button><small>Sugestão pela agenda atual. O horário só é reservado após a confirmação do banco.</small></>:<small>Escolha outro horário ou técnico antes de enviar.</small>}</div>}{warnings.travel.length>0&&<div className="os-review-warning travel"><b><MapPin size={16}/> Confira o deslocamento</b>{warnings.travel.map(({item})=><small key={item.id}>Há menos de 30 minutos entre endereços diferentes envolvendo a OS {item.id}. Confira a rota antes de confirmar.</small>)}</div>}</>;})()}<div className="os-review-actions"><button type="button" className="outline-btn" disabled={orderSaveBusy} onClick={()=>setReviewStatus(null)}><ArrowLeft size={17}/> Voltar e corrigir</button><button type="button" className="primary-btn" disabled={orderSaveBusy||(reviewStatus==="Agendada"&&getScheduleWarnings().overlaps.length>0)} onClick={()=>{const status=reviewStatus;setReviewStatus(null);if(status)void saveNewOrder(status,true);}}><CheckCircle2 size={17}/>{orderSaveBusy?"Salvando…":offlineOrderDraft?"Guardar neste aparelho":reviewStatus==="Agendada"?(pendingNewCustomer?"Cadastrar e agendar":orderContact.available?"Confirmar e agendar":"Agendar sem telefone"):"Confirmar e salvar rascunho"}</button></div></section></div>}
    </div>
    {servicePickerOpen && <div className="service-picker-layer" role="dialog" aria-modal="true" aria-label="Selecionar serviços"><button type="button" className="service-picker-backdrop" aria-label="Fechar seleção de serviços" onClick={() => setServicePickerOpen(false)}/><section className="service-picker"><header><div><span>CATÁLOGO DE SERVIÇOS</span><h3>Selecionar vários serviços</h3><p>Pesquise e marque todos os itens necessários para esta ordem.</p></div><button type="button" aria-label="Fechar" onClick={() => setServicePickerOpen(false)}><X size={17}/></button></header><label className="service-picker-search"><Search size={17}/><input autoFocus value={serviceSearch} onChange={event => setServiceSearch(event.target.value)} placeholder="Pesquisar por nome, código ou categoria..."/><small>{matchedServiceOptions.length>visibleServiceOptions.length?`Mostrando ${visibleServiceOptions.length} de ${matchedServiceOptions.length} • refine a busca`:`${visibleServiceOptions.length} resultado(s)`}</small></label><div className="service-picker-grid os-service-price-grid">{visibleServiceOptions.map(item => <label key={item.id} className={servicePickerIds.includes(item.id) ? "selected" : ""}><input type="checkbox" checked={servicePickerIds.includes(item.id)} onChange={() => setServicePickerIds(current => current.includes(item.id) ? current.filter(id => id !== item.id) : [...current, item.id])}/><span><Wrench size={17}/></span><div><b>{item.name}</b><small className="os-item-category">{item.category || "Serviço cadastrado"}</small></div><strong className="os-picker-price">R$ {(Number(item.value)||0).toLocaleString("pt-BR",{minimumFractionDigits:2})}</strong><CheckCircle2 size={16}/></label>)}</div>{!visibleServiceOptions.length && <div className="catalog-empty"><Search size={18}/><span>Nenhum serviço encontrado para esta pesquisa.</span></div>}<footer><span><b>{servicePickerIds.length}</b> serviço(s) marcado(s)</span><div><button type="button" className="outline-btn" onClick={() => setServicePickerOpen(false)}>Cancelar</button><button type="button" className="primary-btn" onClick={() => { setSelectedCatalogIds(current => [...current.filter(id => !serviceRecords.some(item => item.id === id)), ...servicePickerIds]); setServicePickerIds([]); if(servicePickerIds.length)clearOrderProblem("service");setServicePickerOpen(false); }}><CheckCircle2 size={15}/> Aplicar seleção</button></div></footer></section></div>}
  </>, document.body);

  return <div className="modal-layer" role="dialog" aria-modal="true" aria-label={title} onChange={()=>setFormDirty(true)} onInput={event=>{if(event.target instanceof HTMLElement&&event.target.isContentEditable)setFormDirty(true);}}><button className="modal-backdrop" onClick={requestClose} aria-label="Fechar janela"/><div className={`modal proar-sticky-form ${isNewCustomer ? "customer-create-modal" : ""}`}><div className="modal-head"><div><span>{isLinkedStructure ? "ESTRUTURA DO CLIENTE • LIMITE DE 20" : "CADASTRO PROAR"}</span><h2>{isLinkedStructure ? "Nova unidade, filial ou setor" : title}</h2>{isLinkedStructure && <p>Este registro será vinculado a <strong>{parentCustomer}</strong>.</p>}</div><button onClick={requestClose} aria-label="Fechar"><X size={18}/></button></div><div className="form-grid">
    {isLinkedStructure ? <>
      <label>Cliente principal<input value={parentCustomer} readOnly/></label>
      <label>Tipo de vínculo<select value={recordCategory} onChange={event => setRecordCategory(event.target.value)}><option>Unidade</option><option>Filial</option><option>Secretaria</option><option>Setor</option><option>Sala</option><option>Ambiente</option><option>Departamento</option><option>Empresa vinculada</option></select></label>
      <label className="wide">Vincular dentro de<select value={parentStructureId} onChange={event => setParentStructureId(event.target.value)}><option value="">Cliente principal (nível raiz)</option>{parentCandidates.map(item => <option key={item.id} value={item.id}>{item.name} • {item.category || "estrutura"}</option>)}</select><small>Use a estrutura imediatamente superior: Matriz → Filial/Unidade → Setor → Ambiente.</small></label>
      <div className="wide customer-auto-document"><div><span>IDENTIFICAÇÃO AUTOMÁTICA DA FILIAL</span><h3>Consultar CNPJ</h3><p>Digite o CNPJ da filial/unidade. O ProAR busca os dados cadastrais e mantém todos os campos liberados para alteração antes de salvar.</p></div></div>
      <label>CNPJ<input value={doc} onChange={event => void lookupCustomerDocument(event.target.value)} placeholder="00.000.000/0000-00" inputMode="numeric"/></label>
      {documentLookup.message && <div className={`wide document-lookup-status ${documentLookup.kind}`} role={documentLookup.kind === "error" ? "alert" : "status"} aria-live="polite" aria-busy={documentLookup.loading}>{documentLookup.loading ? "Consultando CNPJ..." : documentLookup.message}</div>}
      <label>Nome da unidade ou setor<input value={recordName} onChange={event => setRecordName(event.target.value)} placeholder="Ex.: Filial Olímpia ou Secretaria de Saúde"/></label>
      <label>Razão social<input value={legalName} onChange={event => setLegalName(event.target.value)} placeholder="Razão social vinculada"/></label>
      <label>Nome fantasia<input value={tradeName} onChange={event => {setTradeName(event.target.value); if(event.target.value.trim()) setRecordName(event.target.value);}} placeholder="Nome fantasia"/></label>
      <label>Responsável<input value={contact} onChange={event => setContact(event.target.value)} placeholder="Nome do responsável local"/></label>
      <label>Telefone / WhatsApp<input value={phone} onChange={event => setPhone(event.target.value)} placeholder="(00) 00000-0000"/></label>
      <label>E-mail<input type="email" value={customerEmail} onChange={event => setCustomerEmail(event.target.value)} placeholder="filial@empresa.com.br"/></label>
      <label>CEP<input value={zipCode} onChange={event => {setZipCode(event.target.value); setAddress(composeCustomerAddress({zipCode:event.target.value}));}} placeholder="00000-000"/></label>
      <label>Logradouro<input value={street} onChange={event => {setStreet(event.target.value); setAddress(composeCustomerAddress({street:event.target.value}));}} placeholder="Rua / Avenida"/></label>
      <label>Número<input value={addressNumber} onChange={event => {setAddressNumber(event.target.value); setAddress(composeCustomerAddress({addressNumber:event.target.value}));}}/></label>
      <label>Complemento<input value={complement} onChange={event => {setComplement(event.target.value); setAddress(composeCustomerAddress({complement:event.target.value}));}}/></label>
      <label>Bairro<input value={neighborhood} onChange={event => {setNeighborhood(event.target.value); setAddress(composeCustomerAddress({neighborhood:event.target.value}));}}/></label>
      <label>Cidade<input value={customerCity} onChange={event => {setCustomerCity(event.target.value); setAddress(composeCustomerAddress({city:event.target.value}));}}/></label>
      <label>UF<input maxLength={2} value={customerState} onChange={event => {const value=event.target.value.toUpperCase(); setCustomerState(value); setAddress(composeCustomerAddress({state:value}));}}/></label>
      <label>Inscrição Estadual<input value={stateRegistration} onChange={event => setStateRegistration(event.target.value)}/></label>
      <label>Inscrição Municipal<input value={municipalRegistration} onChange={event => setMunicipalRegistration(event.target.value)}/></label>
      <label>CNAE principal<input value={cnaeMain} onChange={event => setCnaeMain(event.target.value)}/></label>
      <label>Situação cadastral<input value={taxStatus} onChange={event => setTaxStatus(event.target.value)}/></label>
      <label className="wide">Endereço completo<input value={address} onChange={event => setAddress(event.target.value)} placeholder="CEP, rua, número, bairro, cidade e estado"/></label>
      <label>Tipo de ambiente<select value={environmentType} onChange={event => setEnvironmentType(event.target.value)}><option>Sala</option><option>Consultório</option><option>Recepção</option><option>Sala técnica</option><option>CPD</option><option>Laboratório</option><option>Farmácia</option><option>UTI</option><option>Outro</option></select></label>
      <label>Número da sala<input value={roomNumber} onChange={event => setRoomNumber(event.target.value)}/></label>
      <label>Andar<input value={floor} onChange={event => setFloor(event.target.value)}/></label>
      <label>Bloco<input value={block} onChange={event => setBlock(event.target.value)}/></label>
      <label>Responsável local<input value={localResponsible} onChange={event => setLocalResponsible(event.target.value)}/></label>
      <label>Ramal<input value={extension} onChange={event => setExtension(event.target.value)}/></label>
      <label>Criticidade<select value={criticality} onChange={event => setCriticality(event.target.value)}><option>Normal</option><option>Alta</option><option>Crítica</option></select></label>
      <label className="checkbox-field"><input type="checkbox" checked={priorityAttendance} onChange={event => setPriorityAttendance(event.target.checked)}/> Atendimento prioritário</label>
      <label className="wide">Observações<textarea value={description} onChange={event => setDescription(event.target.value)} placeholder="Informações específicas desta unidade, empresa ou setor..."/></label>
    </> : <>
      {isNewOrder ? <>
        <label>Pesquisar cliente<CustomerSearchSelect customers={customers} value={selectedClient} locationId={hierarchyLocation?.structureId} onLocationChange={chooseModalLocation} onChange={(value,selected) => { setSelectedClient(value); setHierarchyLocation(selected?hierarchySelection(customers.find(item=>item.id===selected.id)!,[]):null); setUnit(""); setSector(""); setRoom(""); setQuickSectorOpen(false); setQuickSectorFeedback(""); }} /></label>
        <label className={isMunicipalCustomer(selectedClientData)?"municipal-legacy-location":""}>Unidade / Filial<select value={unit} onChange={event => { setUnit(event.target.value); setSector(""); setRoom(""); }} disabled={!selectedClient}><option value="">{selectedClient ? "Cliente principal / Endereço principal" : "Selecione primeiro o cliente"}</option>{availableUnits.map(item => <option key={item.id} value={item.name}>{item.name} • {item.type}</option>)}</select>{selectedClient && !availableUnits.length && <small>Nenhuma unidade cadastrada. Você pode cadastrar o setor diretamente no cliente principal.</small>}</label>
        <label className={isMunicipalCustomer(selectedClientData)?"municipal-legacy-location":""}>Setor / Local de atendimento<select value={sector} onChange={event => setSector(event.target.value)} disabled={!selectedClient || !availableSectors.length}><option value="">{selectedClient ? availableSectors.length ? "Selecione o setor" : unit ? "Nenhum setor cadastrado nesta unidade" : "Nenhum setor cadastrado no cliente principal" : "Selecione primeiro o cliente"}</option>{availableSectors.map(item => <option key={item.id} value={item.name}>{item.name}</option>)}</select>{selectedClient && <button type="button" className="inline-create-link" onClick={() => { setQuickSectorOpen(value => !value); setQuickSectorFeedback(""); }}><Plus size={12}/>{availableSectors.length ? "Cadastrar novo setor" : "Cadastrar setor agora"}</button>}</label>
        {quickSectorOpen && selectedClient && <div className="wide order-sector-quick-create"><div><span>CADASTRO RÁPIDO</span><b>Novo setor / local de atendimento</b><small>{unit ? `Será vinculado à unidade ${unit}.` : "Será vinculado diretamente ao cliente principal."}</small></div><label>Nome do setor<input autoFocus value={quickSectorName} onChange={event => setQuickSectorName(event.target.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); createSectorFromOrder(); } }} placeholder="Ex.: Secretaria de Saúde, Recepção, Administrativo..."/></label><div className="order-sector-quick-actions"><button type="button" className="outline-btn" onClick={() => { setQuickSectorOpen(false); setQuickSectorName(""); }}>Cancelar</button><button type="button" className="primary-btn" disabled={!quickSectorName.trim()} onClick={createSectorFromOrder}><Plus size={13}/> Cadastrar e selecionar</button></div></div>}
        {quickSectorFeedback && <div className="wide field-hint order-sector-feedback"><CheckCircle2 size={13}/>{quickSectorFeedback}</div>}
        <label className={isMunicipalCustomer(selectedClientData)?"municipal-legacy-location":""}>Sala / Ambiente<select value={room} onChange={event => setRoom(event.target.value)} disabled={!unit}><option value="">{unit ? availableRooms.length ? "Selecione a sala (opcional)" : "Nenhuma sala cadastrada" : "Selecione uma unidade"}</option>{availableRooms.map(item => <option key={item.id} value={item.name}>{item.name} • {item.category || item.environmentType || "Ambiente"}</option>)}</select></label>
        <label>Responsável do cliente<input value={selectedClientData?.contact ?? ""} readOnly placeholder="Carregado pelo cadastro"/></label>
        <label data-os-field="contact">Telefone<input value={selectedClientData?.phone || selectedClientData?.whatsapp || ""} readOnly placeholder="Carregado pelo cadastro" {...inputProblem("contact")}/>{fieldProblem("contact")}</label>{selectedClientData && <div className={`wide credit-check ${selectedClientData.financialStatus === "Bloqueado" ? "blocked" : ""}`}><CircleDollarSign size={17}/><div><b>Crédito do cliente</b><small>Limite R$ {(selectedClientData.creditLimit ?? 0).toLocaleString("pt-BR",{minimumFractionDigits:2})} • Saldo lançado R$ {(selectedClientData.balancePosted ?? 0).toLocaleString("pt-BR",{minimumFractionDigits:2})} • Disponível R$ {Math.max(0,(selectedClientData.creditLimit ?? 0)-(selectedClientData.balancePosted ?? 0)).toLocaleString("pt-BR",{minimumFractionDigits:2})}</small></div><strong>{selectedClientData.financialStatus ?? "Liberado"}</strong></div>}
        <label className="wide">Endereço do atendimento<input value={unit ? availableUnits.find(item => item.name === unit)?.address ?? selectedClientData?.address ?? "" : selectedClientData?.address ?? ""} readOnly placeholder="Carregado pelo cadastro do cliente"/></label>
        <label>Data do atendimento<input type="date" value={date} onInput={event => setDate(event.currentTarget.value)} onChange={event => setDate(event.target.value)}/>{holidayName(date)&&<small className="holiday-note" role="note">Feriado: {holidayName(date)}</small>}</label>
        <label>Horário<input type="time" value={time} onChange={event => setTime(event.target.value)}/></label>
        <label>Técnico empenhado<select value={tech} onChange={event => setTech(event.target.value)}><option value="">Sem técnico atribuído • definir depois</option>{employeeRecords.filter(employee => employee.status !== "Inativo" && /técnico|tecnico/i.test(`${employee.employeeRole} ${employee.category}`)).map(employee => <option key={employee.id} value={employee.name}>{employee.name}</option>)}</select></label>
        <label>Prioridade<select><option>Normal</option><option>Alta</option><option>Urgente</option></select></label>
        <div className="wide order-catalog">
          <div className="execution-head"><div><span>SERVIÇOS DA ORDEM</span><h3>Itens selecionados</h3></div><div className="catalog-head-actions"><small>{selectedCatalogIds.length} selecionado(s)</small><button type="button" onClick={() => { setServicePickerIds(selectedCatalogIds); setServiceSearch(""); setServicePickerOpen(true); }}><Plus size={14}/> Adicionar serviços</button></div></div>
          {selectedServices.length ? <div className="selected-service-grid">{selectedServices.map(item => <article key={item.id}><span><Wrench size={16}/></span><div><b>{item.name}</b><small>{item.category || "Serviço cadastrado"}</small></div><button type="button" aria-label={`Remover ${item.name}`} onClick={() => setSelectedCatalogIds(current => current.filter(id => id !== item.id))}><X size={14}/></button></article>)}</div> : <div className="catalog-empty"><Wrench size={19}/><span>Nenhum serviço selecionado. Use “Adicionar serviços” para escolher vários itens.</span></div>}
          {!serviceRecords.length && <div className="catalog-empty"><Wrench size={19}/><span>Nenhum serviço cadastrado. Cadastre no menu Serviços para selecionar aqui.</span></div>}
        </div>
        <label className="wide">Descrição / solicitação<textarea value={description} onChange={event => setDescription(event.target.value)} placeholder="Descreva o atendimento, problema informado ou observações..."/></label>
        <div className="wide execution-notice"><ShieldCheck size={18}/><div><b>Execução disponível após salvar</b><small>Abra a ordem para fazer check-in, check-out, incluir fotos e recolher as duas assinaturas.</small></div></div>
      </> : isNewCustomer ? <>
        <section className="wide customer-create-section customer-create-identification">
          <header><span>01</span><div><b>Identificação do cliente</b><small>Documento e dados principais</small></div></header>
          <RegistrationAIAssistant kind="cliente" current={{name:recordName,doc,legalName,tradeName,organizationType:organizationType||"",contact,phone,email:customerEmail,zipCode,street,addressNumber,complement,neighborhood,city:customerCity,state:customerState,description}} onApply={fields=>{if(fields.doc)void lookupCustomerDocument(fields.doc);if(fields.name||fields.legalName||fields.tradeName)setRecordName(fields.name||fields.legalName||fields.tradeName||recordName);if(fields.legalName)setLegalName(fields.legalName);if(fields.tradeName)setTradeName(fields.tradeName);if(fields.organizationType&&["Empresa","Pessoa Física","Prefeitura","Órgão Público","Autarquia","Fundação","Entidade Pública","Outro"].includes(fields.organizationType))setOrganizationType(fields.organizationType as Customer["organizationType"]);if(fields.contact)setContact(fields.contact);if(fields.phone)setPhone(fields.phone);if(fields.email)setCustomerEmail(fields.email);if(fields.zipCode)setZipCode(fields.zipCode);if(fields.street)setStreet(fields.street);if(fields.addressNumber)setAddressNumber(fields.addressNumber);if(fields.complement)setComplement(fields.complement);if(fields.neighborhood)setNeighborhood(fields.neighborhood);if(fields.city)setCustomerCity(fields.city);if(fields.state)setCustomerState(fields.state.toUpperCase().slice(0,2));if(fields.description)setDescription(fields.description);const next={zipCode:fields.zipCode||zipCode,street:fields.street||street,addressNumber:fields.addressNumber||addressNumber,complement:fields.complement||complement,neighborhood:fields.neighborhood||neighborhood,city:fields.city||customerCity,state:(fields.state||customerState).toUpperCase()};if(Object.values(fields).some(Boolean))setAddress(composeCustomerAddress(next));}}/>
          <div className="customer-create-grid identity">
            <label className="text-slate-200 font-semibold text-xs doc-field">CPF ou CNPJ<input value={doc} onChange={event => void lookupCustomerDocument(event.target.value)} placeholder="CPF ou CNPJ" inputMode="numeric"/></label>
            <label className="text-slate-200 font-semibold text-xs">Tipo de pessoa<input value={personType === "PJ" ? "Pessoa Jurídica" : "Pessoa Física"} readOnly/></label>
            <label className="text-slate-200 font-semibold text-xs">Tipo de organização<select value={organizationType} onChange={event=>setOrganizationType(event.target.value as Customer["organizationType"])}><option>Empresa</option><option>Pessoa Física</option><option>Prefeitura</option><option>Órgão Público</option><option>Autarquia</option><option>Fundação</option><option>Entidade Pública</option><option>Outro</option></select></label>
            {documentLookup.message && <div className={`full document-lookup-status ${documentLookup.kind}`} role={documentLookup.kind === "error" ? "alert" : "status"} aria-live="polite" aria-busy={documentLookup.loading}>{documentLookup.loading ? "Consultando..." : documentLookup.message}</div>}
            <label className="text-slate-200 font-semibold text-xs legal-name">Razão social / Nome completo<input value={legalName || recordName} onChange={event => {setLegalName(event.target.value); if(personType==="PF") setRecordName(event.target.value);}} onBlur={event=>{const name=uppercaseRegistrationText(event.currentTarget.value);setLegalName(name);if(personType==="PF")setRecordName(name);}} placeholder="Razão social ou nome completo"/></label>
            <label className="text-slate-200 font-semibold text-xs trade-name">Nome fantasia<input value={tradeName} onChange={event => {setTradeName(event.target.value); if(personType==="PJ") setRecordName(event.target.value);}} onBlur={event=>{const name=uppercaseRegistrationText(event.currentTarget.value);setTradeName(name);if(personType==="PJ")setRecordName(name);}} placeholder="Nome fantasia"/></label>
            <label className="text-slate-200 font-semibold text-xs">Responsável<input value={contact} onChange={event => setContact(event.target.value)} placeholder="Nome do responsável"/></label>
            <label className="text-slate-200 font-semibold text-xs">Telefone / WhatsApp<input value={phone} onChange={event => setPhone(event.target.value)} placeholder="(00) 00000-0000"/></label>
            <label className="text-slate-200 font-semibold text-xs email-field">E-mail<input type="email" value={customerEmail} onChange={event => setCustomerEmail(event.target.value)} placeholder="cliente@empresa.com.br"/></label>
          </div>
        </section>
        <section className="wide customer-create-section">
          <header><span>02</span><div><b>Endereço</b><small>Localização principal do cadastro</small></div></header>
          <div className="customer-create-grid address">
            <label className="text-slate-200 font-semibold text-xs cep">CEP<input value={zipCode} onChange={event => {setZipCode(event.target.value); setAddress(composeCustomerAddress({zipCode:event.target.value}));}} placeholder="00000-000"/></label>
            <label className="text-slate-200 font-semibold text-xs street">Logradouro<input value={street} onChange={event => {setStreet(event.target.value); setAddress(composeCustomerAddress({street:event.target.value}));}}/></label>
            <label className="text-slate-200 font-semibold text-xs number">Número<input value={addressNumber} onChange={event => {setAddressNumber(event.target.value); setAddress(composeCustomerAddress({addressNumber:event.target.value}));}}/></label>
            <label className="text-slate-200 font-semibold text-xs neighborhood">Bairro<input value={neighborhood} onChange={event => {setNeighborhood(event.target.value); setAddress(composeCustomerAddress({neighborhood:event.target.value}));}}/></label>
            <label className="text-slate-200 font-semibold text-xs complement">Complemento<input value={complement} onChange={event => {setComplement(event.target.value); setAddress(composeCustomerAddress({complement:event.target.value}));}}/></label>
            <label className="text-slate-200 font-semibold text-xs city">Cidade<input value={customerCity} onChange={event => {setCustomerCity(event.target.value); setAddress(composeCustomerAddress({city:event.target.value}));}}/></label>
            <label className="text-slate-200 font-semibold text-xs state">UF<input maxLength={2} value={customerState} onChange={event => {const value=event.target.value.toUpperCase(); setCustomerState(value); setAddress(composeCustomerAddress({state:value}));}}/></label>
            <label className="text-slate-200 font-semibold text-xs full">Endereço completo<input value={address} onChange={event => { setAddress(event.target.value); setAddressValidated(false); setShowAddressMap(false); }} placeholder="Endereço consolidado para atendimento"/></label>
            <div className="full address-validation compact">
              <div><span className="map-validation-icon"><MapPin size={17}/></span><div><b>Validar localização</b><small>Confira o endereço antes de salvar.</small></div></div>
              <button type="button" disabled={!address.trim()} onClick={() => { setShowAddressMap(true); setAddressValidated(true); }}>{addressValidated ? <CheckCircle2 size={15}/> : <Search size={15}/>} {addressValidated ? "Validado" : "Validar no mapa"}</button>
              {showAddressMap && address.trim() && <div className="address-map-preview"><iframe title={`Validação de ${address}`} src={`https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade"/><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer">Ver resultado completo no Google Maps <ArrowRight size={12}/></a></div>}
            </div>
          </div>
        </section>
        {personType === "PJ" && <details className="wide customer-create-section proar-form-disclosure"><summary><span>03</span><div><b>Dados fiscais</b><small>{[stateRegistration,municipalRegistration,cnaeMain,taxStatus].filter(Boolean).length} campo(s) preenchido(s)</small></div><ChevronDown size={16}/></summary><div className="customer-create-grid fiscal">
          <label className="text-slate-200 font-semibold text-xs">Inscrição Estadual<input value={stateRegistration} onChange={event => setStateRegistration(event.target.value)}/></label><label className="text-slate-200 font-semibold text-xs">Inscrição Municipal<input value={municipalRegistration} onChange={event => setMunicipalRegistration(event.target.value)}/></label><label className="text-slate-200 font-semibold text-xs">CNAE principal<input value={cnaeMain} onChange={event => setCnaeMain(event.target.value)}/></label><label className="text-slate-200 font-semibold text-xs">Situação cadastral<input value={taxStatus} onChange={event => setTaxStatus(event.target.value)}/></label>
        </div></details>}
        <details className="wide customer-create-section proar-form-disclosure"><summary><span>{personType === "PJ" ? "04" : "03"}</span><div><b>Financeiro</b><small>{financialStatus} • crédito R$ {creditLimit.toLocaleString("pt-BR",{minimumFractionDigits:2})}</small></div><ChevronDown size={16}/></summary><div className="customer-create-grid financial">
          <label className="text-slate-200 font-semibold text-xs">Limite de crédito<input type="number" min="0" step="0.01" value={creditLimit || ""} onChange={event => setCreditLimit(Math.max(0,Number(event.target.value)||0))} placeholder="R$ 0,00"/></label>
          <label className="text-slate-200 font-semibold text-xs">Saldo lançado<input type="number" min="0" step="0.01" value={balancePosted || ""} onChange={event => setBalancePosted(Math.max(0,Number(event.target.value)||0))} placeholder="R$ 0,00"/></label>
          <label className="text-slate-200 font-semibold text-xs">Situação financeira<select value={financialStatus} onChange={event => setFinancialStatus(event.target.value as Customer["financialStatus"])}><option>Liberado</option><option>Alerta</option><option>Somente à vista</option><option>Bloqueado</option></select></label>
        </div></details>
        <details className="wide customer-create-section customer-create-notes proar-form-disclosure"><summary><span>+</span><div><b>Observações</b><small>{description.trim()?"Observações preenchidas":"Informações adicionais do cliente"}</small></div><ChevronDown size={16}/></summary><label className="text-slate-200 font-semibold text-xs">Observações<textarea value={description} onChange={event => setDescription(event.target.value)} placeholder="Informações adicionais do cliente..."/><button type="button" className="outline-btn" onClick={()=>setDescription(improveTechnicalText(description))}>✦ Melhorar com IA</button></label></details>
      </> : <>
        {isCatalogRegistration && <div className="wide kind-selector"><span>TIPO DO CADASTRO</span><label className={recordKind === "Serviço" ? "active" : ""}><input type="radio" name="record-kind" checked={recordKind === "Serviço"} onChange={() => setRecordKind("Serviço")}/><Wrench size={17}/><div><b>Serviço</b><small>Será disponibilizado nas ordens de serviço</small></div></label><label className={recordKind === "Produto" ? "active" : ""}><input type="radio" name="record-kind" checked={recordKind === "Produto"} onChange={() => setRecordKind("Produto")}/><Package size={17}/><div><b>Produto</b><small>Item físico, peça ou material de estoque</small></div></label></div>}
        {isCatalogRegistration&&<RegistrationAIAssistant kind={recordKind==="Produto"?"produto":"servico"} current={{name:recordName,description,category:recordCategory,unitOfMeasure:catalogUnit,brand:catalogBrand,model:catalogModel,sku:catalogSku,barcode:catalogBarcode}} onApply={fields=>{if(fields.name)setRecordName(fields.name);if(fields.description)setDescription(fields.description);if(fields.category)setRecordCategory(fields.category);if(fields.unitOfMeasure&&["un","serviço","m","m²","kg","l","h","kit"].includes(fields.unitOfMeasure))setCatalogUnit(fields.unitOfMeasure);if(fields.brand)setCatalogBrand(fields.brand);if(fields.model)setCatalogModel(fields.model);if(fields.sku)setCatalogSku(fields.sku);if(fields.barcode)setCatalogBarcode(fields.barcode);}}/>}
        {managementFlows[requestedModule] && <div className="wide module-form-guidance"><span><Grid2X2 size={18}/></span><div><b>Cadastro integrado de {requestedModule.toLowerCase()}</b><small>Ao salvar, o registro ficará disponível nas abas, filtros e relatórios deste fluxo.</small></div></div>}
        {requestedModule === "Compras" && <div className="wide purchase-xml-import">
          <span className="purchase-xml-icon"><FileText size={21}/></span><div><b>Importar XML da NF-e</b><small>Preenche automaticamente fornecedor, nota fiscal, itens, valores e parcelas do Contas a Pagar.</small>{xmlImportStatus && <em className={xmlImportStatus.startsWith("Não") ? "error" : "success"}>{xmlImportStatus}</em>}</div>
          <label className="xml-upload-button"><FileText size={15}/> Selecionar XML<input type="file" accept=".xml,text/xml,application/xml" onChange={event => { void importPurchaseXml(event.target.files?.[0]); event.currentTarget.value = ""; }}/></label>
        </div>}
        {requestedModule === "Compras" && xmlImported && <div className="wide xml-registration-review">
          <div className="xml-review-head"><div><span>VINCULAÇÃO DOS CADASTROS</span><h3>Fornecedor e produtos encontrados no XML</h3></div><small>Escolha um cadastro existente ou autorize a criação automática.</small></div>
          <div className="xml-supplier-link"><div><Store size={17}/><span><b>{recordClient}</b><small>{supplierDoc || "Documento não informado no XML"}</small></span></div><label>Fornecedor<select value={supplierId || "__new__"} onChange={event => { const value = event.target.value; setSupplierId(value === "__new__" ? "" : value); const existing = supplierRecords.find(item => item.id === value); if (existing) setRecordClient(existing.name); }}><option value="__new__">Cadastrar novo fornecedor</option>{supplierRecords.map(item => <option key={item.id} value={item.id}>Usar cadastro: {item.name}</option>)}</select></label></div>
          <div className="xml-product-links">{purchaseItems.map(item => <div key={item.id}><span><Package size={15}/><b>{item.description}</b></span><select value={item.productId || "__new__"} onChange={event => updatePurchaseItem(item.id, { productId: event.target.value === "__new__" ? "" : event.target.value, registerProduct: event.target.value === "__new__" })}><option value="__new__">Cadastrar novo produto</option>{catalogRecords.filter(product => (product.kind || "Serviço") === "Produto").map(product => <option key={product.id} value={product.id}>Usar: {product.name}</option>)}</select></div>)}</div>
        </div>}
        {requestedModule === "Compras" && <div className="wide purchase-editor">
          <div className="purchase-editor-head"><div><span>ITENS DA COMPRA</span><h3>Produtos e materiais</h3></div><button type="button" onClick={addPurchaseItem}><Plus size={14}/> Adicionar item</button></div>
          <div className="purchase-item-labels"><span>DESCRIÇÃO DO ITEM</span><span>QUANTIDADE</span><span>VALOR UNITÁRIO</span><span>SUBTOTAL</span><span/></div>
          <div className="purchase-items">{purchaseItems.map(item => <div className="purchase-item-row" key={item.id}>
            <input value={item.description} onChange={event => updatePurchaseItem(item.id, { description: event.target.value })} placeholder="Produto, peça ou material"/>
            <input type="number" min="0.01" step="0.01" value={item.quantity} onChange={event => updatePurchaseItem(item.id, { quantity: Math.max(0, Number(event.target.value)) })}/>
            <input type="number" min="0" step="0.01" value={item.unitValue || ""} onChange={event => updatePurchaseItem(item.id, { unitValue: Math.max(0, Number(event.target.value)) })} placeholder="R$ 0,00"/>
            <b>R$ {(item.quantity * item.unitValue).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</b>
            <button type="button" className="danger" disabled={purchaseItems.length === 1} onClick={() => removePurchaseItem(item.id)} aria-label="Excluir item"><Trash2 size={14}/></button>
          </div>)}</div>
          <div className="purchase-total"><span>{purchaseItems.filter(item => item.description.trim()).length} item(ns)</span><div><small>TOTAL DA COMPRA</small><strong>R$ {purchaseTotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</strong></div></div>
        </div>}
        {requestedModule === "Compras" && <div className="wide purchase-payment">
          <div className="purchase-payment-title"><span><CreditCard size={18}/></span><div><b>Condição de pagamento</b><small>Compras a prazo serão lançadas automaticamente em Contas a Pagar.</small></div></div>
          <div className="payment-type-options"><label className={paymentType === "À vista" ? "active" : ""}><input type="radio" name="purchase-payment-type" checked={paymentType === "À vista"} onChange={() => { setPaymentType("À vista"); setInstallments(1); setPaymentInstallments([]); }}/><b>À vista</b><small>Um único pagamento</small></label><label className={paymentType === "A prazo" ? "active" : ""}><input type="radio" name="purchase-payment-type" checked={paymentType === "A prazo"} onChange={() => { setPaymentType("A prazo"); setPaymentInstallments([]); }}/><b>A prazo</b><small>Gerar parcelas no financeiro</small></label></div>
          <div className="purchase-payment-fields"><label>Forma de pagamento<select value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)}><option>PIX</option><option>Boleto</option><option>Transferência bancária</option><option>Cartão de crédito</option><option>Cheque</option><option>Dinheiro</option><option>Outros</option></select></label>{paymentType === "A prazo" && <><label>Número de parcelas<input type="number" min="1" max="48" value={installments} onChange={event => { setInstallments(Math.max(1, Math.min(48, Number(event.target.value)))); setPaymentInstallments([]); }}/></label><label>Primeiro vencimento<input type="date" value={firstDueDate} onChange={event => { setFirstDueDate(event.target.value); setPaymentInstallments([]); }}/></label><div className="installment-preview"><small>{paymentInstallments.length ? "PARCELAS IMPORTADAS DO XML" : "VALOR ESTIMADO POR PARCELA"}</small><b>{paymentInstallments.length ? `${paymentInstallments.length} vencimento(s)` : `R$ ${(purchaseTotal / Math.max(installments, 1)).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`}</b></div></>}</div>
        </div>}
        {isEquipmentRegistration && <div className="wide module-form-guidance"><span><Boxes size={18}/></span><div><b>Cadastro técnico do equipamento</b><small>Vincule o equipamento ao cliente e registre os dados usados nas ordens de serviço e no histórico de manutenção.</small></div></div>}
        {isEquipmentRegistration && <>
          <section className="wide equipment-label-reader">
            <div className="equipment-label-reader-head"><div><span>FOTO / ETIQUETA DO EQUIPAMENTO</span><h3>Leitura técnica assistida por IA</h3><p>A foto original fica vinculada ao cadastro. Revise os dados antes de aplicar.</p></div><Sparkles size={20}/></div>
            <div className="equipment-label-reader-content">
              <div className={`equipment-label-preview ${equipmentLabel ? "has-image" : ""}`}>{equipmentLabel ? <img src={equipmentLabel.dataUrl} alt="Etiqueta técnica anexada"/> : <><ImageIcon size={28}/><span>Pré-visualização da etiqueta</span></>} </div>
              <div className="equipment-label-actions"><input ref={cameraFileRef} className="visually-hidden" type="file" accept="image/*" capture="environment" onChange={event => { readEquipmentLabel(event.target.files?.[0]); event.currentTarget.value = ""; }}/><input ref={labelFileRef} className="visually-hidden" type="file" accept="image/*" onChange={event => { readEquipmentLabel(event.target.files?.[0]); event.currentTarget.value = ""; }}/><button type="button" className="outline-btn" onClick={() => cameraFileRef.current?.click()}><Camera size={15}/> Tirar foto</button><button type="button" className="outline-btn" onClick={() => labelFileRef.current?.click()}><ImagePlus size={15}/> Anexar imagem</button><button type="button" className="primary-btn" disabled={!equipmentLabel || labelReading} onClick={() => void analyseEquipmentLabel()}><Sparkles size={15}/> {labelReading ? "Analisando etiqueta..." : "Preencher com IA"}</button>{equipmentLabel && <small>{equipmentLabel.name} • imagem será salva no cadastro</small>}{labelError && <em>{labelError}</em>}</div>
            </div>
          </section>
          <label>Cliente<CustomerSearchSelect customers={customers} value={recordClient} customerIdValue={hierarchyLocation?.customerId||initialEquipmentSeed?.customerId} locationId={hierarchyLocation?.structureId} onLocationChange={chooseModalLocation} onChange={(value,selected) => {setRecordClient(value);setHierarchyLocation(selected?hierarchySelection(customers.find(item=>item.id===selected.id)!,[]):null);}} /></label>{initialEquipmentSeed&&<small className="wide">Equipamento vinculado à {initialEquipmentSeed.orderId} após salvar. Confirme cliente, local e dados reais da etiqueta.</small>}
          <label>Unidade / filial / setor<input value={equipmentUnit} onChange={event => setEquipmentUnit(event.target.value)} placeholder="Ex.: Matriz, Filial Olímpia, Sala administrativa"/></label>
          <label>Nome / identificação<input value={recordName} onChange={event => setRecordName(event.target.value)} placeholder="Ex.: Ar-condicionado Recepção"/></label>
          <label>Tipo de equipamento<select value={equipmentType} onChange={event => setEquipmentType(event.target.value)}><option value="">Selecione o tipo confirmado</option><option>Split Hi Wall</option><option>Split Inverter</option><option>Cassete</option><option>Piso Teto</option><option>Multi Split</option><option>VRF</option><option>Janela</option><option>Self Contained</option><option>Chiller</option><option>Fan Coil</option><option>Exaustor</option><option>Outro</option></select></label>
          <label>Marca<input value={catalogBrand} onChange={event=>setCatalogBrand(event.target.value)} placeholder="Ex.: Carrier, Midea, TCL"/></label>
          <label>Modelo<input value={catalogModel} onChange={event=>setCatalogModel(event.target.value)} placeholder="Modelo / referência"/></label>
          <label>Capacidade (BTUs)<input type="number" min="0" step="1000" value={capacityBtus} onChange={event=>setCapacityBtus(event.target.value)} placeholder="Ex.: 12000"/></label>
          <label>Número de série<input value={serialNumber} onChange={event=>setSerialNumber(event.target.value)} placeholder="Número de série do equipamento"/></label>
          <label>Tensão<select value={voltage} onChange={event=>setVoltage(event.target.value)}><option>127V</option><option>220V</option><option>220V Trifásico</option><option>380V Trifásico</option></select></label>
          <label>Fluido refrigerante<select value={refrigerant} onChange={event=>setRefrigerant(event.target.value)}><option>R22</option><option>R410A</option><option>R32</option><option>R454B</option><option>Outro</option></select></label>
          <label>Frequência<input value={frequency} onChange={event=>setFrequency(event.target.value)} placeholder="Ex.: 60 Hz"/></label>
          <label>Corrente<input value={currentDraw} onChange={event=>setCurrentDraw(event.target.value)} placeholder="Ex.: 5,2 A"/></label>
          <label>Potência<input value={power} onChange={event=>setPower(event.target.value)} placeholder="Ex.: 1.150 W"/></label>
          <label>Carga de refrigerante<input value={refrigerantCharge} onChange={event=>setRefrigerantCharge(event.target.value)} placeholder="Ex.: 0,62 kg"/></label>
          <label>Data de fabricação<input value={manufactureDate} onChange={event=>setManufactureDate(event.target.value)} placeholder="Conforme etiqueta"/></label>
          <label>Código / referência fabricante<input value={manufacturerCode} onChange={event=>setManufacturerCode(event.target.value)} placeholder="Código da etiqueta"/></label>
          <label>Local de instalação<input value={installationLocation} onChange={event=>setInstallationLocation(event.target.value)} placeholder="Ex.: Recepção / Sala Financeiro"/></label>
          <label>Data de instalação<input type="date" value={installationDate} onChange={event=>setInstallationDate(event.target.value)}/></label>
          <label>Próxima preventiva<input type="date" value={nextMaintenanceDate} onChange={event=>setNextMaintenanceDate(event.target.value)}/></label>
          <label>Garantia (meses)<input type="number" min="0" value={catalogWarranty} onChange={event=>setCatalogWarranty(event.target.value)} placeholder="Ex.: 12"/></label>
        </>}
        {requestedModule === "Obras" ? <>
          <div className="wide work-form-intro"><span><Building2 size={20}/></span><div><b>Cadastro e planejamento da obra</b><small>Centralize cliente, localização, responsável técnico, orçamento, prazo e evolução da execução.</small></div></div>
          <label>Nome da obra<input value={recordName} onChange={event => setRecordName(event.target.value)} placeholder="Ex.: Residencial Jardim Imperial"/></label>
          <label>Cliente<CustomerSearchSelect customers={customers} value={recordClient} locationId={hierarchyLocation?.structureId} onLocationChange={chooseModalLocation} onChange={(value,selected) => {setRecordClient(value);setHierarchyLocation(selected?hierarchySelection(customers.find(item=>item.id===selected.id)!,[]):null);}} /></label>
          <label className="wide">Endereço da obra<input value={workAddress} onChange={event => setWorkAddress(event.target.value)} placeholder="Rua, número, bairro, cidade e estado"/></label>
          <label>Quadra / casa / lote<input value={blockLot} onChange={event => setBlockLot(event.target.value)} placeholder="Ex.: Quadra B • Lote 18"/></label>
          <label>Engenheiro / responsável<input value={engineer} onChange={event => setEngineer(event.target.value)} placeholder="Nome do responsável técnico"/></label>
        <label>Situação<select value={recordStatus} onChange={event => setRecordStatus(event.target.value)}>{moduleStatuses.Obras.map(status => <option key={status}>{status}</option>)}</select></label>
          <label>Orçamento previsto<input type="number" min="0" step="0.01" value={recordValue} onChange={event => setRecordValue(event.target.value)} placeholder="R$ 0,00"/></label>
          <label>Data de início<input type="date" value={date} onChange={event => setDate(event.target.value)}/></label>
          <label>Previsão de conclusão<input type="date" value={endDate} onChange={event => setEndDate(event.target.value)}/></label>
          <label>Progresso inicial (%)<input type="number" min="0" max="100" value={progress} onChange={event => setProgress(Math.min(100, Math.max(0, Number(event.target.value))))}/></label>
          <label>Comissão do responsável (%)<input type="number" min="0" max="100" step="0.1" value={commission || ""} onChange={event => setCommission(Math.min(100, Math.max(0, Number(event.target.value))))} placeholder="Opcional"/></label>
          <label>Centro de custo / tipo<input value={recordCategory} onChange={event => setRecordCategory(event.target.value)} placeholder="Ex.: Infraestrutura frigorígena"/></label>
          <label className="wide">Escopo e observações<textarea value={description} onChange={event => setDescription(event.target.value)} placeholder="Descreva o escopo, etapas, materiais, equipe e observações da obra..."/></label>
        </> : <>
        <label>{requestedModule === "Compras" ? "Produto, material ou pedido" : requestedModule === "Financeiro" ? "Descrição do lançamento" : requestedModule === "Fornecedores" ? "Razão social / Nome fantasia" : requestedModule === "Funcionários" ? "Nome completo do funcionário" : "Nome / identificação"}<input value={recordName} onChange={event => setRecordName(event.currentTarget.value)} onBlur={event=>{if(isCatalogRegistration&&recordKind==="Produto")setRecordName(uppercaseRegistrationText(event.currentTarget.value));}} placeholder={requestedModule === "Funcionários" ? "Nome completo" : "Digite o nome do registro"}/></label>
        {isCatalogRegistration ? null : requestedModule === "Orçamentos" ? <label>Cliente cadastrado<CustomerSearchSelect customers={customers} value={recordClient} locationId={hierarchyLocation?.structureId} onLocationChange={chooseModalLocation} onChange={(value,selected) => {setRecordClient(value);setHierarchyLocation(selected?hierarchySelection(customers.find(item=>item.id===selected.id)!,[]):null);}} /></label> : requestedModule === "Funcionários" ? <label>Função / cargo<input value={recordCategory} onChange={event => setRecordCategory(event.target.value)} placeholder="Ex.: Técnico de climatização"/></label> : <label>{requestedModule === "Compras" ? "Fornecedor" : requestedModule === "Financeiro" ? "Cliente ou fornecedor" : requestedModule === "Fornecedores" ? "Responsável comercial" : "Cliente / responsável"}<input value={recordClient} onChange={event => setRecordClient(event.target.value)} placeholder="Nome relacionado ao cadastro"/></label>}
        {!isCatalogRegistration && <label>{requestedModule === "Fornecedores" ? "CNPJ / CPF" : requestedModule === "Funcionários" ? "CPF / documento" : "Código / documento"}<input value={doc} onChange={event=>setDoc(event.target.value)} placeholder="Código, CPF, CNPJ ou número interno"/></label>}
        {requestedModule==="Financeiro"&&<label>Tipo de lançamento<select aria-label="Tipo de lançamento" required value={financeTransactionType} onChange={event=>setFinanceTransactionType(event.target.value as ""|"Pagar"|"Receber")}><option value="">Selecione pagar ou receber</option><option value="Pagar">Conta a pagar</option><option value="Receber">Conta a receber</option></select></label>}
        <label>Situação<select value={recordStatus} onChange={event => setRecordStatus(event.target.value)}>{(moduleStatuses[requestedModule] ?? ["Ativo", "Pendente", "Concluído", "Inativo"]).map(status => <option key={status}>{status}</option>)}</select></label>
        {requestedModule === "Funcionários" ? <><div className="wide"><EmployeeSignatureEditor value={employeeSignature} onChange={setEmployeeSignature} onProcessing={setEmployeeSignatureBusy}/></div><label>Cargo / Função<input value={newEmployeeJobTitle} maxLength={70} onChange={event=>setNewEmployeeJobTitle(event.target.value)} placeholder="Ex.: Técnico de Campo"/></label><label>Perfil de acesso<select value={employeeRole} onChange={event => applyEmployeeRole(event.target.value)}>{EMPLOYEE_ACCESS_PROFILES.map(profile=><option key={profile} value={employeeAccessRole(profile)}>{profile}</option>)}</select></label><label>Nome de usuário<input autoComplete="off" value={employeeUsername} onChange={event => { const value = event.currentTarget.value.toLocaleLowerCase("pt-BR").replace(/\s+/g, "."); setEmployeeUsername(value); setRecordClient(value); }} placeholder="Ex.: tiago.viana"/></label><label>Senha de acesso<input type="password" autoComplete="new-password" value={employeePassword} onChange={event => setEmployeePassword(event.currentTarget.value)} placeholder="Crie uma senha segura" minLength={10} aria-describedby="employee-create-password-help" aria-invalid={Boolean(employeePassword&&employeePasswordIssue(employeePassword,employeePassword))}/><small id="employee-create-password-help">Use 10 ou mais caracteres, incluindo letra maiúscula, minúscula e número. A senha não será exibida após salvar.</small>{employeePassword&&employeePasswordIssue(employeePassword,employeePassword)&&<span className="employee-create-password-error" role="alert">{employeePasswordIssue(employeePassword,employeePassword)?.message}</span>}</label></> : <label>{requestedModule === "Financeiro" ? "Categoria / centro de custo" : requestedModule === "Compras" ? "Categoria da compra" : "Categoria / centro de custo"}<input value={recordCategory} onChange={event => setRecordCategory(event.target.value)} placeholder="Ex.: Materiais de serviço"/></label>}
        <label>{requestedModule === "Funcionários" ? "Comissão / valor de referência" : requestedModule === "Compras" ? "Valor total calculado" : isCatalogRegistration ? "Preço de venda" : "Valor total"}<input type="number" min="0" step="0.01" readOnly={requestedModule === "Compras"} value={requestedModule === "Compras" ? purchaseTotal : recordValue} onChange={event => setRecordValue(event.target.value)} placeholder="R$ 0,00"/></label>
        {isCatalogRegistration&&<ProductPriceTableFields prices={catalogTablePrices} valueChanged={setCatalogTablePrices}/>}
        {isCatalogRegistration && <>{recordKind === "Produto" && <label>Grupo do produto<input value={catalogProductGroup} onChange={event=>setCatalogProductGroup(event.target.value)} placeholder="Ex.: Tubulação e conexões"/></label>}<label>Preço de custo<input type="number" min="0" step="0.01" value={recordCost} onChange={event => setRecordCost(event.target.value)} placeholder="R$ 0,00"/></label><CatalogCostComposer key={recordKind} costRates={costRates} kind={recordKind==="Produto"?"Produto":"Serviço"} technicalSheet={catalogTechnicalSheet} products={catalogRecords} estimatedMinutes={Number(catalogEstimatedMinutes)||0} baseCost={Number(recordCost)||0} currentPrice={Number(recordValue)||0} initialLines={catalogCostComposition?.costLines} initialTax={catalogCostComposition?.costTaxPercent} initialMargin={catalogCostComposition?.costMarginPercent} initialFee={catalogCostComposition?.costCardFeePercent} initialExpense={catalogCostComposition?.costExpensePercent} onCompositionChange={(lines,tax,margin,fee,expense)=>setCatalogCostComposition({costLines:lines,costTaxPercent:tax,costMarginPercent:margin,costCardFeePercent:fee,costExpensePercent:expense})} onApply={(cost,price)=>{setRecordCost(String(cost));setRecordValue(String(price));}}/><label>Código interno / SKU<input value={catalogSku} onChange={event=>setCatalogSku(event.target.value)} placeholder="Ex.: PRO-12000-TCL"/></label><label>Código de barras<input value={catalogBarcode} onChange={event=>setCatalogBarcode(event.target.value)} placeholder="EAN / GTIN"/></label><label>Marca<input value={catalogBrand} onChange={event=>setCatalogBrand(event.target.value)} placeholder="Ex.: Carrier, Midea, TCL"/></label><label>Modelo<input value={catalogModel} onChange={event=>setCatalogModel(event.target.value)} placeholder="Modelo / referência"/></label><label>Fornecedor principal<input value={catalogSupplier} onChange={event=>setCatalogSupplier(event.target.value)} placeholder="Fornecedor preferencial"/></label>{recordKind === "Produto" ? <><label>Estoque atual<input type="number" min="0" step="0.001" value={catalogStockCurrent} onChange={event=>setCatalogStockCurrent(event.target.value)} placeholder="0"/></label><label>Estoque mínimo<input type="number" min="0" step="0.001" value={catalogStockMin} onChange={event=>setCatalogStockMin(event.target.value)} placeholder="0"/></label><label>Estoque máximo<input type="number" min="0" step="0.001" value={catalogStockMax} onChange={event=>setCatalogStockMax(event.target.value)} placeholder="0"/></label><label>Localização no estoque<input value={catalogStockLocation} onChange={event=>setCatalogStockLocation(event.target.value)} placeholder="Ex.: Prateleira A-03"/></label></> : <label>Tempo estimado (minutos)<input type="number" min="0" value={catalogEstimatedMinutes} onChange={event=>setCatalogEstimatedMinutes(event.target.value)} placeholder="Ex.: 120"/></label>}{recordKind === "Produto" ? <><label>NCM<input value={catalogNcm} onChange={event=>setCatalogNcm(event.target.value.replace(/\D/g,"").slice(0,8))} placeholder="8 dígitos"/></label><label>CEST<input value={catalogCest} onChange={event=>setCatalogCest(event.target.value.replace(/\D/g,"").slice(0,7))} placeholder="Quando aplicável"/></label><label>CFOP padrão<input value={catalogCfop} onChange={event=>setCatalogCfop(event.target.value.replace(/\D/g,"").slice(0,4))} placeholder="Ex.: 5102"/></label><label>CST<input value={catalogCst} onChange={event=>setCatalogCst(event.target.value)} placeholder="Conforme regime"/></label><label>CSOSN<input value={catalogCsosn} onChange={event=>setCatalogCsosn(event.target.value)} placeholder="Simples Nacional"/></label><label>Origem da mercadoria<select value={catalogTaxOrigin} onChange={event=>setCatalogTaxOrigin(event.target.value)}>{["0 - Nacional","1 - Estrangeira importação direta","2 - Estrangeira mercado interno","3 - Nacional >40% importação","4 - Nacional processos básicos","5 - Nacional <=40% importação","6 - Estrangeira sem similar","7 - Estrangeira mercado interno sem similar","8 - Nacional >70% importação"].map(value=><option key={value}>{value}</option>)}</select></label><label>Preço de atacado por quantidade<input type="number" min="0" step="0.01" value={catalogWholesalePrice} onChange={event=>setCatalogWholesalePrice(event.target.value)} placeholder="R$ 0,00 • opcional"/></label><label>Quantidade mínima para atacado<input type="number" min="0.001" step="0.001" value={catalogWholesaleMinimumQuantity} onChange={event=>setCatalogWholesaleMinimumQuantity(event.target.value)} placeholder="Ex.: 10"/></label></> : <><label>Código do serviço<input value={catalogServiceCode} onChange={event=>setCatalogServiceCode(event.target.value)} placeholder="Código municipal/nacional"/></label><label>ISS padrão (%)<input type="number" min="0" max="100" step="0.01" value={catalogIssRate} onChange={event=>setCatalogIssRate(event.target.value)} placeholder="Ex.: 3,00"/></label></>}
        <CatalogTechnicalSheetEditor value={catalogTechnicalSheet} options={catalogRecords} onChange={setCatalogTechnicalSheet}/>
<label>Garantia (meses)<input type="number" min="0" value={catalogWarranty} onChange={event=>setCatalogWarranty(event.target.value)} placeholder="Ex.: 3"/></label><label>Unidade de medida<select value={catalogUnit} onChange={event=>setCatalogUnit(event.target.value)}><option>un</option><option>serviço</option><option>m</option><option>m²</option><option>kg</option><option>l</option><option>h</option><option>kit</option></select></label></>}

        {!isCatalogRegistration && <label>{requestedModule === "Funcionários" ? "Telefone / WhatsApp" : "Telefone / contato"}<input value={phone} onChange={event=>setPhone(event.target.value)} placeholder="(00) 00000-0000"/></label>}<label>{requestedModule === "Funcionários" ? "Data de admissão" : requestedModule === "Compras" ? "Previsão de entrega" : requestedModule === "Financeiro" ? "Data de vencimento" : "Data"}<input type="date" value={date} onChange={event => setDate(event.target.value)}/></label>
        {requestedModule === "Funcionários" && <div className="wide permission-matrix"><div className="permission-head"><div><span>MATRIZ DE PERMISSÕES</span><h3>Acesso por módulo</h3></div><small>O menu e as ações respeitam o perfil selecionado.</small></div><div className="permission-table"><div className="permission-row permission-labels"><b>MÓDULO</b>{permissionActions.map(action => <b key={action}>{action}</b>)}</div>{permissionModules.map(module => <div className="permission-row" key={module}><strong>{module}</strong>{permissionActions.map(action => <label key={action}><input type="checkbox" checked={employeePermissions[module]?.includes(action) ?? false} onChange={() => togglePermission(module, action)}/><span/></label>)}</div>)}</div></div>}
        {isCatalogRegistration&&<div className="wide catalog-image-editor">
  <div className="catalog-image-preview has-image"><ProductCatalogImage record={{name:recordName,description,kind:recordKind,category:recordCategory,catalogImage:catalogImage?.dataUrl}} preview/></div>
  <div><b>Foto própria do {recordKind==="Produto"?"produto":"serviço"}</b><small>{recordKind==="Produto"?"Você pode cadastrar uma foto do produto exato. Quando disponível, o ProAR mostra uma foto de referência.":"JPG, PNG ou WEBP. A imagem é redimensionada e otimizada automaticamente."}</small><div className="catalog-image-actions"><label className="outline-btn"><ImagePlus size={14}/>{catalogImageBusy?"Processando...":catalogImage?"Trocar foto":"Selecionar foto"}<input type="file" accept="image/*" disabled={catalogImageBusy} onChange={event=>void uploadNewCatalogImage(event.target.files?.[0])}/></label>{catalogImage&&<button type="button" className="outline-btn danger" onClick={()=>setCatalogImage(null)}><Trash2 size={14}/> Remover</button>}</div>{catalogImageError&&<em>{catalogImageError}</em>}</div>
</div>}
<label className="wide">Descrição / observações<textarea value={description} onChange={event => setDescription(event.target.value)} onBlur={event=>{if(isCatalogRegistration&&recordKind==="Produto")setDescription(uppercaseRegistrationText(event.currentTarget.value));}} placeholder={requestedModule === "Funcionários" ? "Observações internas sobre o funcionário..." : "Inclua os detalhes deste cadastro..."}/>{isCatalogRegistration && <button type="button" className="outline-btn" onClick={()=>setDescription(improveTechnicalText(description))}>✦ Melhorar com IA</button>}</label>
        </>}
      </>}
    </>}
  </div><div className="modal-actions"><button className="outline-btn" onClick={requestClose}>Cancelar</button><button className="primary-btn" disabled={formSaving || employeeSignatureBusy || (isNewOrder ? !selectedClient || !tech || !date || selectedClientData?.financialStatus === "Bloqueado" : isNewCustomer ? !recordName || !address.trim() || !addressValidated : requestedModule === "Compras" ? !recordName || !recordClient || !purchaseItems.some(item => item.description.trim() && item.quantity > 0) || purchaseTotal <= 0 || (paymentType === "A prazo" && !firstDueDate) : requestedModule === "Obras" ? !recordName || !recordClient || !workAddress : requestedModule === "Equipamentos" ? !recordName || !recordClient || !equipmentType : requestedModule === "Financeiro" ? !recordName || !financeTransactionType : requestedModule === "Funcionários" ? !recordName || !employeeUsername.trim() || !employeePassword || Boolean(employeePasswordIssue(employeePassword,employeePassword)) : (!isLinkedStructure && !recordName))} onClick={() => void submitModalRecord({ title, transactionType:requestedModule==="Financeiro"?financeTransactionType||undefined:undefined, name: recordName, client: isNewOrder ? selectedClient : recordClient, doc, contact, phone, personType, organizationType, legalName: legalName || (personType === "PF" ? recordName : ""), tradeName: tradeName || (personType === "PJ" ? recordName : ""), email: customerEmail, zipCode, street, addressNumber, complement, neighborhood, city: customerCity, state: customerState, stateRegistration, municipalRegistration, cnaeMain, taxStatus, creditLimit, balancePosted, financialStatus, address: isNewOrder ? (unit ? availableUnits.find(item => item.name === unit)?.address ?? selectedClientData?.address ?? "" : selectedClientData?.address ?? "") : address, unit, tech, date, time, description, status: recordStatus, value: requestedModule === "Compras" ? purchaseTotal : Number(recordValue) || 0, category: recordCategory, productGroup: catalogProductGroup, kind: recordKind, catalogItems: catalogRecords.filter(item => selectedCatalogIds.includes(item.id)).map(item => ({ id: item.id, name: item.name, kind: item.kind || "Serviço" })), purchaseItems: purchaseItems.filter(item => item.description.trim() && item.quantity > 0), paymentType, paymentMethod, installments: paymentType === "A prazo" ? Math.max(1, installments) : 1, firstDueDate, paymentInstallments, xmlImported, invoiceNumber: xmlImported ? xmlInvoiceNumber : undefined, invoiceSeries: xmlImported ? xmlInvoiceSeries : undefined, supplierDoc, supplierId, registerSupplier: xmlImported && !supplierId, engineer, workAddress, blockLot, endDate, progress, commission, cost: Number(recordCost) || 0, ...(isCatalogRegistration?catalogCostComposition:undefined), sku: catalogSku, barcode: catalogBarcode, brand: catalogBrand, model: catalogModel, supplier: catalogSupplier, stockCurrent: Number(catalogStockCurrent)||0, stockMin: Number(catalogStockMin)||0, stockMax: Number(catalogStockMax)||0, stockLocation: catalogStockLocation, warrantyMonths: Number(catalogWarranty)||0, estimatedMinutes: Number(catalogEstimatedMinutes)||0, unitOfMeasure: catalogUnit, ncm:catalogNcm, cest:catalogCest, cfop:catalogCfop, cst:catalogCst, csosn:catalogCsosn, taxOrigin:catalogTaxOrigin, serviceCode:catalogServiceCode, issRate:Number(catalogIssRate)||0, tablePrices:Object.keys(catalogTablePrices).length?catalogTablePrices:undefined, wholesalePrice:catalogWholesalePrice ? Number(catalogWholesalePrice) : undefined, wholesaleMinimumQuantity:catalogWholesaleMinimumQuantity ? Number(catalogWholesaleMinimumQuantity) : undefined, technicalSheet:catalogTechnicalSheet.filter(line=>line.productId&&line.quantityPerUnit>0), employeeRole, employeeJobTitle:newEmployeeJobTitle, employeePermissions, employeeUsername, employeePassword, employeeSignature, equipmentType, capacityBtus: Number(capacityBtus)||0, serialNumber, voltage, refrigerant, frequency, current: currentDraw, power, refrigerantCharge, manufactureDate, manufacturerCode, equipmentLabelImage: equipmentLabel?.dataUrl, equipmentLabelImageName: equipmentLabel?.name, equipmentLabelHistory: equipmentLabel ? [`Etiqueta cadastrada em ${new Date().toLocaleDateString("pt-BR")} por Usuário atual`] : [], catalogImage:catalogImage?.dataUrl, catalogImageName:catalogImage?.name, catalogImageUpdatedAt:catalogImage?new Date().toISOString():undefined, installationLocation, installationDate, nextMaintenanceDate, equipmentUnit, parentId: parentStructureId || undefined, parentUnit: parentStructures.find(item => item.id === parentStructureId)?.name, hierarchyLevel: isLinkedStructure ? (recordCategory as ModalSave["hierarchyLevel"]) : undefined, environmentType, roomNumber, floor, block, localResponsible, extension, criticality, priorityAttendance, sector, room, structureId: room ? availableRooms.find(item => item.name === room)?.id : sector ? availableSectors.find(item => item.name === sector)?.id : unit ? availableUnits.find(item => item.name === unit)?.id : undefined, unitId: unit ? availableUnits.find(item => item.name === unit)?.id : undefined, sectorId: sector ? availableSectors.find(item => item.name === sector)?.id : undefined, roomId: room ? availableRooms.find(item => item.name === room)?.id : undefined, ...(hierarchyLocation || {}) })}>{formSaving ? <><svg className="h-4 w-4 animate-spin shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg>Salvando...</> : <><CheckCircle2 size={15}/>Salvar registro</>}</button></div></div>
    {labelReview && <div className="modal-layer" role="dialog" aria-modal="true" aria-label="Dados identificados pela IA"><button className="modal-backdrop" aria-label="Cancelar leitura" onClick={() => setLabelReview(null)}/><section className="modal label-review-modal"><div className="modal-head"><div><span><Sparkles size={14}/> DADOS IDENTIFICADOS PELA IA</span><h2>Confira antes de aplicar</h2><p>Somente informações legíveis são sugeridas. Campos não identificados permanecem em branco.</p></div><button onClick={() => setLabelReview(null)} aria-label="Fechar"><X size={18}/></button></div><div className="label-review-grid">{[["brand","Marca"],["model","Modelo"],["equipmentType","Tipo"],["capacityBtus","Capacidade"],["serialNumber","Número de série"],["voltage","Tensão"],["frequency","Frequência"],["current","Corrente"],["power","Potência"],["refrigerant","Fluido"],["refrigerantCharge","Carga de refrigerante"],["manufactureDate","Fabricação"],["manufacturerCode","Referência fabricante"]].map(([key,label]) => <label key={key}>{label}<input value={labelReview[key] || ""} placeholder="Não identificado" onChange={event => setLabelReview(current => current ? { ...current, [key]: event.target.value } : current)}/></label>)}</div><div className="modal-actions"><button className="outline-btn" onClick={() => setLabelReview(null)}>Cancelar</button><button className="outline-btn" onClick={() => {}}>Revisar</button><button className="primary-btn" onClick={applyLabelReading}><CheckCircle2 size={15}/> Aplicar dados</button></div></section></div>}
    {servicePickerOpen && <div className="service-picker-layer" role="dialog" aria-modal="true" aria-label="Selecionar serviços"><button type="button" className="service-picker-backdrop" aria-label="Fechar seleção de serviços" onClick={() => setServicePickerOpen(false)}/><section className="service-picker"><header><div><span>CATÁLOGO DE SERVIÇOS</span><h3>Selecionar vários serviços</h3><p>Pesquise e marque todos os itens necessários para esta ordem.</p></div><button type="button" aria-label="Fechar" onClick={() => setServicePickerOpen(false)}><X size={17}/></button></header><label className="service-picker-search"><Search size={17}/><input autoFocus value={serviceSearch} onChange={event => setServiceSearch(event.target.value)} placeholder="Pesquisar por nome ou categoria..."/><small>{visibleServiceOptions.length} resultado(s)</small></label><div className="service-picker-grid">{visibleServiceOptions.map(item => <label key={item.id} className={servicePickerIds.includes(item.id) ? "selected" : ""}><input type="checkbox" checked={servicePickerIds.includes(item.id)} onChange={() => setServicePickerIds(current => current.includes(item.id) ? current.filter(id => id !== item.id) : [...current, item.id])}/><span><Wrench size={17}/></span><div><b>{item.name}</b><small>{item.category || item.description || "Serviço cadastrado"}</small></div><CheckCircle2 size={16}/></label>)}</div>{!visibleServiceOptions.length && <div className="catalog-empty"><Search size={18}/><span>Nenhum serviço encontrado para esta pesquisa.</span></div>}<footer><span><b>{servicePickerIds.length}</b> serviço(s) marcado(s)</span><div><button type="button" className="outline-btn" onClick={() => setServicePickerOpen(false)}>Cancelar</button><button type="button" className="primary-btn" onClick={() => { setSelectedCatalogIds(servicePickerIds); setServicePickerOpen(false); }}><CheckCircle2 size={15}/> Aplicar seleção</button></div></footer></section></div>}
  </div>;
}

export default function Home() {
  useEffect(() => {
    if (!isMobileInterfacePath(window.location.pathname)) {
      document.documentElement.dataset.proarExperience = "system";
      document.body.classList.remove("proar-mobile-route");
    }
  }, []);
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]'));
      const topmost = dialogs.at(-1);
      if (!topmost) return;
      event.preventDefault();
      const backdrop = topmost.querySelector<HTMLElement>(".modal-backdrop, .service-picker-backdrop, .version-modal-backdrop");
      backdrop?.click();
      requestAnimationFrame(() => {
        if (!document.querySelector('[role="dialog"][aria-modal="true"]')) {
          document.body.classList.remove("overflow-hidden");
          document.documentElement.classList.remove("overflow-hidden");
          document.body.style.removeProperty("overflow");
          document.documentElement.style.removeProperty("overflow");
        }
      });
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, []);

  const [authenticatedUser, setAuthenticatedUser] = useState<AuthenticatedUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [bootError, setBootError] = useState("");
  const [bootRunId, setBootRunId] = useState("");
  const [bootAttempt, setBootAttempt] = useState(0);
  const [current, setCurrentState] = useState("Painel inicial");
  const previousModuleForScroll=useRef(current);
  const mainScrollRef=useRef<HTMLElement>(null);
  useEffect(()=>{if(previousModuleForScroll.current===current)return;previousModuleForScroll.current=current;const main=mainScrollRef.current;if(main){main.scrollTop=0;window.scrollTo({top:0,behavior:"instant"});}},[current]);
  const [dashboardOrderScope,setDashboardOrderScope]=useState<DashboardOrderScope>();
  const [focusedBudgetId,setFocusedBudgetId]=useState("");
  const [aiBudgetSeed,setAiBudgetSeed]=useState<{company:string;username:string;seed:BudgetAssistantSeed}|null>(null);
  const [linkedOrderId,setLinkedOrderId]=useState("");
  const setCurrent = useCallback((moduleName:string) => {
    if (!navigationModuleNames().includes(moduleName)) return;
    setDashboardOrderScope(undefined);
    if(moduleName!=="Orçamentos")setAiBudgetSeed(null);
    setCurrentState(moduleName);
    const next=moduleNavigationUrl(window.location.href,moduleName);
    if(next && next!==window.location.pathname+window.location.search+window.location.hash) window.history.pushState(null,"",next);
  }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState("");
  const [orderSeed,setOrderSeed]=useState<OrderScheduleSeed|undefined>(undefined);
  const [equipmentSeed,setEquipmentSeed]=useState<EquipmentSeed|undefined>(undefined);
  const [selectedOrder, setSelectedOrder] = useState<ServiceOrder | null>(null);
  const [quickCustomerSelection,setQuickCustomerSelection]=useState<{id:string;scope:string}|null>(null);
  const [agendaAddressId,setAgendaAddressId]=useState<string|null>(null);
  const [confirmedAgendaScope,setConfirmedAgendaScope]=useState<{session:unknown;company:string}|null>(null);
  const [serviceOrders, setServiceOrders] = useState<ServiceOrder[]>(orders);
  const [customerRecords, setCustomerRecords] = useState<Customer[]>(customers);
  const [moduleRecords, setModuleRecords] = useState<Record<string, ModuleRecord[]>>({});
  const [savedMessage, setSavedMessage] = useState("");
  const [companies, setCompanies] = useState<TenantCompany[]>([DEFAULT_COMPANY]);
  const [activeCompany, setActiveCompany] = useState<TenantCompany>(DEFAULT_COMPANY);
  const [online, setOnline] = useState(true);
  const [stateRevision, setStateRevision] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncPhase, setSyncPhase] = useState<"idle" | "syncing" | "complete">("idle");
  const [databaseMode, setDatabaseMode] = useState<"online" | "degraded" | "offline">("online");
  const [lastSuccessfulSyncAt, setLastSuccessfulSyncAt] = useState("");
  const [systemShellStatus,setSystemShellStatus]=useState<"idle"|"preparing"|"ready"|"failed">("idle");
  const prepareOfflineSystem=useCallback(async()=>{
    if(!navigator.onLine)return;
    setSystemShellStatus("preparing");
    setSystemShellStatus(await prepareSystemShell()?"ready":"failed");
  },[]);
  const systemUser=authenticatedUser?.username;
  useEffect(()=>{
    if(!systemUser||!online||isMobileInterfacePath(window.location.pathname))return;
    const timer=window.setTimeout(()=>void prepareOfflineSystem(),750);
    return()=>window.clearTimeout(timer);
  },[systemUser,online,prepareOfflineSystem]);
  const primaryTenantAccess = isPrimaryPolartechClient(authenticatedUser);
  const effectiveEntitledModules = useMemo(() => primaryTenantAccess ? navigationModuleNames() : authenticatedUser?.entitledModules, [primaryTenantAccess, authenticatedUser?.entitledModules]);
  useEffect(() => {
    if(!authenticatedUser || checkingSession) return;
    const syncFromUrl=()=>{
      const requested=moduleFromSearch(window.location.search);
      const allowed=navigationModuleNames().filter(name=>canNavigateModule(name,authenticatedUser,effectiveEntitledModules));
      const target=canNavigateModule(requested,authenticatedUser,effectiveEntitledModules)?requested:allowed[0]||"Painel inicial";
      setDashboardOrderScope(undefined);
      setAiBudgetSeed(null);
      setCurrentState(target);
      const record=validOperationalRecordId(new URLSearchParams(window.location.search).get("registro"));
      setFocusedBudgetId(target==="Orçamentos"?record:"");
      setLinkedOrderId(target==="Ordens de serviço"?record:"");
    };
    syncFromUrl();window.addEventListener("popstate",syncFromUrl);
    return ()=>window.removeEventListener("popstate",syncFromUrl);
  },[authenticatedUser,checkingSession,effectiveEntitledModules]);

  useEffect(() => {
    const navigate = (event: Event) => setCurrent((event as CustomEvent<string>).detail);
    window.addEventListener("proar:navigate", navigate);
    return () => window.removeEventListener("proar:navigate", navigate);
  }, []);
  const handleLogin = (user: AuthenticatedUser) => {
    const primaryTenant = isPrimaryPolartechClient(user);
    const normalizedUser = primaryTenant
      ? { ...user, companyId:"polartech-principal", companySlug:"polartech", entitledModules:navigationModuleNames() }
      : user;
    setAuthenticatedUser(normalizedUser);
    localStorage.setItem("proar-offline-session", JSON.stringify({ user:normalizedUser, expiresAt: Date.now() + 12 * 60 * 60 * 1000 }));
  };
  useEffect(() => {
    const storedCompanies = JSON.parse(localStorage.getItem("proar-v4-companies") || "[]") as TenantCompany[];
    const available = storedCompanies.length ? storedCompanies : [DEFAULT_COMPANY];
    const storedActiveId = localStorage.getItem("proar-v4-active-company");
    const selected = available.find(company => company.id === storedActiveId && company.status === "Ativa") || available.find(company => company.status === "Ativa") || available[0];
    setCompanies(available);
    setActiveCompany(selected);
    localStorage.setItem("proar-v4-companies", JSON.stringify(available));
    localStorage.setItem("proar-v4-active-company", selected.id);
  }, []);
  const updateCompanies = (next: TenantCompany[], alreadyPersisted = false) => {
    setCompanies(next);
    localStorage.setItem("proar-v4-companies", JSON.stringify(next));
    if (!alreadyPersisted) next.filter(company => normalizeCnpj(company.cnpj).length === 14).forEach(company => {
      void fetch("/api/companies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(company) });
    });
  };
  useEffect(() => {
    if (!authenticatedUser?.companySlug || !authenticatedUser.companyId) return;
    fetch(`/api/trial/company?slug=${encodeURIComponent(authenticatedUser.companySlug)}`, {cache:"no-store"}).then(async response => {
      if (!response.ok) return null; const result = await response.json(); return result.company;
    }).then(company => {
      if (!company) return;
      const tenantCompany: TenantCompany = { id: company.id, legalName: company.legal_name, tradeName: company.trade_name, cnpj: company.cnpj || company.cpf || "", city: company.city || "", state: company.state || "SP", phone: company.phone || "", whatsapp: company.whatsapp || "", email: company.email || "", address: company.address || "", zipCode: company.zip_code || "", stateRegistration: company.state_registration || "", municipalRegistration: company.municipal_registration || "", companyType: company.company_type || "", taxRegime: company.tax_regime || "", logo: company.logo_path ?? company.brand_config?.logo ?? "", status: company.status === "active" ? "Ativa" : "Bloqueada", createdAt: company.trial_started_at || new Date().toISOString() };
      setCompanies([tenantCompany]); setActiveCompany(tenantCompany); localStorage.setItem("proar-v4-companies", JSON.stringify([tenantCompany])); localStorage.setItem("proar-v4-active-company", tenantCompany.id);
      // A logomarca chega como URL com cache; os PDFs precisam dela em data URL, então a conversão é feita em segundo plano.
      if (typeof tenantCompany.logo === "string" && tenantCompany.logo.startsWith("/api/company-logo")) {
        void fetch(tenantCompany.logo).then(response => response.ok ? response.blob() : null).then(blob => blob ? new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); }) : null).then(dataUrl => {
          if (!dataUrl) return;
          setActiveCompany(current => current.id === tenantCompany.id ? { ...current, logo: dataUrl } : current);
          setCompanies(current => current.map(item => item.id === tenantCompany.id ? { ...item, logo: dataUrl } : item));
        }).catch(() => {});
      }
    }).catch(()=>{});
  }, [authenticatedUser?.companyId, authenticatedUser?.companySlug]);
  useEffect(() => {
    if (!authenticatedUser || !navigator.onLine || normalizeCnpj(activeCompany.cnpj).length !== 14) return;
    const registerInManager = () => {
      // O cadastro mestre não usa a logomarca; enviá-la repetia ~1,2 MB a cada abertura.
      void fetch("/api/companies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...activeCompany, logo: undefined }) }).catch(()=>{});
    };
    registerInManager();
    const interval = window.setInterval(registerInManager, 6 * 60 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [authenticatedUser?.username, activeCompany.id, activeCompany.cnpj, activeCompany.tradeName]);
  const selectCompany = (company: TenantCompany) => {
    if (company.status === "Bloqueada") { setSavedMessage(`O acesso ao CNPJ ${company.cnpj} está bloqueado pelo gerenciador.`); return; }
    const switchedCompany = company.id !== activeCompany.id;
    setActiveCompany(company);
    localStorage.setItem("proar-v4-active-company", company.id);
    if (switchedCompany) {
      setSavedMessage(`Empresa alterada para ${company.tradeName}. Base de dados isolada carregada.`);
      window.setTimeout(() => setSavedMessage(""), 3000);
    }
  };
  useEffect(() => {
    setOnline(navigator.onLine);
    const onOnline = () => setOnline(true);
    const onOffline = () => { setOnline(false); setDatabaseMode("offline"); };
    window.addEventListener("online", onOnline); window.addEventListener("offline", onOffline);
    const runId = `BOOT-${new Date().toISOString().replace(/\D/g,"").slice(0,14)}-${Math.random().toString(36).slice(2,7).toUpperCase()}`;
    setBootRunId(runId); setBootError(""); setCheckingSession(true);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    const reopenLocalSession=()=>{
      try{
        const cached=JSON.parse(localStorage.getItem("proar-offline-session")||"null");
        const trialEnd=cached?.user?.trialExpiresAt ? Date.parse(cached.user.trialExpiresAt) : Infinity;
        if(!cached?.user?.username || !Number.isFinite(cached.expiresAt) || Math.min(cached.expiresAt,trialEnd)<=Date.now() || Number.isNaN(trialEnd))return false;
        setAuthenticatedUser(cached.user);
        return true;
      }catch{return false;}
    };
    fetch("/api/auth", { cache: "no-store", signal: controller.signal }).then(async response => {
      if(response.status===401||response.status===403){
        localStorage.removeItem("proar-offline-session");
        return null;
      }
      if(response.status>=500) throw new Error("Sessão indisponível");
      return response.ok ? response.json() : null;
    }).then(result => {
      if (result?.authenticated) handleLogin({ username: result.username, displayName: result.displayName, role: result.role, permissions: result.permissions, companyId: result.companyId, companySlug: result.companySlug, trialExpiresAt: result.trialExpiresAt, entitledModules: result.entitledModules });
    }).catch(error => {
      if(reopenLocalSession())return;
      if (error instanceof DOMException && error.name === "AbortError") setBootError("A verificação da sessão excedeu 12 segundos.");
      else setBootError("Conecte-se para entrar e preparar este aparelho para uso offline.");
    }).finally(() => { window.clearTimeout(timeout); setCheckingSession(false); });
    return () => { window.clearTimeout(timeout); controller.abort(); window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); };
  }, [bootAttempt]);
  useEffect(() => {
    if (!authenticatedUser) return;
    const verifyManagerAccess = async () => {
      if (!navigator.onLine) return;
      try {
        const response = await fetch("/api/auth", { cache: "no-store" });
        if (response.status === 403 || response.status === 401) {
          localStorage.removeItem("proar-offline-session");
          setAuthenticatedUser(null);
          setSavedMessage("Sistema bloqueado. Entre em contato com a equipe da ProAR.");
          return;
        }
        if (response.ok) {
          const result=await response.json();
          if (Array.isArray(result.entitledModules)) {
            setAuthenticatedUser(currentUser=>{
              if(!currentUser)return currentUser;
              const next={...currentUser,entitledModules:result.entitledModules as string[]};
              localStorage.setItem("proar-offline-session",JSON.stringify({user:next,expiresAt:Date.now()+12*60*60*1000}));
              return next;
            });
          }
        }
      } catch {}
    };
    const interval = window.setInterval(verifyManagerAccess, 60 * 1000);
    const onFocus = () => void verifyManagerAccess();
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", onFocus); };
  }, [authenticatedUser?.username]);
  useEffect(() => {
    if (!authenticatedUser || !navigator.onLine) return;
    fetch("/api/catalog/default-services", { cache: "no-store" }).then(async response => response.ok ? (await response.json()).services : []).then((services: ModuleRecord[]) => {
      if (!services?.length) return;
      setModuleRecords(currentModules => {
        const existing = currentModules.Serviços ?? [];
        const existingNames = new Set(existing.map(item => item.name.trim().toLocaleUpperCase("pt-BR").replace(/\s+/g, " ")));
        const additions = services.filter(item => !existingNames.has(item.name.trim().toLocaleUpperCase("pt-BR").replace(/\s+/g, " ")));
        return additions.length ? { ...currentModules, Serviços: [...existing, ...additions] } : currentModules;
      });
    }).catch(()=>{});
  }, [authenticatedUser?.username, activeCompany.id]);
  useEffect(() => {
    if (!authenticatedUser) return;
    const visibleModules = navigationModuleNames().filter(name=>canNavigateModule(name,authenticatedUser,effectiveEntitledModules));
    if (visibleModules.length && !visibleModules.includes(current)) setCurrent(visibleModules[0]);
  }, [authenticatedUser, current, effectiveEntitledModules]);
  type DesktopView={customers:Customer[];serviceOrders:ServiceOrder[];moduleRecords:Record<string,ModuleRecord[]>};
  const readDesktopView=()=>readDesktopAccessCache<DesktopView>(localStorage,activeCompany.id,authenticatedUser);
  const cacheDesktopView=(customers:Customer[],serviceOrders:ServiceOrder[],moduleRecords:Record<string,ModuleRecord[]>)=>{
    const cachedAt=writeDesktopAccessCache(localStorage,activeCompany.id,authenticatedUser,{customers,serviceOrders,moduleRecords});
    if(cachedAt)setLastSuccessfulSyncAt(cachedAt);
  };
  useEffect(() => {
    if (!authenticatedUser) return;
    if(authenticatedUser.companyId && authenticatedUser.companyId!==activeCompany.id){
      setServiceOrders([]);setCustomerRecords([]);setModuleRecords({});setLastSuccessfulSyncAt("");
      return;
    }
    const controller=new AbortController();
    const loadSharedState = async () => {
      try {
        if (activeCompany.status === "Bloqueada") throw new Error("blocked");
        if (!navigator.onLine) throw new Error("offline");
        const response = await fetch(`/api/state?company=${encodeURIComponent(activeCompany.id)}`, { cache: "no-store",signal:controller.signal });
        if(controller.signal.aborted)return;
        if(response.status===401||response.status===403){
          localStorage.removeItem("proar-offline-session");
          setServiceOrders([]);setCustomerRecords([]);setModuleRecords({});setLastSuccessfulSyncAt("");
          setAuthenticatedUser(null);setBootError("O servidor não autorizou esta sessão. Entre novamente.");return;
        }
        const sharedResult=await response.json().catch(()=>({}));
        if(controller.signal.aborted)return;
        if (!response.ok) {
          const error=new Error(typeof sharedResult.error==="string"?sharedResult.error:"Não foi possível carregar a base compartilhada.");
          (error as Error & {code?:string}).code=typeof sharedResult.code==="string"?sharedResult.code:undefined;
          throw error;
        }
        const { state } = sharedResult;
        if (state) {
          setStateRevision(Number(state._revision || 0));
          setServiceOrders(state.serviceOrders ?? []);
          setConfirmedAgendaScope({session:authenticatedUser,company:activeCompany.id});
          setCustomerRecords(state.customers ?? []);
          const loadedModules = mergeImportedServices(state.moduleRecords ?? {});
          const blockedFictitious = ["João Carlos", "Caio Henrique", "Thiago Souza", "Lucas Mendes"];
          const realEmployees = (loadedModules.Funcionários ?? []).filter((employee: ModuleRecord) => !blockedFictitious.includes(employee.name));
          const employees = realEmployees;
          const migratedModules = { ...loadedModules, Funcionários: employees };
          setModuleRecords(migratedModules);
          cacheDesktopView(state.customers ?? [],state.serviceOrders ?? [],migratedModules);
          setDatabaseMode("online");
          return;
        }
        // An empty server tenant is not restored from another user's browser data.
        setStateRevision(0);
        setServiceOrders([]);setCustomerRecords([]);setModuleRecords({});
        cacheDesktopView([],[],{});
        setDatabaseMode("online");
      } catch (error) {
        if(controller.signal.aborted)return;
        const errorCode=String((error as Error & {code?:string})?.code||"");
        const copied=readDesktopView();
        const localModules=mergeImportedServices(copied?.view.moduleRecords??{});
        const cachedAt=copied?.stamp||"";
        setServiceOrders(copied?.view.serviceOrders??[]);setCustomerRecords(copied?.view.customers??[]);
        setModuleRecords({...localModules,Funcionários:localModules.Funcionários??[]});
        setLastSuccessfulSyncAt(cachedAt);
        if (navigator.onLine) {
          setDatabaseMode("degraded");
          setSavedMessage(errorCode==="PROAR-DB-004"
            ? `Limite de uso do banco excedido. Modo contingência ativo${cachedAt ? ` com dados sincronizados em ${new Date(cachedAt).toLocaleString("pt-BR")}` : ""}.`
            : `Modo contingência ativado. Exibindo a última cópia sincronizada${cachedAt ? ` em ${new Date(cachedAt).toLocaleString("pt-BR")}` : ""}. O banco será testado novamente automaticamente.`);
        } else {
          setDatabaseMode("offline");
          setSavedMessage(`Sem internet. Exibindo dados deste aparelho${cachedAt ? ` sincronizados em ${new Date(cachedAt).toLocaleString("pt-BR")}` : ""}.`);
        }
      }
    };
    loadSharedState();
    return ()=>controller.abort();
  }, [authenticatedUser, activeCompany.id]);
  useEffect(()=>{
    if(!systemUser || databaseMode==="online")return;
    const check=()=>{
      try{
        const session=JSON.parse(localStorage.getItem("proar-offline-session")||"null");
        const trialEnd=session?.user?.trialExpiresAt?Date.parse(session.user.trialExpiresAt):Infinity;
        if(session?.user?.username===systemUser && Math.min(session.expiresAt,trialEnd)>Date.now())return;
      }catch{}
      setAuthenticatedUser(null);
      setBootError("O acesso offline deste aparelho expirou. Conecte-se para entrar novamente.");
    };
    check();
    const timer=window.setInterval(check,30000);
    window.addEventListener("focus",check);
    return()=>{window.clearInterval(timer);window.removeEventListener("focus",check);};
  },[systemUser,databaseMode]);
  const [feedbackTone, setFeedbackTone] = useState<FeedbackTone>("info");
  const [desktopPending,setDesktopPending]=useState<DesktopOfflineOperation[]>([]);
  const [legacyDesktopPending,setLegacyDesktopPending]=useState(0);
  const [desktopQueueError,setDesktopQueueError]=useState("");
  const [desktopSyncing,setDesktopSyncing]=useState(false);
  const desktopSyncLock=useRef(false), desktopWriteLock=useRef(false);
  const desktopUser=authenticatedUser?.username || "";
  const desktopCompany=activeCompany.id;
  const localScope=desktopUser&&(!authenticatedUser?.companyId||authenticatedUser.companyId===desktopCompany) ? desktopQueuePrefix(desktopCompany,desktopUser) : "";
  const activeQueueScope=useRef("");
  useEffect(()=>{activeQueueScope.current=localScope;return()=>{activeQueueScope.current="";};},[localScope]);
  const refreshDesktopQueue=useCallback(()=>{
    if(!localScope){setDesktopPending([]);setLegacyDesktopPending(0);setDesktopQueueError("");return;}
    try{
      setDesktopPending(readDesktopOperations(localStorage,localScope));
      setLegacyDesktopPending(legacyDesktopOperationsCount(localStorage,desktopCompany));
      setDesktopQueueError("");
    }catch{
      setDesktopQueueError("Não foi possível ler a fila local. Nenhuma entrada foi removida.");
    }
  },[localScope,desktopCompany]);
  useEffect(()=>{
    refreshDesktopQueue();
    const handle=(event:StorageEvent)=>{if(event.key?.startsWith(localScope)||event.key==="proar-offline-queue")refreshDesktopQueue();};
    window.addEventListener("storage",handle);
    return()=>window.removeEventListener("storage",handle);
  },[localScope,refreshDesktopQueue]);
  const osDraftScope=desktopOsQueuePrefix(localScope);
  const [osLocal,setOsLocal]=useState<{scope:string;drafts:DesktopOsDraft[];error?:string}>({scope:"",drafts:[]});
  const [osLocalBusy,setOsLocalBusy]=useState("");
  const refreshOsDrafts=useCallback(()=>{
    try{setOsLocal({scope:osDraftScope,drafts:osDraftScope?readDesktopOsDrafts(localStorage,osDraftScope):[]});}
    catch{setOsLocal({scope:osDraftScope,drafts:[],error:"Não foi possível ler os rascunhos locais de OS. Nenhum dado foi removido."});}
  },[osDraftScope]);
  useEffect(()=>{
    refreshOsDrafts();
    const handle=(event:StorageEvent)=>{if(osDraftScope&&(!event.key||event.key.startsWith(osDraftScope)))refreshOsDrafts();};
    window.addEventListener("storage",handle);
    return()=>window.removeEventListener("storage",handle);
  },[osDraftScope,refreshOsDrafts]);
  const showFeedback = (message: string, tone: FeedbackTone = "info", duration = 3200, actions?: FeedbackAction[]) => {
    setFeedbackTone(tone);
    notifyFeedback({ message, tone, duration, actions });
  };
  useEffect(() => {
    if (!savedMessage) return;
    const tone=inferFeedbackTone(savedMessage);
    setFeedbackTone(tone);
    notifyFeedback({ message:savedMessage, tone });
    setSavedMessage("");
  }, [savedMessage]);
  const persistSharedState = async (nextCustomers:Customer[],nextOrders:ServiceOrder[],nextModules:Record<string,ModuleRecord[]>,queueOffline=true,onConfirmed?:(state:ConfirmedState)=>boolean):Promise<boolean>=>{
    if(desktopWriteLock.current || desktopSyncLock.current){setSavedMessage("Já existe uma operação em andamento. Aguarde antes de tentar novamente.");return false;}
    const payload={companyId:desktopCompany,customers:nextCustomers,serviceOrders:nextOrders,moduleRecords:nextModules,_baseRevision:stateRevision};
    if(!navigator.onLine || databaseMode==="degraded"){
      if(!queueOffline || !localScope || activeQueueScope.current!==localScope){setSavedMessage("Não foi possível salvar agora. Seus dados continuam em edição.");return false;}
      try{
        const before={customers:customerRecords,serviceOrders,moduleRecords};
        const after={customers:nextCustomers,serviceOrders:nextOrders,moduleRecords:nextModules};
        const changes=desktopOperationChanges(before,after);
        if(!changes.length){setSavedMessage("Nenhuma alteração nova para guardar.");return false;}
        enqueueDesktopOperation(localStorage,localScope,{id:crypto.randomUUID(),at:new Date().toISOString(),changes});
        refreshDesktopQueue();
      }catch(error){setSavedMessage(error instanceof Error?error.message:"Não foi possível guardar esta tentativa neste aparelho.");return false;}
      setSavedMessage("Alteração guardada neste aparelho. Aguardando sincronização.");
      return false;
    }
    desktopWriteLock.current=true;
    const applyConfirmed=(state:{customers?:unknown;serviceOrders?:unknown;moduleRecords?:unknown;_revision?:unknown})=>{
      const confirmedCustomers=state.customers as Customer[],confirmedOrders=state.serviceOrders as ServiceOrder[],confirmedModules=mergeImportedServices(state.moduleRecords as Record<string,ModuleRecord[]>);
      setCustomerRecords(confirmedCustomers);setServiceOrders(confirmedOrders);setModuleRecords(confirmedModules);setStateRevision(Number(state._revision||0));
      cacheDesktopView(confirmedCustomers,confirmedOrders,confirmedModules);
    };
    setSyncPhase("syncing");
    try{
      const response=await fetch(`/api/state?company=${encodeURIComponent(activeCompany.id)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const body=await response.json().catch(()=>null),outcome=stateSaveOutcome(response.status,body,stateRevision);
      if(localScope && activeQueueScope.current!==localScope)return false;
      if(!outcome.confirmed){
        if(outcome.conflict&&Array.isArray(body?.state?.customers)&&Array.isArray(body?.state?.serviceOrders)&&body?.state?.moduleRecords)applyConfirmed(body.state);
        setSavedMessage("Não foi salvo: "+outcome.error);setSyncPhase("idle");return false;
      }
      applyConfirmed(outcome.state);
      if(onConfirmed && !onConfirmed(outcome.state)){setSavedMessage("O salvamento não foi confirmado. Atualize a tela antes de tentar novamente.");setSyncPhase("idle");return false;}
      setSyncPhase("complete");window.setTimeout(()=>setSyncPhase("idle"),1000);return true;
    }catch(error){setSavedMessage(friendlyErrorMessage(error,{fallback:"Não foi salvo: falha de conexão. Os campos permanecem em edição."}));setSyncPhase("idle");return false;}finally{desktopWriteLock.current=false;}
  };
  const pullFromDatabase = async () => {
    if(!localScope||activeQueueScope.current!==localScope)return;
    if (!online) { setSavedMessage("Sem internet. Não foi possível atualizar do banco."); return; }
    setSyncing(true); setSyncPhase("syncing");
    try {
      const response = await fetch(`/api/state?company=${encodeURIComponent(activeCompany.id)}&refresh=${Date.now()}`, { cache: "no-store" });
      const result = await response.json().catch(()=>({}));
      if(activeQueueScope.current!==localScope)return;
      if(response.status===401||response.status===403){
        localStorage.removeItem("proar-offline-session");
        setCustomerRecords([]);setServiceOrders([]);setModuleRecords({});setLastSuccessfulSyncAt("");
        setAuthenticatedUser(null);setBootError("O servidor não autorizou esta sessão. Entre novamente.");
        setSyncPhase("idle");return;
      }
      if (!response.ok || !result.state) {
        const error=new Error(typeof result.error==="string"?result.error:"Não foi possível atualizar os dados.");
        (error as Error & {code?:string}).code=typeof result.code==="string"?result.code:undefined;
        throw error;
      }
      const nextCustomers = result.state.customers ?? []; const nextOrders = result.state.serviceOrders ?? []; const nextModules = mergeImportedServices(result.state.moduleRecords ?? {});
      setStateRevision(Number(result.state._revision||0));
      setCustomerRecords(nextCustomers); setServiceOrders(nextOrders); setModuleRecords(nextModules);
      setConfirmedAgendaScope({session:authenticatedUser,company:activeCompany.id});
      cacheDesktopView(nextCustomers,nextOrders,nextModules);
      setDatabaseMode("online");
      setSyncPhase("complete");
      window.setTimeout(() => setSyncPhase("idle"), 1000);
    } catch (error) {
      if(activeQueueScope.current!==localScope)return;
      setSyncPhase("idle");
      const errorCode=String((error as Error & {code?:string})?.code||"");
      const cachedAt=readDesktopView()?.stamp||lastSuccessfulSyncAt;
      setLastSuccessfulSyncAt(cachedAt);
      setDatabaseMode(navigator.onLine?"degraded":"offline");
      setSavedMessage(navigator.onLine
        ? errorCode==="PROAR-DB-004"
          ? `Limite de uso do banco excedido. Modo contingência ativo${cachedAt?` com dados de ${new Date(cachedAt).toLocaleString("pt-BR")}`:""}.`
          : `Banco temporariamente indisponível. Modo contingência ativo${cachedAt?` com dados de ${new Date(cachedAt).toLocaleString("pt-BR")}`:""}.`
        : "Sem internet. Os dados deste aparelho foram mantidos.");
    }
    finally { setSyncing(false); }
  };
  const transmitOsDraft=async(draft:DesktopOsDraft)=>{
    if(!online||!osDraftScope||activeQueueScope.current!==localScope||desktopWriteLock.current||desktopSyncLock.current||!hasAction("Ordens de serviço","Criar"))return;
    const id=draft.intent.creationRequestId, endpoint=`/api/state?company=${encodeURIComponent(desktopCompany)}`;
    desktopSyncLock.current=true;setOsLocalBusy(id);
    const run=()=>syncDesktopOsDraft({
      store:localStorage,prefix:osDraftScope,id,active:()=>activeQueueScope.current===localScope && navigator.onLine,
      read:async()=>{const response=await fetch(endpoint,{cache:"no-store"});return response.ok?(await response.json()).state:null;},
      write:async state=>{const response=await fetch(endpoint,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({customers:state.customers,serviceOrders:state.serviceOrders,moduleRecords:state.moduleRecords,_baseRevision:state._revision})});return {status:response.status,body:await response.json().catch(()=>null)};},
    });
    try{
      const saved=typeof navigator.locks?.request==="function"?await navigator.locks.request(osDraftScope,{ifAvailable:true},lock=>lock?run():Promise.resolve(null)):await run();
      if(activeQueueScope.current!==localScope)return;
      if(saved){await pullFromDatabase();if(activeQueueScope.current===localScope)setSavedMessage(`O.S. ${saved.id} confirmada pelo banco.`);}
      else setSavedMessage("O banco ainda não confirmou a OS. O pedido continua neste aparelho.");
    }catch{
      if(activeQueueScope.current===localScope)setSavedMessage("Não foi possível enviar a OS. O pedido continua neste aparelho.");
    }finally{
      desktopSyncLock.current=false;setOsLocalBusy("");
      if(activeQueueScope.current===localScope)refreshOsDrafts();
    }
  };
  const discardOsDraft=(draft:DesktopOsDraft)=>{
    if(!osDraftScope||activeQueueScope.current!==localScope||desktopSyncLock.current)return;
    if(!window.confirm("Descartar somente o rascunho deste aparelho? Se uma tentativa perdeu a resposta do banco, confira antes se a OS já foi criada."))return;
    try{localStorage.removeItem(osDraftScope+draft.intent.creationRequestId);refreshOsDrafts();}
    catch{setSavedMessage("Não foi possível descartar o rascunho deste aparelho.");}
  };
  const synchronizeDesktopQueue=useCallback(async()=>{
    if(!online || !localScope || desktopWriteLock.current || desktopSyncLock.current)return;
    desktopSyncLock.current=true;setDesktopSyncing(true);
    const endpoint=`/api/state?company=${encodeURIComponent(desktopCompany)}`;
    const run=()=>syncDesktopOperations({
      store:localStorage,prefix:localScope,active:()=>activeQueueScope.current===localScope && navigator.onLine,
      read:async()=>{const response=await fetch(endpoint,{cache:"no-store"});const body=await response.json();return response.ok?body.state:null;},
      write:async state=>{const response=await fetch(endpoint,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({customers:state.customers,serviceOrders:state.serviceOrders,moduleRecords:state.moduleRecords,_baseRevision:state._revision})});return {status:response.status,body:await response.json().catch(()=>null)};}
    });
    try{
      const result=typeof navigator.locks?.request==="function" ? await navigator.locks.request(localScope,{ifAvailable:true},lock=>lock?run():Promise.resolve(null)) : await run();
      if(!result || activeQueueScope.current!==localScope)return;
      if(result.remaining.some(op=>op.status==="review"))setSavedMessage("Há alteração offline em conflito. Ela foi preservada para revisão; nada foi sobrescrito.");
      else if(result.remaining.length)setSavedMessage("Ainda há alterações aguardando confirmação do banco.");
      else if(result.confirmed)setSavedMessage(`${result.confirmed} alteração(ões) offline confirmada(s) pelo banco.`);
    }catch{if(activeQueueScope.current===localScope)setSavedMessage("Não foi possível conferir a fila. As alterações não confirmadas continuam guardadas.");}
    finally{desktopSyncLock.current=false;setDesktopSyncing(false);if(activeQueueScope.current===localScope)refreshDesktopQueue();}
  },[online,localScope,desktopCompany,refreshDesktopQueue]);
  const pushToDatabase=async()=>{
    if(!online){setSavedMessage("Sem internet. As alterações guardadas continuam no aparelho.");return;}
    await synchronizeDesktopQueue();
    await pullFromDatabase();
  };
  useEffect(()=>{if(online && localScope)void synchronizeDesktopQueue();},[online,localScope,synchronizeDesktopQueue]);
  const removeDesktopDraftAfterReview=(op:DesktopOfflineOperation)=>{
    if(!localScope||activeQueueScope.current!==localScope||desktopSyncLock.current)return;
    if(!window.confirm("Remover este rascunho local? Faça o download antes, se precisar. Isto não altera a versão do banco."))return;
    localStorage.removeItem(localScope+op.id);
    refreshDesktopQueue();
  };
  const exportDesktopDraft=(op:DesktopOfflineOperation)=>{
    if(!localScope || activeQueueScope.current!==localScope)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(op,null,2)],{type:"application/json"}));
    const link=document.createElement("a");link.href=url;link.download=`proar-alteracao-${op.id}.json`;link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  useEffect(() => {
    if (!online || !authenticatedUser) return;
    const refresh = () => { if (document.visibilityState === "visible" && !syncing && !desktopWriteLock.current && !desktopSyncLock.current) void pullFromDatabase(); };
    const timer = window.setInterval(refresh, 20000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [online, authenticatedUser, activeCompany.id, syncing]);
  const wasOnline=useRef(true);
  useEffect(()=>{
    if(!wasOnline.current&&online&&authenticatedUser&&localScope&&!desktopWriteLock.current){
      void pullFromDatabase();
    }
    wasOnline.current=online;
  },[online,localScope,authenticatedUser]);
  const bulkUpdateOrders = async (request: OverdueWaitRequest) => {
    if(!hasAction("Ordens de serviço","Editar")||!navigator.onLine||databaseMode!=="online"){showFeedback("Atualize a base online antes de revisar em lote.","error",5000);return false;}
    const result=prepareOverdueWait(serviceOrders,request);
    if(!result.ok){showFeedback(result.error,"error",5000);return false;}
    const byId = new Map(result.changed.map(order => [order.id, order]));
    const nextOrders = serviceOrders.map(order => byId.get(order.id) ?? order);
    const ok = await persistSharedState(customerRecords, nextOrders, moduleRecords,false,state=>result.changed.every(expected=>state.serviceOrders.filter(saved=>saved.id===expected.id&&saved.status===expected.status&&saved.changeReason===expected.changeReason).length===1));
    if (ok) showFeedback(`${result.changed.length} OS atualizada(s).`, "success", 3000);
    return Boolean(ok);
  };
  const updateServiceOrder = async (updatedOrder: ServiceOrder,showSuccess=true) => {
    const previousOrder = serviceOrders.find(order => order.id === updatedOrder.id);
    if (!previousOrder) {
      showFeedback(`Falha ao salvar • a ordem ${updatedOrder.id || "selecionada"} não foi localizada na base atual.`, "error", 5000);
      return null;
    }
    if (!updatedOrder.client?.trim()) {
      showFeedback("Falha ao salvar • selecione o cliente da ordem de serviço.", "error", 5000);
      return null;
    }
    if (!updatedOrder.service?.trim()) {
      showFeedback("Falha ao salvar • informe o serviço da ordem de serviço.", "error", 5000);
      return null;
    }
    if (updatedOrder.structureId) {
      const structure = (moduleRecords["Unidades e setores"] ?? []).find(item => item.id === updatedOrder.structureId);
      if (!structure || structure.client !== updatedOrder.client) {
        showFeedback("Falha ao salvar • a unidade/setor/ambiente selecionado não pertence ao cliente desta OS.", "error", 6000);
        return null;
      }
    }
    let orderForPersistence: ServiceOrder = { ...updatedOrder, contractItems: (updatedOrder.contractItems ?? []).map(item => ({ ...item })) };
    if(normalizeRelation(previousOrder.tech)!==normalizeRelation(updatedOrder.tech)){
      const matches=(moduleRecords["Funcionários"]??[]).filter(entry=>!/^inativ|^desligad/i.test(entry.status||"")&&normalizeRelation(entry.name)===normalizeRelation(updatedOrder.tech));
      const id=matches.length===1?matches[0].id:undefined;
      orderForPersistence={...orderForPersistence,employeeId:id,techId:id};
    }
    const reminderId = `LEM-${updatedOrder.id.replace(/\D/g, "")}`;
    let updatedModules = { ...moduleRecords };
    const currentReminders = updatedModules.Lembretes ?? [];
    if (updatedOrder.status === "Concluída" && updatedOrder.reminderEnabled && updatedOrder.reminderDate) {
      const customer = customerRecords.find(item => item.name === updatedOrder.client);
      const reminder: ModuleRecord = { id: reminderId, name: `Lembrete pós-serviço • ${updatedOrder.service}`, client: updatedOrder.client, description: updatedOrder.reminderMessage || "Está na hora de realizar a higienização preventiva do seu ar-condicionado.", reminderMessage: updatedOrder.reminderMessage || "Está na hora de realizar a higienização preventiva do seu ar-condicionado.", createdAt: new Date().toLocaleString("pt-BR"), status: "Agendado", date: updatedOrder.reminderDate, category: customer?.phone || "", serviceOrderId: updatedOrder.id, whatsappConsent: updatedOrder.whatsappConsent === true, whatsappOptOut: updatedOrder.whatsappOptOut === true };
      updatedModules = { ...updatedModules, Lembretes: [reminder, ...currentReminders.filter(item => item.id !== reminderId)] };
    } else if (!updatedOrder.reminderEnabled) {
      updatedModules = { ...updatedModules, Lembretes: currentReminders.filter(item => item.id !== reminderId) };
    }
    const previousContractItems = previousOrder?.contractItems ?? [];
    const nextContractItems = orderForPersistence.contractItems ?? [];
    const shouldExecute = /conclu[ií]da/i.test(orderForPersistence.status);
    const shouldRelease = /cancelada/i.test(orderForPersistence.status);
    const movementMoment = Date.now();
    const contractRecords = (updatedModules.Certames ?? []) as PublicContractRecord[];
    if (contractRecords.length && (previousContractItems.length || nextContractItems.length)) {
      updatedModules = { ...updatedModules, Certames: contractRecords.map(contract => {
        const belongsToCurrent = contract.id === orderForPersistence.certameId;
        const belongsToPrevious = contract.id === previousOrder?.certameId;
        if (!belongsToCurrent && !belongsToPrevious) return contract;
        return { ...contract, certameItems:(contract.certameItems ?? []).map(contractItem => {
          const movements = [...(contractItem.movements ?? [])];
          const previousLinks = previousContractItems.filter(link => link.certameItemId === contractItem.id);
          const currentIndexes = nextContractItems.map((link,index) => ({link,index})).filter(entry => entry.link.certameItemId === contractItem.id);

          for (const previousLink of previousLinks) {
            const stillPresent = currentIndexes.some(entry => entry.link.reservationMovementId === previousLink.reservationMovementId);
            if (!stillPresent && previousLink.reservationMovementId && !previousLink.executionMovementId && !previousLink.releaseMovementId) {
              const correlationId = `${orderForPersistence.id}:release:${previousLink.reservationMovementId}`;
              if (!movements.some(movement=>movement.correlationId===correlationId)) {
                const releaseId = `CM-${movementMoment}-release-${contractItem.id}-${movements.length}`;
                movements.push(createCertameMovement({ id:releaseId, item:contractItem, type:"Liberação", quantity:previousLink.quantity, userId:authenticatedUser?.displayName || "Sistema", origin:"Ordem de Serviço", serviceOrderId:orderForPersistence.id, correlationId, existingMovements:movements }));
              }
            }
          }

          for (const { link, index } of currentIndexes) {
            if (!link.reservationMovementId) {
              const correlationId = `${orderForPersistence.id}:reserve:${contractItem.id}:${index}`;
              const existingReservation = movements.find(movement=>movement.correlationId===correlationId);
              const reservationId = existingReservation?.id ?? `CM-${movementMoment}-reserve-${contractItem.id}-${index}`;
              if (!existingReservation) movements.push(createCertameMovement({ id:reservationId, item:contractItem, type:"Reserva", quantity:link.quantity, userId:authenticatedUser?.displayName || "Sistema", origin:"Ordem de Serviço", serviceOrderId:orderForPersistence.id, correlationId, existingMovements:movements }));
              nextContractItems[index] = { ...link, reservationMovementId:reservationId };
            }
            const persistedLink = nextContractItems[index];
            if (shouldExecute && !persistedLink.executionMovementId && !persistedLink.releaseMovementId) {
              const correlationId = `${orderForPersistence.id}:execute:${persistedLink.reservationMovementId}`;
              const existingExecution = movements.find(movement=>movement.correlationId===correlationId);
              const executionId = existingExecution?.id ?? `CM-${movementMoment}-execute-${contractItem.id}-${index}`;
              if (!existingExecution) movements.push(createCertameMovement({ id:executionId, item:contractItem, type:"Execução", quantity:persistedLink.quantity, userId:authenticatedUser?.displayName || "Sistema", origin:"Conclusão da Ordem de Serviço", serviceOrderId:orderForPersistence.id, correlationId, existingMovements:movements }));
              nextContractItems[index] = { ...persistedLink, executionMovementId:executionId };
            } else if (shouldRelease && !persistedLink.executionMovementId && !persistedLink.releaseMovementId) {
              const correlationId = `${orderForPersistence.id}:cancel:${persistedLink.reservationMovementId}`;
              const existingRelease = movements.find(movement=>movement.correlationId===correlationId);
              const releaseId = existingRelease?.id ?? `CM-${movementMoment}-cancel-${contractItem.id}-${index}`;
              if (!existingRelease) movements.push(createCertameMovement({ id:releaseId, item:contractItem, type:"Liberação", quantity:persistedLink.quantity, userId:authenticatedUser?.displayName || "Sistema", origin:"Cancelamento da Ordem de Serviço", serviceOrderId:orderForPersistence.id, correlationId, existingMovements:movements }));
              nextContractItems[index] = { ...persistedLink, releaseMovementId:releaseId };
            }
          }
          return { ...contractItem, movements };
        }) };
      }) as ModuleRecord[] };
      orderForPersistence = { ...orderForPersistence, contractItems: nextContractItems };
    }
    const updatedOrders = serviceOrders.map(order => order.id === orderForPersistence.id ? orderForPersistence : order);
    // O servidor deriva faturamento e consumo de produtos com IDs estáveis,
    // confirmados na mesma transação da OS.
    if (!navigator.onLine) {
      showFeedback("Falha ao salvar a OS • sem conexão com o banco. Nenhuma confirmação foi registrada.", "error", 6000);
      return null;
    }
    updatedModules = appendAudit(updatedModules,"OS atualizada",`Ordens de serviço • ${orderForPersistence.id}`,`Status: ${previousOrder.status} → ${orderForPersistence.status}`,{moduleName:"Ordens de serviço",recordId:orderForPersistence.id,before:previousOrder as unknown as Record<string,unknown>,after:orderForPersistence as unknown as Record<string,unknown>});
    let persisted:ServiceOrder|undefined;
    const written=await persistSharedState(customerRecords,updatedOrders,updatedModules,false,state=>{
      const order=state.serviceOrders.find(item=>item.id===orderForPersistence.id) as ServiceOrder|undefined;
      if(!order)return false;
      for(const key of ["status","date","time","tech","address","estimatedDurationMinutes","nfseStatus","nfseNumber","nfseValue","nfseVerificationCode"] as const){
        if(previousOrder[key]!==orderForPersistence[key] && order[key]!==orderForPersistence[key])return false;
      }
      persisted=order;return true;
    });
    if(!written || !persisted)return null;
    orderForPersistence=persisted;
    setSelectedOrder(persisted);
    // O acompanhamento externo recebe somente o recorte liberado ao cliente;
    // observações internas, financeiro e demais dados operacionais ficam na base autenticada.
    if (orderForPersistence.trackingToken) {
      const timeline = (orderForPersistence.timeline ?? []).filter(event => event.customerVisible).map(event => ({ id:event.id, createdAt:event.createdAt, status:event.status, customerNote:event.customerNote, photos:event.photos, customerVisible:true }));
      try {
        const trackingResponse = await fetch("/api/public-service-order", { method:"PUT", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ companyId:activeCompany.id, orderId:orderForPersistence.id, token:orderForPersistence.trackingToken, client:orderForPersistence.client, service:orderForPersistence.service, date:orderForPersistence.date, time:orderForPersistence.time, status:orderForPersistence.status, npsEnabled:orderForPersistence.npsEnabled === true, timeline }) });
        if (!trackingResponse.ok) showFeedback(`OS ${orderForPersistence.id} salva, mas o acompanhamento público não foi atualizado. Tente salvar novamente.`, "warning", 6000);
      } catch {
        showFeedback(`OS ${orderForPersistence.id} salva, mas houve falha ao sincronizar o acompanhamento público.`, "warning", 6000);
      }
    }
    if(showSuccess)showFeedback(orderForPersistence.status === "Concluída" && orderForPersistence.reminderEnabled ? `OS ${orderForPersistence.id} salva com sucesso • conclusão confirmada e lembrete agendado.` : `Alteração salva com sucesso • OS ${orderForPersistence.id}.`, "success");
    return orderForPersistence;
  };
  const hasAction = (moduleName: string, action: "Visualizar" | "Criar" | "Editar" | "Excluir") => Boolean(authenticatedUser?.permissions?.includes("*") || authenticatedUser?.role === "Administrador" || authenticatedUser?.permissions?.includes(`${moduleName}:${action}`));
  const updateCustomer = async (updatedCustomer: Customer) => {
    updatedCustomer = normalizeRegistration(updatedCustomer, CUSTOMER_NAME_FIELDS);
    if(!hasAction("Clientes","Editar")){setSavedMessage("Seu perfil não pode editar clientes.");return false;}
    const documentError=customerDocumentError(updatedCustomer.doc);
    if(documentError){setSavedMessage(`Cliente não atualizado • ${documentError}`);return false;}
    const previousCustomer=customerRecords.find(customer=>customer.id===updatedCustomer.id);
    if(!previousCustomer)return false;
    const updatedCustomers = customerRecords.map(customer => customer.id === updatedCustomer.id ? updatedCustomer : customer);
    const updatedModules=appendAudit(moduleRecords,"Cliente atualizado",`Clientes • ${updatedCustomer.name}`,"Cadastro do cliente alterado.",{moduleName:"Clientes",recordId:updatedCustomer.id,before:previousCustomer as unknown as Record<string,unknown> | undefined,after:updatedCustomer as unknown as Record<string,unknown>});
    if(!await persistSharedState(updatedCustomers,serviceOrders,updatedModules))return false;
    showFeedback(`Alteração salva com sucesso • ${updatedCustomer.name}.`, "success");
    return true;
  };
  const saveAgendaBatch=async(rows:BatchVisit[])=>{
    if(!hasAction("Ordens de serviço","Criar")||!hasAction("Clientes","Visualizar")||!localScope||activeQueueScope.current!==localScope||!navigator.onLine||databaseMode!=="online")throw new Error("Conecte-se com as permissões necessárias para confirmar o lote.");
    const result=prepareBatchVisits(rows,customerRecords,moduleRecords["Unidades e setores"]??[],moduleRecords["Funcionários"]??[],serviceOrders);
    if(!result.additions.length)return true;
    let modules=moduleRecords;
    for(const order of result.additions)modules=appendAudit(modules,"OS criada em lote",order.id,"Agendamento confirmado em lote.",{moduleName:"Ordens de serviço",recordId:order.id,after:order});
    const saved=await persistSharedState(customerRecords,[...result.additions,...serviceOrders],modules,false,receipt=>result.additions.every(order=>receipt.serviceOrders.some(row=>row.creationRequestId===order.creationRequestId&&row.id===order.id&&row.customerId===order.customerId&&row.date===order.date&&row.time===order.time&&row.structureId===order.structureId)));
    if(saved)showFeedback(result.additions.length+" atendimento(s) agendado(s) com sucesso.","success");
    return saved;
  };
  const appendAudit = (modules: Record<string, ModuleRecord[]>, action: string, reference: string, detail: string, meta?: { moduleName?:string; recordId?:string; before?:Record<string,unknown>; after?:Record<string,unknown> }) => ({ ...modules, Auditoria: [{ id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2,6)}`, name: action, client: authenticatedUser?.displayName || "Sistema", description: `${reference} • ${detail}`, createdAt: new Date().toLocaleString("pt-BR"), status: "Registrado", category: "Rastreabilidade", auditModule:meta?.moduleName, recordId:meta?.recordId, auditAction:action, auditDetail:detail, auditUser:authenticatedUser?.displayName || "Sistema", auditChanges:diffAuditRecord(meta?.before,meta?.after), auditBeforeData:meta?.moduleName==="Clientes"?meta.before:undefined, auditAfterData:meta?.moduleName==="Clientes"?meta.after:undefined }, ...(modules.Auditoria ?? [])].slice(0, 1000) });
  const budgetConversionLock=useRef(false);
  const convertBudget = async (budget: ModuleRecord, target: "Pedido" | "Ordem de serviço") => {
    if(budgetConversionLock.current)return;
    const destination=target==="Pedido"?"Vendas":"Ordens de serviço";
    if(!hasAction("Orçamentos","Editar")||!hasAction(destination,"Criar")){setSavedMessage("Seu perfil não pode converter este orçamento.");return;}
    const latest=(moduleRecords.Orçamentos??[]).find(item=>item.id===budget.id);
    if(!latest){setSavedMessage("Orçamento não encontrado. Atualize e tente novamente.");return;}
    budget=latest;
    if(hasPendingBudgetOptions(budget)){setSavedMessage("Revise as alternativas antes de converter.");return;}
    const linked=serviceOrders.find(item=>item.sourceBudgetId===budget.id);
    if(linked || (moduleRecords.Vendas??[]).some(item=>item.sourceBudgetId===budget.id) || /convertid/i.test(budget.status||"")){setSavedMessage("Este orçamento já foi convertido.");return;}
    if(target==="Ordem de serviço" && !isQuoteApproved(budget)){setSavedMessage("Confirme a aprovação do orçamento antes de gerar a OS.");return;}
    if (budget.approvalRequired && budget.approvalStatus !== "Aprovado") { setSavedMessage("Este orçamento depende de aprovação por alçada antes da conversão."); window.setTimeout(()=>setSavedMessage(""),3500); return; }
    budgetConversionLock.current=true;
    try {
    if (target === "Pedido") {
      const sale: ModuleRecord = { ...budget, id:`VEN-${Date.now().toString().slice(-6)}`, name:`Pedido • ${budget.name}`, sourceBudgetId:budget.id, status:"Pedido confirmado", createdAt:new Date().toLocaleString("pt-BR") };
      const updated = { ...moduleRecords, Vendas:[sale,...(moduleRecords.Vendas ?? [])], Orçamentos:(moduleRecords.Orçamentos ?? []).map(item => item.id === budget.id ? {...item,status:"Convertido em pedido"} : item) };
      if(!await persistSharedState(customerRecords,serviceOrders,updated,false))return; setCurrent("Vendas");
    } else {
      const customer = budget.customerId ? customerRecords.find(item=>item.id===budget.customerId) : findUniqueRegistrationName(customerRecords,budget.client);
      if(!customer){setSavedMessage("Vincule o cadastro correto ao orçamento antes de gerar a OS.");return;}
      const budgetStructure = budget.structureId ? (moduleRecords["Unidades e setores"] ?? []).find(item => item.id === budget.structureId && item.client === budget.client) : undefined;
      const order: ServiceOrder = { id:`#OS-${String(Math.max(15499,...serviceOrders.map(item => Number(item.id.replace(/\D/g,""))||0))+1).padStart(5,"0")}`, client:budget.client, customerId:budget.customerId || customer?.id, unit:budget.unitId ? budget.unit || "Matriz" : budgetStructure?.name || budget.unit || "Matriz", structureId:budget.structureId || budgetStructure?.id, unitId:budget.unitId || budgetStructure?.id, sector:budget.sector, sectorId:budget.sectorId, room:budget.room, roomId:budget.roomId, sourceBudgetId:budget.id, total:budget.value, discount:budget.discount, service:budget.purchaseItems?.map(item => item.description).join(", ") || budget.name, tech:"Não definido", date:new Date().toISOString().slice(0,10), time:"A definir", address:budgetStructure?.address || customer?.address || "", status:"Aberta", tone:"blue", avatar:budget.client.split(" ").map(item => item[0]).slice(0,2).join(""), catalogItems:budget.purchaseItems?.filter(item => item.kind !== "Custo adicional").map(item => ({ id:item.productId || item.id, name:item.description, quantity:item.quantity, kind:item.kind === "Produto" ? "Produto" : "Serviço" })) };
      const updatedOrders = [order,...serviceOrders]; const updatedModules = { ...moduleRecords, Orçamentos:(moduleRecords.Orçamentos ?? []).map(item => item.id === budget.id ? {...item,status:"Convertido em OS"} : item) };
      if(!await persistSharedState(customerRecords,updatedOrders,updatedModules,false))return; setCurrent("Ordens de serviço");setSelectedOrder(order);
    }
    setSavedMessage(`Orçamento convertido em ${target}.`); window.setTimeout(() => setSavedMessage(""),2500);
    } finally {budgetConversionLock.current=false;}
  };
  // Item 79: gera, numa só gravação, as OS das visitas PMOC do mês e vincula cada uma ao plano.
  const generatePmocMonthVisits = async (batch: { plan: { id: string; client?: string; customerId?: string; unit?: string; unitId?: string; sector?: string; sectorId?: string; room?: string; roomId?: string; equipmentIds?: string[] }; seed: { date: string; description: string; priority: string } }[]) => {
    if (!batch.length || !hasAction("Ordens de serviço","Criar") || !hasAction("PMOC e conformidade","Editar")) return;
    const currentPlans=(moduleRecords.PMOC??[]) as unknown as PmocVisitPlan[];
    const reviewedPlans=currentPlans.filter(plan=>plan.status==="Ativo"&&!pmocPlanReadiness(plan,customerRecords,(moduleRecords.Equipamentos??[]) as unknown as Record<string,unknown>[],agendaToday()).length);
    const reviewedBatch=pmocMonthlyBatch(reviewedPlans,serviceOrders,agendaToday()).filter(entry=>batch.some(item=>item.plan.id===entry.plan.id&&item.seed.date===entry.seed.date));
    if(reviewedBatch.length!==batch.length){showFeedback("Algum plano mudou ou ainda possui dados pendentes; revise o lote antes de gerar OS.","error",5000);return;}
    if(!window.confirm(`Criar ${reviewedBatch.length} OS internas de visita preventiva, sem agendar técnico/horário ou enviar mensagens?`))return;
    let next = Math.max(15499, ...serviceOrders.map(item => Number(item.id.replace(/\D/g, "")) || 0));
    const created: ServiceOrder[] = [];
    const links = new Map<string, string>();
    for (const { plan, seed } of reviewedBatch) {
      const customer = plan.customerId ? customerRecords.find(item => item.id === plan.customerId) : findUniqueRegistrationName(customerRecords, plan.client || "");
      if (!customer) continue;
      next += 1;
      const id = `#OS-${String(next).padStart(5, "0")}`;
      created.push({ id, client: customer.name, customerId: customer.id, unit: plan.unit || "Matriz", unitId: plan.unitId, sector: plan.sector, sectorId: plan.sectorId, room: plan.room, roomId: plan.roomId, service: "Manutenção preventiva — PMOC", description: seed.description, priority: seed.priority, tech: "Não definido", date: seed.date, time: "A definir", address: customer.address || "", status: "Aberta", tone: "blue", avatar: customer.name.split(" ").map(part => part[0]).slice(0, 2).join(""), equipmentIds: plan.equipmentIds } as ServiceOrder);
      links.set(plan.id, id);
    }
    if (!created.length) { showFeedback("Nenhuma visita com cliente cadastrado para gerar.", "error", 4000); return; }
    const updatedModules = { ...moduleRecords, PMOC: (moduleRecords.PMOC ?? []).map(record => links.has(record.id) ? { ...record, plannedVisitOrderId: links.get(record.id) } : record) };
    if (!await persistSharedState(customerRecords, [...created, ...serviceOrders], updatedModules, false)) return;
    showFeedback(`${created.length} OS de visita PMOC criada${created.length === 1 ? "" : "s"} (${created[0].id}${created.length > 1 ? ` a ${created.at(-1)?.id}` : ""}). Defina técnico e horário na agenda.`, "success", 6000);
  };
  const recordSaveLock=useRef(false);
  const saveRecord = async (data: ModalSave) => {
    if(recordSaveLock.current){
      if(data.title==="Nova ordem de serviço")throw new Error("Outro registro está sendo salvo. Aguarde e tente novamente.");
      return;
    }
    recordSaveLock.current=true;
    try{
    if (data.title.startsWith("Nova unidade, filial ou setor") || data.title.startsWith("Novo setor") || data.title.startsWith("Nova sala") || data.title.startsWith("Nova sala ou ambiente")) {
      const parentCustomer = data.title.split("•")[1]?.trim() || data.client;
      const structure: ModuleRecord = { id:`SET-${Date.now().toString().slice(-6)}`, name:data.name, client:parentCustomer, description:data.description || data.doc, doc:data.doc, contact:data.contact, phone:data.phone, address:data.address, category:data.category || "Setor", parentId:data.parentId || undefined, parentUnit:data.parentUnit || undefined, hierarchyLevel:data.hierarchyLevel || undefined, environmentType:data.environmentType, roomNumber:data.roomNumber, floor:data.floor, block:data.block, localResponsible:data.localResponsible, extension:data.extension, criticality:data.criticality, priorityAttendance:data.priorityAttendance, status:"Ativo", createdAt:new Date().toLocaleString("pt-BR"), legalName:data.legalName, tradeName:data.tradeName, email:data.email, zipCode:data.zipCode, street:data.street, addressNumber:data.addressNumber, complement:data.complement, neighborhood:data.neighborhood, city:data.city, state:data.state, stateRegistration:data.stateRegistration, municipalRegistration:data.municipalRegistration, cnaeMain:data.cnaeMain, taxStatus:data.taxStatus };
      if (!parentCustomer || !customerRecords.some(customer => customer.name === parentCustomer)) {
        setSavedMessage("Não foi possível salvar: cliente principal não identificado.");
        return;
      }
      const updatedModules = { ...moduleRecords, "Unidades e setores":[structure,...(moduleRecords["Unidades e setores"] ?? [])] };
      const updatedCustomers = customerRecords.map(customer => customer.name === parentCustomer ? {...customer,units:(Number(customer.units) || 0)+1} : customer);
      try {
        if(!await persistSharedState(updatedCustomers,serviceOrders,updatedModules))return;
        setSavedMessage(`${data.category || "Setor"} vinculado a ${parentCustomer} com sucesso.`);
        window.setTimeout(() => setSavedMessage(""), 3000);
      } catch (error) {
        setSavedMessage(error instanceof Error ? `Falha ao salvar setor: ${error.message}` : "Falha ao salvar setor. Os dados anteriores foram preservados.");
        return;
      }
    } else if (data.title === "Novo cliente") {
      const documentError = customerDocumentError(data.doc);
      if (documentError) {
        setSavedMessage(`Cliente não salvo • ${documentError}`);
        return;
      }
      const newCustomer: Customer = {
        id: `CLI-${Date.now().toString().slice(-6)}`,
        name: data.name,
        doc: data.doc,
        contact: data.contact,
        phone: data.phone,
        personType: data.personType,
        organizationType: data.organizationType,
        legalName: data.legalName,
        tradeName: data.tradeName,
        email: data.email,
        zipCode: data.zipCode,
        street: data.street,
        addressNumber: data.addressNumber,
        complement: data.complement,
        neighborhood: data.neighborhood,
        city: data.city,
        state: data.state,
        stateRegistration: data.stateRegistration,
        municipalRegistration: data.municipalRegistration,
        cnaeMain: data.cnaeMain,
        taxStatus: data.taxStatus,
        address: data.address,
        units: 0,
        status: "Ativo",
        creditLimit: data.creditLimit ?? 0,
        balancePosted: data.balancePosted ?? 0,
        financialStatus: data.financialStatus ?? "Liberado",
      };
      const updatedCustomers = [newCustomer, ...customerRecords];
      const updatedModules=appendAudit(moduleRecords,"Cliente criado",`Clientes • ${newCustomer.name}`,"Novo cadastro de cliente.",{moduleName:"Clientes",recordId:newCustomer.id,after:newCustomer as unknown as Record<string,unknown>});
      if(!await persistSharedState(updatedCustomers, serviceOrders, updatedModules))return;
      setCurrent("Clientes");
      showFeedback(`Cliente ${newCustomer.name} cadastrado com sucesso!`, "success", 6000, [{label:"Abrir nova O.S.",onClick:()=>{setCurrent("Ordens de serviço");setModal("Nova ordem de serviço");}}]);
    } else if (data.title === "Nova ordem de serviço") {
      const alreadySaved=data.creationRequestId?serviceOrders.find(order=>order.creationRequestId===data.creationRequestId):undefined;
      if(alreadySaved){
        if(osDraftScope&&activeQueueScope.current===localScope){try{localStorage.removeItem(osDraftScope+data.creationRequestId);refreshOsDrafts();}catch{/* The same token remains protected by the bank. */}}
        setSelectedOrder(alreadySaved);setCurrent("Ordens de serviço");setModal("");setOrderSeed(undefined);
        showFeedback(`O.S. ${alreadySaved.id} já confirmada. Nenhuma cópia foi criada.`, "success");
        return;
      }
      if(data.inlineCustomer&&(!hasAction("Clientes","Criar")||!navigator.onLine||databaseMode!=="online"))throw new Error("Conecte-se com permissão de cadastro para confirmar cliente e OS. O rascunho permanece neste aparelho.");
      if(data.inlineCustomer&&(data.customerId||data.unitId||data.sectorId||data.roomId||data.structureId||(data.equipmentIds||[]).length))throw new Error("Revise os vínculos do novo cliente antes de agendar.");
      const inlineCreated:Customer|undefined=data.inlineCustomer?prepareInlineOrderCustomer(data.inlineCustomer,customerRecords,data.creationRequestId||""):undefined;
      const confirmedCustomer=inlineCreated||(data.customerId?customerRecords.find(customer=>customer.id===data.customerId):findUniqueRegistrationName(customerRecords,data.client));
      if(!confirmedCustomer||confirmedCustomer.status==="Inativo")throw new Error("O cliente não foi confirmado. Selecione um cadastro ativo.");
      const newOrder: ServiceOrder = {
        id: nextDesktopOsId(serviceOrders),
        creationRequestId:data.creationRequestId,
        client: confirmedCustomer.name,
        customerId: confirmedCustomer.id,
        unit: data.unit || "Unidade principal",
        unitId: data.unitId,
        sectorId: data.sectorId,
        roomId: data.roomId,
        service: data.catalogItems.length ? data.catalogItems.map(item => item.name).join(", ") : data.description || "Atendimento técnico",
        tech: data.tech,
        date: data.date,
        time: data.time || "A definir",
        address: data.address,
        status: data.status === "Rascunho" ? "Rascunho" : "Agendada",
        tone: data.status === "Rascunho" ? "slate" : "violet",
        avatar: data.client.split(" ").map(word => word[0]).slice(0, 2).join("").toUpperCase(),
        catalogItems: data.catalogItems,
        equipmentIds: data.equipmentIds,
        total: data.value,
        servicesTotal: data.servicesTotal,
        productsTotal: data.productsTotal,
        discount: data.discount,
        request: data.description,
        communicationDraft: data.communicationDraft,
        priority: data.priority,
        serviceType: data.serviceType,
        checklist: data.checklist,
        tag: data.tag,
        externalCode: data.externalCode,
        checkInRequirement: data.checkInRequirement,
        estimatedDurationMinutes: data.estimatedDurationMinutes,
        pmocRepeatEnabled: data.pmocRepeatEnabled,
        npsEnabled: data.npsEnabled,
        whatsappPhone: data.phone,
        whatsappUpdatesEnabled: data.whatsappUpdatesEnabled,
        whatsappAppointmentReminderEnabled: data.whatsappAppointmentReminderEnabled,
        whatsappStatusUpdatesEnabled: data.whatsappStatusUpdatesEnabled,
        appointmentReminderHours: data.appointmentReminderHours,
        lastMaintenanceDate: data.date,
        sector: data.sector || undefined,
        room: data.room || undefined,
        structureId: data.structureId,
        reviewPeriodMonths: 6,
        notifyDaysBefore: 15,
      };
      const deferOs=()=>{
        if(!osDraftScope||activeQueueScope.current!==localScope)throw new Error("Sem sessão local desta empresa. A OS permanece em edição.");
        try{saveDesktopOsDraft(localStorage,osDraftScope,{...newOrder});}catch(error){if(error instanceof Error&&["QuotaExceededError","NS_ERROR_DOM_QUOTA_REACHED","SecurityError"].includes(error.name))throw new Error("Não foi possível guardar a OS no armazenamento do navegador. O formulário continua aberto; reconecte e tente salvar, sem limpar os rascunhos.");throw error;}
        refreshOsDrafts();
      };
      if(!navigator.onLine||databaseMode!=="online"){
        if(!hasAction("Ordens de serviço","Criar"))throw new Error("Sem permissão para criar ordem de serviço.");
        deferOs();
        setCurrent("Ordens de serviço");setModal("");setOrderSeed(undefined);
        showFeedback("OS guardada neste aparelho. Horário e técnico ainda não estão reservados. Envie quando a conexão voltar.","info",6000);
        return;
      }
      const updatedOrders = [newOrder, ...serviceOrders];
      let updatedModules=appendAudit(moduleRecords,"OS criada",`Ordens de serviço • ${newOrder.id}`,"Nova ordem de serviço cadastrada.",{moduleName:"Ordens de serviço",recordId:newOrder.id,after:newOrder as unknown as Record<string,unknown>});
      let updatedCustomers=inlineCreated?[inlineCreated,...customerRecords]:customerRecords;
      if(inlineCreated)updatedModules=appendAudit(updatedModules,"Cliente criado",`Clientes • ${inlineCreated.name}`,"Cadastro e OS confirmados na mesma operação.",{moduleName:"Clientes",recordId:inlineCreated.id,after:inlineCreated as unknown as Record<string,unknown>});
      if(data.copyVisitAddressToCustomer){
        if(!hasAction("Clientes","Editar"))throw new Error("Seu perfil não permite atualizar o cadastro do cliente. Desmarque a opção de salvar o endereço no cadastro.");
        const customer=customerRecords.find(row=>row.id===newOrder.customerId);
        if(!customer||customer.address?.trim()||customer.street?.trim()||data.unit||data.sector||data.room||!newOrder.address?.trim())throw new Error("O cadastro ou local mudou. Confira o endereço e desmarque a opção de atualizar o cadastro.");
        const updated={...customer,address:newOrder.address.trim()};
        updatedCustomers=customerRecords.map(row=>row.id===customer.id?updated:row);
        updatedModules=appendAudit(updatedModules,"Cliente atualizado",`Clientes • ${customer.name}`,"Endereço principal confirmado no Agendamento Fácil.",{moduleName:"Clientes",recordId:customer.id,before:customer as unknown as Record<string,unknown>,after:updated as unknown as Record<string,unknown>});
      }
      if(!await persistSharedState(updatedCustomers, updatedOrders, updatedModules,false,receipt=>receipt.serviceOrders.some(row=>row.id===newOrder.id&&row.creationRequestId===newOrder.creationRequestId&&row.customerId===confirmedCustomer.id)&&(!inlineCreated||receipt.customers.some(row=>row.id===inlineCreated.id)))){
        // The response may have been lost after the commit. Preserve the original creation token.
        if(inlineCreated)throw new Error("Cliente e OS não foram confirmados. O formulário completo foi preservado; revise a conexão antes de tentar novamente.");
        let keptLocally=false;
        if(osDraftScope&&activeQueueScope.current===localScope){try{deferOs();keptLocally=true;}catch{/* The form still has the full attempt. */}}
        throw new Error(keptLocally?"O banco não confirmou a OS. Há uma cópia em Ordens guardadas neste aparelho; nenhum horário foi confirmado.":"O banco não confirmou a OS. Os campos estão preservados. Confira a conexão antes de tentar novamente.");
      }
      if(osDraftScope&&activeQueueScope.current===localScope&&newOrder.creationRequestId){try{localStorage.removeItem(osDraftScope+newOrder.creationRequestId);refreshOsDrafts();}catch{/* A later review can reconcile it by creation token. */}}
      setCurrent("Ordens de serviço");
      showFeedback(`O.S. ${newOrder.id} aberta com sucesso!`, "success", 6000, [{label:"Imprimir Ordem",onClick:()=>{void quickPrintServiceOrder(newOrder,activeCompany);}}]);
    } else {
      const requestedModule = data.title.includes("•") ? data.title.split("•").pop()!.trim() : data.title.replace(/^Novo(a)?\s+/i, "");
      const moduleName = requestedModule === "Serviços" || requestedModule === "Produtos" ? `${data.kind}s` : requestedModule;
      if (!moduleName || customerRecords.some(customer => customer.name === moduleName)) {
        // Título de formulário com nome de cliente no lugar do módulo: não cria um "módulo" novo com esse nome.
        setSavedMessage("Não foi possível salvar: o tipo de cadastro não foi identificado. Feche o formulário e abra de novo pelo cliente.");
        return;
      }
      if(moduleName==="Financeiro"&&data.transactionType!=="Pagar"&&data.transactionType!=="Receber"){showFeedback("Selecione conta a pagar ou receber antes de salvar.","error",6000);return;}
      const linkedOs=moduleName==="Equipamentos"&&equipmentSeed?serviceOrders.find(item=>item.id===equipmentSeed.orderId):undefined;
      if(moduleName==="Equipamentos") {
        const equipmentCustomer=data.customerId?customerRecords.find(customer=>customer.id===data.customerId):findUniqueRegistrationName(customerRecords,data.client);
        if(!equipmentCustomer || equipmentCustomer.status==="Inativo" || (equipmentSeed && (!linkedOs || !hasAction("Ordens de serviço","Editar") || (linkedOs.customerId?linkedOs.customerId!==equipmentCustomer.id:findUniqueRegistrationName(customerRecords,linkedOs.client)?.id!==equipmentCustomer.id) || (["unitId","sectorId","roomId","structureId"] as const).some(key=>linkedOs[key]&&data[key]!==linkedOs[key])))){showFeedback("Confirme um cliente ativo e o mesmo local da OS antes de vincular este equipamento.","error",6000);return;}
      }
      const record: ModuleRecord = {
        id: `${moduleName.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-6)}`,
        name: data.name || moduleName,
        client: data.client,
        customerId: data.customerId || findUniqueRegistrationName(customerRecords,data.client)?.id,
        unitId:data.unitId,sectorId:data.sectorId,roomId:data.roomId,structureId:data.structureId,unit:data.unit,sector:data.sector,room:data.room,
        description: data.description,
        createdAt: new Date().toLocaleString("pt-BR"),
        kind: requestedModule === "Serviços" || requestedModule === "Produtos" ? data.kind : undefined,
        status: data.status,
        date: data.date,
        value: data.value,
        category: data.category,
        productGroup: requestedModule === "Produtos" ? data.productGroup?.trim() || undefined : undefined,
        purchaseItems: data.purchaseItems,
        paymentType: data.paymentType,
        paymentMethod: data.paymentMethod,
        installments: data.installments,
        firstDueDate: data.firstDueDate,
        paymentInstallments: data.paymentInstallments,
        invoiceNumber: moduleName === "Compras" ? data.invoiceNumber || undefined : undefined,
        invoiceSeries: moduleName === "Compras" ? data.invoiceSeries || undefined : undefined,
        supplierDoc: moduleName === "Compras" ? data.supplierDoc || undefined : undefined,
        engineer: data.engineer,
        address: data.workAddress,
        blockLot: data.blockLot,
        endDate: data.endDate,
        progress: data.progress,
        commission: data.commission,
        cost: data.cost,
        ...((moduleName==="Produtos"||moduleName==="Serviços")?{costLines:data.costLines,costTaxPercent:data.costTaxPercent,costMarginPercent:data.costMarginPercent,costCardFeePercent:data.costCardFeePercent,costExpensePercent:data.costExpensePercent}:{}),
        doc: data.doc || undefined,
        contact: data.contact || undefined,
        phone: data.phone || undefined,
        legalName: data.legalName || undefined,
        tradeName: data.tradeName || undefined,
        email: data.email || undefined,
        zipCode: data.zipCode || undefined,
        street: data.street || undefined,
        addressNumber: data.addressNumber || undefined,
        complement: data.complement || undefined,
        neighborhood: data.neighborhood || undefined,
        city: data.city || undefined,
        state: data.state || undefined,
        stateRegistration: data.stateRegistration || undefined,
        municipalRegistration: data.municipalRegistration || undefined,
        cnaeMain: data.cnaeMain || undefined,
        taxStatus: data.taxStatus || undefined,
        sku: data.sku || undefined, barcode: data.barcode || undefined, brand: data.brand || undefined, model: data.model || undefined, supplier: data.supplier || undefined,
        stockCurrent: data.kind === "Produto" ? data.stockCurrent : undefined, stockMin: data.kind === "Produto" ? data.stockMin : undefined, stockMax: data.kind === "Produto" ? data.stockMax : undefined, stockLocation: data.kind === "Produto" ? data.stockLocation || undefined : undefined,
        warrantyMonths: data.warrantyMonths || undefined, estimatedMinutes: data.kind === "Serviço" ? data.estimatedMinutes : undefined, unitOfMeasure: data.unitOfMeasure || undefined,
        catalogImage: (moduleName==="Produtos"||moduleName==="Serviços") ? data.catalogImage || undefined : undefined,
        catalogImageName: (moduleName==="Produtos"||moduleName==="Serviços") ? data.catalogImageName || undefined : undefined,
        catalogImageUpdatedAt: (moduleName==="Produtos"||moduleName==="Serviços") ? data.catalogImageUpdatedAt || undefined : undefined, ncm:data.kind==="Produto"?data.ncm||undefined:undefined, cest:data.kind==="Produto"?data.cest||undefined:undefined, cfop:data.kind==="Produto"?data.cfop||undefined:undefined, cst:data.kind==="Produto"?data.cst||undefined:undefined, csosn:data.kind==="Produto"?data.csosn||undefined:undefined, taxOrigin:data.kind==="Produto"?data.taxOrigin||undefined:undefined, serviceCode:data.kind==="Serviço"?data.serviceCode||undefined:undefined, issRate:data.kind==="Serviço"?data.issRate||undefined:undefined, tablePrices:data.kind==="Produto"?data.tablePrices:undefined, wholesalePrice:data.kind==="Produto"?data.wholesalePrice:undefined, wholesaleMinimumQuantity:data.kind==="Produto"?data.wholesaleMinimumQuantity:undefined, technicalSheet:data.technicalSheet||[],
        transactionType: moduleName === "Financeiro" ? data.transactionType : undefined,
        employeeJobTitle: moduleName === "Funcionários" ? data.employeeJobTitle : undefined,
        employeeRole: moduleName === "Funcionários" ? data.employeeRole : undefined,
        employeePermissions: moduleName === "Funcionários" ? data.employeePermissions : undefined,
        employeeUsername: moduleName === "Funcionários" ? data.employeeUsername?.trim().toLocaleLowerCase("pt-BR") : undefined,
        employeeSignature:moduleName === "Funcionários" ? data.employeeSignature : undefined,
        employeePasswordHash: moduleName === "Funcionários" && data.employeePassword ? await passwordHash(data.employeePassword) : undefined,
        equipmentType: moduleName === "Equipamentos" ? data.equipmentType : undefined,
        capacityBtus: moduleName === "Equipamentos" ? data.capacityBtus : undefined,
        serialNumber: moduleName === "Equipamentos" ? data.serialNumber : undefined,
        voltage: moduleName === "Equipamentos" ? data.voltage : undefined,
        refrigerant: moduleName === "Equipamentos" ? data.refrigerant : undefined,
        frequency: moduleName === "Equipamentos" ? data.frequency : undefined,
        current: moduleName === "Equipamentos" ? data.current : undefined,
        power: moduleName === "Equipamentos" ? data.power : undefined,
        refrigerantCharge: moduleName === "Equipamentos" ? data.refrigerantCharge : undefined,
        manufactureDate: moduleName === "Equipamentos" ? data.manufactureDate : undefined,
        manufacturerCode: moduleName === "Equipamentos" ? data.manufacturerCode : undefined,
        equipmentLabelImage: moduleName === "Equipamentos" ? data.equipmentLabelImage : undefined,
        equipmentLabelImageName: moduleName === "Equipamentos" ? data.equipmentLabelImageName : undefined,
        equipmentLabelHistory: moduleName === "Equipamentos" ? data.equipmentLabelHistory : undefined,
        installationLocation: moduleName === "Equipamentos" ? data.installationLocation : undefined,
        installationDate: moduleName === "Equipamentos" ? data.installationDate : undefined,
        nextMaintenanceDate: moduleName === "Equipamentos" ? data.nextMaintenanceDate : undefined,
        equipmentUnit: moduleName === "Equipamentos" ? data.equipmentUnit : undefined,
      };
      let updatedRecords = { ...moduleRecords, [moduleName]: [record, ...(moduleRecords[moduleName] ?? [])] };
      if (moduleName === "Compras" && data.xmlImported) {
        const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
        const currentSuppliers = updatedRecords.Fornecedores ?? [];
        if (data.registerSupplier && !currentSuppliers.some(item => normalize(item.name) === normalize(data.client))) {
          const supplier: ModuleRecord = { id: `FOR-${Date.now().toString().slice(-6)}`, name: data.client, client: data.client, description: `${data.supplierDoc ? `CNPJ/CPF ${data.supplierDoc} • ` : ""}Fornecedor cadastrado automaticamente pela importação do XML`, createdAt: new Date().toLocaleString("pt-BR"), status: "Ativo", category: "Fornecedor de produtos" };
          updatedRecords = { ...updatedRecords, Fornecedores: [supplier, ...currentSuppliers] };
        }
        const currentProducts = updatedRecords.Produtos ?? [];
        const newProducts: ModuleRecord[] = [];
        data.purchaseItems.filter(item => item.registerProduct && !item.productId).forEach((item, index) => {
          const existing = [...currentProducts, ...newProducts].find(product => normalize(product.name) === normalize(item.description));
          if (existing) item.productId = existing.id;
          else {
            const product: ModuleRecord = { id: `PRO-${Date.now().toString().slice(-5)}-${index + 1}`, name: uppercaseRegistrationText(item.description), client: data.client, description: `PRODUTO CADASTRADO AUTOMATICAMENTE PELA COMPRA ${record.id}`, createdAt: new Date().toLocaleString("pt-BR"), kind: "Produto", status: "Ativo", value: item.unitValue, category: data.category || "Produto importado por XML" };
            item.productId = product.id;
            newProducts.push(product);
          }
        });
        record.purchaseItems = data.purchaseItems;
        if (newProducts.length) updatedRecords = { ...updatedRecords, Produtos: [...newProducts, ...currentProducts] };
      }
      if (moduleName === "Compras" && data.paymentType === "A prazo") {
        const baseDueDate = new Date(`${data.firstDueDate}T12:00:00`);
        const installmentCount = Math.max(1, data.paymentInstallments.length || data.installments);
        const baseInstallmentValue = Number((data.value / installmentCount).toFixed(2));
        const payables: ModuleRecord[] = Array.from({ length: installmentCount }, (_, index) => {
          const xmlInstallment = data.paymentInstallments[index];
          const dueDate = xmlInstallment?.dueDate ? new Date(`${xmlInstallment.dueDate}T12:00:00`) : new Date(baseDueDate);
          if (!xmlInstallment?.dueDate) dueDate.setMonth(baseDueDate.getMonth() + index);
          const installmentValue = xmlInstallment?.value || (index === installmentCount - 1 ? Number((data.value - baseInstallmentValue * (installmentCount - 1)).toFixed(2)) : baseInstallmentValue);
          return {
            id: `FIN-${record.id}-${String(index + 1).padStart(2, "0")}`,
            name: `Conta a pagar • ${record.name} • ${index + 1}/${installmentCount}`,
            client: data.client,
            description: `Compra ${record.id} • ${data.paymentMethod}${xmlInstallment ? " • Importado do XML" : ""}`,
            createdAt: new Date().toLocaleString("pt-BR"),
            status: "Em aberto",
            date: dueDate.toISOString().slice(0, 10),
            value: installmentValue,
            category: data.category || "Compra de produtos",
            paymentType: data.paymentType,
            paymentMethod: data.paymentMethod,            transactionType: "Pagar",
            purchaseId: record.id,
            installmentNumber: index + 1,
            installments: installmentCount,
          };
        });
        updatedRecords = { ...updatedRecords, Financeiro: [...payables, ...(moduleRecords.Financeiro ?? [])] };
      }
      const linkedOrderId = moduleName === "Equipamentos" ? equipmentSeed?.orderId : undefined;
      const ordersAfterSave = linkedOrderId ? serviceOrders.map(order => order.id === linkedOrderId ? { ...order, equipmentIds: [...new Set([...(order.equipmentIds ?? []), record.id])] } : order) : serviceOrders;
      if(!await persistSharedState(customerRecords, ordersAfterSave, updatedRecords))return;
      if (linkedOrderId) {
        setEquipmentSeed(undefined);
        const linkedOrder = ordersAfterSave.find(order => order.id === linkedOrderId);
        if (linkedOrder) setSelectedOrder(linkedOrder);
        setModal(""); setOrderSeed(undefined);
        setSavedMessage(`Equipamento cadastrado e vinculado à ${linkedOrderId}.`);
        window.setTimeout(() => setSavedMessage(""), 3500);
        return;
      }
      setCurrent(moduleName);
      setSavedMessage(moduleName === "Compras" && data.paymentType === "A prazo" ? `Compra gravada e ${Math.max(1, data.paymentInstallments.length || data.installments)} parcela(s) lançada(s) em Contas a Pagar.` : "Registro gravado com sucesso.");
    }
    setModal("");setOrderSeed(undefined);
    window.setTimeout(() => setSavedMessage(""), 3500);
    }finally{recordSaveLock.current=false;}
  };
  const titles: Record<string,string> = { "Painel inicial": "Olá", "Atividades": "Central de atividades", "Clientes": "Gestão de clientes", "Obras": "Gestão de obras", "Fiscal": "Central Fiscal", "Integridade do Sistema": "Integridade do Sistema" };
  const subtitles: Record<string,string> = { "Painel inicial": "Uma visão completa da sua empresa em tempo real.", "Atividades": "Histórico operacional de ações, alterações e usuários.", "Agenda": "Confira os clientes, serviços e horários da equipe.", "Financeiro": "Acompanhe títulos, caixa e movimentações da empresa.", "Configurações": "Gerencie dados da empresa, integrações e segurança.", "Licitações": "Acompanhe oportunidades, documentos e execução contratual.", "Central de pendências": "Acompanhe as prioridades e os próximos passos da operação.", "Clientes": "Cadastros, unidades, histórico e relacionamento.", "Obras": "Planejamento, execução, perdas, custos e progresso em um único módulo.", "Fiscal": "NF-e, NFC-e, NFS-e, DF-e, validação e acompanhamento fiscal.", "Integridade do Sistema": "Diagnóstico empresarial somente leitura da base operacional." };
  const logout = async () => {
    try { await lockProarSession(); } catch { showFeedback("Não foi possível bloquear com segurança. Verifique a conexão e tente novamente.", "error"); }
  };
  const deleteCustomer = async (customer: Customer) => {
    const reason = window.prompt("Motivo da inativação do cliente:"); if (!reason?.trim()) return;
    if (!window.confirm(`Inativar o cliente “${customer.name}”? O cadastro, seus vínculos e histórico serão preservados.`)) return;
    const updatedCustomers = customerRecords.map(item => item.id === customer.id ? { ...item, status: "Inativo", changeReason: reason.trim() } : item);
    if(!await persistSharedState(updatedCustomers,serviceOrders,moduleRecords,false))return;
    setSavedMessage("Cliente inativado com sucesso. O histórico foi preservado.");
  };
  const deleteOrder = async (order: ServiceOrder) => {
    const reason = window.prompt("Motivo do cancelamento da OS:"); if (!reason?.trim()) return;
    if (!window.confirm(`Cancelar a ordem ${order.id}? A ordem continuará disponível no histórico.`)) return;
    const updatedOrders = serviceOrders.map(item => item.id === order.id ? { ...item, status: "Cancelada", tone: "red", changeReason: reason.trim() } : item);
    if(!await persistSharedState(customerRecords,updatedOrders,moduleRecords,false))return;
    setSelectedOrder(null);
    showFeedback(`Ordem ${order.id} cancelada. O histórico foi preservado.`, "success", 8500, [{
      label:"Desfazer",
      onClick:async()=>{
        const latest=serviceOrders.find(item=>item.id===order.id);
        if(!latest||!/cancelad/i.test(latest.status||"")){showFeedback("Não foi possível desfazer: a OS mudou desde o cancelamento.","warning");return;}
        const restoredOrders=serviceOrders.map(item=>item.id===order.id?order:item);
        if(await persistSharedState(customerRecords,restoredOrders,moduleRecords,false))showFeedback(`Cancelamento da OS ${order.id} desfeito. O status anterior foi restaurado.`,"success");
      },
    }]);
  };
  const deleteModuleRecord = async (moduleName: string, record: ModuleRecord) => {
    const reason = window.prompt("Informe o motivo do cancelamento ou inativação:");
    if (!reason?.trim()) return;
    record = { ...record, changeReason: reason.trim() };
    const cancellation = /Vendas|Orçamentos|Compras|Financeiro/.test(moduleName);
    if (!window.confirm(`${cancellation ? "Cancelar" : "Inativar"} o registro “${record.name}”? O histórico será mantido.`)) return;
    const updatedModules = { ...moduleRecords, [moduleName]: (moduleRecords[moduleName] ?? []).map(item => item.id === record.id ? { ...item, changeReason: reason.trim(), status: cancellation ? "Cancelado" : "Inativo" } : item) };
    if(!await persistSharedState(customerRecords,serviceOrders,updatedModules,false))return;
    setSavedMessage(`${cancellation ? "Registro cancelado" : "Registro inativado"} com histórico preservado.`);
    window.setTimeout(() => setSavedMessage(""), 3000);
  };
  const bulkUpdateModuleRecords = async (moduleName: string, changed: ModuleRecord[], detail: string) => {
    if (!changed.length) return false;
    const byId = new Map(changed.map(record => [record.id, record]));
    let updatedModules = { ...moduleRecords, [moduleName]: (moduleRecords[moduleName] ?? []).map(item => byId.get(item.id) ?? item) };
    updatedModules = appendAudit(updatedModules, "Registro atualizado", `${moduleName} • ${changed.length} registro(s)`, detail, { moduleName });
    if (!await persistSharedState(customerRecords, serviceOrders, updatedModules)) return false;
    showFeedback(`${changed.length} registro${changed.length === 1 ? "" : "s"} atualizado${changed.length === 1 ? "" : "s"}.`, "success", 3000);
    return true;
  };
  const updateModuleRecord = async (moduleName: string, record: ModuleRecord) => {
    if (moduleName === "Produtos") record = normalizeRegistration(record, PRODUCT_TEXT_FIELDS);
    const oldRecord = (moduleRecords[moduleName] ?? []).find(item => item.id === record.id);
    if (moduleName === "Produtos" && oldRecord && Number(record.stockCurrent || 0) !== Number(oldRecord.stockCurrent || 0)) {
      const reason = window.prompt("Motivo do ajuste de estoque:"); if (!reason?.trim()) return false;
      record = { ...record, stockAdjustmentReason: reason.trim() };
    }
    if (oldRecord && !/cancelad|inativ/i.test(oldRecord.status || "") && /cancelad|inativ/i.test(record.status || "")) {
      const reason = window.prompt("Motivo do cancelamento ou inativação:"); if (!reason?.trim()) return false;
      record = { ...record, changeReason: reason.trim() };
    }
    const currentRecords = moduleRecords[moduleName] ?? [];
    const exists = currentRecords.some(item => item.id === record.id);
    let updatedModules = { ...moduleRecords, [moduleName]: exists ? currentRecords.map(item => item.id === record.id ? record : item) : [record, ...currentRecords] };
    if (moduleName === "Compras" && record.status === "Recebida") {
      const payableId = `FIN-${record.id}`;
      const hasPayable = (updatedModules["Financeiro"] ?? []).some(item => item.id === payableId || item.purchaseId === record.id);
      // Compras a prazo já geram parcelas FIN-<compra>-NN no cadastro. Não criar
      // um segundo título integral quando o recebimento da mercadoria for confirmado.
      const hasInstallmentPayables = (updatedModules["Financeiro"] ?? []).some(item => item.purchaseId === record.id && Boolean(item.installmentNumber));
      if (!hasPayable && !hasInstallmentPayables) updatedModules = { ...updatedModules, "Financeiro": [{ ...record, id: payableId, name: `Conta a pagar • ${record.name}`, status: "Em aberto", category: record.category || "Compra de produtos", transactionType:"Pagar", purchaseId: record.id, createdAt: new Date().toLocaleString("pt-BR") }, ...(updatedModules["Financeiro"] ?? [])] };
      // Recebimentos por item são registrados pelo servidor no livro de estoque.
    }
    updatedModules = appendAudit(updatedModules, exists ? "Registro atualizado" : "Registro criado", `${moduleName} • ${record.name}`, exists ? "Alteração registrada pelo usuário" : "Novo cadastro registrado pelo usuário", { moduleName, recordId:record.id, before:oldRecord as unknown as Record<string,unknown> | undefined, after:record as unknown as Record<string,unknown> });
    if(!await persistSharedState(customerRecords,serviceOrders,updatedModules))return false;
    showFeedback(moduleName === "Compras" && record.status === "Recebida" ? "Compra recebida com sucesso • estoque e conta a pagar atualizados." : exists ? "Alteração salva com sucesso." : "Cadastro salvo com sucesso.", "success");
    return true;
  };
  const createQuickCustomer = async (draft: CustomerDraft): Promise<Customer|null> => {
    draft = normalizeRegistration(draft, CUSTOMER_NAME_FIELDS);
    const documentError = customerDocumentError(draft.doc);
    if (documentError) { showFeedback(documentError, "error"); return null; }
    const existing = customerRecords.find(item => normalizeRelation(item.doc) === normalizeRelation(draft.doc) && draft.doc.replace(/\D/g, "").length >= 11);
    if (existing) return existing;
    const created: Customer = {
      id: `CLI-${Date.now().toString().slice(-7)}`,
      name: draft.name,
      legalName: draft.legalName || draft.name,
      tradeName: draft.tradeName || draft.name,
      doc: formatCnpj(draft.doc),
      contact: "",
      phone: draft.phone,
      email: draft.email,
      city: draft.city,
      state: draft.state,
      address: draft.address || "",
      zipCode:draft.zipCode, street:draft.street, addressNumber:draft.addressNumber, complement:draft.complement, neighborhood:draft.neighborhood,
      units: 0,
      status: "Ativo",
      personType: "PJ",
      organizationType: "Empresa",
      financialStatus: "Liberado",
    };
    const updatedCustomers = [created, ...customerRecords];
    if(!hasAction("Clientes","Criar")||!await persistSharedState(updatedCustomers,serviceOrders,moduleRecords,false))return null;
    showFeedback(`Cliente ${created.name} cadastrado com sucesso.`, "success");
    return created;
  };
  const createQuickStructure = async (draft: StructureDraft & { client: string }): Promise<ModuleRecord|null> => {
    const created: ModuleRecord = {
      id: `SET-${Date.now().toString().slice(-7)}`,
      name: draft.name,
      client: draft.client,
      customerId: customerRecords.find(item => item.name === draft.client)?.id,
      description: draft.description,
      category: draft.kind,
      hierarchyLevel: draft.kind === "Ambiente" ? "Sala" : draft.kind,
      parentId: draft.parentId || undefined,
      environmentType: draft.kind === "Ambiente" ? draft.environmentType : undefined,
      roomNumber: draft.roomNumber || undefined,
      status: "Ativo",
      createdAt: new Date().toLocaleString("pt-BR"),
    };
    const owner=customerRecords.find(item=>item.id===created.customerId);
    if(!owner)return null;
    try { prepareCustomerStructureSave(owner,created,moduleRecords["Unidades e setores"]??[]); }
    catch(error) { showFeedback(error instanceof Error?error.message:"Vínculo inválido.","error");return null; }
    const updatedModules = { ...moduleRecords, "Unidades e setores": [created, ...(moduleRecords["Unidades e setores"] ?? [])] };
    const updatedCustomers = customerRecords.map(item => item.name === draft.client ? { ...item, units: draft.kind === "Unidade" ? item.units + 1 : item.units } : item);
    if(!hasAction("Clientes","Criar")||!await persistSharedState(updatedCustomers,serviceOrders,updatedModules,false))return null;
    showFeedback(`${created.category || "Estrutura"} cadastrada com sucesso.`, "success");
    return created;
  };
  const saveConfirmedModuleRecord = async (moduleName: string, record: ModuleRecord, relatedRecords: { moduleName: string; record: ModuleRecord }[] = []) => {
    if (!navigator.onLine) {
      showFeedback("Falha ao salvar • sem conexão com o banco.", "error", 5000);
      return false;
    }
    const currentRecords = moduleRecords[moduleName] ?? [];
    const exists = currentRecords.some(item => item.id === record.id);
    const nextModuleRecords = exists
      ? currentRecords.map(item => item.id === record.id ? record : item)
      : [record, ...currentRecords];
    let moduleChanges = { ...moduleRecords, [moduleName]: nextModuleRecords };
    for (const related of relatedRecords) {
      const currentRelated = moduleChanges[related.moduleName] ?? [];
      const relatedExists = currentRelated.some(item => item.id === related.record.id);
      moduleChanges = { ...moduleChanges, [related.moduleName]:relatedExists ? currentRelated.map(item => item.id === related.record.id ? related.record : item) : [related.record, ...currentRelated] };
    }
    const updatedModules = appendAudit(
      moduleChanges,
      exists ? "Registro atualizado" : "Registro criado",
      `${moduleName} • ${record.name}`,
      "Alteração aguardou a confirmação do banco principal",
      { moduleName, recordId:record.id, before:(currentRecords.find(item=>item.id===record.id) as unknown as Record<string,unknown> | undefined), after:record as unknown as Record<string,unknown> },
    );
    const verifySale=moduleName==="Vendas"?(state:ConfirmedState)=>{
      const saved=(state.moduleRecords.Vendas??[]).find(row=>row.id===record.id);
      const deferred=pdvTermAmount(record.pdvPayments);
      if(!saved||deferred===0)return Boolean(saved);
      if(typeof saved.pdvTermStartDate!=="string"||!record.pdvTerms)return false;
      const schedule=pdvTermSchedule(deferred,record.pdvTerms,saved.pdvTermStartDate);
      if(!Object.hasOwn(state.moduleRecords,"Financeiro")){
        // The server-only start date is written atomically with all receivables.
        // A seller without Finance access receives the sale, not the protected ledger.
        const terms=pdvTermsFrom(saved.pdvTerms);
        return schedule.length>0&&Boolean(terms&&JSON.stringify(terms)===JSON.stringify(pdvTermsFrom(record.pdvTerms)));
      }
      const titles=state.moduleRecords.Financeiro.filter(row=>row.saleId===record.id&&String(row.id).startsWith(PDV_TERM_TITLE_PREFIX));
      return schedule.length>0&&schedule.length===titles.length&&schedule.every(expected=>titles.some(row=>row.id===`${PDV_TERM_TITLE_PREFIX}${record.id}-${expected.number}`&&row.value===expected.value&&row.date===expected.dueDate));
    }:undefined;
    if(!await persistSharedState(customerRecords,serviceOrders,updatedModules,false,verifySale))return false;
    showFeedback(exists ? `${moduleName}: alterações salvas com sucesso.` : `${moduleName}: cadastro salvo com sucesso.`, "success");
    return true;
  };

  const createOrderCustomer=async(draft:CustomerDraft & {address:string;organizationType:Customer["organizationType"]}):Promise<Customer|null>=>{
    if(!hasAction("Clientes","Criar"))throw new Error("Seu perfil não permite cadastrar clientes.");
    if(!navigator.onLine)throw new Error("Sem conexão. Os campos foram mantidos; conecte-se para salvar o cliente.");
    const created:Customer=prepareInlineOrderCustomer(draft,customerRecords,crypto.randomUUID());
    const updatedModules=appendAudit(moduleRecords,"Cliente criado",`Clientes • ${created.name}`,"Cadastro rápido pela Ordem de Serviço.",{moduleName:"Clientes",recordId:created.id,after:created as unknown as Record<string,unknown>});
    if(!await persistSharedState([created,...customerRecords],serviceOrders,updatedModules,false,receipt=>receipt.customers.some(row=>row.id===created.id)))throw new Error("Cliente não salvo. Revise a conexão e tente novamente; o formulário foi preservado.");
    return created;
  };
  const createOrderStructure=async(draft:StructureDraft & {client:string}):Promise<ModuleRecord|null>=>{
    const owner=customerRecords.find(item=>item.name===draft.client);
    if(!owner)return null;
    const created:ModuleRecord={id:"SET-"+crypto.randomUUID(),name:draft.name.trim(),client:owner.name,customerId:owner.id,category:draft.kind,hierarchyLevel:draft.kind,parentId:draft.parentId||undefined,address:draft.address?.trim()||undefined,zipCode:draft.zipCode?.trim(),street:draft.street?.trim(),addressNumber:draft.addressNumber?.trim(),complement:draft.complement?.trim(),neighborhood:draft.neighborhood?.trim(),city:draft.city?.trim(),state:draft.state?.trim().toUpperCase(),description:draft.description,status:"Ativo",createdAt:new Date().toISOString()};
    try{prepareCustomerStructureSave(owner,created,moduleRecords["Unidades e setores"]||[]);}
    catch(error){throw new Error(error instanceof Error?error.message:"Vínculo inválido.");}
    return await saveConfirmedModuleRecord("Unidades e setores",created)?created:null;
  };
  const saveCustomerStructure = async (record: ModuleRecord, inactivateOnly = false) => {
    if (!navigator.onLine) {
      showFeedback("Falha ao salvar estrutura • sem conexão com o banco.", "error", 5000);
      return false;
    }
    const customer = record.customerId ? customerRecords.find(item=>item.id===record.customerId) : customerRecords.find(item => item.name === record.client);
    if (!customer) {
      showFeedback("Falha ao salvar estrutura • cliente principal não encontrado.", "error", 5000);
      return false;
    }
    let prepared;
    try {
      prepared = inactivateOnly
        ? prepareCustomerStructureInactivation(customer,record.id,moduleRecords["Unidades e setores"] ?? [],customerRecords,String(record.changeReason || "Inativação solicitada no cadastro"))
        : prepareCustomerStructureSave(customer, record, moduleRecords["Unidades e setores"] ?? [], customerRecords);
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : "Vínculo estrutural inválido.", "error", 5000);
      return false;
    }
    const updatedCustomers = customerRecords.map(item => item.id === customer.id ? { ...item, units: prepared.unitCount } : item);
    const updatedModules = appendAudit(
      { ...moduleRecords, "Unidades e setores": prepared.nextStructures as ModuleRecord[] },
      (moduleRecords["Unidades e setores"] ?? []).some(item => item.id === record.id) ? "Estrutura atualizada" : "Estrutura criada",
      `Clientes • ${customer.name} • ${prepared.record.name}`,
      "Vínculo hierárquico confirmado por ID",
    );
    setSyncPhase("syncing");
    try {
      const response = await fetch(`/api/state?company=${encodeURIComponent(activeCompany.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: activeCompany.id,
          customers: updatedCustomers,
          serviceOrders,
          moduleRecords: updatedModules,
          _baseRevision: stateRevision,
        }),
      });
      const result = await response.json();
      if (response.status === 409 && result.state) {
        const serverCustomers = result.state.customers ?? [];
        const serverOrders = result.state.serviceOrders ?? [];
        const serverModules = mergeImportedServices(result.state.moduleRecords ?? {});
        setCustomerRecords(serverCustomers);
        setServiceOrders(serverOrders);
        setModuleRecords(serverModules);
        setStateRevision(Number(result.state._revision || 0));
        showFeedback("Conflito ao salvar estrutura • os dados mais recentes do servidor foram preservados.", "warning", 6000);
        setSyncPhase("idle");
        return false;
      }
      if (!response.ok || !result.state) throw new Error(result.error || "Falha ao confirmar o vínculo.");
      const confirmedCustomers = result.state.customers ?? updatedCustomers;
      const confirmedOrders = result.state.serviceOrders ?? serviceOrders;
      const confirmedModules = mergeImportedServices(result.state.moduleRecords ?? updatedModules);
      setCustomerRecords(confirmedCustomers);
      setServiceOrders(confirmedOrders);
      setModuleRecords(confirmedModules);
      setStateRevision(Number(result.state._revision || stateRevision + 1));
      cacheDesktopView(confirmedCustomers,confirmedOrders,confirmedModules);
      setSyncPhase("complete");
      window.setTimeout(() => setSyncPhase("idle"), 1000);
      showFeedback(`${prepared.record.hierarchyLevel || prepared.record.category || "Estrutura"} vinculada a ${customer.name} com sucesso.`, "success");
      return true;
    } catch (error) {
      console.error("Falha ao salvar estrutura do cliente", { customerId: customer.id, recordId: record.id, error });
      showFeedback(error instanceof Error ? error.message : "Falha ao salvar estrutura • nenhuma confirmação foi registrada.", "error", 6000);
      setSyncPhase("idle");
      return false;
    }
  };
  const deleteCustomerStructure = async (record: ModuleRecord) => {
    if (!hasAction("Clientes", "Editar")) return false;
    const customer = record.customerId ? customerRecords.find(item=>item.id===record.customerId) : findUniqueRegistrationName(customerRecords,record.client);
    if (!customer) { showFeedback("Cliente desta estrutura não encontrado.","error",5000); return false; }
    const current = (moduleRecords["Unidades e setores"] ?? []).find(item=>item.id===record.id);
    if (!current) { showFeedback("A estrutura não existe mais. Atualize o cadastro.","warning",5000); return false; }
    if (!window.confirm(`Inativar “${current.name}”? Ela deixará de aparecer nos seletores. O registro e seus vínculos serão preservados no histórico.`)) return false;
    const reason = window.prompt("Motivo da inativação (ex.: setor duplicado):");
    if (!reason?.trim()) return false;
    return Boolean(await saveCustomerStructure({...current, customerId:customer.id, client:customer.name, status:"Inativo", changeReason:reason.trim()},true));
  };

  const operationalRetryRef = useRef<{ fingerprint: string; key: string } | null>(null);
  const runOperationalCommand = async (command: OperationalCommand, isCurrent?:()=>boolean) => {
    const fingerprint = JSON.stringify({ action: command.action, recordId: command.recordId, data: command.data });
    if (operationalRetryRef.current?.fingerprint === fingerprint) command = { ...command, idempotencyKey: operationalRetryRef.current.key };
    else operationalRetryRef.current = { fingerprint, key: command.idempotencyKey };
    if (!navigator.onLine) throw new Error("Esta operação precisa de conexão com o banco online.");
    const response = await fetch("/api/operations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command) });
    const result = await response.json();
    if (!response.ok || !result.state){
      const error=new Error(result.error || "Operação não confirmada.");
      if(command.action==="pdv-sync-draft")Object.assign(error,{editable:result.code==="PDV_DRAFT_REVIEW"});
      throw error;
    }
    if(command.action==="pdv-sync-draft"){
      if(isCurrent&&!isCurrent())throw new Error("A tela mudou durante o envio. Reabra o PDV e confira o pedido pelo mesmo identificador.");
      const sales=result.state.moduleRecords?.Vendas;
      if(result.saved!==true||!Array.isArray(sales)||!sales.some((record:ModuleRecord|null)=>record?.id===command.recordId))throw new Error("O banco não confirmou este pedido. O rascunho foi mantido; confira novamente com o mesmo identificador.");
    }
    if(command.action==="settle"&&command.data.pdvSaleId!==undefined){
      const rows=result.state.moduleRecords?.Financeiro as ModuleRecord[]|undefined;
      const title=rows?.find(row=>row.id===command.recordId);
      if(result.saved!==true||!title||!Array.isArray(title.settlementHistory)||!title.settlementHistory.some(row=>row.id===`OP-${command.idempotencyKey}`))throw new Error("O banco ainda não confirmou esta baixa. Confira o título antes de repetir.");
    }
    if(command.action==="private-plan-generate"&&(result.saved!==true||!confirmPrivateGeneration(result.state,"MAN-ACT-"+command.idempotencyKey,command.data.contractId,command.data.draftId,command.data.totalCents,command.data.reviewId)))throw new Error("O banco não confirmou os títulos e as visitas. Confira o histórico antes de repetir.");
    if(command.action==="private-plan-lifecycle-review"){
      const rows=(result.state.moduleRecords?.[PRIVATE_PLAN_LIFECYCLE_MODULE]||[]).filter((row:Record<string,unknown>)=>row.id==="MAN-LIFE-"+command.idempotencyKey);
      if(result.saved!==true||rows.length!==1||rows[0].activationId!==command.data.activationId||rows[0].status!=="Conferido — sem alteração"||!sameOptionImport(rows[0].snapshot,command.data.snapshot)||rows[0].intent!==command.data.intent||rows[0].reference!==command.data.reference||rows[0].reason!==command.data.reason||rows[0].evidence!==command.data.evidence)throw new Error("O banco não confirmou a revisão. Consulte o histórico antes de repetir.");
    }
    if(command.action==="private-plan-review"){
      const rows=(result.state.moduleRecords?.[PRIVATE_PLAN_REVIEW_MODULE]||[]).filter((row:Record<string,unknown>)=>row.id==="MAN-REVIEW-"+command.idempotencyKey);
      if(result.saved!==true||rows.length!==1||rows[0].draftId!==command.data.draftId||rows[0].status!=="Conferido para geração")throw new Error("O banco não confirmou a conferência. Confira o histórico antes de repetir.");
    }
    if(command.action==="private-plan-draft"){
      const rows=(result.state.moduleRecords?.[PRIVATE_PLAN_MODULE]||[]).filter((row:Record<string,unknown>)=>row.id==="MAN-DRAFT-"+command.idempotencyKey);
      if(result.saved!==true||rows.length!==1||rows[0].status!=="Rascunho"||rows[0].operationId!==command.idempotencyKey)throw new Error("O banco não confirmou o rascunho. Confira o histórico antes de repetir.");
    }
    if(command.action==="crm-acquisition-cost"){
      const records=(result.state.moduleRecords?.[ACQUISITION_COST_MODULE]||[]).filter((row:Record<string,unknown>)=>row.id==="CAC-"+command.idempotencyKey);
      if(result.saved!==true||records.length!==1||records[0].amountCents!==command.data.amountCents||records[0].source!==command.data.source||records[0].period!==command.data.period)throw new Error("O banco não confirmou o custo gerencial. Confira o histórico antes de repetir.");
    }
    if(command.action==="crm-source-review"){
      const quotes=(result.state.moduleRecords?.Orçamentos||[]).filter((row:Record<string,unknown>)=>row.id===command.recordId);
      if(result.saved!==true||quotes.length!==1||quotes[0].crmAcquisitionSource!==command.data.source||quotes[0].crmAcquisitionReview?.operationId!==command.idempotencyKey)throw new Error("O banco não confirmou a origem. Confira antes de repetir.");
    }
    if(command.action==="os-financial-review"){
      const orders=result.state.serviceOrders as ServiceOrder[]|undefined;
      const titles=(result.state.moduleRecords?.Financeiro as (ModuleRecord&{competenceDate?:string;dueDate?:string})[]|undefined)?.filter(row=>row.serviceOrderId===command.recordId);
      const order=orders?.find(row=>row.id===command.recordId);
      if(result.saved!==true||!order||order.total!==command.data.amount||titles?.length!==1||titles[0].value!==command.data.amount||titles[0].customerId!==command.data.customerId||titles[0].status!=="Em aberto"||titles[0].competenceDate!==command.data.competenceDate||titles[0].dueDate!==command.data.dueDate)throw new Error("O banco ainda não confirmou o título. Confira antes de repetir.");
    }
    operationalRetryRef.current = null;
    const confirmedCustomers = result.state.customers ?? customerRecords;
    const confirmedOrders = result.state.serviceOrders ?? serviceOrders;
    const confirmedModules = mergeImportedServices(result.state.moduleRecords ?? moduleRecords);
    setCustomerRecords(confirmedCustomers); setServiceOrders(confirmedOrders); setModuleRecords(confirmedModules);
    setStateRevision(Number(result.state._revision || 0));
    cacheDesktopView(confirmedCustomers,confirmedOrders,confirmedModules);
    if(command.action!=="pdv-sync-draft")showFeedback("Operação concluída com sucesso.", "success");
  };
  useEffect(()=>{
    if(!linkedOrderId || current!=="Ordens de serviço" || !authenticatedUser || !canNavigateModule(current,authenticatedUser,effectiveEntitledModules))return;
    const record=serviceOrders.find(order=>order.id===linkedOrderId);
    if(!record)return;
    setLinkedOrderId("");
    setSelectedOrder(record);
  },[linkedOrderId,current,serviceOrders,authenticatedUser,effectiveEntitledModules]);
  const globalSearchItems = useMemo<GlobalSearchItem[]>(() => {
    const customerItems = customerRecords.map(customer => ({ id: customer.id, title: customer.name, detail: [customer.doc, customer.phone, customer.city || customer.address].filter(Boolean).join(" • "), module: "Clientes", kind: "Cliente" as const }));
    const orderItems = serviceOrders.map(order => ({ id: order.id, title: order.id, detail: [order.client, order.service, order.tech].filter(Boolean).join(" • "), module: "Ordens de serviço", kind: "OS" as const }));
    const moduleItems = Object.entries(moduleRecords).flatMap(([module, records]) => records.map(record => ({ id: record.id, title: record.name, detail: [record.id, record.client, record.sku, record.barcode, record.serialNumber, record.doc, record.invoiceNumber, record.empenhoNumber, record.contractNumber, record.address, record.blockLot, record.category].filter(Boolean).join(" • "), module, kind: "Cadastro" as const })));
    return [...customerItems, ...orderItems, ...moduleItems];
  }, [customerRecords, serviceOrders, moduleRecords]);
  const agendaAlertsEnabled=Boolean(authenticatedUser && confirmedAgendaScope?.session===authenticatedUser &&
    confirmedAgendaScope.company===activeCompany.id && online && databaseMode==="online" &&
    canNavigateModule("Ordens de serviço",authenticatedUser,effectiveEntitledModules));
  const [alertClock,setAlertClock]=useState(0);
  useEffect(()=>{
    if(!agendaAlertsEnabled)return;
    const tick=()=>setAlertClock(Date.now());
    tick();
    const timer=window.setInterval(tick,30_000);
    window.addEventListener("focus",tick);
    return()=>{window.clearInterval(timer);window.removeEventListener("focus",tick);};
  },[agendaAlertsEnabled]);
  const visitAlerts=useMemo(()=>agendaAlertsEnabled&&alertClock?dueVisitAlerts(serviceOrders,alertClock):[],[agendaAlertsEnabled,serviceOrders,alertClock]);
  const agendaNoticeRows=useMemo(()=>agendaAlertsEnabled&&alertClock?agendaOrderNotices(serviceOrders,alertClock):[],[agendaAlertsEnabled,serviceOrders,alertClock]);
  const [certificateValidTo,setCertificateValidTo]=useState("");
  useEffect(()=>{
    if(!authenticatedUser)return;
    const controller=new AbortController();
    // Só o vencimento do certificado é usado aqui; sem permissão fiscal a resposta é 403 e nada aparece.
    fetch("/api/fiscal-config",{cache:"no-store",signal:controller.signal}).then(response=>response.ok?response.json():null).then(data=>setCertificateValidTo(String(data?.certificate?.validTo||""))).catch(()=>{});
    return()=>controller.abort();
  },[authenticatedUser,activeCompany.id]);
  const certificateActions=useMemo(()=>{const action=fiscalCertificateAction(certificateValidTo?{validTo:certificateValidTo}:null);return action?[action]:[];},[certificateValidTo]);
  const pendingItems = useMemo<PendingItem[]>(
    () => [...certificateActions,...visitAlerts.map(row=>({id:"visit-reminder:"+row.key,title:"Agendamento: "+row.title,detail:row.detail,module:"Ordens de serviço",recordId:row.id,tone:"amber" as const})),...deriveOperationalActions(serviceOrders, moduleRecords)].slice(0,20),
    [certificateActions,visitAlerts,serviceOrders,moduleRecords],
  );
  const openNew = (option: string) => {
    const routes: Record<string, { module?: string; modal?: string }> = {
      "Cliente": { modal: "Novo cliente" }, "Unidade": { module: "Clientes" }, "Equipamento": { modal: "Novo • Equipamentos" }, "Orçamento": { module: "Orçamentos" }, "Venda": { module: "Vendas" }, "Ordem de Serviço": { modal: "Nova ordem de serviço" }, "Agendamento": { modal: "Nova ordem de serviço" }, "Compra": { modal: "Novo registro • Compras" }, "Produto": { modal: "Novo registro • Produtos" }, "Serviço": { modal: "Novo registro • Serviços" }, "Conta a pagar": { modal: "Novo registro • Financeiro" }, "Conta a receber": { modal: "Novo registro • Financeiro" },
    };
    const route = routes[option];
    if (route.module) setCurrent(route.module);
    if (route.modal) setModal(route.modal);
    if (option === "Unidade") setSavedMessage("Abra um cliente para cadastrar uma unidade, filial ou setor vinculado.");
  };
  const openGlobalSearch = (item: GlobalSearchItem) => {
    setCurrent(item.module);
    setSavedMessage(`${item.kind} localizado: ${item.title}.`);
  };
  const openPending = (item: PendingItem) => {
    if(!canNavigateModule(item.module,authenticatedUser??{},effectiveEntitledModules))return;
    if(item.module==="Orçamentos" && item.recordId && (moduleRecords.Orçamentos??[]).some(budget=>budget.id===item.recordId)){
      setFocusedBudgetId(item.recordId);
      setCurrent(item.module);
      return;
    }
    const order=item.recordId ? serviceOrders.find(row=>row.id===item.recordId) : undefined;
    if(order && canNavigateModule("Ordens de serviço",authenticatedUser??{},effectiveEntitledModules)){
      setCurrent("Ordens de serviço");
      setSelectedOrder(order);
      return;
    }
    setCurrent(item.module);
    setSavedMessage(`Pendência selecionada: ${item.title}.`);
  };
  if (checkingSession) return <div className="session-loading" data-testid="proar-boot-loading"><div className="brand-mark brand-logo"><img src="/brand/proar-system-512.png?v=20261015" alt="ProAR"/></div><p>Carregando o ProAR. Aguarde...</p></div>;
  if (bootError && !authenticatedUser) return <main className="session-boot-error" data-testid="proar-boot-error"><section><AlertTriangle size={28}/><h2>Não foi possível carregar a sessão</h2><p>{bootError}</p><small>Código de execução: {bootRunId}</small><div><button type="button" className="primary-btn" onClick={()=>setBootAttempt(value=>value+1)}>Tentar novamente</button><button type="button" className="outline-btn" onClick={()=>{localStorage.removeItem("proar-offline-session");setBootError("");}}>Entrar novamente</button><button type="button" className="outline-btn" onClick={()=>window.location.reload()}>Recarregar aplicação</button></div></section></main>;
  if (!authenticatedUser) return <div data-testid="proar-login-screen"><LoginScreen onLogin={handleLogin}/></div>;
  const mobileOperationalModules = new Set(["Painel inicial","Agenda","Ordens de serviço","Clientes","Obras","Funcionários","Equipamentos"]);
  const mobileExperience = typeof window !== "undefined" && isMobileInterfacePath(window.location.pathname);
  const mobileManager = Boolean(authenticatedUser.role === "Administrador" || authenticatedUser.role === "Gerência" || authenticatedUser.permissions?.includes("*") || authenticatedUser.permissions?.includes("rotas.visualizar"));
  const mobileTechnicianModules = new Set(["Painel inicial","Agenda","Ordens de serviço","Clientes","Equipamentos","Estoque","Vendas"]);
  const mobileManagerModules = new Set([...mobileOperationalModules,"Vendas","Estoque"]);
  const mobileAllowedModules = mobileManager ? mobileManagerModules : mobileTechnicianModules;
  const mobileBlocked = mobileExperience && !mobileAllowedModules.has(current);
  const canViewPdvReceivables=Boolean(authenticatedUser.role==="Administrador"||authenticatedUser.permissions?.some(permission=>["*","financeiro.visualizar","Financeiro"].includes(permission)));
  const canSettlePdvReceivables=canViewPdvReceivables&&Boolean(authenticatedUser.role==="Administrador"||authenticatedUser.permissions?.some(permission=>permission==="*"||permission==="financeiro.baixar"||permission==="Financeiro"&&!["Fiscal","Engenheiro"].includes(authenticatedUser.role||"")));
  const activeAiBudgetSeed=aiBudgetSeed?.company===activeCompany.id&&aiBudgetSeed.username===authenticatedUser.username?aiBudgetSeed.seed:undefined;
  const aiBudgetCatalog=[...(moduleRecords.Produtos??[]),...(moduleRecords.Serviços??[])];
  const planBlocked = !primaryTenantAccess && Array.isArray(effectiveEntitledModules) && !effectiveEntitledModules.includes(current);
  const canReadQuickModule=(module:string)=>hasAction(module,"Visualizar")&&canNavigateModule(module,authenticatedUser,effectiveEntitledModules);
  const canViewQuickCustomer=Boolean(localScope)&&canReadQuickModule("Clientes")&&!/tecnico|prestador/i.test(String(authenticatedUser.role||"").normalize("NFD").replace(/[̀-ͯ]/g,""));
  const quickRelatedAccess={orders:canReadQuickModule("Ordens de serviço"),equipment:canReadQuickModule("Equipamentos"),budgets:canReadQuickModule("Orçamentos")};
  const quickCustomer=canViewQuickCustomer&&quickCustomerSelection?.scope===localScope&&localScope?customerRecords.find(row=>row.id===quickCustomerSelection.id):undefined;
  const openQuickCustomer=(id:string)=>{if(canViewQuickCustomer&&localScope&&customerRecords.some(row=>row.id===id))setQuickCustomerSelection({id,scope:localScope});};
  const standardPrimary=!planBlocked&&!mobileBlocked?(current==="Clientes"&&hasAction("Clientes","Criar")?{label:"Novo cliente",testId:"customer-new-button",onClick:()=>setModal("Novo cliente")}:current==="Ordens de serviço"&&hasAction("Ordens de serviço","Criar")?{label:"Nova ordem de serviço",compactLabel:"Nova OS",onClick:()=>{setOrderSeed(undefined);setModal("Nova ordem de serviço");}}:undefined):undefined;

  return <CustomerHierarchyProvider customers={customerRecords} records={moduleRecords["Unidades e setores"] ?? []} equipment={(moduleRecords.Equipamentos ?? []) as unknown as Record<string,unknown>[]} orders={serviceOrders as unknown as Record<string,unknown>[]}><div className={`app-shell ${mobileExperience?"mobile-operation-policy mobile-dedicated-experience":"proar-full-system has-mobile-nav"}`}>{!selectedOrder&&<CompanyReportLetterhead company={activeCompany}/>}<a className="proar-skip-link" href="#conteudo-principal">Pular para o conteúdo</a><ConnectivityBanner/><ChatGPTAssistant key={JSON.stringify([activeCompany.id,authenticatedUser.username])} companyId={activeCompany.id} schedule={!mobileExperience&&hasAction("Ordens de serviço","Criar")&&hasAction("Clientes","Visualizar")&&canNavigateModule("Ordens de serviço",authenticatedUser,effectiveEntitledModules)&&canNavigateModule("Clientes",authenticatedUser,effectiveEntitledModules)?{ready:Boolean(confirmedAgendaScope?.session===authenticatedUser&&confirmedAgendaScope.company===activeCompany.id&&online&&databaseMode==="online"&&!syncing&&lastSuccessfulSyncAt),customers:confirmedAgendaScope?.session===authenticatedUser&&confirmedAgendaScope.company===activeCompany.id?customerRecords:[],technicians:(moduleRecords["Funcionários"]??[]).filter(item=>/^(ativo|ativa)$/i.test(item.status||"")).map(item=>item.name),onPrepare:seed=>{if(modal||selectedOrder||!online||databaseMode!=="online"||confirmedAgendaScope?.session!==authenticatedUser||confirmedAgendaScope.company!==activeCompany.id||!hasAction("Ordens de serviço","Criar"))return false;setOrderSeed(seed);setModal("Nova ordem de serviço");return true;},existingOrder:requestKey=>{const found=serviceOrders.find(o=>o.creationRequestId===requestKey);return found?{id:found.id,open:()=>{setCurrent("Ordens de serviço");setSelectedOrder(found);}}:undefined;}}:undefined} budget={!mobileExperience&&hasAction("Orçamentos","Criar")&&hasAction("Clientes","Visualizar")&&hasAction("Produtos","Visualizar")&&hasAction("Serviços","Visualizar")&&["Orçamentos","Clientes","Produtos","Serviços"].every(name=>canNavigateModule(name,authenticatedUser,effectiveEntitledModules))?{ready:Boolean(current!=="Orçamentos"&&confirmedAgendaScope?.session===authenticatedUser&&confirmedAgendaScope.company===activeCompany.id&&online&&databaseMode==="online"&&!syncing&&lastSuccessfulSyncAt),customers:confirmedAgendaScope?.session===authenticatedUser&&confirmedAgendaScope.company===activeCompany.id?customerRecords:[],catalog:confirmedAgendaScope?.session===authenticatedUser&&confirmedAgendaScope.company===activeCompany.id?aiBudgetCatalog:[],onPrepare:seed=>{if(current==="Orçamentos"||modal||selectedOrder||!online||databaseMode!=="online"||syncing||confirmedAgendaScope?.session!==authenticatedUser||confirmedAgendaScope.company!==activeCompany.id||!hasAction("Orçamentos","Criar")||!resolveBudgetAssistantSeed(seed,customerRecords,aiBudgetCatalog))return false;setAiBudgetSeed({company:activeCompany.id,username:authenticatedUser.username,seed});setFocusedBudgetId("");setCurrent("Orçamentos");return true;}}:undefined}/>
    <div data-testid="proar-sidebar"><Sidebar current={current} setCurrent={setCurrent} open={menuOpen} toggle={()=>setMenuOpen(value=>!value)} close={() => setMenuOpen(false)} permissions={authenticatedUser.permissions} role={authenticatedUser.role} entitledModules={effectiveEntitledModules} preferenceScope={localScope}/></div>
    <main ref={mainScrollRef} id="conteudo-principal" tabIndex={-1} className="main" data-proar-brand={moduleBrandTone(current)}>
      <Header primaryAction={standardPrimary} currentModule={current} title={current === "Painel inicial" ? `Olá, ${authenticatedUser.displayName.split(" ")[0]}` : titles[current] || current} subtitle={subtitles[current] || "Controle integrado da sua operação."} onMenu={() => setMenuOpen(true)} onNew={openNew} searchItems={globalSearchItems} pendingItems={pendingItems} visitAlertCount={visitAlerts.length} onSearchSelect={openGlobalSearch} onPendingSelect={openPending} userName={authenticatedUser.displayName} userRole={authenticatedUser.role === "Utilizador" ? "Usuário" : authenticatedUser.role ?? "Usuário"} company={activeCompany} onCompanySettings={canNavigateModule("Configurações",authenticatedUser,effectiveEntitledModules)?()=>setCurrent("Configurações"):undefined} onSwitchUser={logout} online={online} syncing={syncing} onPull={() => void pullFromDatabase()} onPush={() => void pushToDatabase()} messageAlerts={activeCompany.id?<GlobalMessageAlerts key={JSON.stringify([activeCompany.id,authenticatedUser.username])} companyId={activeCompany.id} online={online} agendaAllowed={canNavigateModule("Ordens de serviço",authenticatedUser,effectiveEntitledModules)} agendaReady={Boolean(agendaAlertsEnabled&&alertClock)} agendaRows={agendaNoticeRows} messageAccess={authenticatedUser.role==="Administrador"||["clientes.visualizar","os.visualizar","financeiro.visualizar"].some(permission=>authenticatedUser.permissions?.includes(permission)||authenticatedUser.permissions?.includes("*"))} pendingItems={pendingItems.filter(item=>canNavigateModule(item.module,authenticatedUser,effectiveEntitledModules))} onPendingSelect={openPending}/>:undefined}/>
      {syncPhase !== "idle" && <div className={`sync-progress ${syncPhase}`} role="status" aria-label={syncPhase === "complete" ? "Dados atualizados" : "Sincronizando dados"}><i/></div>}
      {databaseMode !== "online" && <div className={`database-contingency ${databaseMode}`} role="status">
        <AlertTriangle size={16}/>
        <div><strong>{databaseMode === "degraded" ? "Modo contingência" : "Modo offline"}</strong><span>{databaseMode === "degraded" ? "Banco indisponível no provedor. A última cópia sincronizada permanece visível e as gravações críticas aguardam reconexão." : "Sem conexão com a internet. Os dados armazenados neste aparelho permanecem disponíveis."}</span></div>
        {lastSuccessfulSyncAt && <small>Última sincronização: {new Date(lastSuccessfulSyncAt).toLocaleString("pt-BR")}</small>}
        {online && <button type="button" onClick={()=>void pullFromDatabase()} disabled={syncing}><RefreshCw size={14}/> Testar novamente</button>}
      </div>}

      {(current==="Vendas"||current==="Ordens de serviço"||current==="Painel inicial"||!online)&&<DesktopOfflineReadiness key={localScope} company={desktopCompany} user={authenticatedUser} online={online} preparing={systemShellStatus==="preparing"} updatedAt={lastSuccessfulSyncAt} catalog={desktopQueueError?null:desktopPending.length} orders={osLocal.error?null:osLocal.scope===osDraftScope?osLocal.drafts.length:0} showSales={hasAction("Vendas","Visualizar")} quietWhenReady={current==="Painel inicial"} onPrepare={()=>{void Promise.all([prepareOfflineSystem(),pullFromDatabase()]);}}/>}
      {(desktopPending.length>0 || legacyDesktopPending>0 || desktopQueueError)&&<details className="panel" style={{padding:12,marginBlock:8}}>
        <summary><strong>Alterações neste aparelho</strong> • {desktopPending.length} sem confirmação</summary>
        {desktopQueueError&&<p role="alert">{desktopQueueError}</p>}
        {legacyDesktopPending>0&&<p role="status">Há uma cópia de sincronização da versão anterior. Ela foi preservada e não será reaplicada automaticamente. Solicite revisão à equipe.</p>}
        {desktopPending.length>0&&<DesktopOfflineReviewPanel pending={desktopPending} online={online} syncing={desktopSyncing} onSync={()=>void pushToDatabase()} onExport={exportDesktopDraft} onRemove={removeDesktopDraftAfterReview} snapshot={{customers:customerRecords,serviceOrders,moduleRecords}}/>}
      </details>}
      {current === "PMOC e conformidade" && !planBlocked ? <TechnicalCompliancePanel equipmentCoverageDataStatus={!online||databaseMode!=="online"?"offline":syncing||!lastSuccessfulSyncAt?"pending":"synced"} showEquipmentCoverage={hasAction("Equipamentos","Visualizar")&&hasAction("Ordens de serviço","Visualizar")} onGenerateMonthVisits={hasAction("Ordens de serviço","Criar")&&hasAction("PMOC e conformidade","Editar")?generatePmocMonthVisits:undefined} onScheduleVisit={hasAction("Ordens de serviço","Criar")?seed=>{setOrderSeed(seed);setModal("Nova ordem de serviço");}:undefined} plans={(moduleRecords.PMOC ?? []) as any} orders={serviceOrders} onOpenOrder={id=>{const order=serviceOrders.find(row=>row.id===id);if(order)setSelectedOrder(order);}} fluids={(moduleRecords.Refrigerantes ?? []) as any} documents={(moduleRecords["Documentação / Habilitação"] ?? []) as any} onSave={(module,record)=>saveConfirmedModuleRecord(module,record)} onDelete={(module,record)=>deleteModuleRecord(module,record as ModuleRecord)}/> : null}
      <div className="page-content">{planBlocked ? <section className="mobile-module-blocked"><LockKeyhole size={28}/><h2>Módulo não contratado</h2><p>Este módulo não faz parte do plano ativo desta empresa. A liberação é feita pelo ProAR Manager conforme o contrato.</p><button className="primary-btn" onClick={()=>setCurrent(effectiveEntitledModules?.[0]||"Painel inicial")}>Voltar para módulos liberados</button></section> : mobileBlocked ? <section className="mobile-module-blocked"><ShieldCheck size={28}/><h2>Módulo disponível no computador</h2><p>No celular e tablet o ProAR é focado na operação de trabalho. Para gestão administrativa completa, utilize a versão desktop.</p><button className="primary-btn" onClick={()=>setCurrent("Painel inicial")}>Voltar para operação</button></section> : current === "PMOC e conformidade" ? null : current === "Integridade do Sistema" ? <IntegrityAudit/> : current === "Atividades" ? <OnDemandActivityCenter customers={customerRecords} orders={serviceOrders} fallback={(moduleRecords["Auditoria operacional"] ?? []) as unknown as Record<string,unknown>[]}/> : current === "Painel inicial" && mobileExperience ? <MobileToday manager={mobileManager}/> : current === "Painel inicial" ? <DashboardWorkspace extraActions={certificateActions} canNavigate={module=>canNavigateModule(module,authenticatedUser,effectiveEntitledModules)} dataStatus={!online||databaseMode!=="online"?"offline":syncing?"syncing":lastSuccessfulSyncAt?"synced":"pending"} onOrderFilter={canNavigateModule("Ordens de serviço",authenticatedUser,effectiveEntitledModules)?scope=>{setCurrent("Ordens de serviço");setDashboardOrderScope(scope);}:undefined} onNavigate={setCurrent} onPendingSelect={openPending} onRescheduleOrder={hasAction("Ordens de serviço","Editar")?order=>updateServiceOrder(order as unknown as ServiceOrder):undefined} serviceOrders={serviceOrders} modules={moduleRecords} role={authenticatedUser.role} isAdmin={authenticatedUser.role==="Administrador" || Boolean(authenticatedUser.permissions?.includes("*"))} /> : current === "Central de pendências" ? <OperationsActionCenter serviceOrders={serviceOrders as unknown as Record<string,unknown>[]} modules={moduleRecords as unknown as Record<string,Record<string,unknown>[]>} onNavigate={setCurrent} onPendingSelect={openPending} extraActions={certificateActions} canNavigate={module=>canNavigateModule(module,authenticatedUser,effectiveEntitledModules)}/> : current === "Clientes" ? <Customers relatedModules={["Equipamentos","Orçamentos","Vendas","Ordens de serviço","Financeiro","Fiscal"].filter(canReadQuickModule)} headerPrimary={Boolean(standardPrimary)} relatedAccess={canViewQuickCustomer?quickRelatedAccess:undefined} onMergeCustomer={hasAction("Clientes","Editar")?async (sourceId,targetId)=>{try{await runOperationalCommand({action:"merge-customers",recordId:sourceId,data:{targetId},idempotencyKey:crypto.randomUUID()});return true;}catch(error){window.alert(error instanceof Error?error.message:"Não foi possível unir os cadastros.");return false;}}:undefined} onOpen={name => { setModal(""); window.setTimeout(() => setModal(name), 0); }} onDelete={deleteCustomer} onUpdate={updateCustomer} onUpdateStructure={saveCustomerStructure} onDeleteStructure={deleteCustomerStructure} canEdit={hasAction("Clientes","Editar")} canCreate={hasAction("Clientes","Criar")} customers={customerRecords} structures={moduleRecords["Unidades e setores"] ?? []} serviceOrders={serviceOrders} modules={moduleRecords}/> : current === "Agenda" ? <Agenda onQuickCustomer={canViewQuickCustomer?openQuickCustomer:undefined} batchScope={localScope} onBatchSave={hasAction("Ordens de serviço","Criar")&&hasAction("Clientes","Visualizar")?saveAgendaBatch:undefined} tvDataStatus={!online||databaseMode!=="online"?"offline":syncing?"syncing":lastSuccessfulSyncAt?"synced":"pending"} tvLastSync={lastSuccessfulSyncAt} canManageField={authenticatedUser.role==="Administrador"&&hasAction("Financeiro","Visualizar")&&hasAction("Funcionários","Visualizar")} onAddress={order=>{setAgendaAddressId(order.id);setSelectedOrder(order);}} canContact={hasAction("Clientes","Visualizar")&&!/tecnico|prestador/i.test(String(authenticatedUser.role||"").normalize("NFD").replace(/[\u0300-\u036f]/g,""))} companyId={activeCompany.id} serviceOrders={serviceOrders} onOpen={(name,seed)=>{setOrderSeed(seed);setModal(name);}} onSelect={setSelectedOrder} onScheduleUpdate={hasAction("Ordens de serviço","Editar")?updateServiceOrder:undefined} customers={customerRecords} structures={moduleRecords["Unidades e setores"]||[]} staff={moduleRecords["Funcionários"]||[]}/> : current === "Obras" ? <HousesWorkModule canPostWorkStock={hasAction("Obras","Editar")&&hasAction("Estoque","Editar")&&(authenticatedUser.role==="Administrador"||Boolean(authenticatedUser.permissions?.includes("*")||authenticatedUser.permissions?.includes("aprovacoes.aprovar")))} operationalRevision={stateRevision} onPostWorkStock={async body=>{try{if(!navigator.onLine)throw new Error("Conecte-se para confirmar a baixa.");const response=await fetch("/api/work-stage-stock",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const result=await response.json();if(!response.ok||result.saved!==true||!result.state||!Array.isArray(result.movements)||!result.movements.length)throw new Error(result.error||"Baixa não confirmada. Confira o livro de estoque.");const customers=result.state.customers??customerRecords,orders=result.state.serviceOrders??serviceOrders,modules=mergeImportedServices(result.state.moduleRecords??moduleRecords);setCustomerRecords(customers);setServiceOrders(orders);setModuleRecords(modules);setStateRevision(Number(result.state._revision||0));cacheDesktopView(customers,orders,modules);showFeedback("Baixa de estoque registrada com sucesso.","success");return true;}catch(error){showFeedback(error instanceof Error?error.message:"Baixa não confirmada. Confira o livro.","error");return false;}}} canViewWorkInventory={hasAction("Estoque","Visualizar")&&canNavigateModule("Estoque",authenticatedUser,effectiveEntitledModules)} canCreateRequisitions={hasAction("Obras","Editar")} canReviewRequisitions={hasAction("Obras","Editar")&&(authenticatedUser.role==="Administrador"||Boolean(authenticatedUser.permissions?.includes("*")||authenticatedUser.permissions?.includes("aprovacoes.aprovar")))} actorUsername={authenticatedUser.username} sourceWorks={hasAction("Produtos","Visualizar")&&hasAction("Compras","Visualizar")&&hasAction("Estoque","Visualizar")&&canNavigateModule("Produtos",authenticatedUser,effectiveEntitledModules)&&canNavigateModule("Compras",authenticatedUser,effectiveEntitledModules)&&canNavigateModule("Estoque",authenticatedUser,effectiveEntitledModules)?(moduleRecords.Obras??[]):[]} sourceLedger={hasAction("Produtos","Visualizar")&&hasAction("Compras","Visualizar")&&hasAction("Estoque","Visualizar")&&canNavigateModule("Produtos",authenticatedUser,effectiveEntitledModules)&&canNavigateModule("Compras",authenticatedUser,effectiveEntitledModules)&&canNavigateModule("Estoque",authenticatedUser,effectiveEntitledModules)?(moduleRecords["Livro de estoque"]??[]):[]} sourceProducts={hasAction("Produtos","Visualizar")&&hasAction("Compras","Visualizar")&&hasAction("Estoque","Visualizar")&&canNavigateModule("Produtos",authenticatedUser,effectiveEntitledModules)&&canNavigateModule("Compras",authenticatedUser,effectiveEntitledModules)&&canNavigateModule("Estoque",authenticatedUser,effectiveEntitledModules)?(moduleRecords.Produtos??[]):[]} sourcePurchases={hasAction("Produtos","Visualizar")&&hasAction("Compras","Visualizar")&&hasAction("Estoque","Visualizar")&&canNavigateModule("Produtos",authenticatedUser,effectiveEntitledModules)&&canNavigateModule("Compras",authenticatedUser,effectiveEntitledModules)&&canNavigateModule("Estoque",authenticatedUser,effectiveEntitledModules)?(moduleRecords.Compras??[]):[]} purchaseSourceStatus={hasAction("Produtos","Visualizar")&&hasAction("Compras","Visualizar")&&hasAction("Estoque","Visualizar")&&canNavigateModule("Produtos",authenticatedUser,effectiveEntitledModules)&&canNavigateModule("Compras",authenticatedUser,effectiveEntitledModules)&&canNavigateModule("Estoque",authenticatedUser,effectiveEntitledModules)?(!online||databaseMode!=="online"?"offline":syncing||!lastSuccessfulSyncAt?"pending":"synced"):undefined} catalogProducts={hasAction("Produtos","Visualizar")&&hasAction("Financeiro","Visualizar")?(moduleRecords.Produtos||[]):[]} canViewProjectCost={hasAction("Financeiro","Visualizar")} projectCosts={moduleRecords[PROJECT_COST_MODULE]||[]} onSaveProjectCost={hasAction("Financeiro","Editar")?revision=>saveConfirmedModuleRecord(PROJECT_COST_MODULE,{...revision,name:"Financeiro da obra",client:"",description:"Revisão de orçamento e previsão da obra"}):undefined} companyId={activeCompany.id} company={activeCompany} responsibleUser={authenticatedUser.displayName}/> : current === "Licitações" ? <LicitacoesWorkspace catalog={[...(hasAction("Produtos","Visualizar")&&canNavigateModule("Produtos",authenticatedUser,effectiveEntitledModules)?(moduleRecords.Produtos??[]).map(item=>({...item,kind:"Produto" as const})):[]),...(hasAction("Serviços","Visualizar")&&canNavigateModule("Serviços",authenticatedUser,effectiveEntitledModules)?(moduleRecords.Serviços??[]).map(item=>({...item,kind:"Serviço" as const})):[])].map(item=>({id:item.id,name:item.name,kind:item.kind,status:item.status,description:item.description,unitOfMeasure:item.unitOfMeasure,value:item.value,cost:canViewPdvReceivables?item.cost:undefined}))} company={activeCompany} modules={moduleRecords} customers={customerRecords} orders={serviceOrders} onSaveRecord={(moduleName,record)=>saveConfirmedModuleRecord(moduleName,record)} onDeleteRecord={deleteModuleRecord} onReadyToInvoice={record=>saveConfirmedModuleRecord("Empenhos",{...record,status:"Pronto para faturar"},[{moduleName:"Financeiro",record:{id:`FAT-${record.id}`,name:`Faturamento • ${record.name}`,client:record.client,description:`Aguardando emissão de Nota Fiscal • ${record.empenhoProcess || "processo não informado"}`,createdAt:new Date().toLocaleString("pt-BR"),status:"Pronto para faturar",date:new Date().toISOString().slice(0,10),value:record.value??0,category:"Faturamento público",transactionType:"Receber",empenhoId:record.id}}])} onOpenTender={item=>setModal(`Análise de edital • ${item.numeroControlePNCP || item.objetoCompra || "Licitação"}`)}/> : current === "Orçamentos" ? <BudgetPDV acquisitionContext={(authenticatedUser.role==="Administrador"||authenticatedUser.permissions?.includes("*"))?{companyId:activeCompany.id,revision:stateRevision,customers:customerRecords,orders:serviceOrders,modules:moduleRecords,online:online&&databaseMode==="online"&&!syncing&&Boolean(lastSuccessfulSyncAt),onReview:runOperationalCommand}:undefined} initialAssistantSeed={activeAiBudgetSeed} key={localScope+":"+(activeAiBudgetSeed?.requestId||focusedBudgetId||"budget-default")} companyName={activeCompany.tradeName||activeCompany.legalName||""} companyPhone={activeCompany.phone||""} offlineScope={localScope} offline={!online||databaseMode!=="online"} canCreateOffline={hasAction("Orçamentos","Criar")} focusedId={focusedBudgetId} customers={customerRecords} structures={moduleRecords["Unidades e setores"] ?? []} catalog={[...(moduleRecords.Produtos ?? []),...(moduleRecords.Serviços ?? [])]} budgets={moduleRecords.Orçamentos ?? []} relatedOrders={canNavigateModule("Ordens de serviço",authenticatedUser,effectiveEntitledModules)?serviceOrders:[]} onSave={async record => { const action=(moduleRecords.Orçamentos??[]).some(item=>item.id===record.id)?"Editar":"Criar"; return hasAction("Orçamentos",action) && await persistSharedState(customerRecords,serviceOrders,appendAudit({...moduleRecords,Orçamentos:[record,...(moduleRecords.Orçamentos??[]).filter(item=>item.id!==record.id)]},"Orçamento salvo",record.id,"Orçamento registrado após confirmação.",{moduleName:"Orçamentos",recordId:record.id}),false); }} onConvert={convertBudget} onDelete={record => deleteModuleRecord("Orçamentos",record)} onCreateCustomer={createQuickCustomer} onCreateStructure={createQuickStructure}/> : current === "Vendas" ? <SalesPDV btgTestAllowed={authenticatedUser.role==="Administrador"&&activeCompany.id==="polartech-principal"} receivables={canViewPdvReceivables?moduleRecords.Financeiro??[]:undefined} accounts={moduleRecords["Contas financeiras"]??[]} orderOwners={serviceOrders} canSettle={canSettlePdvReceivables} onSettle={command=>runOperationalCommand({...command,data:{...command.data,companyId:activeCompany.id}})} canAdjustPrice={Boolean(authenticatedUser.role==="Administrador"||authenticatedUser.permissions?.includes("*")||authenticatedUser.permissions?.includes(PDV_PRICE_PERMISSION))} canApproveMargin={Boolean(authenticatedUser.role==="Administrador"||authenticatedUser.permissions?.includes("*")||authenticatedUser.permissions?.includes("aprovacoes.aprovar")||authenticatedUser.permissions?.includes("Aprovações"))} bankAvailable={databaseMode==="online"} key={pdvDraftKey(activeCompany.id,authenticatedUser.username)} draftStoreKey={pdvDraftKey(activeCompany.id,authenticatedUser.username)} canEdit={hasAction("Vendas","Criar")||hasAction("Vendas","Editar")||Boolean(authenticatedUser.permissions?.includes("comercial.editar"))} onSyncDraft={(command,isMounted)=>runOperationalCommand({...command,data:{...command.data,companyId:activeCompany.id}},isMounted)} customers={customerRecords} structures={moduleRecords["Unidades e setores"] ?? []} records={[...(moduleRecords.Produtos ?? []),...(moduleRecords.Serviços ?? [])]} sales={moduleRecords.Vendas ?? []} onSave={record => saveConfirmedModuleRecord("Vendas",record)} onDelete={record=>deleteModuleRecord("Vendas",record)}/> : current === "Relatórios" ? <Reports modules={moduleRecords} customers={customerRecords} serviceOrders={serviceOrders} company={activeCompany}/> : current === "Diagnósticos" ? <DiagnosticManagementDashboard serviceOrders={serviceOrders as unknown as Record<string,unknown>[]} equipment={(moduleRecords["Equipamentos"] ?? []) as unknown as Record<string,unknown>[]}/> : current === "Fiscal" ? <FiscalWorkspace modules={moduleRecords} serviceOrders={serviceOrders as unknown as Record<string,unknown>[]} company={activeCompany} onNavigate={setCurrent}/> : current === "Base Técnica" ? <TechnicalBasePanel/> : current === "Configurações" ? <SettingsModule companies={companies} activeCompany={activeCompany} onCompaniesChange={updateCompanies} onSelectCompany={selectCompany} isAdministrator={Boolean(authenticatedUser.role === "Administrador" || authenticatedUser.permissions?.includes("*"))}/> : current === "Aprovações" ? <ApprovalCenter records={moduleRecords["Aprovações"] ?? []} canApprove={Boolean(authenticatedUser.role === "Administrador" || authenticatedUser.permissions?.includes("*") || authenticatedUser.permissions?.includes("aprovacoes.aprovar") || authenticatedUser.permissions?.includes("Aprovações"))} onOperation={runOperationalCommand}/> : current === "Financeiro" ? <FinancialModule onOpenVisit={hasAction("Ordens de serviço","Visualizar")&&canNavigateModule("Ordens de serviço",authenticatedUser,effectiveEntitledModules)?id=>{const matches=serviceOrders.filter(order=>order.id===id&&annualMaintenanceVisit(order));if(matches.length!==1){showFeedback("Visita não localizada. Atualize a base antes de continuar.","error",5000);return;}setCurrent("Ordens de serviço");setSelectedOrder(matches[0]);}:undefined} planContext={authenticatedUser.role==="Administrador"||authenticatedUser.permissions?.includes("*")?{companyId:activeCompany.id,stateRevision}:undefined} billingDataStatus={authenticatedUser.role==="Administrador"||authenticatedUser.permissions?.includes("*")?(!online||databaseMode!=="online"?"offline":syncing||!lastSuccessfulSyncAt?"pending":"synced"):undefined} onSaveProjectCost={hasAction("Financeiro","Editar")&&hasAction("Licitações","Visualizar")?revision=>saveConfirmedModuleRecord(PROJECT_COST_MODULE,{...revision,name:"Financeiro do certame",client:"",description:"Revisão de orçamento e previsão do contrato"}):undefined} onSaveOrderCost={hasAction("Financeiro","Editar")?entry=>saveConfirmedModuleRecord(ORDER_COST_MODULE,{...entry,name:"Custos • "+entry.serviceOrderId,client:"",description:"Apontamento gerencial de custos da ordem de serviço"}):undefined} onSaveCostRate={hasAction("Financeiro","Editar")?rate=>saveConfirmedModuleRecord(COST_RATE_MODULE,{...rate,client:"",description:"Referência de custo por unidade"}):undefined} customers={customerRecords} company={activeCompany} records={moduleRecords.Financeiro ?? []} modules={moduleRecords} serviceOrders={serviceOrders} onOperation={runOperationalCommand} onOpen={setModal} onIssueInvoice={(record,invoiceNumber)=>{const commitment=(moduleRecords.Empenhos??[]).find(item=>item.id===record.empenhoId);const related=commitment?[{moduleName:"Empenhos",record:{...commitment,status:"Faturado"}}]:[];return saveConfirmedModuleRecord("Financeiro",{...record,status:"Em aberto",transactionType:"Receber",invoiceNumber,invoiceIssuedAt:new Date().toISOString()},related)}}/> : current === "Funcionários" ? <EmployeesWorkspace records={moduleRecords["Funcionários"] ?? []} serviceOrders={serviceOrders} onOpen={setModal} onUpdate={(moduleName,record)=>saveConfirmedModuleRecord(moduleName,record)} onDelete={deleteModuleRecord} canEdit={hasAction("Funcionários","Editar")} canManageLogin={Boolean(authenticatedUser.role==="Administrador"||authenticatedUser.permissions?.includes("*"))}/> : current === "Ordens de serviço" ? <>{osLocal.scope===osDraftScope&&osDraftScope&&<DesktopOsDrafts key={osDraftScope} drafts={osLocal.drafts} error={osLocal.error} busy={osLocalBusy} online={online} canCreate={hasAction("Ordens de serviço","Criar")} technicians={[...new Set((moduleRecords.Funcionários||[]).filter(item=>item.name&&!/inativ/i.test(item.status||"")).map(item=>item.name))]} onSend={draft=>void transmitOsDraft(draft)} onDiscard={discardOsDraft} onRevise={(id,fields)=>{if(activeQueueScope.current!==localScope||desktopSyncLock.current)throw new Error("Não é possível ajustar este pedido agora.");reviseDesktopOsDraft(localStorage,osDraftScope,id,fields);refreshOsDrafts();}}/>}<ServiceOrders headerPrimary={Boolean(standardPrimary)} canViewFinancial={canViewPdvReceivables||hasAction("Financeiro","Visualizar")} onQuickCustomer={canViewQuickCustomer?openQuickCustomer:undefined} key={JSON.stringify(dashboardOrderScope??null)} dashboardScope={dashboardOrderScope} onOpen={setModal} onSelect={setSelectedOrder} onDelete={deleteOrder} onUpdate={updateServiceOrder} onBulkUpdate={hasAction("Ordens de serviço","Editar")?bulkUpdateOrders:undefined} serviceOrders={serviceOrders} customers={customerRecords} company={activeCompany} role={authenticatedUser.role}/></> : <>{(current === "Compras" || current === "Estoque") && (current==="Compras"?<details className="purchase-operational-tools" data-purchase-tools="true"><summary><span><ClipboardList size={16} aria-hidden="true"/> Receber itens e consultar necessidades de compra</span><ChevronDown size={16} aria-hidden="true"/></summary><InventoryOperations dataStatus={!online||databaseMode!=="online"?"offline":syncing||!lastSuccessfulSyncAt?"pending":"synced"} planningStatus={authenticatedUser.role==="Administrador"||authenticatedUser.permissions?.includes("*")?(!online||databaseMode!=="online"?"offline":syncing||!lastSuccessfulSyncAt?"pending":"synced"):undefined} mode={current} modules={moduleRecords} serviceOrders={serviceOrders as never} onOperation={runOperationalCommand}/></details>:<InventoryOperations dataStatus={!online||databaseMode!=="online"?"offline":syncing||!lastSuccessfulSyncAt?"pending":"synced"} planningStatus={authenticatedUser.role==="Administrador"||authenticatedUser.permissions?.includes("*")?(!online||databaseMode!=="online"?"offline":syncing||!lastSuccessfulSyncAt?"pending":"synced"):undefined} mode={current} modules={moduleRecords} serviceOrders={serviceOrders as never} onOperation={runOperationalCommand}/>)}<GenericModule key={current} name={current} company={activeCompany} onOpen={setModal} onDelete={deleteModuleRecord} onUpdate={updateModuleRecord} onBulkUpdate={bulkUpdateModuleRecords} onConvert={convertBudget} companyCnpj={activeCompany.cnpj} canEdit={hasAction(current,"Editar")} records={moduleRecords[current] ?? []} allModules={moduleRecords} serviceOrders={serviceOrders}/></>}</div>
      <footer><span>© {new Date().getFullYear()} ProAR Gestão de Serviços</span><span><ShieldCheck size={12}/> Gestão segura e inteligente para prestadores de serviços.</span></footer>
    </main>
    {quickCustomer&&<CustomerQuickDrawer key={quickCustomer.id} customer={quickCustomer} onClose={()=>setQuickCustomerSelection(null)} orders={quickRelatedAccess.orders?serviceOrders:undefined} equipment={quickRelatedAccess.equipment?moduleRecords.Equipamentos:undefined} budgets={quickRelatedAccess.budgets?moduleRecords.Orçamentos:undefined}/>}
    {modal && <div data-testid={modal === "Novo cliente" ? "customer-new-dialog" : undefined}><Modal costRates={moduleRecords[COST_RATE_MODULE]||[]} key={modal+":"+localScope} orderDraftScope={hasAction("Ordens de serviço","Criar")?localScope:""} offlineOrderDraft={!online||databaseMode!=="online"} initialOrderSeed={orderSeed} initialEquipmentSeed={modal==="Novo • Equipamentos"?equipmentSeed:undefined} title={modal} customers={customerRecords} structures={moduleRecords["Unidades e setores"] ?? []} catalogRecords={[...(moduleRecords["Serviços"] ?? []).map(item=>({...item,kind:"Serviço" as const})), ...(moduleRecords["Produtos"] ?? []).map(item=>({...item,kind:"Produto" as const}))]} supplierRecords={moduleRecords["Fornecedores"] ?? []} employeeRecords={moduleRecords["Funcionários"] ?? []} equipmentRecords={moduleRecords["Equipamentos"] ?? []} serviceOrders={serviceOrders} close={() => {setModal("");setOrderSeed(undefined);if(equipmentSeed){const back=serviceOrders.find(order=>order.id===equipmentSeed.orderId);if(back)setSelectedOrder(back);}setEquipmentSeed(undefined);}} onSave={saveRecord} canCreateCustomer={hasAction("Clientes","Criar")} canEditCustomerAddress={hasAction("Clientes","Editar")} onUpdateCustomerAddress={async(id,patch)=>{const customer=customerRecords.find(row=>row.id===id);if(!customer||!hasAction("Clientes","Editar"))return false;return await updateCustomer({...customer,...patch,address:patch.address?.trim()||""});}} onCreateCustomer={createOrderCustomer} onCreateStructure={createOrderStructure}/></div>}
    {selectedOrder && <OrderDetail onDuplicate={hasAction("Ordens de serviço","Criar")?order=>{setOrderSeed({customerId:order.customerId,customerName:order.client,address:order.address,description:String(order.service||"").slice(0,900),serviceType:order.serviceType,priority:order.priority==="Urgente"?"Urgente":"Normal"});setSelectedOrder(null);setModal("Nova ordem de serviço");}:undefined} onRegisterEquipment={hasAction("Equipamentos","Criar")&&hasAction("Ordens de serviço","Editar")?order=>{const customer=order.customerId?customerRecords.find(item=>item.id===order.customerId):findUniqueRegistrationName(customerRecords,order.client);if(!customer){showFeedback("Confirme o cliente da OS antes de cadastrar equipamento.","error",5000);return;}const nodes=customerHierarchy(customer,moduleRecords["Unidades e setores"]??[],customerRecords);const locationId=order.structureId||order.roomId||order.sectorId||order.unitId||"";let location:HierarchySelection;try{location=hierarchySelection(customer,nodes,locationId);}catch{showFeedback("Revise o local da OS antes de cadastrar o equipamento.","error",6000);return;}setEquipmentSeed({orderId:order.id,client:customer.name,customerId:customer.id,location,unit:order.unit&&order.unit!=="Matriz"?order.unit:"",name:`Equipamento da ${order.id}`});setSelectedOrder(null);setModal("Novo • Equipamentos");}:undefined} focusAddress={agendaAddressId===selectedOrder.id} order={selectedOrder} customerPhone={(selectedOrder.customerId ? customerRecords.find(customer => customer.id === selectedOrder.customerId) : findUniqueRegistrationName(customerRecords, selectedOrder.client))?.phone} company={activeCompany} catalog={[...(moduleRecords["Serviços"] ?? []), ...(moduleRecords["Produtos"] ?? [])]} contracts={(moduleRecords.Certames ?? []) as PublicContractRecord[]} customers={customerRecords} employees={moduleRecords["Funcionários"] ?? []} structures={moduleRecords["Unidades e setores"] ?? []} equipment={moduleRecords["Equipamentos"] ?? []} errorCodes={[...(moduleRecords["Códigos HVAC"] ?? []), ...(moduleRecords["Códigos de erro"] ?? []), ...(moduleRecords["ErrorCode"] ?? [])]} manuals={[...(moduleRecords["Base Técnica"] ?? []), ...(moduleRecords["Manuais Técnicos"] ?? []), ...(moduleRecords["Manuais HVAC"] ?? []), ...(moduleRecords["DiagnosticManual"] ?? [])]} close={() => {setSelectedOrder(null);setAgendaAddressId(null);}} onUpdate={next=>updateServiceOrder(next,false)} onDelete={deleteOrder} onSyncEquipmentDiagnostic={async (equipmentId, entry) => {
    const currentEquipment=(moduleRecords["Equipamentos"] ?? []).find(item=>item.id===equipmentId);
    if(!currentEquipment)return false;
    const history=Array.isArray(currentEquipment.diagnosticHistory)?currentEquipment.diagnosticHistory as Record<string,unknown>[]:[];
    if(history.some(item=>item.id===entry.id))return true;
    return saveConfirmedModuleRecord("Equipamentos",{...currentEquipment,diagnosticHistory:[entry,...history].slice(0,100),lastDiagnosticAt:String(entry.createdAt||new Date().toISOString())});
  }} onToggleEquipmentLabel={async (equipmentId, enabled) => {
    if (!hasAction("Equipamentos","Editar")) return false;
    const currentEquipment = (moduleRecords["Equipamentos"] ?? []).find(item => item.id === equipmentId);
    if (!currentEquipment) return false;
    return saveConfirmedModuleRecord("Equipamentos", { ...currentEquipment, publicMaintenanceHistoryEnabled: enabled });
  }} onLinkHistoricalOrder={async (equipmentId, orderId, linked) => {
    if (!hasAction("Equipamentos","Editar")) return false;
    const currentEquipment = (moduleRecords["Equipamentos"] ?? []).find(item => item.id === equipmentId);
    const previousOrder = serviceOrders.find(item => item.id === orderId);
    if (!currentEquipment || !previousOrder) return false;
    const historical = Array.isArray(currentEquipment.historicalServiceOrderIds) ? currentEquipment.historicalServiceOrderIds : [];
    if (linked) {
      if (!canLinkHistoricalServiceOrder(currentEquipment as Record<string,unknown>, previousOrder as unknown as Record<string,unknown>, (moduleRecords["Equipamentos"] ?? []) as Record<string,unknown>[])) return false;
      if (historical.length >= 100 && !historical.includes(orderId)) return false;
    } else if (!historical.includes(orderId)) return false;
    return saveConfirmedModuleRecord("Equipamentos", {
      ...currentEquipment,
      historicalServiceOrderIds: linked ? [...new Set([...historical, orderId])] : historical.filter(id => id !== orderId),
    });
  }} onAssignEquipmentLabel={async (equipmentId, rawCode, customerId) => {
    if (!hasAction("Equipamentos","Editar")) return false;
    const code = normalizeEquipmentLabelCode(rawCode);
    if (!isEquipmentLabelCode(code) || !customerId) return false;
    const currentEquipment = (moduleRecords["Equipamentos"] ?? []).find(item => item.id === equipmentId);
    if (!currentEquipment || String(currentEquipment.customerId || "") !== customerId) return false;
    const currentCode = normalizeEquipmentLabelCode(currentEquipment.permanentLabelCode);
    if (currentCode) return currentCode === code;
    if ((moduleRecords["Equipamentos"] ?? []).some(item => item.id !== equipmentId && normalizeEquipmentLabelCode(item.permanentLabelCode) === code)) return false;
    // Check the authoritative tenant lookup, including deterministic QR codes, before saving.
    try {
      const response = await fetch(`/api/equipment-maintenance-label?code=${encodeURIComponent(code)}&customerId=${encodeURIComponent(customerId)}`, { cache:"no-store" });
      if (response.status !== 404) return false;
    } catch { return false; }
    return saveConfirmedModuleRecord("Equipamentos", { ...currentEquipment, permanentLabelCode: code });
  }} canManageLabels={hasAction("Equipamentos","Editar")} serviceOrders={serviceOrders} canEdit={hasAction("Ordens de serviço","Editar")}/>}{/* detalhe da OS */}
  </div></CustomerHierarchyProvider>;
}
