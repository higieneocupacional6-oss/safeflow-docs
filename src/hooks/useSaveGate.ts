import { useCallback, useEffect, useRef } from "react";
import type { DraftSaveStatus } from "@/hooks/useDraftAutosave";

const DEFAULT_MESSAGE =
  "Há alterações ainda não confirmadas no banco (offline ou pendentes de sync). Elas ficam protegidas neste aparelho, mas ainda não estão no servidor. Deseja sair mesmo assim?";

type Options = {
  enabled: boolean;
  status: DraftSaveStatus;
  /** Flush imediato; deve devolver o status final quando possível. */
  flush: () => Promise<DraftSaveStatus | unknown>;
  message?: string;
};

const isRisky = (status: DraftSaveStatus) =>
  status === "offline" || status === "pending" || status === "error" || status === "saving";

/**
 * Trava de saída: força sync antes de navegar e pede confirmação se ainda houver risco.
 * Compatível com BrowserRouter (sem useBlocker).
 */
export function useSaveGate({ enabled, status, flush, message = DEFAULT_MESSAGE }: Options) {
  const statusRef = useRef(status);
  statusRef.current = status;
  const flushRef = useRef(flush);
  flushRef.current = flush;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const messageRef = useRef(message);
  messageRef.current = message;

  const guardExit = useCallback(async (leave: () => void) => {
    if (!enabledRef.current) {
      leave();
      return;
    }
    let finalStatus: DraftSaveStatus = statusRef.current;
    try {
      const result = await flushRef.current();
      if (typeof result === "string") finalStatus = result as DraftSaveStatus;
      else finalStatus = statusRef.current;
    } catch {
      finalStatus = statusRef.current === "idle" ? "error" : statusRef.current;
    }
    // Garante leitura do onStatus mais recente.
    await new Promise((r) => window.setTimeout(r, 0));
    finalStatus = statusRef.current || finalStatus;

    if (isRisky(finalStatus)) {
      const ok = window.confirm(messageRef.current);
      if (!ok) return;
    }
    leave();
  }, []);

  // Aviso nativo do navegador ao fechar/recarregar com sync pendente.
  useEffect(() => {
    if (!enabled) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      void flushRef.current();
      if (isRisky(statusRef.current)) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [enabled]);

  return { guardExit };
}
