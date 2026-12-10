import { createHash } from "node:crypto";
import type { chatBudgetPreviews } from "./chatdesk-actions.ts";

export function budgetVersion(budget: ReturnType<typeof chatBudgetPreviews>[number]) {
  return createHash("sha256").update(JSON.stringify({ ...budget, orderIds: [] })).digest("hex");
}
