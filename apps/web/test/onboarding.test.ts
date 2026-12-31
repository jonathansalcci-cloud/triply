import { describe, expect, it } from "vitest";
import { profileFormValues, readProfileForm } from "../src/lib/profile-input";
import { afterLoginPath } from "../src/lib/redirect";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

const valid = { displayName: "Ana Souza", homeCurrency: "BRL", timezone: "America/Sao_Paulo" };

describe("afterLoginPath", () => {
  it("primeiro acesso passa pelas boas-vindas e depois segue ao destino", () => {
    expect(afterLoginPath("/convite/AbCdEfGhIjKlMnOpQrSt", true)).toBe("/comecar?next=%2Fconvite%2FAbCdEfGhIjKlMnOpQrSt");
    expect(afterLoginPath("/", true)).toBe("/comecar?next=%2F");
  });

  it("quem já passou vai direto; destino inválido vira o início", () => {
    expect(afterLoginPath("/viagens/nova", false)).toBe("/viagens/nova");
    expect(afterLoginPath("//mal.com", false)).toBe("/");
    expect(afterLoginPath("//mal.com", true)).toBe("/comecar?next=%2F");
  });

  it("não aninha as boas-vindas nelas mesmas", () => {
    expect(afterLoginPath("/comecar", true)).toBe("/comecar");
    expect(afterLoginPath("/comecar?next=%2Fviagens", true)).toBe("/comecar?next=%2Fviagens");
  });
});

describe("readProfileForm", () => {
  it("aceita o perfil e limpa espaços", () => {
    expect(readProfileForm(form({ ...valid, displayName: "  Ana \t\n Souza  " }))).toEqual(valid);
  });

  it("nome vazio vira null", () => {
    expect(readProfileForm(form({ ...valid, displayName: "   " }))).toEqual({ ...valid, displayName: null });
  });

  it("tira caracteres invisíveis que disfarçam nomes", () => {
    expect(readProfileForm(form({ ...valid, displayName: "Ana‮odnum\u0000" }))?.displayName).toBe("Anaodnum");
  });

  it("corrige a grafia do fuso", () => {
    expect(readProfileForm(form({ ...valid, timezone: "america/sao_paulo" }))?.timezone).toBe("America/Sao_Paulo");
  });

  it("recusa dado inválido", () => {
    expect(readProfileForm(form({ ...valid, displayName: "a".repeat(81) }))).toBeNull();
    expect(readProfileForm(form({ ...valid, homeCurrency: "XXX" }))).toBeNull();
    expect(readProfileForm(form({ ...valid, timezone: "Lua/Base_Alfa" }))).toBeNull();
    expect(readProfileForm(new FormData())).toBeNull();
  });

  it("devolve o que foi digitado, com teto de tamanho", () => {
    expect(profileFormValues(form({ ...valid, displayName: "x".repeat(500) })).displayName).toHaveLength(200);
  });
});
