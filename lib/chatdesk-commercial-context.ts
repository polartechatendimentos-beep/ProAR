import { uniqueAppointmentCustomer, type ActionRow, type ActionState } from "./chatdesk-actions.ts";
import { agendaToday, validAgendaDate } from "./agenda-calendar.ts";
import {resolvePdvUnitPrice} from "./pdv-price-tables.ts";
const normalize=(value:unknown)=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
export function chatdeskCatalog(state:ActionState,query:string,quantity:number,allowed:readonly string[]){
 if(!Number.isFinite(quantity)||quantity<=0||quantity>10000||Math.abs(quantity*1000-Math.round(quantity*1000))>1e-6)throw Error("Informe uma quantidade válida (até três casas decimais).");
 const term=normalize(query).slice(0,100);
 if(term.length<2)return [];
 return ["Produtos","Serviços"].filter(module=>allowed.includes(module)).flatMap(module=>(state.moduleRecords[module]||[]).filter(row=>{
  const status=normalize(row.status);
  return row.id&&row.name&&!/inativ|bloquead|arquivad|cancelad|excluid/.test(status)&&[row.name,row.id,row.sku,row.barcode,row.category,row.brand,row.model].some(value=>normalize(value).includes(term));
 }).map(row=>{
  const kind=module==="Produtos"?"Produto":"Serviço";
  const pricing=resolvePdvUnitPrice({...row,kind},quantity,"Padrão");
  const unitPrice=Number.isFinite(pricing.unitPrice)&&pricing.unitPrice>0?pricing.unitPrice:null;
  const stock=kind==="Produto"&&typeof row.stockCurrent==="number"&&Number.isFinite(row.stockCurrent)?row.stockCurrent:null;
  return {id:String(row.id),name:String(row.name),kind,unit:String(row.unitOfMeasure||(kind==="Produto"?"un":"serviço")),unitPrice,stock,quantity,priceRule:pricing.priceRule,total:unitPrice===null?null:Math.round(unitPrice*quantity*100)/100};
 })).slice(0,30);
}

const id = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 120;
const active = (status: unknown) => !/inativ|bloquead|arquivad|cancelad|excluid/.test(normalize(status));
const unitLevels = ["unidade", "filial"];

export function commercialContractContext(state: ActionState, phone: string, structureId?: string, now = new Date()) {
  const customer = uniqueAppointmentCustomer(state.customers, phone);
  const structures = state.moduleRecords["Unidades e setores"] || [];
  const units = customer && active(customer.status) ? structures.flatMap(row =>
    id(row.id) && typeof row.name === "string" && row.customerId === customer.id &&
    active(row.status) && unitLevels.includes(normalize(row.hierarchyLevel || row.category || row.type)) &&
    structures.filter(other => other.id === row.id).length === 1 ? [{id: row.id, name: row.name}] : []
  ).sort((a, b) => a.name.localeCompare(b.name, "pt-BR")) : [];
  const unit = units.find(row => row.id === structureId);
  const today = agendaToday(now);
  const certames = state.moduleRecords.Certames || [];
  const contracts = unit ? certames.filter(row => {
    const owner = row.certameCustomerId || row.customerId;
    const location = row.unitId || row.structureId;
    return id(row.id) && certames.filter(other => other.id === row.id).length === 1 &&
      owner === customer?.id && (!row.customerId || row.customerId === owner) &&
      location === unit.id && ["em vigencia", "proximo do vencimento"].includes(normalize(row.status)) &&
      typeof row.date === "string" && validAgendaDate(row.date) && row.date <= today &&
      typeof row.endDate === "string" && validAgendaDate(row.endDate) && row.endDate >= today;
  }) : [];
  return { units, unit, contracts };
}

export function contractCatalog(contract: ActionRow, query: string, quantity: number, standard: ReturnType<typeof chatdeskCatalog>) {
  const term = normalize(query).slice(0, 100);
  if (term.length < 2) return [];
  const reference = String(contract.contractNumber || contract.name || contract.id);
  const items: ActionRow[] = Array.isArray(contract.certameItems)
    ? contract.certameItems.filter(item => item && typeof item === "object" && item.certameId === contract.id)
    : [];
  const matchesCatalog = (item: ActionRow, row: (typeof standard)[number]) =>
    Boolean(normalize(item.code) && normalize(item.code) === normalize(row.id)) ||
    (normalize(item.description) === normalize(row.name) && normalize(item.unit) === normalize(row.unit));
  const contracted = items.flatMap(item => {
    if (!id(item.id) || items.filter(other => other.id === item.id).length !== 1 ||
      typeof item.description !== "string" || !item.description.trim() ||
      ![item.id, item.code, item.description].some(value => normalize(value).includes(term)) &&
      !standard.some(row => matchesCatalog(item, row))) return [];
    const price = item.unitValue;
    const valid = typeof price === "number" && Number.isFinite(price) && price >= 0 && price <= 10_000_000 &&
      Math.abs(price * 100 - Math.round(price * 100)) < 1e-6 && Boolean(normalize(item.unit));
    const candidates = standard.filter(row => matchesCatalog(item, row));
    return [{
      id: item.id, name: item.description, unit: String(item.unit || ""), kind: candidates.length === 1 ? candidates[0].kind : "Item contratual",
      quantity, stock: null, unitPrice: valid ? price : null, total: valid ? Math.round(Math.round(price * 100) * quantity) / 100 : null,
      priceRule: `Contrato ${reference}`, contractStatus: valid ? "covered" : "invalid",
    }];
  });
  return [...contracted, ...standard.filter(row => !items.some(item => matchesCatalog(item, row))).map(row => ({
    ...row, unitPrice: null, total: null, priceRule: "Fora da tabela contratual", contractStatus: "outside",
  }))].slice(0, 30);
}
