export type CommercialCostKind="Mão de obra"|"Material"|"Deslocamento";
export type CommercialGroupKind="Unidade"|"Sala"|"Equipamento";
export type CommercialCatalogRow={id:string;name:string;kind:string;unit:string;unitPrice:number|null;stock:number|null;quantity:number;priceRule:string;total:number|null};
export type CommercialDraftLine=CommercialCatalogRow&{lineId:string;costKind:CommercialCostKind;groupKind:CommercialGroupKind;groupLabel:string};

const bounded=(value:unknown,max=120)=>String(value??"").replace(/\s+/g," ").trim().slice(0,max);
const validQuantity=(value:number)=>Number.isFinite(value)&&value>0&&value<=10000&&Math.abs(value*1000-Math.round(value*1000))<1e-6;
const money=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});

export function commercialLine(row:CommercialCatalogRow,lineId:string, unitName?: string):CommercialDraftLine{
 if(!bounded(lineId,100))throw Error("Identificação da linha inválida.");
 if(!validQuantity(row.quantity))throw Error("Quantidade inválida.");
 return {...row,lineId:bounded(lineId,100),costKind:row.kind==="Produto"?"Material":"Mão de obra",groupKind:"Unidade",groupLabel:bounded(unitName)||"Unidade principal",total:row.unitPrice===null?null:Math.round(Math.round(row.unitPrice*100)*row.quantity)/100};
}

export function editCommercialLine(line:CommercialDraftLine,patch:Partial<Pick<CommercialDraftLine,"quantity"|"costKind"|"groupKind"|"groupLabel">>):CommercialDraftLine{
 const quantity=patch.quantity??line.quantity;
 if(!validQuantity(quantity))throw Error("Informe uma quantidade válida (até três casas decimais).");
 const costKind=patch.costKind??line.costKind,groupKind=patch.groupKind??line.groupKind;
 if(!["Mão de obra","Material","Deslocamento"].includes(costKind))throw Error("Tipo de custo inválido.");
 if(!["Unidade","Sala","Equipamento"].includes(groupKind))throw Error("Agrupamento inválido.");
 const groupLabel=bounded(patch.groupLabel??line.groupLabel);
 return {...line,...patch,quantity,costKind,groupKind,groupLabel,total:line.unitPrice===null?null:Math.round(Math.round(line.unitPrice*100)*quantity)/100};
}

export function duplicateCommercialService(line:CommercialDraftLine,lineId:string):CommercialDraftLine{
 if(line.kind!=="Serviço")throw Error("Somente serviços podem ser duplicados para outro aparelho.");
 return editCommercialLine({...line,lineId:bounded(lineId,100)}, {groupKind:"Equipamento",groupLabel:"Outro aparelho"});
}

export function commercialDraftGroups(lines:CommercialDraftLine[]){
 const groups=new Map<string,{key:string;kind:CommercialGroupKind;label:string;lines:CommercialDraftLine[];total:number}>();
 for(const line of lines){
  const label=bounded(line.groupLabel)||`${line.groupKind} não informado`,key=`${line.groupKind}:${label.toLocaleLowerCase("pt-BR")}`;
  const group=groups.get(key)||{key,kind:line.groupKind,label,lines:[],total:0};
  group.lines.push(line);group.total=Math.round((group.total+(line.total??0))*100)/100;groups.set(key,group);
 }
 return [...groups.values()];
}

export function commercialDraftText(lines:CommercialDraftLine[]){
 const groups=commercialDraftGroups(lines),total=Math.round(lines.reduce((sum,line)=>sum+(line.total??0),0)*100)/100;
 if(!lines.length)return "";
 return ["Prévia de cotação — sujeita à conferência de estoque, preço, local e condições comerciais.",...groups.flatMap(group=>[
  `\n${group.kind}: ${group.label}`,
  ...group.lines.map(line=>`${line.costKind} • ${line.name} • ${line.quantity} ${line.unit} × ${line.unitPrice===null?"a confirmar":money(line.unitPrice)} = ${line.total===null?"a confirmar":money(line.total)}`),
  `Subtotal do grupo: ${money(group.total)}`,
 ]),`\nTotal estimado: ${money(total)}`,"Nenhum pedido, estoque ou horário foi reservado."].join("\n");
}
