"use client";

import { useState } from "react";
import { catalogGeneratedPhoto, isCatalogPhoto } from "@/lib/catalog-photos";
import type { ProductImageDetails } from "@/lib/product-illustrations";

export function ProductCatalogImage({ record, preview = false }: { record: ProductImageDetails; preview?: boolean }) {
  const [failed, setFailed] = useState<string[]>([]);
  const original = record.catalogImage?.trim() || "";
  const own = isCatalogPhoto(original) && !failed.includes(original);
  const generated = own ? null : catalogGeneratedPhoto(record);
  const photoUrl = own ? original : generated?.url || "";
  const label = own ? "Foto do cadastro" : generated?.label || "Sem foto";
  const photoStyle = generated ? {
    backgroundImage: `url("${generated.url}")`,
    backgroundSize: generated.column === undefined ? "cover" : "300% 400%",
    backgroundPosition: generated.column === undefined
      ? "center"
      : `${generated.column * 50}% ${generated.row === undefined ? 0 : generated.row * 100 / 3}%`,
  } : undefined;
  return <span className={`product-catalog-media ${preview ? "product-catalog-preview" : ""}`}
    data-photo={own ? "own" : generated ? "generated" : "none"} title={label}>
    {own ? <img src={photoUrl} alt={preview ? label : ""} loading={preview ? "eager" : "lazy"}
      onError={() => setFailed(current => [...current, photoUrl])}/>
      : generated ? <span className="product-catalog-generated-image" style={photoStyle} role={preview ? "img" : undefined}
        aria-label={preview ? label : undefined}/>
        : <span className="product-catalog-empty">Sem foto</span>}
  </span>;
}
