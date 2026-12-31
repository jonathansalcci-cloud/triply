import { describe, expect, it } from "vitest";
import { checkStagingAuth, isCrossSiteWrite, STAGING_MIN_PASSWORD } from "../src/server/request-guard";

const headers = (values: Record<string, string>) => new Headers(values);
const basic = (credentials: string) => `Basic ${Buffer.from(credentials, "utf8").toString("base64")}`;

describe("isCrossSiteWrite (item 12: barre pedidos forjados)", () => {
  it("leitura nunca é bloqueada", () => {
    expect(isCrossSiteWrite("GET", headers({ "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(isCrossSiteWrite("HEAD", headers({ origin: "https://mal.com", host: "app.triply.example" }))).toBe(false);
  });

  it("confia no Sec-Fetch-Site do navegador", () => {
    expect(isCrossSiteWrite("POST", headers({ "sec-fetch-site": "same-origin" }))).toBe(false);
    expect(isCrossSiteWrite("POST", headers({ "sec-fetch-site": "none" }))).toBe(false);
    expect(isCrossSiteWrite("POST", headers({ "sec-fetch-site": "cross-site" }))).toBe(true);
    // Subdomínio do mesmo domínio também é outro site para quem muda dados.
    expect(isCrossSiteWrite("POST", headers({ "sec-fetch-site": "same-site" }))).toBe(true);
    expect(isCrossSiteWrite("delete", headers({ "sec-fetch-site": "cross-site" }))).toBe(true);
  });

  it("sem Sec-Fetch-Site, Origin precisa bater com o Host", () => {
    const host = "app.triply.example";
    expect(isCrossSiteWrite("POST", headers({ origin: `https://${host}`, host }))).toBe(false);
    expect(isCrossSiteWrite("POST", headers({ origin: "https://APP.triply.example", host }))).toBe(false);
    expect(isCrossSiteWrite("POST", headers({ origin: "https://mal.com", host }))).toBe(true);
    expect(isCrossSiteWrite("POST", headers({ origin: "null", host }))).toBe(true);
    expect(isCrossSiteWrite("POST", headers({ origin: "https://mal.com" }))).toBe(true);
    // Atrás de proxy reverso vale o host encaminhado, como nas Server Actions do Next.
    expect(isCrossSiteWrite("POST", headers({ origin: `https://${host}`, host: "interno:3000", "x-forwarded-host": host }))).toBe(false);
    expect(isCrossSiteWrite("POST", headers({ origin: "https://mal.com", host, "x-forwarded-host": host }))).toBe(true);
  });

  it("sem Origin nem Sec-Fetch-Site não é navegador: segue", () => {
    expect(isCrossSiteWrite("POST", headers({ host: "app.triply.example" }))).toBe(false);
  });
});

describe("checkStagingAuth (itens 1 e 6: senha no site de teste, sem senha fraca)", () => {
  const strong = `equipe:${"s".repeat(STAGING_MIN_PASSWORD)}`;

  it("sem variável, o site fica aberto", () => {
    expect(checkStagingAuth(undefined, null)).toBe("open");
    expect(checkStagingAuth("  ", null)).toBe("open");
  });

  it("variável fraca ou malformada fecha o site", () => {
    expect(checkStagingAuth("admin:admin", basic("admin:admin"))).toBe("misconfigured");
    expect(checkStagingAuth(`equipe:${"s".repeat(STAGING_MIN_PASSWORD - 1)}`, null)).toBe("misconfigured");
    expect(checkStagingAuth("semdoispontos-mas-bem-comprida", null)).toBe("misconfigured");
    expect(checkStagingAuth(`:${"s".repeat(30)}`, null)).toBe("misconfigured");
  });

  it("libera só a senha certa", () => {
    expect(checkStagingAuth(strong, basic(strong))).toBe("allowed");
    expect(checkStagingAuth(`${strong}\n`, basic(strong))).toBe("allowed");
    expect(checkStagingAuth(strong, `basic ${Buffer.from(strong).toString("base64")}`)).toBe("allowed");
    expect(checkStagingAuth(strong, null)).toBe("denied");
    expect(checkStagingAuth(strong, basic(`${strong}x`))).toBe("denied");
    expect(checkStagingAuth(strong, basic("equipe:errada"))).toBe("denied");
    expect(checkStagingAuth(strong, "Bearer abc")).toBe("denied");
    expect(checkStagingAuth(strong, "Basic !!!")).toBe("denied");
  });

  it("senha com dois-pontos funciona", () => {
    const setting = `equipe:${"a:b".repeat(8)}`;
    expect(checkStagingAuth(setting, basic(setting))).toBe("allowed");
  });
});
