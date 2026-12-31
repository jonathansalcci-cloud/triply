/*
 * Registro de eventos de segurança (docs/06, item 20: alerta de algo estranho).
 * - Toda ocorrência vira uma linha JSON no log do servidor (Vercel, Docker).
 * - As graves também vão para um webhook (Slack ou Discord), só com o tipo do evento, no máximo
 *   uma por tipo a cada 10 minutos em cada servidor, para um ataque não virar enxurrada de alertas.
 * Nunca registra e-mail, token, IP ou conteúdo de formulário. Quem fez o quê fica
 * na trilha de auditoria do banco (private.audit_log).
 */

export type SecurityEventName =
  | "cross_site_blocked"
  | "staging_auth_failed"
  | "staging_auth_misconfigured"
  | "invite_failed"
  | "limit_reached"
  | "rate_limited"
  | "auth_rate_limited"
  | "auth_callback_failed"
  | "account_delete_failed";

type Detail = string | number | boolean | null;

const ALERT_ON: ReadonlySet<SecurityEventName> = new Set([
  "cross_site_blocked",
  "staging_auth_misconfigured",
  "rate_limited",
  "auth_rate_limited",
  // Pedido de exclusão que não terminou: a equipe conclui pelo painel, dentro do prazo da LGPD.
  "account_delete_failed",
]);

const ALERT_EVERY_MS = 10 * 60_000;
const ALERT_TIMEOUT_MS = 2_500;
const lastAlert = new Map<SecurityEventName, number>();

/** Caminho sem segredo: o token do convite vira um marcador. */
export function safePath(pathname: string): string {
  return pathname.replace(/^\/convite\/[^/]+/, "/convite/[token]").slice(0, 200);
}

function alertUrl(): string | null {
  const raw = process.env.SECURITY_ALERT_WEBHOOK_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Nunca lança erro: falha no alerta não pode derrubar o pedido. */
export async function securityEvent(event: SecurityEventName, details: Record<string, Detail> = {}): Promise<void> {
  console.warn(JSON.stringify({ ...details, type: "security", event, at: new Date().toISOString() }));

  if (!ALERT_ON.has(event)) return;
  const url = alertUrl();
  if (url === null) return;
  const now = Date.now();
  const last = lastAlert.get(event);
  if (last !== undefined && now - last < ALERT_EVERY_MS) return;
  lastAlert.set(event, now);

  // O webhook é de outra empresa: leva só o tipo do evento. Os detalhes ficam no log do servidor.
  const text = `Triply: alerta de segurança "${event}". Detalhes no log do servidor.`;
  try {
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      // Slack lê "text"; Discord lê "content".
      body: JSON.stringify({ text, content: text }),
      signal: AbortSignal.timeout(ALERT_TIMEOUT_MS),
    });
  } catch {
    // Melhor esforço: a linha no log já ficou.
  }
}
