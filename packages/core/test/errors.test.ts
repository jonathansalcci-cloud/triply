import { describe, expect, it } from "vitest";
import { isLimitError, isUuid, LimitError } from "../src";

describe("isUuid", () => {
  it("aceita UUID e recusa o resto", () => {
    expect(isUuid("00000000-0000-4000-8000-00000000000a")).toBe(true);
    expect(isUuid("6F9619FF-8B86-D011-B42D-00C04FC964FF")).toBe(true);
    for (const value of ["", "t1", "../admin", "00000000-0000-4000-8000-00000000000a ", "00000000000040008000000000000000", null, 42]) {
      expect(isUuid(value)).toBe(false);
    }
  });
});

describe("LimitError", () => {
  it("é reconhecido pelo tipo, mesmo vindo de outro pacote", () => {
    expect(isLimitError(new LimitError("rate_limited"))).toBe(true);
    const copy = Object.assign(new Error("limit_reached"), { name: "LimitError", kind: "limit_reached" });
    expect(isLimitError(copy)).toBe(true);
    expect(isLimitError(Object.assign(new Error("x"), { name: "LimitError", kind: "outro" }))).toBe(false);
    expect(isLimitError(new Error("rate_limited"))).toBe(false);
    expect(isLimitError("rate_limited")).toBe(false);
  });
});
