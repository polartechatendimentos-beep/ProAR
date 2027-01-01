import {chatMessageStatus} from "@/lib/chatdesk-message-status";
import styles from "./channel-inbox-controls.module.css";
export function MessageDeliveryIndicator({status,delivery}:{status?:string;delivery?:string}){
 const view=chatMessageStatus(status,delivery);
 if(!view)return null;
 return <span className={styles.deliveryIndicator} data-message-delivery={view.tone} title={view.label} role="img" aria-label={view.label}>{view.icon}</span>;
}
