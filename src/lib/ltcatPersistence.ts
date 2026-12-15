import { contratoIdPersistivel } from "@/lib/empresaEscopo";
import { normalizeDateOnly } from "@/lib/dateOnly";

export const LTCAT_CHILD_KEYS = [
  "componentes",
  "calor",
  "vibracao",
  "resultados",
  "equipamentos",
  "epi_epc",
] as const;

export type LtcatChildKey = (typeof LTCAT_CHILD_KEYS)[number];
export type LtcatSerializedEvaluation = Record<string, unknown> & { id: string };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Aceita só UUID canônico; slugs de UI ("independente") e lixo viram "". */
export const uuidOrEmpty = (value: unknown): string => {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return UUID_RE.test(trimmed) ? trimmed : "";
};

/** Data civil ISO para colunas date; BR/inválida vira "". */
export const dateOnlyOrEmpty = (value: unknown): string => {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return normalizeDateOnly(String(value));
};

const sanitizeChildRows = (
  rows: unknown,
  dateKeys: string[],
  uuidKeys: string[],
): Record<string, unknown>[] => {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => {
    if (!row || typeof row !== "object") return {};
    const next = { ...(row as Record<string, unknown>) };
    dateKeys.forEach((key) => {
      if (key in next) next[key] = dateOnlyOrEmpty(next[key]);
    });
    uuidKeys.forEach((key) => {
      if (key in next) next[key] = uuidOrEmpty(next[key]);
    });
    return next;
  });
};

/** Patch de documentos: UUID/datas seguros para o cast do Postgres. */
export const sanitizeLtcatDocumentPatch = (patch: Record<string, unknown>) => {
  const next: Record<string, unknown> = { ...patch };
  if ("contrato_id" in next) {
    next.contrato_id = contratoIdPersistivel(
      typeof next.contrato_id === "string" ? next.contrato_id : null,
    );
  }
  if ("empresa_id" in next) {
    const empresaId = uuidOrEmpty(next.empresa_id);
    if (empresaId) next.empresa_id = empresaId;
  }
  if ("template_id" in next) {
    next.template_id = uuidOrEmpty(next.template_id) || null;
  }
  if ("data_elaboracao" in next) {
    next.data_elaboracao = dateOnlyOrEmpty(next.data_elaboracao) || null;
  }
  return next;
};

/** Avaliações: normaliza contrato/UUIDs/datas antes do RPC. */
export const sanitizeLtcatEvaluationForSave = (
  row: LtcatSerializedEvaluation,
  contratoIdHint?: string | null,
): LtcatSerializedEvaluation => {
  const contratoFonte =
    typeof row.contrato_id === "string" && row.contrato_id
      ? row.contrato_id
      : contratoIdHint;
  const epi =
    row.epi_epc && typeof row.epi_epc === "object"
      ? (row.epi_epc as Record<string, unknown>)
      : null;

  return {
    ...row,
    id: uuidOrEmpty(row.id) || String(row.id || ""),
    ficha_tecnica_resultado_id: uuidOrEmpty(row.ficha_tecnica_resultado_id),
    contrato_id: contratoIdPersistivel(
      typeof contratoFonte === "string" ? contratoFonte : null,
    ) ?? "",
    setor_id: uuidOrEmpty(row.setor_id),
    funcao_id: uuidOrEmpty(row.funcao_id),
    agente_id: uuidOrEmpty(row.agente_id),
    tecnica_id: uuidOrEmpty(row.tecnica_id),
    equipamento_id: uuidOrEmpty(row.equipamento_id),
    unidade_resultado_id: uuidOrEmpty(row.unidade_resultado_id),
    unidade_limite_id: uuidOrEmpty(row.unidade_limite_id),
    data_avaliacao: dateOnlyOrEmpty(row.data_avaliacao),
    componentes: sanitizeChildRows(row.componentes, ["data_avaliacao"], [
      "id",
      "funcao_id",
      "unidade_resultado_id",
      "unidade_limite_id",
    ]),
    calor: sanitizeChildRows(row.calor, ["data_avaliacao"], ["id", "funcao_id", "equipamento_id"]),
    vibracao: sanitizeChildRows(row.vibracao, ["data_avaliacao"], ["id", "funcao_id"]),
    resultados: sanitizeChildRows(row.resultados, ["data_avaliacao"], [
      "id",
      "funcao_id",
      "unidade_resultado_id",
      "unidade_limite_id",
      "equipamento_registro_id",
    ]),
    equipamentos: sanitizeChildRows(
      row.equipamentos,
      ["data_avaliacao", "data_calibracao"],
      ["id"],
    ),
    epi_epc: epi
      ? {
          ...epi,
          id: uuidOrEmpty(epi.id),
          epi_id: uuidOrEmpty(epi.epi_id),
          epc_id: uuidOrEmpty(epi.epc_id),
        }
      : row.epi_epc,
  };
};

