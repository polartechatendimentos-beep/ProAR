import {createHash} from "node:crypto";
import {normalizeWhatsAppPhone} from "./chatdesk-phone.ts";
export const marketingContactKey=(companyId:string,phone:string)=>createHash("sha256").update(JSON.stringify([companyId,normalizeWhatsAppPhone(phone)])).digest("hex");
