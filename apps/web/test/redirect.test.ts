import { describe, expect, it } from "vitest";
import { safeNext } from "../src/lib/redirect";

describe("safeNext (item 13: sem redirecionar à toa)", () => {
  it("mantém caminhos do próprio app", () => {
    expect(safeNext("/")).toBe("/");
    expect(safeNext("/viagens/nova")).toBe("/viagens/nova");
    expect(safeNext("/convite/abc_DEF-123?x=1#topo")).toBe("/convite/abc_DEF-123?x=1#topo");
    expect(safeNext("/busca?q=//nao-e-link")).toBe("/busca?q=//nao-e-link");
    expect(safeNext("/a/../viagens")).toBe("/viagens");
  });

  it("recusa saídas para outros sites", () => {
    const attacks = [
      "https://mal.com",
      "//mal.com",
      "///mal.com",
      "/\\mal.com",
      "\\/mal.com",
      "/\t/mal.com",
      "/\n/mal.com",
      "/\r/mal.com",
      " /mal.com",
      "/ /mal.com",
      "/ /mal.com",
      "/　/mal.com",
      "/\u0000/mal.com",
      "/\u0085/mal.com",
      "/.//mal.com",
      "/a/..//mal.com",
      "/%2e//mal.com",
      "/%2e%2e//mal.com",
      "/viagens/../..//mal.com",
      "javascript:alert(1)",
      "mal.com",
      "",
    ];
    for (const value of attacks) expect(safeNext(value), JSON.stringify(value)).toBe("/");
  });

  it("recusa o que não é texto ou é longo demais", () => {
    expect(safeNext(null)).toBe("/");
    expect(safeNext(undefined)).toBe("/");
    expect(safeNext(["/viagens"])).toBe("/");
    expect(safeNext(`/${"a".repeat(2048)}`)).toBe("/");
    expect(safeNext("//mal.com", "/boas-vindas")).toBe("/boas-vindas");
  });

  it("resultado continua no app mesmo somado à URL base", () => {
    const base = "https://app.triply.example";
    for (const value of ["/x", "/.//mal.com", "/%2e%2e//mal.com", "/\t/mal.com"]) {
      expect(new URL(safeNext(value), base).origin).toBe(base);
    }
  });
});
