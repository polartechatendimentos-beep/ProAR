"use client";

import { useMemo, useState } from "react";
import {updateCustomerAddress,type CustomerAddress} from "@/lib/customer-address";
import { CustomerHierarchyTree } from "./CustomerHierarchyTree";
import { isMunicipalCustomer } from "@/lib/customer-hierarchy";
import { useCustomerHierarchy } from "./CustomerHierarchyContext";
import { Building2, CheckCircle2, ChevronRight, Edit3, MapPin, Plus, Save, Search, Trash2, Wrench, X } from "lucide-react";

type RecordItem = Record<string, unknown>;
const addressFields=["address","street","addressNumber","neighborhood","complement","city","state","zipCode"] as const;
const addressFrom=(row:RecordItem):CustomerAddress=>Object.fromEntries(addressFields.map(k=>[k,String(row[k]||"")]));
type Props = {
  canEdit: boolean;
  customer: RecordItem & { id: string; name: string };
  structures: RecordItem[];
  serviceOrders: Array<RecordItem & { id: string; client: string; unit: string; service: string; tech: string; date: string; status: string }>;
  equipment: RecordItem[];
  roomQuery: string;
  setRoomQuery: (value: string) => void;
  onOpen: (name: string) => void;
  onUpdateStructure: (record: RecordItem) => void | boolean | Promise<boolean>;
  onDeleteStructure: (record: RecordItem) => void | boolean | Promise<boolean>;
};

const text = (item: RecordItem | undefined, ...keys: string[]) => {
  for (const key of keys) {
    const value = item?.[key];
    if (value !== undefined && value !== null && String(value).trim()) return String(value);
  }
  return "—";
};
const dateLabel = (raw: unknown) => {
  if (!raw) return "—";
  const date = new Date(String(raw));
  return Number.isNaN(date.getTime()) ? String(raw) : date.toLocaleDateString("pt-BR");
};

