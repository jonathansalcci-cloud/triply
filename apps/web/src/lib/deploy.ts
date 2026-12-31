/**
 * Produção de verdade só quando o ambiente diz: APP_ENV, ou VERCEL_ENV na Vercel.
 * Na dúvida vale como teste, e o site pede para não ser indexado (docs/06, item 6).
 */
export function isProductionDeploy(): boolean {
  return (process.env.APP_ENV ?? process.env.VERCEL_ENV) === "production";
}
