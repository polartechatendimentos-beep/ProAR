import type { ProductImageDetails } from "./product-illustrations";

const photoDirectory = "/catalog-photos/";
const photos = {
  split: "Ar-condicionado split",
  condensadora: "Unidade externa de ar-condicionado",
  instalacao: "Tubulação frigorígena instalada em um split",
  higienizacao: "Limpeza de filtro de climatização",
  manutencao: "Manutenção de climatização",
  cobre: "Tubo de cobre",
  capacitor: "Capacitor de partida",
} as const;

type PhotoKey = keyof typeof photos;

function normalize(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[-–_]/g, " ");
}

export function isCatalogPhoto(value: string) {
  return Boolean(value) && !/^data:image\/(?!jpeg[;,]|png[;,]|webp[;,]|gif[;,]|avif[;,])/i.test(value)
    && !/\.svg(?:[?#]|$)|\/api\/catalog-default-image(?:[?#]|$)/i.test(value);
}

export function catalogReferencePhoto(record: ProductImageDetails) {
  const name = normalize(record.name || record.description || "");
  const category = normalize(record.category || "");
  let key: PhotoKey | undefined;

  if (normalize(record.kind || "") === "servico") {
    const service = name || category;
    if (/\b(higieniz\w*|limpeza|lavagem)\b/.test(service)) key = "higienizacao";
    else if (/\b(infraestrutura|instalacao)\b/.test(service) &&
      /\b(split|hi wall|ar condicionado)\b/.test(service) &&
      !/\b(cassete|piso teto|janela|multi\w*|vrf|vrv|chiller|remocao)\b/.test(service)) key = "instalacao";
    else if (/\b(pmoc|preventiva|manutencao|diagnostic\w*|estanqueidade|fluido|visita tecnica)\b/.test(service)) key = "manutencao";
  } else {
    if (/^(tubo|tubulacao|cano|bobina)\b.*\bcobre\b/.test(name) &&
      !/\b(isolante|isolamento|kit|revestido)\b/.test(name)) key = "cobre";
    else if (/^(rede frigorigena|tubulacao frigorigena|tubo blindado|tubo blind)\b/.test(name)) key = "instalacao";
    else if (/\bcapacitor\b.*\bpartida\b/.test(name)) key = "capacitor";
    else if (/^condensadora\b/.test(name)) key = "condensadora";
    else if (/^(ar condicionado|aparelho|split|evaporadora)\b/.test(name) &&
      /\b(split|hi wall)\b/.test(name) &&
      !/\b(cassete|piso teto|multi|vrf|vrv|peca|suporte|kit)\b/.test(name)) key = "split";
  }
  return key ? { url: photoDirectory + key + ".webp", label: photos[key] } : null;
}
