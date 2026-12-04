"use client";

import { useState } from "react";
import { catalogReferencePhoto, isCatalogPhoto } from "@/lib/catalog-photos";
import type { ProductImageDetails } from "@/lib/product-illustrations";

export function ProductCatalogImage({ record, preview = false }: { record: ProductImageDetails; preview?: boolean }) {
  const [failed, setFailed] = useState<string[]>([]);
  const original = record.catalogImage?.trim() || "";
  const reference = catalogReferencePhoto(record);
  const own = isCatalogPhoto(original) && !failed.includes(original);
  const url = own ? original : reference && !failed.includes(reference.url) ? reference.url : "";
  const label = own ? "Foto do cadastro" : url && reference ? "Foto de referência • " + reference.label : "Sem foto";
  return <span className={`product-catalog-media ${preview ? "product-catalog-preview" : ""}`} data-photo={url ? (own ? "own" : "reference") : "none"} title={label}>
    {url ? <img src={url} alt={preview ? label : ""} loading={preview ? "eager" : "lazy"}
      onError={() => setFailed(current => [...current, url])}/> : <span className="product-catalog-empty">Sem foto</span>}
    {preview && url && !own && <a className="product-catalog-photo-credit" href="/catalog-photos/creditos.txt" target="_blank" rel="noopener noreferrer">Foto de referência · Créditos</a>}
  </span>;
}
