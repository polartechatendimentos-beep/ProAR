import {ArrowDownLeft,ArrowUpRight,Bot,CalendarClock,ClipboardList,Flag,History,Mail,Radar,ShieldCheck,StickyNote,UserRound,CheckCheck,type LucideIcon} from "lucide-react";
import {operations,type OperationVisual} from "./operation-visual";
import styles from "./operation.module.css";
const icons:Record<OperationVisual,LucideIcon>={received:ArrowDownLeft,outgoing:ArrowUpRight,outreach:Flag,assistant:Bot,followup:CalendarClock,note:StickyNote,mail:Mail,prospect:Radar,assignment:UserRound,stage:ArrowUpRight,order:ClipboardList,permission:ShieldCheck,dismissed:CheckCheck,event:History};
export function OperationBadge({kind}:{kind:OperationVisual|null}){
 if(!kind)return null;
 const Icon=icons[kind];
 return <span className={styles.badge} data-operation={kind}><Icon size={13} aria-hidden="true"/>{operations[kind]}</span>;
}
