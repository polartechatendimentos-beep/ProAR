"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Building2, MapPin, Search, X } from "lucide-react";
import type {HierarchyRecord,HierarchySelection} from "@/lib/customer-hierarchy";
import {quickOrderPhone} from "@/lib/order-compact-layout";
import {searchCustomerLocations,type LocationSearchCustomer,type LocationSearchOption} from "@/lib/customer-location-search";
type CustomerOption=LocationSearchCustomer;
type StructureOption=HierarchyRecord&{id:string;name:string};
type LocationOption=LocationSearchOption<CustomerOption>;
type Props = {
  customers: CustomerOption[];
  structures: StructureOption[];
  value?: string;
  disabled?: boolean;
  invalid?: boolean;
  errorId?: string;
  showCustomerName?: boolean;
  onClear?: () => void;
  onCreateWithPhone?: (phone:string) => void;
  onSelect: (customer: CustomerOption, selection: HierarchySelection, label: string) => void;
};

export function CustomerLocationSearch({ customers, structures, value = "", disabled = false, invalid = false, errorId, showCustomerName = false, onClear, onCreateWithPhone, onSelect }: Props) {
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);

  const editingSelection=useRef(false);
  useEffect(()=>{if(editingSelection.current&&!value){editingSelection.current=false;return;}setQuery(value);},[value]);
  const options=useMemo(()=>searchCustomerLocations(customers,structures,query),[customers,structures,query]);
  const newPhone=onCreateWithPhone&&quickOrderPhone(query);

  const choose = (option: LocationOption) => {
    setQuery(showCustomerName?option.customer.name:option.name);
    setOpen(false);
    onSelect(option.customer, option.selection, option.name);
  };

  return (
    <div className={`customer-search-select customer-location-search ${open ? "open" : ""} ${disabled ? "disabled" : ""}`}>
      <div className="customer-search-control">
        <Search size={15} aria-hidden="true" />
        <input
          aria-label="Buscar local de atendimento, unidade ou cliente"
          aria-invalid={invalid||undefined}
          aria-describedby={errorId}
          autoComplete="off"
          disabled={disabled}
          value={query}
          placeholder="Nome, telefone, CPF/CNPJ, unidade ou setor..."
          onFocus={() => !disabled && setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 140)}
          onChange={event => { const next=event.target.value;setQuery(next);if(value&&next!==value&&onClear){editingSelection.current=true;onClear();}setOpen(true); }}
          onKeyDown={event => {
            if (event.key === "Escape") setOpen(false);
            if(event.key==="Enter"){event.preventDefault();if(options.length===1)choose(options[0]);else setOpen(true);}
          }}
        />
        {onClear&&value&&!disabled&&<button type="button" className="customer-search-clear" aria-label="Limpar cliente selecionado" onMouseDown={event=>event.preventDefault()} onClick={()=>{editingSelection.current=false;setQuery("");setOpen(false);onClear();}}><X size={14}/></button>}
      </div>
      {open && !disabled && (
        <div className="customer-search-results">
          {options.length>1&&<div className="customer-search-no-results" role="status">Selecione o cadastro ou local correto.</div>}
          {options.length ? options.map(option => (
            <button type="button" key={option.id} onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}>
              <span className="customer-search-avatar">{option.icon === "location" ? <MapPin size={14}/> : <Building2 size={14}/>}</span>
              <span>
                <b data-proar-client-name="">{option.name}</b>
                <small>{option.icon === "location" ? option.path : "Cliente principal / endereço fiscal"}</small>
                {option.match==="phone"&&<small>Telefone / WhatsApp localizado</small>}{option.match==="document"&&<small>CPF / CNPJ localizado</small>}{option.match==="alias"&&<small>Nome empresarial localizado</small>}
                {option.address && <small>{option.address}</small>}
              </span>
            </button>
          )) : <div className="customer-search-no-results"><Search size={15}/><span>Nenhum local ou cliente encontrado</span>{newPhone&&<button type="button" className="os-search-create-phone" onMouseDown={event=>event.preventDefault()} onClick={()=>{setOpen(false);onCreateWithPhone?.(newPhone);}}>Cadastrar cliente com este telefone</button>}</div>}
        </div>
      )}
    </div>
  );
}
