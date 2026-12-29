import { validateFiscalPayload, type FiscalDocumentKind, type FiscalValidationIssue } from "./fiscal-validation.ts";

type Row = Record<string, unknown>;
type Config = { company?: Row; nfse?: Row; nfce?: Row };
const str=(value:unknown)=>typeof value==="string"?value.trim():typeof value==="number"?String(value):"";
const row=(value:unknown):Row=>value&&typeof value==="object"&&!Array.isArray(value)?value as Row:{};
const list=(value:unknown):Row[]=>Array.isArray(value)?value.map(row):[];
const normalized=(value:unknown)=>str(value).toLocaleLowerCase("pt-BR");

export function fiscalCorrection(issue:FiscalValidationIssue){
  if(issue.field.startsWith("customer.")) {
    const doc=issue.field.endsWith("document");
    return {label:doc?"CPF/CNPJ do destinatário":"Endereço do destinatário",
      where:doc?"Clientes → Cadastro do cliente":"Clientes → Cadastro do cliente ou local da operação"};
  }
  if(issue.field.startsWith("service.")){
    const labels:Record<string,string>={"service.description":"Descrição do serviço","service.value":"Valor do serviço","service.serviceCode":"Código do serviço","service.billing":"Conciliação financeira da OS"};
    return {label:labels[issue.field]||"Dados do serviço",where:issue.field==="service.serviceCode"?"Configurações → Fiscal → NFS-e":issue.field==="service.billing"?"Ordens de serviço → Financeiro e títulos a receber":"Ordens de serviço → Dados do serviço"};
  }
  if(issue.field.startsWith("company."))return {label:issue.field.endsWith("municipalRegistration")?"Inscrição Municipal":"Inscrição Estadual",where:"Configurações → Fiscal → Emitente"};
  if(issue.field.startsWith("config.")){
    const labels:Record<string,string>={"config.csc":"CSC da NFC-e","config.cscId":"ID do CSC","config.municipalityCode":"Código IBGE do município emissor"};
    return {label:labels[issue.field]||"Configuração fiscal",where:"Configurações → Fiscal"};
  }
  const item=issue.field.match(/^items\.(\d+)\.(ncm|cfop|taxSituation|description|quantity|unitValue)$/);
  if(item){
    const labels:Record<string,string>={ncm:"NCM",cfop:"CFOP",taxSituation:"CST/CSOSN",description:"Descrição",quantity:"Quantidade",unitValue:"Valor unitário"};
    return {label:`Item ${Number(item[1])+1}: ${labels[item[2]]}`,where:["ncm","cfop","taxSituation"].includes(item[2])?"Produtos → Cadastro fiscal do item":"Vendas → Itens da venda"};
  }
  return {label:"Itens de mercadoria",where:"Vendas → Itens da venda"};
}

/** A fiscal amount must come from a recorded order amount, never today's catalog
 * or a linked receivable. Zero/unknown values require an explicit review. */
export function fiscalOrderAmount(candidate:Row){
  const positive=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0.01&&v<=1e9?Math.round(v*100):null;
  const total=positive(candidate.total), fiscal=positive(candidate.nfseValue);
  if(total!==null&&fiscal!==null&&total!==fiscal)return {value:null,issue:"O total da OS diverge do valor fiscal registrado. Confira antes da emissão."};
  const legacy=candidate.total==null&&candidate.nfseValue==null?positive(candidate.value):null;
  const cents=total??fiscal??legacy;
  return cents===null?{value:null,issue:"Valor registrado na OS não confirmado. Confira os valores de serviços, produtos e desconto."}:{value:cents/100,issue:null};
}

/** Review saved data only. No reservation, update, fiscal authorization or provider call. */
export function fiscalPreflight(kind:FiscalDocumentKind, candidate:Row, customers:Row[], products:Row[], config:Config){
 const customer=candidate.customerId?customers.find(c=>str(c.id)===str(candidate.customerId)):undefined;
 const matching=customer?[]:customers.filter(c=>normalized(c.name)&&normalized(c.name)===normalized(candidate.client));
 const explicitId=Boolean(candidate.customerId);
 const selected=customer||(!explicitId&&matching.length===1?matching[0]:undefined);
 const nfse=config.nfse??{}, nfce=config.nfce??{};
 const lines=list(candidate.purchaseItems).filter(item=>normalized(item.kind)!=="serviço"&&normalized(item.kind)!=="servico");
 const items=lines.map(item=>{
  const productId=str(item.productId);
  const product=productId?products.find(p=>str(p.id)===productId):undefined;
  return {description:str(item.description),quantity:Number(item.quantity),unitValue:Number(item.unitValue),
    ncm:str(item.ncm)||str(product?.ncm),cfop:str(item.cfop)||str(product?.cfop),cst:str(item.cst)||str(product?.cst),csosn:str(item.csosn)||str(product?.csosn)};
 });
 const result=validateFiscalPayload({
  kind, customer:{document:str(selected?.doc)||str(candidate.doc),address:str(candidate.address)||str(selected?.address)},
  service:{description:str(nfse.defaultServiceDescription)||str(candidate.service),value:kind==="NFSE"?(fiscalOrderAmount(candidate).value??0):Number(candidate.nfseValue||candidate.total||candidate.value),serviceCode:str(nfse.serviceCode)},
  items, company:{municipalRegistration:str(config.company?.municipalRegistration),stateRegistration:str(config.company?.stateRegistration)},
  // Only the public configured flag is available. The actual CSC never leaves the fiscal vault.
  config:{csc:nfce.cscConfigured===true?"configured":"",cscId:str(nfce.cscId)},
 });
 if(kind==="NFSE"&&fiscalOrderAmount(candidate).issue){
  const issue=result.issues.find(issue=>issue.field==="service.value");
  if(issue)issue.message=fiscalOrderAmount(candidate).issue!;
 }
 if(kind==="NFSE"&&!/^\d{7}$/.test(str(nfse.municipalityCode))){
  result.issues.push({field:"config.municipalityCode",code:"NFSE_MUNICIPALITY_REQUIRED",message:"Informe o código IBGE do município emissor com 7 dígitos.",severity:"error"});
  result.errors++;result.valid=false;
 }
 return result;
}
