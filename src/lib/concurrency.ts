import { supabase } from "@/integrations/supabase/client";

export class ConcurrentEditError extends Error {
  current: Record<string, unknown> | null;

  constructor(current: Record<string, unknown> | null) {
    super("Este registro foi alterado por outra pessoa. Atualize os dados antes de salvar novamente.");
    this.name = "ConcurrentEditError";
    this.current = current;
  }
}

export type SharedTable =
  | "empresas"
  | "contratos"
  | "setores"
  | "funcoes"
  | "riscos"
  | "documentos"
  | "aet_documentos"
  | "aep_documentos"
  | "pcmso_documentos"
  | "tecnicas_amostragem"
  | "unidades"
  | "equipamentos_ho"
  | "equipamentos_ho_registros"
  | "epi_epc"
  | "pareceres_tecnicos"
  | "treinamentos_cadastro"
  | "exames_cadastro"
  | "responsaveis";

const isMissingRpc = (error: unknown) => {
  const message = error instanceof Error
    ? error.message
    : error && typeof error === "object" && "message" in error
      ? String((error as { message?: unknown }).message || "")
      : String(error || "");
  return /RPC .* ainda não está instalada|function .* does not exist|501/i.test(message);
};

/** Fallback quando update_shared_record não está no banco: UPDATE condicional por row_version. */
async function updateWithVersionFallback<T extends Record<string, unknown>>(
  table: SharedTable,
  id: string,
  expectedVersion: number,
  patch: Record<string, unknown>,
): Promise<T> {
  const safePatch = { ...patch };
  delete safePatch.id;
  delete safePatch.created_at;
  delete safePatch.updated_at;
  delete safePatch.last_modified_by;
  // Bump explícito; trigger track_shared_change (se existir) mantém OLD+1.
  safePatch.row_version = expectedVersion + 1;

  const { data, error } = await (supabase as any)
    .from(table)
    .update(safePatch)
    .eq("id", id)
    .eq("row_version", expectedVersion)
    .select("*")
    .maybeSingle();

  if (error) throw error;
  if (data) return data as T;

  const { data: current } = await (supabase as any).from(table).select("*").eq("id", id).maybeSingle();
  throw new ConcurrentEditError((current as Record<string, unknown> | null) ?? null);
}

export async function updateWithVersion<T extends Record<string, unknown>>(
  table: SharedTable,
  id: string,
  expectedVersion: number,
  patch: Record<string, unknown>,
): Promise<T> {
  try {
    const { data, error } = await (supabase as any).rpc("update_shared_record", {
      _table_name: table,
      _record_id: id,
      _expected_version: expectedVersion,
      _patch: patch,
    });
    if (error) {
      if (isMissingRpc(error)) {
        return updateWithVersionFallback<T>(table, id, expectedVersion, patch);
      }
      throw error;
    }
    if (!data?.ok) throw new ConcurrentEditError(data?.current ?? null);
    return data.record as T;
  } catch (err) {
    if (err instanceof ConcurrentEditError) throw err;
    if (isMissingRpc(err)) {
      return updateWithVersionFallback<T>(table, id, expectedVersion, patch);
    }
    throw err;
  }
}

export const conflictMessage = (error: unknown) => {
  if (error instanceof ConcurrentEditError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string" && error.message) {
    return error.message;
  }
  return "Não foi possível salvar.";
};
