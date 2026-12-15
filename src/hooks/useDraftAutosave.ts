import { useEffect, useRef } from "react";
import { preferAuthoritativeDraft } from "@/lib/draftAuthority";
import {
  clearDraft,
  enqueueDraft,
  isLikelyOfflineError,
  markDraftRetry,
  readDraft,
  type PendingDraft,
} from "@/lib/draftOfflineQueue";

export type DraftSaveStatus = "idle" | "saving" | "saved" | "error" | "offline" | "pending";

type OfflineOptions<T> = {
  /** Chave estável por documento (ex.: pcmso:uuid). */
  scopeKey: string;
  /** Snapshot serializável do estado atual (write-ahead local). */
  getSnapshot: () => T;
  /** Envia o snapshot ao banco. */
  send: (snapshot: T) => Promise<unknown>;
  /** Restaura rascunho local pendente após reload (opcional). */
  onRestorePending?: (snapshot: T) => void;
};

type Options<T = unknown> = {
  enabled: boolean;
  deps: unknown[];
  /** Persistência online simples (sem fila). Usado se `offline` não for passado. */
  save?: () => Promise<unknown>;
  /** Fila IndexedDB + write-ahead + replay ao voltar online. */
  offline?: OfflineOptions<T>;
  debounceMs?: number;
  skipInitial?: boolean;
  onStatus?: (status: DraftSaveStatus) => void;
};

/**
 * Autosave debounced + flush ao sair/ocultar aba.
 * Com `offline`: grava no IndexedDB antes do banco e reenvia ao reconectar.
 * PostgreSQL é a fonte de verdade: a fila local não sobrescreve a UI enquanto online;
 * só aplica rascunho pendente na tela depois que o banco confirma (ou se estiver offline).
 * `flush()` devolve o status final para a trava de saída (SaveGate).
 */
export function useDraftAutosave<T = unknown>({
  enabled,
  deps,
  save,
  offline,
  debounceMs = 1200,
  skipInitial = true,
  onStatus,
}: Options<T>) {
  const saveRef = useRef(save);
  saveRef.current = save;
  const offlineRef = useRef(offline);
  offlineRef.current = offline;
  const onStatusRef = useRef(onStatus);
  onStatusRef.current = onStatus;
  const queueRef = useRef<Promise<DraftSaveStatus>>(Promise.resolve("idle"));
  const readyRef = useRef(!skipInitial);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const restoredRef = useRef<string>("");
  const pendingRevisionRef = useRef<string>("");
  const statusRef = useRef<DraftSaveStatus>("idle");

  const setStatus = (status: DraftSaveStatus) => {
    statusRef.current = status;
    onStatusRef.current?.(status);
  };

  const runSave = (): Promise<DraftSaveStatus> => {
    if (!enabledRef.current) return queueRef.current.then(() => statusRef.current);
    const next = queueRef.current
      .catch(() => "idle" as DraftSaveStatus)
      .then(async (): Promise<DraftSaveStatus> => {
        const offlineCfg = offlineRef.current;
        if (offlineCfg?.scopeKey) {
          const snapshot = offlineCfg.getSnapshot();
          let queued: PendingDraft<T>;
          try {
            const previous = await readDraft<T>(offlineCfg.scopeKey);
            queued = await enqueueDraft(offlineCfg.scopeKey, snapshot, previous);
            pendingRevisionRef.current = queued.revision;
          } catch {
            setStatus("saving");
            await offlineCfg.send(snapshot);
            setStatus("saved");
            return "saved";
          }

          if (typeof navigator !== "undefined" && !navigator.onLine) {
            setStatus("offline");
            return "offline";
          }

          setStatus("saving");
          try {
            await offlineCfg.send(snapshot);
            await clearDraft(offlineCfg.scopeKey, queued.revision);
            if (pendingRevisionRef.current === queued.revision) pendingRevisionRef.current = "";
            setStatus("saved");
            return "saved";
          } catch (err) {
            await markDraftRetry(offlineCfg.scopeKey, (queued.attempts || 0) + 1);
            const status: DraftSaveStatus = isLikelyOfflineError(err) ? "offline" : "pending";
            setStatus(status);
            return status;
          }
        }

        setStatus("saving");
        try {
          await saveRef.current?.();
          setStatus("saved");
          return "saved";
        } catch (err) {
          const status: DraftSaveStatus = isLikelyOfflineError(err) ? "offline" : "error";
          setStatus(status);
          return status;
        }
      });
    queueRef.current = next.catch(() => statusRef.current);
    return next;
  };

  useEffect(() => {
    if (!enabled) {
      readyRef.current = !skipInitial;
      return;
    }
    if (!readyRef.current) {
      readyRef.current = true;
      return;
    }
    const t = window.setTimeout(() => {
      void runSave();
    }, debounceMs);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, debounceMs, ...deps]);

  useEffect(() => {
    const cfg = offlineRef.current;
    if (!enabled || !cfg?.scopeKey) return;
    if (restoredRef.current === cfg.scopeKey) return;
    restoredRef.current = cfg.scopeKey;
    let cancelled = false;
    (async () => {
      try {
        const pending = await readDraft<T>(cfg.scopeKey);
        if (cancelled || !pending) return;

        const uiSnapshot = cfg.getSnapshot();
        const decision = preferAuthoritativeDraft(uiSnapshot, pending.payload);

        if (decision === "discard-pending") {
          await clearDraft(cfg.scopeKey, pending.revision);
          return;
        }

        if (decision === "prefer-ui") {
          // Banco/UI já bastam: sincroniza o estado atual e não reaplica a fila na tela.
          if (navigator.onLine) void runSave();
          return;
        }

        // use-pending: há conteúdo local à frente do que está na UI.
        pendingRevisionRef.current = pending.revision;
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          cfg.onRestorePending?.(pending.payload);
          setStatus("offline");
          return;
        }

        // Online: grava no PostgreSQL primeiro; só então reflete na UI.
        setStatus("saving");
        try {
          await cfg.send(pending.payload);
          await clearDraft(cfg.scopeKey, pending.revision);
          if (pendingRevisionRef.current === pending.revision) pendingRevisionRef.current = "";
          if (!cancelled) {
            cfg.onRestorePending?.(pending.payload);
            setStatus("saved");
          }
        } catch (err) {
          if (cancelled) return;
          // Falhou o sync: mantém fila e mostra o rascunho local para não perder trabalho.
          cfg.onRestorePending?.(pending.payload);
          const status: DraftSaveStatus = isLikelyOfflineError(err) ? "offline" : "pending";
          setStatus(status);
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, offline?.scopeKey]);

  useEffect(() => {
    const flush = () => {
      if (!enabledRef.current) return;
      void runSave();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    const onOnline = () => {
      if (!enabledRef.current) return;
      setStatus("saving");
      void runSave();
    };
    window.addEventListener("beforeunload", flush);
    window.addEventListener("pagehide", flush);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("beforeunload", flush);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    flush: runSave,
    getStatus: () => statusRef.current,
  };
}
