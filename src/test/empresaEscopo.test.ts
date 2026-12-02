import { describe, expect, it } from "vitest";
import {
  CONTRATO_INDEPENDENTE_SLUG,
  contratoIdPersistivel,
  contratoIdParaUi,
  empresaSemContrato,
} from "@/lib/empresaEscopo";

describe("empresaEscopo — contrato independente", () => {
  it("converte o slug de UI para null antes de persistir em coluna uuid", () => {
    expect(contratoIdPersistivel(CONTRATO_INDEPENDENTE_SLUG)).toBeNull();
    expect(contratoIdPersistivel("")).toBeNull();
    expect(contratoIdPersistivel(null)).toBeNull();
    expect(contratoIdPersistivel(undefined)).toBeNull();
  });

  it("preserva UUID válido para persistência", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(contratoIdPersistivel(id)).toBe(id);
  });

  it("restaura o slug na UI quando a empresa é independente", () => {
    expect(empresaSemContrato({ sem_contrato: true })).toBe(true);
    expect(contratoIdParaUi(null, true)).toBe(CONTRATO_INDEPENDENTE_SLUG);
  });
});
