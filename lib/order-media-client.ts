// Navegador: converte o link /api/os-media/... em data URL para quem precisa da imagem embutida (PDF).
const MEDIA = /^\/api\/os-media\/[a-f0-9]{64}\.(jpg|png|webp)$/;

export async function inlineOrderMedia(src: string): Promise<string> {
  if (!MEDIA.test(src)) return src;
  const response = await fetch(src, { credentials: "same-origin" });
  if (!response.ok) throw new Error("Foto indisponível.");
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });
}
