"use client";
import { useEffect, useRef, useState } from "react";
import { audioDurationLabel } from "../../lib/chatdesk-audio-preview";

import { chatMediaSelectionIssue, chatMediaTypes, appendChatPhotos, maxChatPhotos as maxPhotos, isChatPhoto as isPhoto, mediaSizeLabel, mediaUploadLimit, reducedChatPhotoEntry, sendChatMediaInOrder, uploadChatMedia, type MediaUploadEntry } from "../../lib/chatdesk-media-upload";

const maxRecordingMs = 120_000;
const audioTypes = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];

export function MediaUpload({phone, companyId}: {phone: string; companyId: string}) {
  const [entries, setEntries] = useState<MediaUploadEntry[]>([]);
  const [acceptedFiles, setAcceptedFiles] = useState<{id:string; name:string}[]>([]);
  const [progress, setProgress] = useState<{ id: string; percent: number | null } | null>(null);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const file = entries.length === 1 ? entries[0].file : null;
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [micState, setMicState] = useState<"idle" | "starting" | "recording" | "stopping">("idle");
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [metadataDuration, setMetadataDuration] = useState<number | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stopRecording = useRef<(() => void) | null>(null);
  const busyRef = useRef(false);
  const alive = useRef(true);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      window.clearTimeout(timer.current);
      recorder.current?.stream.getTracks().forEach(track => track.stop());
    };
  }, []);

  useEffect(() => {
    setMetadataDuration(null);
    setPreviewUrl("");
    if (!file || (!file.type.startsWith("audio/") && file.type !== "application/pdf" && file.type !== "video/mp4") || !file.size || file.size > mediaUploadLimit) return;
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const urls = Object.fromEntries(entries.filter(entry => isPhoto(entry.file) && entry.file.size <= mediaUploadLimit)
      .map(entry => [entry.requestId, URL.createObjectURL(entry.file)]));
    setPhotoUrls(urls);
    return () => Object.values(urls).forEach(url => URL.revokeObjectURL(url));
  }, [entries]);

  function choose(files: File[], seconds: number | null = null) {
    if (!files.length) return;
    if (files.length > 1 && !files.every(isPhoto)) {
      setStatus("Selecione várias fotos JPG ou PNG, ou um único áudio, vídeo ou PDF.");
      return;
    }
    if (files.length > maxPhotos) {
      setStatus(`Selecione até ${maxPhotos} fotos por vez.`);
      return;
    }
    const issue = chatMediaSelectionIssue(files);
    if (issue) {
      setStatus(issue);
      return;
    }
    setAcceptedFiles([]);
    setElapsed(seconds);
    setMetadataDuration(null);
    setEntries(files.map(file => ({ file, requestId: crypto.randomUUID() })));
    setStatus("");
  }

  function move(index: number, offset: number) {
    setEntries(current => {
      const next = [...current];
      [next[index], next[index + offset]] = [next[index + offset], next[index]];
      return next;
    });
  }

  async function microphone() {
    if (recorder.current?.state === "recording") {
      setMicState("stopping");
      stopRecording.current?.();
      return;
    }
    if (micState !== "idle" || busy) return;
    setMicState("starting");
    let stream: MediaStream | undefined;
    try {
      const type = audioTypes.find(value => MediaRecorder.isTypeSupported(value));
      if (!type) throw new Error("Formato de gravação indisponível");
      stream = await navigator.mediaDevices.getUserMedia({audio: true});
      if (!alive.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const capture = new MediaRecorder(stream, {mimeType: type, audioBitsPerSecond: 64_000});
      recorder.current = capture;
      const chunks: Blob[] = [];
      const startedAt = performance.now();
      let stoppedAt: number | undefined;
      let failed = false;
      const stop = () => {
        if (capture.state !== "recording") return;
        stoppedAt = performance.now();
        capture.stop();
      };
      stopRecording.current = stop;
      capture.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      capture.onerror = () => {
        failed = true;
        if (alive.current) setStatus("A gravação falhou. Grave novamente ou selecione um áudio.");
      };
      capture.onstop = () => {
        window.clearTimeout(timer.current);
        capture.stream.getTracks().forEach(track => track.stop());
        recorder.current = null;
        if (!alive.current) return;
        if (!failed && chunks.length) {
          const mime = capture.mimeType.split(";")[0];
          const seconds = ((stoppedAt ?? performance.now()) - startedAt) / 1000;
          choose([new File(chunks, "audio." + mime.split("/")[1], {type: mime})], seconds);
        } else if (!failed) {
          setStatus("Nenhum áudio foi gravado.");
        }
        setMicState("idle");
      };
      capture.start();
      timer.current = window.setTimeout(stop, maxRecordingMs);
      setMicState("recording");
    } catch {
      stream?.getTracks().forEach(track => track.stop());
      recorder.current = null;
      if (alive.current) {
        setStatus("Microfone indisponível. Você pode selecionar um áudio.");
        setMicState("idle");
      }
    }
  }

  async function reduce(entry: MediaUploadEntry) {
    if (busyRef.current || locked) return;
    busyRef.current = true;
    setBusy(true);
    setStatus("Reduzindo a foto…");
    try {
      const reduced = await reducedChatPhotoEntry(entry);
      if (!alive.current) return;
      setEntries(current => current.map(item => item.requestId === entry.requestId ? reduced : item));
      setStatus("Foto reduzida. Confira a prévia antes de enviar.");
    } catch {
      if (alive.current) setStatus("Não foi possível reduzir a foto. Selecione uma versão menor.");
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  }

  const locked = busy || micState !== "idle";
  const invalid = entries.some(({ file }) => !file.size || file.size > mediaUploadLimit);

  async function send() {
    if (!entries.length || invalid || busyRef.current || locked) return;
    busyRef.current = true;
    setBusy(true);
    setStatus("");
    try {
      const result = await sendChatMediaInOrder(entries, entry => {
        setProgress({ id: entry.requestId, percent: null });
        return uploadChatMedia(entry, phone, companyId, percent => {
          if (alive.current) setProgress({ id: entry.requestId, percent });
        });
      }, entry => {
        if (alive.current) {
          setAcceptedFiles(current => [...current,{id:entry.requestId,name:entry.file.name}]);
          setEntries(current => current.filter(item => item.requestId !== entry.requestId));
        }
      }, () => alive.current);
      if (alive.current) {
        const confirmed = `${result.sent} de ${entries.length} com aceite do WhatsApp.`;
        setStatus(result.issue ? `${confirmed} ${result.fileName}: ${result.issue}` : confirmed);
      }
    } catch {
      if (alive.current) setStatus("Envio interrompido. Confira o histórico antes de continuar.");
    } finally {
      busyRef.current = false;
      if (alive.current) {
        setProgress(null);
        setBusy(false);
      }
    }
  }

  return <details>
    <summary>Fotos, vídeo, áudio ou PDF</summary>
    <label>{entries.length ? "Substituir arquivos selecionados" : "Selecionar arquivos"}
    <input aria-label={entries.length ? "Substituir a seleção de arquivos" : "Selecionar fotos, vídeo, áudio ou PDF de até 4 MB por arquivo"} disabled={locked} type="file" multiple
      accept={chatMediaTypes.join(",")}
      onChange={event => {
        choose(Array.from(event.currentTarget.files ?? []));
        event.currentTarget.value = "";
      }}/></label>
    <button type="button" disabled={busy || micState === "starting" || micState === "stopping"} onClick={() => void microphone()}>
      {micState === "recording" ? "Parar gravação" : micState === "starting" ? "Abrindo microfone…" : "Gravar áudio"}
    </button>
    {entries.length > 0 && entries.length < maxPhotos && entries.every(entry => isPhoto(entry.file)) && <label>
      Adicionar fotos ao lote
      <input type="file" multiple accept="image/jpeg,image/png" disabled={locked} onChange={event => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = "";
        if (!files.length) return;
        try {
          setEntries(appendChatPhotos(entries, files));
          setStatus("");
        } catch (error) {
          setStatus(error instanceof Error ? error.message : "Não foi possível adicionar as fotos.");
        }
      }}/>
    </label>}
    {acceptedFiles.length > 0 && <details>
      <summary>Arquivos aceitos pelo WhatsApp ({acceptedFiles.length})</summary>
      <ol>{acceptedFiles.map(item => <li key={item.id}>{item.name}</li>)}</ol>
    </details>}
    {entries.length > 0 && <ol aria-label="Ordem de envio dos arquivos">
      {entries.map(({ file: item, requestId, original }, index) => <li key={requestId}>
        {photoUrls[requestId] && <details><summary><img src={photoUrls[requestId]} alt="" width={56} height={56} style={{objectFit:"cover"}}/> Ampliar {item.name}</summary><img src={photoUrls[requestId]} alt={item.name} style={{maxWidth:"100%",maxHeight:"55vh",objectFit:"contain"}}/></details>}
        <span style={{ overflowWrap: "anywhere" }}>{item.name} · {mediaSizeLabel(item.size)}</span>
        {original && <div>
          <small>Original: {mediaSizeLabel(original.file.size)} · Reduzida: {mediaSizeLabel(item.size)}</small>
          <button type="button" disabled={locked} onClick={() => {
            setEntries(current => current.map(entry => entry.requestId === requestId ? original : entry));
            setStatus("Foto original restaurada. Confira o tamanho antes de enviar.");
          }}>Restaurar original</button>
        </div>}
        {!item.size && <small>Arquivo vazio.</small>}
        {item.size > mediaUploadLimit && <>
          <small> Acima de 4 MB. Selecione uma versão menor.</small>
          {isPhoto(item) && <button type="button" disabled={locked} onClick={() => void reduce({ file: item, requestId })}>Reduzir foto</button>}
        </>}
        {progress?.id === requestId && <div>
          <progress max={100} value={progress.percent ?? undefined} aria-label={`Carregando ${item.name}`}/>
          <span>{progress.percent === 100 ? " Aguardando o WhatsApp…" : progress.percent === null ? " Carregando…" : ` ${progress.percent}%`}</span>
        </div>}
        {entries.length > 1 && <>
          <button type="button" disabled={locked || index === 0} onClick={() => move(index, -1)} aria-label={`Subir ${item.name}`}>Subir</button>
          <button type="button" disabled={locked || index === entries.length - 1} onClick={() => move(index, 1)} aria-label={`Descer ${item.name}`}>Descer</button>
        </>}
        <button type="button" disabled={locked} onClick={() => {
          setEntries(current => current.filter(entry => entry.requestId !== requestId));
          setStatus("");
        }} aria-label={`Descartar ${item.name}`}>Descartar</button>
      </li>)}
    </ol>}
    {previewUrl && file?.type === "video/mp4" && <div>
      <video key={previewUrl} controls playsInline preload="metadata" src={previewUrl}
        aria-label="Conferir vídeo antes do envio" style={{ width: "100%", maxHeight: "45vh" }}
        onDurationChange={event => setMetadataDuration(event.currentTarget.duration)}
        onError={() => setStatus("Seu navegador não conseguiu reproduzir este vídeo. Confira o arquivo antes de enviar.")}/>
      {audioDurationLabel(metadataDuration, null) && <small>Duração do vídeo · {audioDurationLabel(metadataDuration, null)}</small>}
    </div>}
    {previewUrl && file?.type === "application/pdf" && <a href={previewUrl} target="_blank" rel="noopener noreferrer">Conferir PDF antes de enviar</a>}
    {previewUrl && file?.type.startsWith("audio/") && <div>
      <audio key={previewUrl} controls preload="metadata" src={previewUrl} aria-label="Ouvir áudio antes do envio"
        onDurationChange={event => setMetadataDuration(event.currentTarget.duration)}/>
      <small>{audioDurationLabel(metadataDuration, elapsed) ?? "Duração indisponível"}</small>
    </div>}
    <button type="button" disabled={!entries.length || invalid || locked} onClick={() => void send()}>
      {entries.length > 1 ? `Enviar ${entries.length} fotos` : "Enviar arquivo"}
    </button>
    <small>Até {maxPhotos} fotos JPG ou PNG, ou um áudio, vídeo ou PDF por vez. Limite de 4 MB por arquivo e 2 minutos por gravação.</small>
    <p role="status">{status}</p>
  </details>;
}
