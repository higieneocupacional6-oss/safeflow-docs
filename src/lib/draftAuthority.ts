/**
 * PostgreSQL é a fonte de verdade. A fila IndexedDB só existe para offline/write-ahead
 * e nunca pode apagar na UI o que o banco já confirmou.
 */

/** Peso aproximado do conteúdo útil (strings/arrays/objetos preenchidos). */
export function draftContentScore(value: unknown): number {
  if (value == null) return 0;
  if (typeof value === "boolean") return 1;
  if (typeof value === "number") return Number.isFinite(value) ? 1 : 0;
  if (typeof value === "string") return value.trim().length;
  if (Array.isArray(value)) {
    if (value.length === 0) return 0;
    return value.reduce<number>((sum, item) => sum + draftContentScore(item), 1);
  }
  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>).reduce<number>(
      (sum, item) => sum + draftContentScore(item),
      0,
    );
  }
  return 0;
}

export type DraftAuthorityDecision = "prefer-ui" | "use-pending" | "discard-pending";

/**
 * Compara o estado já carregado (PostgreSQL → UI) com o rascunho local pendente.
 * - discard-pending: fila vazia/stale — apagar IndexedDB, manter UI do banco
 * - use-pending: fila tem conteúdo à frente — sincronizar e só então refletir na UI
 * - prefer-ui: banco/UI já bastam — não sobrescrever a tela
 */
export function preferAuthoritativeDraft<T>(
  uiOrServer: T,
  pendingPayload: T,
): DraftAuthorityDecision {
  const uiScore = draftContentScore(uiOrServer);
  const pendingScore = draftContentScore(pendingPayload);
  if (pendingScore === 0 && uiScore > 0) return "discard-pending";
  if (pendingScore > uiScore) return "use-pending";
  if (pendingScore < uiScore) return "discard-pending";
  return "prefer-ui";
}
