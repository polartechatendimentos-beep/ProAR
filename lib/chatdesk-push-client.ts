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
