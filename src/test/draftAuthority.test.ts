import { describe, expect, it } from "vitest";
import { draftContentScore, preferAuthoritativeDraft } from "@/lib/draftAuthority";

describe("draftAuthority", () => {
  it("pontua conteúdo preenchido acima de vazio", () => {
    expect(draftContentScore({ setores: [] })).toBe(0);
    expect(draftContentScore({ setores: [{ id: "1", exames: [{ tipo: "Audiometria" }] }] })).toBeGreaterThan(0);
  });

  it("descarta fila vazia quando a UI já veio do PostgreSQL", () => {
    expect(
      preferAuthoritativeDraft(
        { setores: [{ id: "1", nome: "Manutenção" }] },
        { setores: [] },
      ),
    ).toBe("discard-pending");
  });

  it("usa a fila quando ela tem mais conteúdo que a UI", () => {
    expect(
      preferAuthoritativeDraft(
        { linhas: [] },
        { linhas: [{ id: "a", risco: "Ruído" }] },
      ),
    ).toBe("use-pending");
  });

  it("prefere a UI quando os conteúdos são equivalentes", () => {
    const snap = { responsavel: "Ana", step: 2 };
    expect(preferAuthoritativeDraft(snap, { ...snap })).toBe("prefer-ui");
  });
});
