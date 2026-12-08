"use client";
import { useEffect, useRef, useState } from "react";
import { audioDurationLabel } from "../../lib/chatdesk-audio-preview";

const maxSize = 4_000_000;
const maxRecordingMs = 120_000;
const audioTypes = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];

export function MediaUpload({phone, companyId}: {phone: string; companyId: string}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [micState, setMicState] = useState<"idle" | "starting" | "recording" | "stopping">("idle");
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [audioUrl, setAudioUrl] = useState("");
  const [metadataDuration, setMetadataDuration] = useState<number | null>(null);
  const requestId = useRef("");
  const recorder = useRef<MediaRecorder | null>(null);
  const stopRecording = useRef<(() => void) | null>(null);
  const busyRef = useRef(false);
  const alive = useRef(true);
  const timer = useRef<number | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);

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
    setAudioUrl("");
    if (!file?.type.startsWith("audio/") || file.size > maxSize) return;
    const url = URL.createObjectURL(file);
    setAudioUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function choose(next: File | null, seconds: number | null = null) {
    requestId.current = next ? crypto.randomUUID() : "";
    setElapsed(seconds);
    setMetadataDuration(null);
    setFile(next);
    setStatus(next && next.size > maxSize ? "Arquivo maior que 4 MB." : "");
    if (!next && fileInput.current) fileInput.current.value = "";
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
          choose(new File(chunks, "audio." + mime.split("/")[1], {type: mime}), seconds);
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

  async function send() {
    if (!file || file.size > maxSize || busyRef.current || micState !== "idle") return;
    busyRef.current = true;
    setBusy(true);
    try {
      const data = new FormData();
      data.set("file", file);
      data.set("phone", phone);
      data.set("requestId", requestId.current);
      const response = await fetch("/api/atendimento/midia", {
        method: "POST", headers: {"X-Proar-Company-ID": companyId}, body: data,
      });
      const result = await response.json();
      if (response.ok) choose(null);
      setStatus(result.message || "Confira o histórico do envio.");
    } catch {
      setStatus("Sem confirmação. Confira o histórico.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return <details>
    <summary>Foto, vídeo ou áudio</summary>
    <input ref={fileInput} aria-label="Selecionar arquivo de até 4 MB" disabled={busy || micState !== "idle"} type="file"
      accept="image/jpeg,image/png,audio/mpeg,audio/ogg,audio/webm,audio/mp4,video/mp4"
      onChange={event => { if (event.target.files?.[0]) choose(event.target.files[0]); }}/>
    <button type="button" disabled={busy || micState === "starting" || micState === "stopping"} onClick={() => void microphone()}>
      {micState === "recording" ? "Parar gravação" : micState === "starting" ? "Abrindo microfone…" : "Gravar áudio"}
    </button>
    {file && <span>{file.name}</span>}
    {audioUrl && <div>
      <audio key={audioUrl} controls preload="metadata" src={audioUrl} aria-label="Ouvir áudio antes do envio"
        onDurationChange={event => setMetadataDuration(event.currentTarget.duration)}/>
      <small>{audioDurationLabel(metadataDuration, elapsed) ?? "Duração indisponível"}</small>
    </div>}
    {file && <button type="button" disabled={busy || micState !== "idle"} onClick={() => choose(null)}>Descartar arquivo</button>}
    <button type="button" disabled={!file || file.size > maxSize || busy || micState !== "idle"} onClick={() => void send()}>Enviar arquivo</button>
    <small>Até 4 MB. Gravações de até 2 minutos.</small>
    <p role="status">{status}</p>
  </details>;
}
