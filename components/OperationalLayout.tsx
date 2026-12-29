"use client";
import {useEffect,useRef,type ReactNode} from "react";
import {ClipboardList,FileText,History,MapPin,MoreHorizontal,Phone,Plus,UserRound,Wrench,X} from "lucide-react";
import {quickCustomerTimeline} from "@/lib/operational-ux";
import {confirmedCustomerRecords} from "@/lib/operational-layout";
import {orderVisualTone} from "@/lib/proar-visual-status";

export function OperationalRowMenu({label,children}:{label:string;children:ReactNode}){
 const dialog=useRef<HTMLDialogElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const close=()=>dialog.current?.close();
 return <><button type="button" ref={trigger} className="outline-btn proar-row-menu-trigger" title={label} aria-label={label} aria-haspopup="dialog" onClick={event=>{event.stopPropagation();dialog.current?.showModal();}}><MoreHorizontal size={17}/></button>
 <dialog ref={dialog} className="proar-row-action-dialog" aria-label={label} onDoubleClick={event=>event.stopPropagation()} onClose={()=>trigger.current?.focus()} onClick={event=>{event.stopPropagation();if(event.target===event.currentTarget)close();else if((event.target as Element).closest("button:not([disabled]),a[href]"))close();}}><header><b>{label}</b><button type="button" aria-label="Fechar ações" onClick={close}><X size={18}/></button></header><div className="proar-row-menu-items">{children}</div></dialog></>;
}
type RelatedRecord={id?:string;customerId?:string;name?:string;service?:string;date?:string;createdAt?:string;status?:string;value?:number;total?:number};
type RelatedProps={customerId:string;orders?:readonly RelatedRecord[];equipment?:readonly RelatedRecord[];budgets?:readonly RelatedRecord[]};
export function CustomerQuickRelated({customerId,orders,equipment,budgets}:RelatedProps){
 const groups=[{label:"Ordens de serviço",icon:ClipboardList,tone:"cyan",rows:orders},{label:"Equipamentos",icon:Wrench,tone:"violet",rows:equipment},{label:"Orçamentos",icon:FileText,tone:"emerald",rows:budgets}];
 const timeline=quickCustomerTimeline(groups,customerId);
 return <div className="proar-customer-quick-related">{timeline.length>0&&<details className="proar-quick-timeline"><summary><History size={16}/> Registros recentes por data <b>{timeline.length}</b></summary><ol>{timeline.map(event=><li key={event.key} data-proar-tone={event.tone}><time dateTime={event.date}>{event.date.split("-").reverse().join("/")}</time><span><b>{event.title}</b><small>{event.label}{event.status?" • "+event.status:""}</small></span></li>)}</ol><small>Data cadastrada no registro; não representa necessariamente a data de execução.</small></details>}{groups.map(({label,icon:Icon,tone,rows})=>{
  const group=confirmedCustomerRecords(rows,customerId);if(!group)return null;
  return <section key={label} data-proar-tone={tone}><header><span><Icon size={16}/> {label}</span><b>{group.count}</b></header>{group.latest.length?<ul>{group.latest.map(row=><li key={row.id}><b>{row.name||row.service||row.id}</b><small>{[row.id,row.date||row.createdAt,row.status].filter(Boolean).join(" • ")}</small>{row.status&&<span data-proar-tone={orderVisualTone(row.status)}>{row.status}</span>}</li>)}</ul>:<small>Nenhum vínculo confirmado na base carregada.</small>}</section>;
 })}<small>Somente registros vinculados ao ID do cliente; cadastros sem vínculo não são presumidos.</small></div>;
}
type QuickCustomer={id:string;name:string;doc?:string;status?:string;phone?:string;whatsapp?:string;email?:string;address?:string;contact?:string};
export function CustomerQuickDrawer({customer,onClose,...related}:{customer:QuickCustomer;onClose:()=>void}&Omit<RelatedProps,"customerId">){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return()=>{if(el?.open)el.close();};},[]);
 const close=()=>dialog.current?.close();
 return <dialog ref={dialog} className="proar-quick-customer-drawer" aria-label="Ficha rápida do cliente" onClose={onClose} onClick={event=>{if(event.target===event.currentTarget)close();}}><header><div><span><UserRound size={16}/> FICHA RÁPIDA</span><h2>{customer.name.toLocaleUpperCase("pt-BR")}</h2><small>{customer.status||"Situação não informada"}</small></div><button type="button" aria-label="Fechar ficha rápida" onClick={close}><X size={20}/></button></header><div className="proar-quick-customer-body"><section className="proar-quick-contact"><h3><Phone size={16}/> Contato e endereço</h3><dl>{[["CPF / CNPJ",customer.doc],["Responsável",customer.contact],["Telefone",customer.phone],["WhatsApp",customer.whatsapp],["E-mail",customer.email],["Endereço",customer.address]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||"Não informado"}</dd></div>)}</dl><small><MapPin size={12}/> Dados do cadastro carregado.</small></section><CustomerQuickRelated customerId={customer.id} {...related}/></div><footer><button type="button" className="outline-btn" onClick={close}>Voltar para a operação</button></footer></dialog>;
}
export function OperationalPrimaryAction({label,compactLabel,onClick,testId}:{label:string;compactLabel?:string;onClick:()=>void;testId?:string}){
 return <button type="button" className="primary-btn proar-header-primary" data-testid={testId} aria-label={label} aria-haspopup="dialog" title={label} onClick={onClick}><Plus size={16} aria-hidden="true"/><span>{compactLabel||label}</span></button>;
}

export function OperationalFilterChips({count,chips}:{count:number;chips:readonly {label:string;value:string;clear:()=>void}[]}){
 const active=chips.filter(chip=>chip.value);
 return <div className="proar-filter-summary"><strong role="status" aria-live="polite">{count} registro(s) nesta busca</strong>{active.length>0&&<ul className="management-filter-chips proar-active-filter-chips" aria-label="Filtros aplicados">{active.map(chip=><li key={chip.label}><button type="button" data-proar-tone={chip.label==="Técnico"||chip.label==="Responsável"?"violet":chip.label==="Prioridade"?"amber":"cyan"} onClick={chip.clear} aria-label={`Remover filtro ${chip.label}: ${chip.value}`}><b>{chip.label}</b> {chip.value}<X size={13} aria-hidden="true"/></button></li>)}</ul>}</div>;
}
