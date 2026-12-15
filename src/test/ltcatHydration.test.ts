import { describe, expect, it } from "vitest";
import { resolveLtcatHydration } from "@/lib/ltcatPersistence";

describe("resolveLtcatHydration", () => {
  const db = [
    { id: "a1", agente_nome: "Ruído" },
    { id: "a2", agente_nome: "Poeira" },
  ];

  it("usa o PostgreSQL quando não há fila local", () => {
    const result = resolveLtcatHydration(db, null, { schemaVersion: 2 });
    expect(result.riscos).toEqual(db);
    expect(result.usePendingUi).toBe(false);
    expect(result.discardPending).toBe(false);
  });

  it("não deixa fila vazia apagar avaliações já gravadas", () => {
    const result = resolveLtcatHydration(db, {
      needsSync: true,
      snapshot: { riscos: [] },
      databaseSnapshot: { schemaVersion: 2 },
      changes: { deleteEvaluationIds: [] },
    }, { schemaVersion: 2 });
    expect(result.riscos).toEqual(db);
    expect(result.usePendingUi).toBe(false);
    expect(result.discardPending).toBe(true);
  });

  it("mescla upserts locais sem perder linhas do banco", () => {
    const result = resolveLtcatHydration(db, {
      needsSync: true,
      snapshot: {
        riscos: [
          { id: "a2", agente_nome: "Poeira editada" },
          { id: "a3", agente_nome: "Novo" },
        ],
      },
      databaseSnapshot: { schemaVersion: 2 },
      changes: { deleteEvaluationIds: [] },
    }, { schemaVersion: 2 });
    expect(result.riscos.map((r) => r.id).sort()).toEqual(["a1", "a2", "a3"]);
    expect(result.riscos.find((r) => r.id === "a2")?.agente_nome).toBe("Poeira editada");
    expect(result.usePendingUi).toBe(true);
  });

  it("respeita exclusões explícitas da fila", () => {
    const result = resolveLtcatHydration(db, {
      needsSync: true,
      snapshot: { riscos: [{ id: "a1", agente_nome: "Ruído" }] },
      databaseSnapshot: { schemaVersion: 2 },
      changes: { deleteEvaluationIds: ["a2"] },
    }, { schemaVersion: 2 });
    expect(result.riscos.map((r) => r.id)).toEqual(["a1"]);
    expect(result.usePendingUi).toBe(true);
  });
});