export type LtcatPersistenceBaseline = {
  fingerprints: Map<string, string>;
  childIds: Record<LtcatChildKey, Map<string, Set<string>>>;
};

export type LtcatIncrementalChanges = {
  upserts: LtcatSerializedEvaluation[];
  deleteEvaluationIds: string[];
  deleteChildIds: Record<LtcatChildKey, string[]>;
};

const LTCAT_PERSISTED_SNAPSHOT_KEYS = [
  "empresaId",
  "contratoId",
  "selectedTemplate",
  "responsavel",
  "crea",
  "cargo",
  "dataElab",
  "alteracoesDoc",
  "revisoes",
  "riscos",
  "tipoDocumento",
] as const;

const LTCAT_DATABASE_SNAPSHOT_KEYS = LTCAT_PERSISTED_SNAPSHOT_KEYS.filter((key) => key !== "riscos");

const pickSnapshotKeys = (snapshot: Record<string, unknown>, keys: readonly string[]) =>
  keys.reduce<Record<string, unknown>>((result, key) => {
    result[key] = snapshot[key];
    return result;
  }, {});

/** Content that can produce a database write. UI-only state is intentionally excluded. */
export const createLtcatPersistedSnapshot = (snapshot: Record<string, unknown>) =>
  pickSnapshotKeys(snapshot, LTCAT_PERSISTED_SNAPSHOT_KEYS);

/** Small compatibility snapshot stored in documentos; evaluations live in normalized tables. */
export const createLtcatDatabaseSnapshot = (snapshot: Record<string, unknown>) => ({
  schemaVersion: 2,
  ...pickSnapshotKeys(snapshot, LTCAT_DATABASE_SNAPSHOT_KEYS),
});

export const serializedByteLength = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).byteLength;

const stableValue = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        result[key] = stableValue((value as Record<string, unknown>)[key]);
        return result;
      }, {});
  }
  return value;
};

export const stableFingerprint = (value: unknown) => JSON.stringify(stableValue(value));

const childRows = (evaluation: LtcatSerializedEvaluation, key: LtcatChildKey) => {
  if (key === "epi_epc") {
    const row = evaluation[key];
    return row && typeof row === "object" && Object.keys(row).length ? [row] : [];
  }
  return Array.isArray(evaluation[key]) ? evaluation[key] as Record<string, unknown>[] : [];
};

export const createLtcatBaseline = (
  evaluations: LtcatSerializedEvaluation[],
): LtcatPersistenceBaseline => {
  const childIds = Object.fromEntries(
    LTCAT_CHILD_KEYS.map((key) => [key, new Map<string, Set<string>>()]),
  ) as LtcatPersistenceBaseline["childIds"];
  const fingerprints = new Map<string, string>();

  evaluations.forEach((evaluation) => {
    fingerprints.set(evaluation.id, stableFingerprint(evaluation));
    LTCAT_CHILD_KEYS.forEach((key) => {
      const ids = childRows(evaluation, key)
        .map((row) => String((row as Record<string, unknown>).id || ""))
        .filter(Boolean);
      childIds[key].set(evaluation.id, new Set(ids));
    });
  });

  return { fingerprints, childIds };
};

export const diffLtcatEvaluations = (
  current: LtcatSerializedEvaluation[],
  baseline: LtcatPersistenceBaseline,
  explicitDeleteIds: Iterable<string>,
): LtcatIncrementalChanges => {
  const deleted = new Set(explicitDeleteIds);
  const deleteChildIds = Object.fromEntries(
    LTCAT_CHILD_KEYS.map((key) => [key, [] as string[]]),
  ) as LtcatIncrementalChanges["deleteChildIds"];

  const upserts = current.filter((evaluation) => {
    if (deleted.has(evaluation.id)) return false;
    return baseline.fingerprints.get(evaluation.id) !== stableFingerprint(evaluation);
  });

  upserts.forEach((evaluation) => {
    LTCAT_CHILD_KEYS.forEach((key) => {
      const previous = baseline.childIds[key].get(evaluation.id) || new Set<string>();
      const currentIds = new Set(
        childRows(evaluation, key)
          .map((row) => String((row as Record<string, unknown>).id || ""))
          .filter(Boolean),
      );
      previous.forEach((id) => {
        if (!currentIds.has(id)) deleteChildIds[key].push(id);
      });
    });
  });

  return {
    upserts,
    deleteEvaluationIds: Array.from(deleted),
    deleteChildIds,
  };
};

