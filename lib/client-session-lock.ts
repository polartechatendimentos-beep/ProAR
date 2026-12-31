// All sessions use the server's authenticated logout. A visual overlay alone
// cannot protect a shared workstation.
export const SESSION_LOCK_EVENT = "proar-session-lock-v1";
const SESSION_KEYS = ["proar-offline-session", "proar-mobile-offline-lease-v1"];
let locking: Promise<void> | undefined;
export function lockProarSession(): Promise<void> {
  if (locking) return locking;
  locking = (async () => {
    const response = await fetch("/api/auth", {method:"DELETE", credentials:"same-origin", cache:"no-store"});
    if (!response.ok) throw new Error("Falha ao bloquear.");
    const status = await response.json();
    if (status.authenticated !== false) throw new Error("Bloqueio não confirmado.");
    try {
      for (const key of SESSION_KEYS) localStorage.removeItem(key);
      localStorage.setItem(SESSION_LOCK_EVENT, crypto.randomUUID());
    } finally {
      // Drop in-memory account data and browser history of this view even if
      // the browser denied access to local storage.
      window.location.replace("/");
    }
  })().finally(() => { locking = undefined; });
  return locking;
}
