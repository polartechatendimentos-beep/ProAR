/** Bounds the entire request, including reading the response body. No automatic retry. */
export async function readPushResponse(url: string, init: RequestInit, timeoutMs: number) {
 const controller = new AbortController();
 const parent = init.signal;
 const cancel = () => controller.abort(parent?.reason);
 if (parent?.aborted) cancel();
 else parent?.addEventListener("abort", cancel, {once:true});
 const timer = setTimeout(() => controller.abort(new DOMException("Tempo esgotado", "TimeoutError")), timeoutMs);
 try {
  const response = await fetch(url, {...init, signal:controller.signal});
  const data = await response.json();
  return {response, data};
 } finally {
  clearTimeout(timer);
  parent?.removeEventListener("abort", cancel);
 }
}

export type PushDeviceObservation = {
 permission: NotificationPermission | "unsupported";
 subscription: "none" | "unverified" | "found";
 key?: string;
};
export type PushServerObservation = {active?: boolean; until?: number | null; deviceKey?: string | null};
export type PushReadiness = "unsupported" | "permission_denied" | "permission_pending" | "unverified" | "not_registered" | "expired" | "subscription_missing" | "other_device" | "ready";

/** Only the matching, unexpired server lease and local subscription can enable a test. */
export function pushReadiness(server: PushServerObservation, device: PushDeviceObservation, now: number): PushReadiness {
 if(device.permission==="unsupported")return "unsupported";
 if(device.permission==="denied")return "permission_denied";
 if(device.permission==="default")return "permission_pending";
 if(device.subscription==="unverified")return "unverified";
 if(typeof server.until==="number"&&Number.isFinite(server.until)&&server.until<=now)return "expired";
 if(!server.active)return "not_registered";
 if(typeof server.until!=="number"||!Number.isFinite(server.until)||!server.deviceKey)return "unverified";
 if(device.subscription==="none")return "subscription_missing";
 if(!device.key)return "unverified";
 return server.deviceKey===device.key?"ready":"other_device";
}

export function pushRevokeConfirmed(response: Response, data: unknown): boolean {
 return response.ok && !!data && typeof data==="object" && "active" in data && data.active===false;
}