export type LtcatSaveAck = "confirmed" | "queued" | "conflict" | "failed";

export type LtcatHydrationPending = {
  needsSync?: boolean;
  conflict?: boolean;
  snapshot?: Record<string, unknown>;
  databaseSnapshot?: Record<string, unknown>;
  changes?: { deleteEvaluationIds?: string[] };
};

/**
 * Decide o que mostrar ao abrir um LTCAT: PostgreSQL é a base.
 * Fila IndexedDB só entra se ainda precisa sincronizar e não apaga dados já gravados.
 */
export const resolveLtcatHydration = (
  loadedRiscos: Array<{ id: string } & Record<string, unknown>>,
  pending: LtcatHydrationPending | null | undefined,
  draftSnapshot: unknown,
) => {
  const dbRiscos = Array.isArray(loadedRiscos) ? loadedRiscos : [];
  if (!pending || pending.conflict || pending.needsSync === false) {
    return {
      riscos: dbRiscos,
      usePendingUi: false,
      discardPending: Boolean(pending && pending.needsSync === false),
    };
  }

  const pendingRiscos = Array.isArray(pending.snapshot?.riscos)
    ? (pending.snapshot!.riscos as Array<{ id: string } & Record<string, unknown>>)
    : [];
  const deleted = new Set(
    (pending.changes?.deleteEvaluationIds || []).map(String).filter(Boolean),
  );

  // Fila vazia/stale não pode esconder avaliações já confirmadas no PostgreSQL.
  if (dbRiscos.length > 0 && pendingRiscos.length === 0) {
    return { riscos: dbRiscos, usePendingUi: false, discardPending: true };
  }

  const byId = new Map<string, { id: string } & Record<string, unknown>>();
  for (const row of dbRiscos) {
    if (!deleted.has(String(row.id))) byId.set(String(row.id), row);
  }
  for (const row of pendingRiscos) {
    const id = String(row.id || "");
    if (!id || deleted.has(id)) continue;
    byId.set(id, row);
  }
  const merged = Array.from(byId.values());
  const dbKept = dbRiscos.filter((row) => !deleted.has(String(row.id))).length;
  if (merged.length < dbKept) {
    return { riscos: dbRiscos, usePendingUi: false, discardPending: true };
  }

  const pendingDbSnap =
    pending.databaseSnapshot ?? createLtcatDatabaseSnapshot(pending.snapshot || {});
  const metaMatches =
    stableFingerprint(draftSnapshot) === stableFingerprint(pendingDbSnap);

  // Meta do draft igual à fila NÃO significa sync concluído (riscos ficam fora do draft_snapshot).
  return {
    riscos: merged,
    usePendingUi: true,
    discardPending: false,
    metaMatches,
  };
};

/** Reidratação remota só quando não há gravação, edição local ou fila pendente. */
export const podeReidratarLtcat = (flags: {
  persisting: boolean;
  unsaved: boolean;
  pendingProtected: boolean;
}) => !flags.persisting && !flags.unsaved && !flags.pendingProtected;

export const hasLtcatPersistenceChanges = (changes: LtcatIncrementalChanges) =>
  changes.upserts.length > 0 ||
  changes.deleteEvaluationIds.length > 0 ||
  LTCAT_CHILD_KEYS.some((key) => changes.deleteChildIds[key].length > 0);

export class LatestRequestGuard {
  private generation = 0;

  begin() {
    this.generation += 1;
    return this.generation;
  }

  isCurrent(generation: number) {
    return generation === this.generation;
  }

  invalidate() {
    this.generation += 1;
  }
}

export const createSerialSaveQueue = () => {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(operation: () => Promise<T>): Promise<T> => {
    const next = tail.catch(() => undefined).then(operation);
    tail = next.catch(() => undefined);
    return next;
  };
};