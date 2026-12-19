import { validateFiscalPayload, type FiscalDocumentKind, type FiscalValidationIssue } from "./fiscal-validation.ts";

type Row = Record<string, unknown>;
type Config = { company?: Row; nfse?: Row; nfce?: Row };
const str=(value:unknown)=>typeof value==="string"?value.trim():typeof value==="number"?String(value):"";
const row=(value:unknown):Row=>value&&typeof value==="object"&&!Array.isArray(value)?value as Row:{};
const list=(value:unknown):Row[]=>Array.isArray(value)?value.map(row):[];
const normalized=(value:unknown)=>str(value).toLocaleLowerCase("pt-BR");
const normalizedStatus=(value:unknown)=>normalized(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const savedAmount=(value:unknown)=>typeof value==="number"||typeof value==="string"&&value.trim()!==""?Number(value):NaN;
const present=(value:unknown)=>value!==null&&value!==undefined&&!(typeof value==="string"&&!value.trim());
type FiscalSavedState={customers?:unknown;serviceOrders?:unknown;moduleRecords?:Record<string,unknown>};

export function isFiscalReviewCandidate(kind:FiscalDocumentKind,candidate:Row){
 const status=normalizedStatus(candidate.status);
 if(!str(candidate.id)||str(candidate.invoiceNumber)||/^(cancelad|estornad|faturad|inutilizad|rascunho)/.test(status))return false;
 if(kind==="NFSE")return status==="concluida"||status==="concluido";
 if(status==="aguardando conferencia")return false;
 return kind==="NFE"||list(candidate.purchaseItems).some(item=>normalizedStatus(item.kind)==="produto")||normalizedStatus(candidate.kind)==="produto";
}

/** Resolve all preflight data using one recent, permission-scoped state response. */
export function fiscalReviewFromSavedState(kind:FiscalDocumentKind,id:string,state:FiscalSavedState,config:Config){
 const records=kind==="NFSE"?state.serviceOrders:state.moduleRecords?.Vendas;
 if(!Array.isArray(records)||!Array.isArray(state.customers)||!id.trim())throw Error("Não foi possível verificar os cadastros. Confira sua sessão e tente novamente.");
 const matches=records.map(row).filter(candidate=>str(candidate.id)===id);
 if(matches.length!==1||!isFiscalReviewCandidate(kind,matches[0]))throw Error("O registro salvo não está disponível para conferência fiscal. Atualize a tela e verifique o status.");
 return fiscalPreflight(kind,matches[0],list(state.customers),list(state.moduleRecords?.Produtos),config);
}


export function fiscalCorrection(issue:FiscalValidationIssue){
  if(issue.field.startsWith("customer.")) {
    if(issue.field==="customer.link")return {label:"Vínculo com o cliente",where:"Venda ou ordem de serviço → Cliente vinculado"};
    const doc=issue.field.endsWith("document");
    return {label:doc?"CPF/CNPJ do destinatário":"Endereço do destinatário",
      where:doc?"Clientes → Cadastro do cliente":"Clientes → Cadastro do cliente ou local da operação"};
  }
  if(issue.field.startsWith("service.")){
    const labels:Record<string,string>={"service.description":"Descrição do serviço","service.value":"Valor do serviço","service.serviceCode":"Código do serviço"};
    return {label:labels[issue.field]||"Dados do serviço",where:issue.field==="service.serviceCode"?"Configurações → Fiscal → NFS-e":"Ordens de serviço → Dados do serviço"};
  }
  if(issue.field.startsWith("company."))return {label:issue.field.endsWith("municipalRegistration")?"Inscrição Municipal":"Inscrição Estadual",where:"Configurações → Fiscal → Emitente"};
  if(issue.field.startsWith("config.")){
    const labels:Record<string,string>={"config.csc":"CSC da NFC-e","config.cscId":"ID do CSC","config.municipalityCode":"Código IBGE do município emissor"};
    return {label:labels[issue.field]||"Configuração fiscal",where:"Configurações → Fiscal"};
  }
  const item=issue.field.match(/^items\.(\d+)\.(ncm|cfop|taxSituation|description|quantity|unitValue|productLink)$/);
  if(item){
    const labels:Record<string,string>={ncm:"NCM",cfop:"CFOP",taxSituation:"CST/CSOSN",description:"Descrição",quantity:"Quantidade",unitValue:"Valor unitário",productLink:"Vínculo com o produto"};
    return {label:`Item ${Number(item[1])+1}: ${labels[item[2]]}`,where:["ncm","cfop","taxSituation"].includes(item[2])?"Produtos → Cadastro fiscal do item":"Vendas → Itens da venda"};
  }
  return {label:"Itens de mercadoria",where:"Vendas → Itens da venda"};
}

/** Review saved data only. No reservation, update, fiscal authorization or provider call. */
export function fiscalPreflight(kind:FiscalDocumentKind, candidate:Row, customers:Row[], products:Row[], config:Config){
 const customerId=str(candidate.customerId);
 const matching=customers.filter(c=>customerId?str(c.id)===customerId:normalized(c.name)&&normalized(c.name)===normalized(candidate.client));
 const selected=matching.length===1?matching[0]:undefined;
 const relationshipIssues:FiscalValidationIssue[]=[];
 if(customerId&&matching.length!==1)relationshipIssues.push({field:"customer.link",code:"CUSTOMER_LINK_UNVERIFIED",message:"Não foi possível confirmar um único cliente para o vínculo informado.",severity:"error"});
 const nfse=config.nfse??{}, nfce=config.nfce??{};
 const lines=list(candidate.purchaseItems).filter(item=>normalizedStatus(item.kind)!=="servico");
 const items=lines.map((item,index)=>{
  const productId=str(item.productId);
  const matches=productId?products.filter(p=>str(p.id)===productId):[];
  const product=matches.length===1?matches[0]:undefined;
  if(productId&&matches.length!==1)relationshipIssues.push({field:`items.${index}.productLink`,code:"PRODUCT_LINK_UNVERIFIED",message:`Item ${index+1}: não foi possível confirmar um único produto para o vínculo informado.`,severity:"error"});
  return {description:str(item.description),quantity:savedAmount(item.quantity),unitValue:savedAmount(item.unitValue),
    ncm:str(item.ncm)||str(product?.ncm),cfop:str(item.cfop)||str(product?.cfop),cst:str(item.cst)||str(product?.cst),csosn:str(item.csosn)||str(product?.csosn)};
 });
 const result=validateFiscalPayload({
  kind, customer:{document:str(selected?.doc)||str(candidate.doc),address:str(candidate.address)||str(selected?.address)},
  service:{description:str(nfse.defaultServiceDescription)||str(candidate.service),value:savedAmount([candidate.nfseValue,candidate.total,candidate.value].find(present)),serviceCode:str(nfse.serviceCode)},
  items, company:{municipalRegistration:str(config.company?.municipalRegistration),stateRegistration:str(config.company?.stateRegistration)},
  // Only the public configured flag is available. The actual CSC never leaves the fiscal vault.
  config:{csc:nfce.cscConfigured===true?"configured":"",cscId:str(nfce.cscId)},
 });
 const linkIssues=relationshipIssues.filter(issue=>!issue.field.startsWith("items.")||kind!=="NFSE");
 if(linkIssues.length){result.issues.push(...linkIssues);result.errors+=linkIssues.length;result.valid=false;}
 if(kind==="NFSE"&&!/^\d{7}$/.test(str(nfse.municipalityCode))){
  result.issues.push({field:"config.municipalityCode",code:"NFSE_MUNICIPALITY_REQUIRED",message:"Informe o código IBGE do município emissor com 7 dígitos.",severity:"error"});
  result.errors++;result.valid=false;
 }
 return result;
}
