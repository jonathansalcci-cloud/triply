import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Módulo novo a cada teste: o controle de "um alerta a cada 10 minutos" começa zerado. */
const load = async () => {
  vi.resetModules();
  return import("../src/server/security-log");
};

describe("securityEvent (item 20: alerta de algo estranho)", () => {
  let warn: ReturnType<typeof vi.spyOn>;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchMock = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
    warn.mockRestore();
  });

  it("grava uma linha JSON e não deixa sobrescrever o tipo do evento", async () => {
    const { securityEvent } = await load();
    await securityEvent("invite_failed", { action: "invite.accept", event: "outro" });
    const line = JSON.parse(String(warn.mock.calls[0]?.[0]));
    expect(line).toMatchObject({ type: "security", event: "invite_failed", action: "invite.accept" });
    expect(typeof line.at).toBe("string");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("esconde o token do convite no caminho", async () => {
    const { safePath } = await load();
    expect(safePath("/convite/SEGREDO_abc-123")).toBe("/convite/[token]");
    expect(safePath("/convite/SEGREDO/extra")).toBe("/convite/[token]/extra");
    expect(safePath("/viagens/nova")).toBe("/viagens/nova");
  });

  it("alerta grave vai ao webhook, no máximo um por tipo a cada 10 minutos", async () => {
    vi.stubEnv("SECURITY_ALERT_WEBHOOK_URL", "https://hooks.example.com/abc");
    vi.useFakeTimers({ toFake: ["Date"] });
    const { securityEvent } = await load();

    await securityEvent("rate_limited", { action: "invite.accept" });
    await securityEvent("rate_limited", { action: "invite.accept" });
    await securityEvent("cross_site_blocked", { path: "/" });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://hooks.example.com/abc");
    expect(JSON.parse(String(init.body)).text).toContain("rate_limited");
    // O webhook é de outra empresa: os detalhes ficam só no log do servidor.
    expect(String(init.body)).not.toContain("invite.accept");

    vi.advanceTimersByTime(10 * 60_000 + 1);
    await securityEvent("rate_limited", { action: "invite.accept" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("evento comum não alerta; webhook sem https é ignorado", async () => {
    vi.stubEnv("SECURITY_ALERT_WEBHOOK_URL", "http://hooks.example.com/abc");
    const { securityEvent } = await load();
    await securityEvent("cross_site_blocked", {});
    await securityEvent("limit_reached", {});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("exclusão de conta que falhou avisa a equipe", async () => {
    vi.stubEnv("SECURITY_ALERT_WEBHOOK_URL", "https://hooks.example.com/abc");
    const { securityEvent } = await load();
    await securityEvent("account_delete_failed", { step: "auth", status: 500 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body)).text).toContain("account_delete_failed");
  });

  it("falha no webhook não derruba o pedido", async () => {
    vi.stubEnv("SECURITY_ALERT_WEBHOOK_URL", "https://hooks.example.com/abc");
    fetchMock.mockRejectedValueOnce(new Error("rede caiu"));
    const { securityEvent } = await load();
    await expect(securityEvent("auth_rate_limited", {})).resolves.toBeUndefined();
  });
});
