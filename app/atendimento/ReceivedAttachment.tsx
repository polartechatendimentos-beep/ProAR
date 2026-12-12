"use client";
import { useEffect, useRef, useState } from "react";

import { attachmentDownloadName } from "../../lib/chatdesk-attachment-name";

export function ReceivedAttachment({companyId, phone, group, id, kind}: {companyId: string; phone?: string; group?:string; id: string; kind: string}) {
  const audio = useRef<HTMLAudioElement>(null);
  const request = useRef<AbortController | null>(null);
  const [preview, setPreview] = useState<{url: string; filename: string} | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  async function open() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams(group ? {group,id} : {phone:phone || "",id});
      const response = await fetch("/api/atendimento/anexo?" + query, {
        headers: {"X-Proar-Company-ID": companyId}, cache: "no-store", signal: controller.signal,
      });
      if (!response.ok) throw new Error((await response.json()).error);
      const filename = attachmentDownloadName(response.headers.get("Content-Disposition"));
      const file = await response.blob();
      if (!controller.signal.aborted) setPreview({url: URL.createObjectURL(file), filename});
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error && cause.message ? cause.message : "Anexo indisponível.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return <div>
    {!preview && <button type="button" disabled={busy} onClick={() => void open()}>{busy ? "Carregando anexo…" : "Abrir " + kind}</button>}
    {error && <p role="status">{error}</p>}
    {preview && <>
      {kind === "áudio" && <><audio ref={audio} controls src={preview.url} aria-label="Áudio da conversa" onError={() => setError("Este navegador não conseguiu reproduzir o áudio.")}/><label>Velocidade <select defaultValue="1" onChange={event => {if (audio.current) audio.current.playbackRate = Number(event.currentTarget.value);}}><option value="1">1×</option><option value="1.5">1,5×</option><option value="2">2×</option></select></label></>}
      {kind === "vídeo" && <video controls src={preview.url} style={{maxWidth:"100%"}} aria-label="Vídeo da conversa" onError={() => setError("Este navegador não conseguiu reproduzir o vídeo.")}/>}
      {kind === "foto" && <img src={preview.url} alt="Foto da conversa no WhatsApp" style={{maxWidth:"100%"}}/>}
      <a href={preview.url} download={preview.filename}>Baixar arquivo</a>
      <button type="button" onClick={() => {setPreview(null);setError("");}}>Fechar anexo</button>
    </>}
  </div>;
}
