"use client";
import {useRef,useState} from "react";
import {GripVertical,MessageSquare} from "lucide-react";
import {canReadChat,chatQueuePriority,chatStages,type ChatActor,type ChatConversation,type ChatStage} from "../../lib/chatdesk-local";
import styles from "./ChatCrmConversationStages.module.css";

type Move={phone:string;revision:number;stage:ChatStage};
type Props={
 items:ChatConversation[];
 actor:ChatActor;
 now:number;
 hasMore?:boolean;
 onLoadMore?:()=>void;
 onOpen:(phone:string)=>void;
 onMove:(phone:string,stage:ChatStage)=>Promise<void>;
};
const dragType="application/x-proar-crm";
function canMove(actor:ChatActor,chat:ChatConversation) {
 return canReadChat(actor,chat)&&(actor.admin||actor.writeSectors.includes(chat.sector));
}
export function ChatCrmConversationStages({items,actor,now,hasMore,onLoadMore,onOpen,onMove}:Props) {
 const dragging=useRef<Move|null>(null), moving=useRef(false);
 const [target,setTarget]=useState<ChatStage|null>(null);
 const [pending,setPending]=useState("");
 const [boardView,setBoardView]=useState<"auto"|"lista"|"quadro">("auto");
 const [draft,setDraft]=useState<(Move&{to:ChatStage})|null>(null);
 function clearDrag(){dragging.current=null;setTarget(null);}
 function findMove(move:Move,to:ChatStage){
  const current=items.find(chat=>chat.phone===move.phone);
  return current&&current.revision===move.revision&&current.stage===move.stage&&to!==current.stage&&chatStages.includes(to)&&canMove(actor,current)?current:null;
 }
 async function submit(move:Move,to:ChatStage){
  if(moving.current||!findMove(move,to))return;
  moving.current=true;setPending(move.phone);setDraft(null);
  try{await onMove(move.phone,to);}finally{moving.current=false;setPending("");}
 }
 return <section className={styles.board} aria-label="Kanban da conversa">
  <div className={styles.intro}>
   <h3>Triagem comercial</h3>
   <p>Arraste um cartão ou escolha “Mover para”. Isso não altera orçamento nem ordem de serviço.</p>
  </div>
  <nav className={styles.viewSwitch} aria-label="Visualização da triagem">{([["auto","Automático"],["lista","Lista"],["quadro","Quadro"]] as const).map(([key,label])=><button key={key} type="button" aria-pressed={boardView===key} onClick={()=>setBoardView(key)}>{label}</button>)}</nav>
  <div className={styles.columns} data-board-view={boardView} tabIndex={0} aria-label="Colunas da triagem comercial">
   {chatStages.map(stage=>{
    const cards=items.filter(item=>item.stage===stage);
    return <section key={stage} className={styles.column} aria-label={stage} data-status-tone={stage==="Concluído"?"success":stage==="Orçamento"||stage==="Aguardando cliente"?"warning":stage==="Em atendimento"?"info":"neutral"} data-target={target===stage||undefined}
     onDragOver={event=>{const move=dragging.current;if(!move||moving.current||!event.dataTransfer.types.includes(dragType)||!findMove(move,stage))return;event.preventDefault();event.dataTransfer.dropEffect="move";setTarget(stage);}}
     onDragLeave={event=>{if(!(event.relatedTarget instanceof Node&&event.currentTarget.contains(event.relatedTarget)))setTarget(previous=>previous===stage?null:previous);}}
     onDrop={event=>{const move=dragging.current;if(!move||!event.dataTransfer.types.includes(dragType))return;event.preventDefault();clearDrag();void submit(move,stage);}}>
     <h4>{stage} <small>{cards.length}</small></h4>
     {!cards.length&&<p className={styles.empty}>Sem cartões nesta etapa.</p>}
     {cards.map(item=>{
      const move={phone:item.phone,revision:item.revision,stage:item.stage};
      const movable=canMove(actor,item);
      // This board uses the WhatsApp conversation store. A note/event or a contact alone does not confirm that a message was exchanged.
      const latest=item.messages.findLast(message=>message.direction==="in"||message.direction==="out");
      const whatsapp=Boolean(item.queueActivity?.incoming?.direction==="in"||item.messages.some(message=>message.direction==="in"||(message.direction==="out"&&message.providerMessageId)));
      const priority=chatQueuePriority(item,now);
      const activeDraft=draft?.phone===item.phone&&draft.revision===item.revision&&draft.stage===item.stage?draft:null;
      return <article key={item.phone} className={styles.card} aria-busy={pending===item.phone}>
       <button type="button" className={styles.openCard} draggable={movable&&!pending} aria-label={"Abrir conversa de "+(item.name||"contato sem nome")}
        onDragStart={event=>{if(!movable||moving.current){event.preventDefault();return;}dragging.current=move;event.dataTransfer.setData(dragType,"move");event.dataTransfer.effectAllowed="move";}}
        onDragEnd={clearDrag} onClick={()=>onOpen(item.phone)}>
        <span className={styles.cardTitle}><span className={styles.avatar} aria-hidden="true">{(item.name||"Contato").trim().split(/\s+/).slice(0,2).map(word=>word[0]).join("").toUpperCase()}</span><strong>{item.name||"Contato sem nome"}</strong>{movable&&<GripVertical size={15} aria-hidden="true"/>}</span>
        <span className={styles.channel} data-confirmed={whatsapp}><MessageSquare size={12} aria-hidden="true"/>{whatsapp?"WhatsApp":"Canal não identificado"}</span>
        {latest?.text&&<span className={styles.preview}>{latest.text}</span>}
        <small>{item.sector}{priority.waiting?" · Aguardando resposta":""}</small>
       </button>
       {movable&&<details className={styles.moveDetails}><summary> Mover para…</summary><div className={styles.moveControl}>
        <select aria-label={"Mover para · "+(item.name||"Contato sem nome")} value={activeDraft?.to??""} disabled={Boolean(pending)}
         onChange={event=>{const to=event.target.value as ChatStage;if(chatStages.includes(to)&&to!==stage)setDraft({...move,to});else setDraft(null);}}>
         <option value="">Mover para…</option>{chatStages.filter(step=>step!==stage).map(step=><option key={step}>{step}</option>)}
        </select>
        <button type="button" disabled={Boolean(pending)||!activeDraft} aria-label={"Confirmar etapa de "+(item.name||"contato sem nome")} onClick={()=>{if(activeDraft)void submit(activeDraft,activeDraft.to);}}>{pending===item.phone?"Movendo…":"Mover"}</button>
       </div></details>}
      </article>;
     })}
    </section>;
   })}
  </div>
  {hasMore&&onLoadMore&&<button type="button" disabled={Boolean(pending)} onClick={onLoadMore}>Carregar mais cartões</button>}
 </section>;
}
