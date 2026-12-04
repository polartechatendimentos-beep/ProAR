import type { ProductImageDetails } from "./product-illustrations";

export function isCatalogPhoto(value: string) {
  return Boolean(value) && !/^data:image\/(?!jpeg[;,]|png[;,]|webp[;,]|gif[;,]|avif[;,])/i.test(value)
    && !/\.svg(?:[?#]|$)|\/api\/catalog-default-image(?:[?#]|$)/i.test(value);
}

export type CatalogGeneratedPhoto = {
  url: string;
  label: string;
  column?: number;
  row?: number;
};

const toolSheet = "/catalog-products/catalog-tools-sheet.webp";
const image = (url: string, label: string): CatalogGeneratedPhoto => ({ url, label });
const toolCell = (column: number, row: number, label: string): CatalogGeneratedPhoto =>
  ({ url: toolSheet, label, column, row });

const normalize = (value: string) => value.normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, " ")
  .trim();

export function catalogGeneratedPhoto(record: ProductImageDetails): CatalogGeneratedPhoto | null {
  const category = normalize(record.category || "");
  const text = normalize([record.name, record.description, record.category].filter(Boolean).join(" "));
  const kind = normalize(record.kind || "");
  const service = kind === "servico" || kind === "servicos"
    || /\b(servico|servicos)\b/.test(category);

  if (service) {
    if (/higieniz|limpeza/.test(text)) {
      return image("/catalog-products/service-cleaning.webp", "Higienização de ar-condicionado");
    }
    if (/brasag|brazag|solda|macarico/.test(text)) {
      return toolCell(2, 2, "Ferramentas de brasagem");
    }
    if (/\b(carga|recarga|completar|repor)\b/.test(text)
      && /\b(fluido|gas|refrigerante)\b/.test(text)) {
      return image("/catalog-products/service-refrigerant-charge.webp", "Carga de fluido refrigerante");
    }
    if (/dreno|drenagem|condensado/.test(text)) {
      return image("/catalog-products/service-drainage.webp", "Instalação e manutenção de drenagem");
    }
    if (/eletric|cabo pp|disjuntor|rede eletrica/.test(text)) {
      return image("/catalog-products/service-electrical.webp", "Serviço elétrico de climatização");
    }
    if (/remoc|desinstal|retirada|remanejamento|remanejo/.test(text)) {
      return image("/catalog-products/service-removal.webp", "Remoção de ar-condicionado");
    }
    if (/preventiva|preventivo|pmoc/.test(text)) {
      return image("/catalog-products/service-preventive-maintenance.webp", "Manutenção preventiva");
    }
    if (/corretiva|corretivo|troca de|substitu|reparo|conserto|comando eletrico|placa eletronica/.test(text)) {
      return image("/catalog-products/service-corrective-repair.webp", "Manutenção corretiva");
    }
    if (/visita tecnica|diagnostico|estanqueidade|teste de/.test(text)) {
      return image("/catalog-products/service-diagnostics.webp", "Diagnóstico técnico");
    }
    if (/rede frigorigen|tubulacao|tubo|cano|cobre/.test(text)) {
      return image("/catalog-products/copper-tubing.webp", "Rede frigorígena de cobre");
    }
    if (/infraestrutura|instal/.test(text)) {
      return image("/catalog-products/service-installation.webp", "Instalação de ar-condicionado");
    }
    if (/manutenc/.test(text)) {
      return image("/catalog-products/service-preventive-maintenance.webp", "Manutenção de ar-condicionado");
    }
  }

  if (/tubo blind/.test(text) || (/isolad|isolamento/.test(text) && /tubo|linha|cobre/.test(text))) {
    return image("/catalog-products/product-insulated-copper-line.webp", "Tubulação de cobre com isolamento");
  }
  if (/\b(tubo|tubulacao|cano|bobina|linha|rede)\b/.test(text) && /\b(cobre|frigorigena)\b/.test(text)) {
    return image("/catalog-products/copper-tubing.webp", "Tubulação frigorígena de cobre");
  }
  if (/\b(bomba)\b/.test(text) && /\b(vacuo)\b/.test(text)) {
    return toolCell(1, 0, "Bomba de vácuo");
  }
  if (/\b(cilindro|botija|tanque)\b/.test(text) && /\b(gas|fluido|refrigerante)\b/.test(text)) {
    return toolCell(2, 0, "Cilindro de fluido refrigerante");
  }
  if (/\b(manifold|manometro|manometros)\b/.test(text)) {
    return toolCell(0, 0, "Manifold com manômetros");
  }
  if (/amperimetro/.test(text)) {
    return toolCell(0, 1, "Alicate amperímetro");
  }
  if (/cortador.*tubo|corta.*tubo/.test(text)) {
    return toolCell(1, 1, "Cortador de tubo");
  }
  if (/flangeador|flangeamento|ferramenta.*flange|flange.*tubo/.test(text)) {
    return toolCell(2, 1, "Ferramenta de flangeamento");
  }
  if (/curvador|dobrador.*tubo|curvar.*tubo/.test(text)) {
    return toolCell(0, 2, "Curvador de tubo");
  }
  if (/detector/.test(text) && /vazamento|fuga/.test(text)) {
    return toolCell(1, 2, "Detector de vazamento");
  }
  if (/brasagem|macarico|conjunto.*solda|solda.*refriger/.test(text)) {
    return toolCell(2, 2, "Conjunto de brasagem");
  }
  if (/chave.*ajustavel|chave inglesa/.test(text)) {
    return toolCell(0, 3, "Chave ajustável");
  }
  if (/chave.*allen|chave.*hexagonal|jogo.*hexagonal/.test(text)) {
    return toolCell(1, 3, "Jogo de chaves hexagonais");
  }
  if (/chave.*fenda|chave.*phillips|chave.*philips|jogo.*chaves.*fenda/.test(text)) {
    return toolCell(2, 3, "Jogo de chaves de fenda");
  }
  if (/gas refrigerante|fluido refrigerante|refrigerante r ?(22|32|134a|410a|407c)/.test(text)) {
    return toolCell(2, 0, "Cilindro de fluido refrigerante");
  }

  return null;
}
