import { appUrlFromEnv } from "@triply/config/app-url";
import { requireHttpsOutsideLocalhost } from "@triply/config/env";
import { describe, expect, it } from "vitest";
import { sessionCookieOptions } from "../src/lib/session-cookies";

describe("endereço do app", () => {
  const vercel = {
    NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: "triply-abc.vercel.app",
    NEXT_PUBLIC_VERCEL_BRANCH_URL: "triply-git-teste-abc.vercel.app",
  };

  it("NEXT_PUBLIC_APP_URL manda, também na Vercel", () => {
    expect(appUrlFromEnv({ NEXT_PUBLIC_APP_URL: " https://triply.example ", NEXT_PUBLIC_VERCEL_ENV: "production", ...vercel })).toBe("https://triply.example");
  });

  it("sem ela, na Vercel: produção usa o endereço do projeto; prévia, o da branch", () => {
    expect(appUrlFromEnv({ NEXT_PUBLIC_APP_URL: "", NEXT_PUBLIC_VERCEL_ENV: "production", ...vercel })).toBe("https://triply-abc.vercel.app");
    expect(appUrlFromEnv({ NEXT_PUBLIC_VERCEL_ENV: "preview", ...vercel })).toBe("https://triply-git-teste-abc.vercel.app");
    expect(appUrlFromEnv({ NEXT_PUBLIC_VERCEL_ENV: "production", NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: "https://triply-abc.vercel.app" })).toBe("https://triply-abc.vercel.app");
  });

  it("fora da Vercel, ou sem o endereço dela, fica sem endereço (o app usa localhost)", () => {
    expect(appUrlFromEnv({})).toBeUndefined();
    expect(appUrlFromEnv({ NEXT_PUBLIC_VERCEL_ENV: "development", ...vercel })).toBeUndefined();
    expect(appUrlFromEnv({ NEXT_PUBLIC_VERCEL_ENV: "production", NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: "  " })).toBeUndefined();
    expect(appUrlFromEnv({ NEXT_PUBLIC_VERCEL_ENV: "preview", NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: "triply-abc.vercel.app" })).toBeUndefined();
  });
});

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
