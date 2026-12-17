"use client";
import { useEffect, useState } from "react";
import type { ChatConversation } from "@/lib/chatdesk-local";
import { countWaitingChats, otherWhatsAppChannels } from "@/lib/whatsapp-other-waiting";

/** Total aguardando nos números 2, 3 e 4, consultado a cada minuto enquanto a aba está visível. */
export function useOtherWhatsAppWaiting(companyId: string, enabled: boolean) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled || !companyId) return;
    const controller = new AbortController();
    const update = async () => {
      if (document.visibilityState !== "visible") return;
      const totals = await Promise.all(otherWhatsAppChannels.map(async channel => {
        try {
          const response = await fetch(`/api/whatsapp/channels/${channel}?offset=0`, { cache: "no-store", signal: controller.signal, headers: { "X-Proar-Company-ID": companyId } });
          if (!response.ok) return 0;
          const data = await response.json() as { items?: ChatConversation[] };
          return Array.isArray(data.items) ? countWaitingChats(data.items, companyId, Date.now()) : 0;
        } catch { return 0; }
      }));
      if (!controller.signal.aborted) setCount(totals.reduce((sum, value) => sum + value, 0));
    };
    void update();
    const timer = window.setInterval(() => void update(), 60_000);
    document.addEventListener("visibilitychange", update);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange", update); };
  }, [companyId, enabled]);
  return enabled ? count : 0;
}
