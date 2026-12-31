import { requireHttpsOutsideLocalhost } from "@triply/config/env";
import { describe, expect, it } from "vitest";
import { sessionCookieOptions } from "../src/lib/session-cookies";

describe("HTTPS em tudo (item 5)", () => {
  it("produção só sobe com https, exceto no computador local", () => {
    for (const url of ["https://app.triply.example", "http://localhost:3000", "http://127.0.0.1:3000", "http://[::1]:3000"]) {
      expect(() => requireHttpsOutsideLocalhost(url), url).not.toThrow();
    }
    for (const url of ["http://app.triply.example", "http://192.168.0.10:3000", "http://localhost.mal.com", "ftp://localhost"]) {
      expect(() => requireHttpsOutsideLocalhost(url), url).toThrow(/https/);
    }
  });

  it("cookie de sessão: invisível ao JavaScript e Secure em https", () => {
    expect(sessionCookieOptions("https://app.triply.example")).toEqual({ path: "/", sameSite: "lax", httpOnly: true, secure: true });
    expect(sessionCookieOptions("http://localhost:3000")).toMatchObject({ httpOnly: true, secure: false });
    expect(sessionCookieOptions(undefined)).toMatchObject({ httpOnly: true, secure: false });
  });
});
