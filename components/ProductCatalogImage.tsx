"use client";

import { useState } from "react";
import { isCatalogPhoto } from "@/lib/catalog-photos";
import type { ProductImageDetails } from "@/lib/product-illustrations";

export function ProductCatalogImage({ record, preview = false }: { record: ProductImageDetails; preview?: boolean }) {
  const [failed, setFailed] = useState<string[]>([]);
  const original = record.catalogImage?.trim() || "";
  const url = isCatalogPhoto(original) && !failed.includes(original) ? original : "";
  const label = url ? "Foto do cadastro" : "Sem foto";
  return <span className={`product-catalog-media ${preview ? "product-catalog-preview" : ""}`} data-photo={url ? "own" : "none"} title={label}>
    {url ? <img src={url} alt={preview ? label : ""} loading={preview ? "eager" : "lazy"}
      onError={() => setFailed(current => [...current, url])}/> : <span className="product-catalog-empty">Sem foto</span>}
  </span>;
}
