import type { NextConfig } from "next";

/** Cabeçalhos fixos (docs/06). A CSP com nonce é montada por requisição em src/proxy.ts. */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), payment=(), geolocation=(self)" },
  // Outra aba aberta pelo app não controla esta janela; outros sites não embutem nossos arquivos.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",
  transpilePackages: ["@triply/core", "@triply/ui", "@triply/db", "@triply/config"],
  // A página /privacidade lê este arquivo no servidor: ele precisa ir junto no deploy.
  outputFileTracingIncludes: { "/privacidade": ["./content/privacidade.md"] },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default config;
