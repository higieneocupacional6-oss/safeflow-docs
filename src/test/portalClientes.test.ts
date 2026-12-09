import { describe, expect, it } from "vitest";
import { PORTAL_MAX_ARQUIVOS, selecionarPdfsPortal } from "@/lib/portalClientes";

const pdf = (name: string) => new File(["%PDF"], name, { type: "application/pdf" });
const txt = (name: string) => new File(["x"], name, { type: "text/plain" });

describe("selecionarPdfsPortal", () => {
  it("aceita apenas PDF e limita a 8 arquivos", () => {
    const muitos = Array.from({ length: 10 }, (_, i) => pdf(`doc-${i}.pdf`));
    const { arquivos, avisos } = selecionarPdfsPortal([...muitos, txt("nota.txt")]);
    expect(arquivos).toHaveLength(PORTAL_MAX_ARQUIVOS);
    expect(avisos.some((a) => /não é PDF/i.test(a))).toBe(true);
    expect(avisos.some((a) => /Máximo de 8/i.test(a))).toBe(true);
  });

  it("mantém seleção válida sem avisos", () => {
    const { arquivos, avisos } = selecionarPdfsPortal([pdf("a.pdf"), pdf("b.PDF")]);
    expect(arquivos).toHaveLength(2);
    expect(avisos).toEqual([]);
  });
});
