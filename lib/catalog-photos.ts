export function isCatalogPhoto(value: string) {
  return Boolean(value) && !/^data:image\/(?!jpeg[;,]|png[;,]|webp[;,]|gif[;,]|avif[;,])/i.test(value)
    && !/\.svg(?:[?#]|$)|\/api\/catalog-default-image(?:[?#]|$)/i.test(value);
}
