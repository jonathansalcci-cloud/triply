import type { MetadataRoute } from "next";
import { isProductionDeploy } from "@/lib/deploy";

// Lido a cada pedido: o mesmo build pode servir o site de teste e a produção.
export const dynamic = "force-dynamic";

/** Fora da produção, nada é indexado (docs/06, item 6). Em produção, só as páginas públicas. */
export default function robots(): MetadataRoute.Robots {
  if (!isProductionDeploy()) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: ["/boas-vindas", "/entrar", "/privacidade"], disallow: "/" } };
}