export function CustomerStructureLayout({ canEdit, customer, structures, serviceOrders, equipment, roomQuery, setRoomQuery, onOpen, onUpdateStructure, onDeleteStructure }: Props) {
  const hierarchyContext=useCustomerHierarchy();
  const [selectedId, setSelectedId] = useState(String(structures[0]?.id ?? ""));
  const [showInactive, setShowInactive] = useState(false);
  const [detailTab, setDetailTab] = useState("Ambiente");
  const [structureForm, setStructureForm] = useState<null | { id?: string; name: string; hierarchyLevel: string; parentId: string; responsible: string; phone: string; email: string; description: string } & CustomerAddress>(null);
  const publicCustomer=isMunicipalCustomer({id:customer.id,name:customer.name,organizationType:String(customer.organizationType || "")});
  const hierarchyParents: Record<string, string[]> = publicCustomer ? {
    Secretaria: [],
    Diretoria: [],
    Unidade: ["Secretaria"],
    Filial: [],
    Setor: ["Unidade","Filial"],
    Sala: ["Setor","Unidade"],
    Ambiente: ["Setor","Unidade"],
  } : {
    Secretaria: [],
    Diretoria: ["Secretaria"],
    Departamento: ["Secretaria", "Diretoria"],
    "Órgão": ["Secretaria", "Diretoria"],
    Unidade: ["Secretaria", "Diretoria", "Departamento", "Órgão"],
    Setor: ["Unidade"],
    Sala: ["Setor", "Unidade"],
    Ambiente: ["Setor", "Sala", "Unidade"],
  };
  const normalizeLevel = (item: RecordItem) => text(item, "hierarchyLevel", "category", "type");
  const canonicalPublicLevel=(item:RecordItem)=>{
    const level=normalizeLevel(item).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR");
    if(["secretaria","diretoria","departamento","orgao"].includes(level)) return "Secretaria";
    if(["unidade","filial"].includes(level)) return level==="filial"?"Filial":"Unidade";
    if(level==="setor") return "Setor";
    if(["sala","ambiente"].includes(level)) return "Sala";
    return normalizeLevel(item);
  };
  const allowedParents = (level: string) => {
    const levels = hierarchyParents[level] ?? [];
    return structures.filter(item => levels.some(parentLevel => (publicCustomer ? canonicalPublicLevel(item) : normalizeLevel(item)).toLocaleLowerCase("pt-BR") === parentLevel.toLocaleLowerCase("pt-BR")));
  };
  const openStructureForm = (level = "Secretaria", parentId = "") => canEdit && setStructureForm({ name: "", hierarchyLevel: level, parentId, responsible: "", phone: "", email: "", description: "", address:"" });
  const saveStructureForm = async () => {
    if (!canEdit || !structureForm?.name.trim()) return;
    const parent = structures.find(item => String(item.id) === structureForm.parentId);
    const parentOptions = allowedParents(structureForm.hierarchyLevel);
    const editingOriginal = structures.find(item=>String(item.id)===structureForm.id);
    const preservesHierarchy = editingOriginal && String(editingOriginal.parentId||editingOriginal.parentStructureId||"")===structureForm.parentId && normalizeLevel(editingOriginal)===structureForm.hierarchyLevel;
    if (structureForm.parentId && !parentOptions.some(item => String(item.id) === structureForm.parentId) && !preservesHierarchy) return;
    const original = structureForm.id ? structures.find(item=>String(item.id)===structureForm.id) : undefined;
    const saved = await onUpdateStructure({
      ...original,
      id: structureForm.id || `EST-${Date.now().toString().slice(-8)}`,
      name: structureForm.name.trim(),
      client: customer.name,
      customerId: customer.id,
      category: structureForm.hierarchyLevel,
      hierarchyLevel: structureForm.hierarchyLevel,
      parentId: structureForm.parentId || undefined,
      parentUnit: parent ? text(parent, "name", "unit") : undefined,
      responsible: structureForm.responsible.trim() || undefined,
      contact: structureForm.responsible.trim() || undefined,
      phone: structureForm.phone.trim() || undefined,
      email: structureForm.email.trim() || undefined,
      description: structureForm.description.trim() || undefined,
      ...Object.fromEntries(addressFields.map(key=>[key,structureForm[key]?.trim()||undefined])),
      status: original?.status || "Ativo",
      createdAt: original?.createdAt || new Date().toLocaleString("pt-BR"),
    });
    if (saved !== false) setStructureForm(null);
  };
  const selected = structures.find(item => String(item.id) === selectedId) ?? structures[0];
  const nodes = useMemo(() => {
    const parentOf = (item: RecordItem) => String(item.parentId ?? item.parentStructureId ?? "");
    const children = new Map<string, RecordItem[]>();
    structures.forEach(item => {
      const parent = parentOf(item);
      children.set(parent, [...(children.get(parent) ?? []), item]);
    });
    const result: Array<{ item: RecordItem; depth: number }> = [];
    const visit = (parent: string, depth: number) => {
      (children.get(parent) ?? []).forEach(item => {
        result.push({ item, depth });
        visit(String(item.id), depth + 1);
      });
    };
    visit("", 0);
    const used = new Set(result.map(node => String(node.item.id)));
    structures.filter(item => !used.has(String(item.id))).forEach(item => result.push({ item, depth: 0 }));
    return result;
  }, [structures]);
  const visibleNodes = nodes.filter(node => `${text(node.item, "name", "unit")} ${text(node.item, "category", "type")}`.toLowerCase().includes(roomQuery.toLowerCase()));
  const structureLevel = (item: RecordItem) => text(item, "hierarchyLevel", "category", "type").toLowerCase();
  const parentOf = (item: RecordItem) => String(item.parentId ?? item.parentStructureId ?? "");
  const topStructures = structures.filter(item => !parentOf(item) || /unidade|secretaria|diretoria|departamento|órgão|orgao|prédio|predio/.test(structureLevel(item)));
  const unitCandidates = (topStructures.length ? topStructures : structures).filter((item, index, list) => list.findIndex(candidate => String(candidate.id) === String(item.id)) === index);
  const selectedUnit = unitCandidates.find(item => String(item.id) === selectedId) ?? unitCandidates[0];
  const selectedUnitId = String(selectedUnit?.id ?? "");
  const descendantsOfSelected = structures.filter(item => {
    if (!selectedUnitId || String(item.id) === selectedUnitId) return false;
    let current = item;
    const seen = new Set<string>();
    while (parentOf(current) && !seen.has(String(current.id))) {
      if (parentOf(current) === selectedUnitId) return true;
      seen.add(String(current.id));
      const parent = structures.find(candidate => String(candidate.id) === parentOf(current));
      if (!parent) break;
      current = parent;
    }
    return false;
  });
  const visibleUnits = unitCandidates.filter(item => `${text(item, "name", "unit")} ${text(item, "category", "type")} ${text(item, "address", "street")}`.toLowerCase().includes(roomQuery.toLowerCase()));
  const selectedChildren = descendantsOfSelected.filter(item => /setor|sala|ambiente/.test(structureLevel(item)) || !structures.some(candidate => parentOf(candidate) === String(item.id)));
  const roomEquipment = selected ? equipment.filter(item => text(item, "room", "environment", "ambiente", "installationLocation") === text(selected, "name", "unit") || text(item, "unit", "equipmentUnit", "parentUnit") === text(selected, "name", "unit")) : [];
  const customerOrders = serviceOrders.filter(order => order.client === customer.name && (!selected || order.unit === text(selected, "name", "unit") || order.unit === text(selected, "unit", "parentUnit")));
  const openOrders = serviceOrders.filter(order => order.client === customer.name && /aberta|pendente|andamento/i.test(order.status));
  const environmentName = text(selected, "name", "unit");

  const formDialog = structureForm && <div className="modal-backdrop" role="presentation"><section className="modal-card" role="dialog" aria-modal="true" aria-label="Cadastro da estrutura do cliente"><header><div><span className="section-kicker">ESTRUTURA VINCULADA</span><h3>{structureForm.id ? "Editar local" : "Novo cadastro"} em {customer.name}</h3><p>O registro ficará subordinado ao cliente e poderá ser reutilizado em Orçamentos, OS, Equipamentos e PMOC.</p></div><button type="button" className="icon-btn" onClick={() => setStructureForm(null)} aria-label="Fechar"><X size={18}/></button></header><div className="profile-form-grid">
      <label>Tipo / nível<select value={structureForm.hierarchyLevel} onChange={event => setStructureForm(current => current ? {...current, hierarchyLevel:event.target.value, parentId:""} : current)}>{(publicCustomer ? [...new Set(["Diretoria","Unidade","Filial","Setor","Ambiente",...(structureForm.id ? [structureForm.hierarchyLevel] : [])])] : ["Secretaria","Diretoria","Departamento","Órgão","Unidade","Setor","Sala","Ambiente"]).map(level=><option key={level}>{level}</option>)}</select></label>
      <label>Nome<input autoFocus value={structureForm.name} onChange={event => setStructureForm(current => current ? {...current, name:event.target.value} : current)} placeholder="Ex.: Diretoria de Saúde"/></label>
      <label className="wide">Vinculado a<select value={structureForm.parentId} disabled={structureForm.hierarchyLevel==="Secretaria"} onChange={event => setStructureForm(current => current ? {...current, parentId:event.target.value} : current)}><option value="">{structureForm.hierarchyLevel === "Secretaria" ? "Prefeitura / cliente principal" : ["Diretoria","Unidade","Filial"].includes(structureForm.hierarchyLevel) ? "Matriz / Prefeitura" : "Selecione o nível superior"}</option>{allowedParents(structureForm.hierarchyLevel).map(item => <option key={String(item.id)} value={String(item.id)}>{`${publicCustomer ? canonicalPublicLevel(item) : normalizeLevel(item)} • ${text(item,"name","unit")}`}</option>)}</select>{publicCustomer&&["Setor","Sala","Ambiente"].includes(structureForm.hierarchyLevel)&&!allowedParents(structureForm.hierarchyLevel).length&&<small className="structure-parent-warning">{structureForm.hierarchyLevel==="Setor"?"Cadastre primeiro uma Unidade.":"Cadastre primeiro o Setor dentro de uma Unidade."}</small>}</label>
      <label>Responsável<input value={structureForm.responsible} onChange={event => setStructureForm(current => current ? {...current, responsible:event.target.value} : current)} placeholder="Nome do responsável"/></label>
      <label>Telefone<input value={structureForm.phone} onChange={event => setStructureForm(current => current ? {...current, phone:event.target.value} : current)} placeholder="(17) 0000-0000"/></label>
      <label className="wide">E-mail<input type="email" value={structureForm.email} onChange={event => setStructureForm(current => current ? {...current, email:event.target.value} : current)} placeholder="email@prefeitura.sp.gov.br"/></label>
      <details className="wide"><summary>Campos do endereço (opcional)</summary><div className="profile-form-grid">{([["street","Logradouro"],["addressNumber","Número"],["neighborhood","Bairro"],["complement","Complemento"],["city","Cidade"],["state","UF"],["zipCode","CEP"]] as const).map(([key,label])=><label key={key}>{label}<input maxLength={key==="state"?2:key==="zipCode"?9:150} value={structureForm[key]||""} onChange={event=>setStructureForm(current=>current?updateCustomerAddress(current,{[key]:key==="state"?event.target.value.toUpperCase():event.target.value}):current)}/></label>)}</div></details>
      <label className="wide">Endereço próprio do local<input value={structureForm.address||""} maxLength={500} onChange={event=>setStructureForm(current=>current?{...current,address:event.target.value}:current)} placeholder="Rua, número, bairro, cidade/UF e CEP"/><small>Usado nas novas OS deste local. Não altera o endereço da matriz.</small></label>
      <label className="wide">Observações<textarea value={structureForm.description} onChange={event => setStructureForm(current => current ? {...current, description:event.target.value} : current)} placeholder="Informações complementares do órgão, unidade, setor ou ambiente."/></label>
    </div><footer><button type="button" className="outline-btn" onClick={() => setStructureForm(null)}>Cancelar</button><button type="button" className="primary-btn" disabled={!canEdit || !structureForm.name.trim() || (publicCustomer && ["Setor","Sala","Ambiente"].includes(structureForm.hierarchyLevel) && !structureForm.parentId && !(structureForm.id && structures.some(item=>String(item.id)===structureForm.id && !item.parentId && !item.parentStructureId && normalizeLevel(item)===structureForm.hierarchyLevel)))} onClick={saveStructureForm}><Save size={14}/> Salvar vínculo</button></footer></section></div>;
  if (publicCustomer) {
    const active = structures.find(item=>String(item.id)===selectedId && (showInactive || !/inativ|cancelad/i.test(String(item.status||""))));
    const children = structures.filter(item=>(showInactive || !/inativ|cancelad/i.test(String(item.status||""))) && String(item.parentId || item.parentStructureId || "") === (active ? String(active.id) : ""));
    const kind = active ? canonicalPublicLevel(active) : "Matriz";
    const nextLevel = !active ? "Unidade" : ["Unidade","Filial"].includes(kind) ? "Setor" : ["Setor","Secretaria"].includes(kind) ? "Ambiente" : "";
    const edit = (item:RecordItem) => canEdit && setStructureForm({id:String(item.id),name:String(item.name||""),hierarchyLevel:String(item.hierarchyLevel||item.category||"Unidade"),parentId:String(item.parentId||item.parentStructureId||""),responsible:String(item.responsible||item.contact||""),phone:String(item.phone||""),email:String(item.email||""),description:String(item.description||""),...addressFrom(item)});
    return <div className="customer-structure-screen">
      <div className="customer-structure-title"><div><h3>Matriz → Filial/Unidade → Setor → Ambiente</h3><p>Expanda a Prefeitura e selecione o local para consultar ou gerenciar seus vínculos.</p></div></div>
      <label className="municipal-inactive-filter"><input type="checkbox" checked={showInactive} onChange={event=>setShowInactive(event.target.checked)}/> Mostrar locais inativos</label>
      <div className="municipal-tree-layout">
        <CustomerHierarchyTree customer={{id:customer.id,name:customer.name,organizationType:String(customer.organizationType||"")}} customers={hierarchyContext.customers.length?hierarchyContext.customers:undefined} records={structures} value={active?String(active.id):""} query={roomQuery} includeInactive={showInactive} onEdit={canEdit?id=>{const item=structures.find(row=>String(row.id)===id);if(item)edit(item);}:undefined} onSelect={selection=>setSelectedId(selection.structureId||"")} />
        <section className="municipal-tree-details"><header><div><h3>{active?String(active.name):customer.name}</h3><small>{active?String(active.hierarchyLevel||active.category):"Matriz · Prefeitura"}</small></div>{canEdit&&nextLevel&&<button type="button" className="primary-btn" onClick={()=>openStructureForm(nextLevel,active?String(active.id):"")}><Plus size={14}/> {nextLevel==="Unidade"?"Nova Unidade":nextLevel==="Setor"?"Novo Setor":"Novo Ambiente"}</button>}</header>
          <label className="structure-search"><Search size={15}/><input aria-label="Pesquisar estrutura da Prefeitura" placeholder="Pesquisar na árvore" value={roomQuery} onChange={event=>setRoomQuery(event.target.value)}/></label>
          {active&&<><p>{String(active.description||active.address||"Selecione um vínculo abaixo ou use as ações deste local.")}</p><div className="municipal-tree-actions">{canEdit&&<><button type="button" className="outline-btn" onClick={()=>edit(active)}><Edit3 size={14}/> Editar local</button><button type="button" className="outline-btn" onClick={()=>void onDeleteStructure(active)}><Trash2 size={14}/> Excluir / inativar</button></>}</div></>}
          <div className="municipal-tree-children">{children.map(item=><div className="municipal-tree-child" key={String(item.id)}><button type="button" onDoubleClick={()=>edit(item)} onClick={()=>setSelectedId(String(item.id))}><b>{String(item.name)}</b><small>{String(item.hierarchyLevel||item.category||"Estrutura")}</small></button>{canEdit&&<button type="button" className="icon-btn" aria-label={`Editar ${String(item.name)}`} onClick={()=>edit(item)}><Edit3 size={14}/></button>}</div>)}{!children.length&&<p>Nenhum vínculo abaixo deste local.</p>}</div>
        </section>
      </div>{formDialog}
    </div>;
  }
  return <div className="customer-structure-screen unified-master-detail">
    <div className="customer-structure-toolbar">
      <div className="customer-breadcrumb"><span>Cliente</span><ChevronRight size={13}/><strong>Unidades & Setores</strong></div>
      <div className="customer-structure-actions"><label className="structure-search"><Search size={15}/><input placeholder="Buscar unidade, setor ou ambiente..." value={roomQuery} onChange={event => setRoomQuery(event.target.value)} /></label><button className="primary-btn" onClick={() => openStructureForm("Secretaria")}><Plus size={14}/> {publicCustomer?"Nova Secretaria":"Nova Secretaria / Unidade"}</button></div>
    </div>
    <div className="customer-structure-title"><div><span className="section-kicker"><Building2 size={12}/> ESTRUTURA FÍSICA & PMOC</span><h3>{publicCustomer?"Prefeitura → Secretaria → Unidade → Sala":"Unidades / Secretarias e Setores / Salas"}</h3><p>{publicCustomer?"Cadastre primeiro a Secretaria, depois suas Unidades e, dentro de cada Unidade, as Salas/Ambientes.":"Selecione uma unidade à esquerda para visualizar e gerenciar seus setores e ambientes sem sair do cadastro."}</p></div></div>
    <div className="structure-master-detail">
      <aside className="structure-units-column">
        <header><div><b>UNIDADES CADASTRADAS</b><span>{unitCandidates.length} registro(s)</span></div><small>Clique para ver os setores</small></header>
        <div className="structure-unit-list">{visibleUnits.map(item => {
          const id=String(item.id); const active=id===selectedUnitId;
          const directCount=structures.filter(candidate => parentOf(candidate)===id).length;
          const machineCount=equipment.filter(eq => [text(eq,"unit","equipmentUnit","parentUnit"),text(eq,"secretary","area")].includes(text(item,"name","unit"))).length;
          return <button type="button" key={id} className={`structure-unit-card ${active?"active":""}`} onClick={() => setSelectedId(id)}><div className="unit-card-main"><span className="tree-node-icon"><Building2 size={16}/></span><div><b>{text(item,"name","unit")}</b><small>{text(item,"category","type","hierarchyLevel")}</small></div><ChevronRight size={15}/></div><div className="unit-card-facts"><span>{directCount} vínculo(s)</span><span>{machineCount} equipamento(s)</span><span className="unit-card-delete" role="button" tabIndex={0} title="Excluir / inativar" onClick={event=>{event.stopPropagation();if (canEdit) void onDeleteStructure(item);}} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();event.stopPropagation();if (canEdit) void onDeleteStructure(item);}}}><Trash2 size={13}/></span></div></button>;
        })}{!visibleUnits.length && <div className="empty-state compact"><Building2 size={20}/><b>Nenhuma unidade cadastrada</b><span>Cadastre a primeira unidade ou secretaria deste cliente.</span></div>}</div>
        <button className="structure-add-dashed" onClick={() => openStructureForm("Secretaria")}><Plus size={14}/> Adicionar estrutura</button>
      </aside>
      <main className="structure-sectors-column">
        <header className="selected-unit-head"><div><span className="section-kicker">UNIDADE SELECIONADA</span><h3>{selectedUnit ? text(selectedUnit,"name","unit") : "Selecione uma unidade"}</h3><p>{selectedUnit ? text(selectedUnit,"address","street","description") : "Os setores e ambientes aparecerão aqui."}</p></div><button className="primary-btn" disabled={!selectedUnit} onClick={() => openStructureForm("Setor", selectedUnitId)}><Plus size={14}/> Novo Setor nesta Unidade</button></header>
        <div className="structure-sector-list">{selectedChildren.map(item => {
          const itemEquipment=equipment.filter(eq => [text(eq,"room","environment","ambiente","installationLocation"),text(eq,"sector","setor")].includes(text(item,"name","unit")));
          return <article className="structure-sector-card" key={String(item.id)}><div className="sector-card-copy"><span className="tree-node-icon"><MapPin size={15}/></span><div><div className="sector-card-title"><b>{text(item,"name","unit")}</b><em>{text(item,"category","type","hierarchyLevel")}</em></div><p>{text(item,"description","observation","observations")}</p><small>{itemEquipment.length} equipamento(s) vinculado(s)</small></div></div><div className="sector-card-actions"><button className="icon-btn" onClick={() => {setSelectedId(String(item.id)); setDetailTab("Equipamentos");}} title="Ver equipamentos"><Wrench size={14}/></button><button className="icon-btn" onClick={() => { setStructureForm({ id:String(item.id), name:text(item,"name","unit"), hierarchyLevel:text(item,"hierarchyLevel","category","type"), parentId:String(item.parentId??""), responsible:text(item,"responsible","contact")==="—"?"":text(item,"responsible","contact"), phone:text(item,"phone")==="—"?"":text(item,"phone"), email:text(item,"email")==="—"?"":text(item,"email"), description:text(item,"description")==="—"?"":text(item,"description"),...addressFrom(item) }); }} title="Editar"><Edit3 size={14}/></button><button className="icon-btn icon-danger" onClick={() => canEdit && void onDeleteStructure(item)} title="Excluir / inativar"><Trash2 size={14}/></button></div></article>;
        })}{selectedUnit && !selectedChildren.length && <div className="empty-state compact"><MapPin size={20}/><b>Nenhum setor ou ambiente nesta unidade</b><span>Use “Novo Setor nesta Unidade” para criar o primeiro vínculo.</span></div>}{!selectedUnit && <div className="empty-state compact"><Building2 size={20}/><b>Nenhuma unidade selecionada</b><span>Cadastre ou selecione uma unidade.</span></div>}</div>
        <footer className="structure-live-summary"><span><CheckCircle2 size={14}/> Estrutura vinculada ao cadastro real do cliente</span><b>{selectedChildren.length} ambiente(s) • {equipment.filter(eq => selectedChildren.some(child => [text(eq,"room","environment","ambiente","installationLocation"),text(eq,"sector","setor")].includes(text(child,"name","unit")))).length} equipamento(s)</b></footer>
      </main>
    </div>
    <div className="structure-global-summary"><span><b>Resumo da Estrutura</b></span><span>1 Cliente</span><span>{unitCandidates.length} Unidades / Secretarias</span><span>{structures.filter(item => /setor|sala|ambiente/.test(structureLevel(item))).length} Setores / Salas</span><span>{equipment.length} Equipamentos</span></div>
    {formDialog}

  </div>;
}
