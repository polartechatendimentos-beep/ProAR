export type MediaUploadEntry = { file: File; requestId: string; original?: { file: File; requestId: string } };

export const chatMediaTypes = ["image/jpeg","image/png","audio/mpeg","audio/ogg","audio/webm","audio/mp4","video/mp4","application/pdf"] as const;
export const mediaUploadLimit = 4_000_000;

export function chatMediaSelectionIssue(files: readonly File[]): string {
  for (const file of files) {
    if (!chatMediaTypes.some(type => type === file.type)) return `${file.name}: formato incompatível. Escolha JPG, PNG, MP3, OGG, WebM de áudio, M4A, MP4 de vídeo ou PDF.`;
    if (!file.size) return `${file.name}: o arquivo está vazio.`;
    if (file.size > mediaUploadLimit && !isChatPhoto(file)) return `${file.name}: acima de 4 MB. Selecione uma versão menor.`;
  }
  return "";
}

export const maxChatPhotos = 10;
export const isChatPhoto = (file: File) => file.type === "image/jpeg" || file.type === "image/png";

export function appendChatPhotos(current: MediaUploadEntry[], files: File[]): MediaUploadEntry[] {
  if (![...current.map(entry => entry.file), ...files].every(isChatPhoto))
    throw new Error("Escolha apenas fotos JPG ou PNG para adicionar ao lote.");
  const issue = chatMediaSelectionIssue(files);
  if (issue) throw new Error(issue);
  if (current.length + files.length > maxChatPhotos)
    throw new Error(`O lote comporta até ${maxChatPhotos} fotos. Retire uma foto ou selecione menos arquivos.`);
  return [...current, ...files.map(file => ({file, requestId: crypto.randomUUID()}))];
}

export function mediaSizeLabel(bytes: number) {
  if (bytes < 1000) return `${bytes} B`;
  const [value, unit] = bytes < 1_000_000 ? [bytes / 1000, "KB"] : [bytes / 1_000_000, "MB"];
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(value)} ${unit}`;
}

export async function reduceChatPhoto(file: File) {
  const photo = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / Math.max(photo.width, photo.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(photo.width * scale));
    canvas.height = Math.max(1, Math.round(photo.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error();
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(photo, 0, 0, canvas.width, canvas.height);
    const result = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.8));
    if (!result?.size || result.size > mediaUploadLimit) throw new Error();
    return new File([result], file.name.replace(/\.[^.]+$/, "") + "-reduzida.jpg", { type: result.type });
  } finally {
    photo.close();
  }
}

export async function reducedChatPhotoEntry(entry: MediaUploadEntry): Promise<MediaUploadEntry> {
  const file = await reduceChatPhoto(entry.file);
  return {file, requestId: crypto.randomUUID(), original: entry.original ?? {file:entry.file, requestId:entry.requestId}};
}

export function uploadChatMedia(
  entry: MediaUploadEntry,
  phone: string,
  companyId: string,
  onProgress: (progress: number) => void,
): Promise<{ accepted: boolean; message: string }> {
  return new Promise(resolve => {
    const data = new FormData();
    data.set("file", entry.file);
    data.set("phone", phone);
    data.set("requestId", entry.requestId);
    const request = new XMLHttpRequest();
    const unconfirmed = () => resolve({ accepted: false, message: "Sem confirmação. Confira o histórico." });
    request.open("POST", "/api/atendimento/midia");
    request.setRequestHeader("X-Proar-Company-ID", companyId);
    request.responseType = "json";
    request.timeout = 60_000;
    request.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100));
    };
    request.upload.onload = () => onProgress(100);
    request.onload = () => resolve({
      accepted: request.status === 200 && request.response?.accepted === true,
      message: request.response?.message || "Confira o histórico do envio.",
    });
    request.onerror = unconfirmed;
    request.onabort = unconfirmed;
    request.ontimeout = unconfirmed;
    request.send(data);
  });
}

export async function sendChatMediaInOrder(
  entries: MediaUploadEntry[],
  send: (entry: MediaUploadEntry) => Promise<{ accepted: boolean; message: string }>,
  onAccepted: (entry: MediaUploadEntry) => void,
  shouldContinue: () => boolean,
) {
  let sent = 0;
  for (const entry of entries) {
    if (!shouldContinue()) return { sent };
    let result;
    try {
      result = await send(entry);
    } catch {
      return {sent, issue:"Sem confirmação. Confira o histórico antes de continuar.", fileName:entry.file.name};
    }
    if (!result.accepted) return { sent, issue: result.message, fileName: entry.file.name };
    sent++;
    onAccepted(entry);
  }
  return { sent };
}
