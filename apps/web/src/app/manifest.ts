import type { MetadataRoute } from "next";

/** PWA instalável (Fase 1). O modo offline do dia chega na Fase 3c. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Triply",
    short_name: "Triply",
    description: "Planeje, organize e acompanhe suas viagens.",
    lang: "pt-BR",
    start_url: "/",
    display: "standalone",
    background_color: "#08152E",
    theme_color: "#08152E",
    icons: [
      { src: "/icons/pwa-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/pwa-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
