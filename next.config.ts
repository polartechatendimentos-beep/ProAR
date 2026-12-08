import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(self), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Content-Security-Policy", value: "default-src 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'; form-action 'self'; img-src 'self' data: blob: https:; font-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://sdk.mercadopago.com; connect-src 'self' https://blob.vercel-storage.com https://*.private.blob.vercel-storage.com https://*.supabase.co https://brasilapi.com.br https://*.gov.br https://*.mercadopago.com https://*.mercadolibre.com https://*.mlstatic.com; worker-src 'self' blob:; frame-src 'self' https://*.mercadopago.com https://*.mercadolibre.com; upgrade-insecure-requests" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/atendimento", headers: securityHeaders
        .filter(header => ["Content-Security-Policy", "Permissions-Policy"].includes(header.key))
        .map(header => ({
          ...header,
          value: header.value.replace("frame-src 'self' https:", "frame-src 'self' blob: https:")
            .replace("microphone=()", "microphone=(self)"),
        })) },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }] },
    ];
  },
};
export default nextConfig;
