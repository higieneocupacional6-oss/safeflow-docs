import { supabase } from "@/integrations/supabase/client";

// ============ Tipos PCMSO ============
export type PcmsoExame = {
  tipo_exame: string;
  cod_esocial: string;
  descricao_esocial: string;
  admissional: boolean;
  periodico: boolean;
  periodo: string;
  retorno_trabalho: boolean;
  mudanca_funcao: boolean;
  demissional: boolean;
  observacao: string;
};

export type PcmsoSetor = {
  setor_id?: string;
  nome_setor: string;
  funcoes: string;
  agentes_fisicos: string[];
  agentes_quimicos: string[];
  agentes_biologicos: string[];
  agentes_ergonomicos: string[];
  agentes_acidentes: string[];
  agentes_psicossociais: string[];
  exames: PcmsoExame[];
};

export type PcmsoRevisao = {
  revisao: string;
  data: string;
  motivo: string;
  responsavel: string;
};

export type PcmsoEpiItem = {
  id: string;
  nome_epi: string;
  ca: string;
  uso: string;
};
export type PcmsoEpiBloco = {
  id: string;
  funcao_ids: string[];
  epis: PcmsoEpiItem[];
};

export type PcmsoTreinItem = {
  id: string;
  nome_treinamento: string;
  carga_horaria: string;
  periodicidade: string;
  observacao: string;
};
export type PcmsoTreinBloco = {
  id: string;
  treinamento_id?: string;
  funcao_ids: string[];
  treinamentos?: PcmsoTreinItem[];
};

export type PcmsoCronoItem = {
  id: string;
  item: string;
  acao: string;
  responsavel: string;
  prazo: string;
  situacao: string;
  observacao: string;
};

export const emptyExame = (): PcmsoExame => ({
  tipo_exame: "",
  cod_esocial: "",
  descricao_esocial: "",
  admissional: false,
  periodico: false,
  periodo: "",
  retorno_trabalho: false,
  mudanca_funcao: false,
  demissional: false,
  observacao: "",
});

export const emptyEpiItem = (): PcmsoEpiItem => ({
  id: crypto.randomUUID(), nome_epi: "", ca: "", uso: "",
});
export const emptyEpiBloco = (): PcmsoEpiBloco => ({
  id: crypto.randomUUID(), funcao_ids: [], epis: [emptyEpiItem()],
});
export const emptyTreinItem = (): PcmsoTreinItem => ({
  id: crypto.randomUUID(), nome_treinamento: "", carga_horaria: "", periodicidade: "", observacao: "",
});
export const emptyTreinBloco = (): PcmsoTreinBloco => ({
  id: crypto.randomUUID(), treinamento_id: "", funcao_ids: [],
});
export const emptyCronoItem = (): PcmsoCronoItem => ({
  id: crypto.randomUUID(), item: "", acao: "", responsavel: "", prazo: "", situacao: "", observacao: "",
});

/** Garante array mesmo quando o jsonb veio como objeto/string/null do banco. */
export const asArray = <T,>(value: unknown): T[] => {
  if (Array.isArray(value)) return value as T[];
  if (value == null) return [];
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  if (typeof value === "object") {
    return Object.values(value as Record<string, T>);
  }
  return [];
};

const asStringArray = (value: unknown): string[] =>
  asArray<unknown>(value).map((item) => String(item ?? "").trim()).filter(Boolean);

const normalizeExame = (raw: any): PcmsoExame => ({
  ...emptyExame(),
  ...(raw && typeof raw === "object" ? raw : {}),
  tipo_exame: String(raw?.tipo_exame || ""),
  cod_esocial: String(raw?.cod_esocial || ""),
  descricao_esocial: String(raw?.descricao_esocial || ""),
  admissional: Boolean(raw?.admissional),
  periodico: Boolean(raw?.periodico),
  periodo: String(raw?.periodo || ""),
  retorno_trabalho: Boolean(raw?.retorno_trabalho),
  mudanca_funcao: Boolean(raw?.mudanca_funcao),
  demissional: Boolean(raw?.demissional),
  observacao: String(raw?.observacao || ""),
});

export const normalizePcmsoSetor = (raw: any): PcmsoSetor => ({
  setor_id: raw?.setor_id || undefined,
  nome_setor: String(raw?.nome_setor || ""),
  funcoes: String(raw?.funcoes || ""),
  agentes_fisicos: asStringArray(raw?.agentes_fisicos),
  agentes_quimicos: asStringArray(raw?.agentes_quimicos),
  agentes_biologicos: asStringArray(raw?.agentes_biologicos),
  agentes_ergonomicos: asStringArray(raw?.agentes_ergonomicos),
  agentes_acidentes: asStringArray(raw?.agentes_acidentes),
  agentes_psicossociais: asStringArray(raw?.agentes_psicossociais),
  exames: asArray<any>(raw?.exames).map(normalizeExame),
});

export const normalizePcmsoRevisao = (raw: any): PcmsoRevisao => ({
  revisao: String(raw?.revisao || ""),
  data: String(raw?.data || ""),
  motivo: String(raw?.motivo || ""),
  responsavel: String(raw?.responsavel || ""),
});

export const normalizePcmsoEpiBloco = (raw: any): PcmsoEpiBloco => ({
  id: String(raw?.id || crypto.randomUUID()),
  funcao_ids: asStringArray(raw?.funcao_ids),
  epis: asArray<any>(raw?.epis).map((e) => ({
    id: String(e?.id || crypto.randomUUID()),
    nome_epi: String(e?.nome_epi || ""),
    ca: String(e?.ca || ""),
    uso: String(e?.uso || ""),
  })),
});

export const normalizePcmsoTreinBloco = (raw: any): PcmsoTreinBloco => ({
  id: String(raw?.id || crypto.randomUUID()),
  treinamento_id: String(raw?.treinamento_id || ""),
  funcao_ids: asStringArray(raw?.funcao_ids),
  treinamentos: asArray<any>(raw?.treinamentos).map((t) => ({
    id: String(t?.id || crypto.randomUUID()),
    nome_treinamento: String(t?.nome_treinamento || ""),
    carga_horaria: String(t?.carga_horaria || ""),
    periodicidade: String(t?.periodicidade || ""),
    observacao: String(t?.observacao || ""),
  })),
});

export const normalizePcmsoCronoItem = (raw: any): PcmsoCronoItem => ({
  id: String(raw?.id || crypto.randomUUID()),
  item: String(raw?.item || ""),
  acao: String(raw?.acao || ""),
  responsavel: String(raw?.responsavel || ""),
  prazo: String(raw?.prazo || ""),
  situacao: String(raw?.situacao || ""),
  observacao: String(raw?.observacao || ""),
});

/** Hidrata o documento PCMSO vindo do banco para o wizard não quebrar em .map. */
export const hydratePcmsoDocument = (data: any) => ({
  revisoes: asArray<any>(data?.revisoes).map(normalizePcmsoRevisao),
  setores: asArray<any>(data?.setores_snapshot).map(normalizePcmsoSetor),
  epiBlocos: asArray<any>(data?.epi_blocos).map(normalizePcmsoEpiBloco),
  treinBlocos: asArray<any>(data?.treinamento_blocos).map(normalizePcmsoTreinBloco),
  cronograma: asArray<any>(data?.cronograma).map(normalizePcmsoCronoItem),
  rowVersion: Number(data?.row_version || 1),
});

const TIPO_MAP: Record<string, keyof PcmsoSetor> = {
  fisico: "agentes_fisicos", fisicos: "agentes_fisicos", físico: "agentes_fisicos",
  químico: "agentes_quimicos", quimico: "agentes_quimicos", quimicos: "agentes_quimicos",
  biologico: "agentes_biologicos", biológico: "agentes_biologicos", biologicos: "agentes_biologicos",
  ergonomico: "agentes_ergonomicos", ergonômico: "agentes_ergonomicos", ergonomicos: "agentes_ergonomicos",
  acidente: "agentes_acidentes", acidentes: "agentes_acidentes",
  mecanico: "agentes_acidentes", mecânico: "agentes_acidentes",
  psicossocial: "agentes_psicossociais", psicossociais: "agentes_psicossociais",
};

export async function buildSetoresFromEmpresa(empresaId: string, contratoId?: string): Promise<PcmsoSetor[]> {
  let setoresQ = supabase.from("setores").select("id,nome_setor").order("nome_setor");
  if (contratoId) setoresQ = setoresQ.eq("contrato_id", contratoId);
  else setoresQ = setoresQ.eq("empresa_id", empresaId);
  const [{ data: setoresData }, { data: funcoesData }] = await Promise.all([
    setoresQ,
    supabase.from("funcoes").select("setor_id,nome_funcao"),
  ]);
  const setores = asArray<any>(setoresData);
  const funcoes = asArray<any>(funcoesData);
  const funcMap: Record<string, string[]> = {};
  funcoes.forEach((f) => {
    funcMap[f.setor_id] = funcMap[f.setor_id] || [];
    funcMap[f.setor_id].push(f.nome_funcao);
  });
  return setores.map((s) => normalizePcmsoSetor({
    setor_id: s.id,
    nome_setor: s.nome_setor,
    funcoes: (funcMap[s.id] || []).join(", "),
  }));
}

export async function getLatestPgrSnapshot(empresaId: string, contratoId?: string): Promise<any | null> {
  let q = supabase
    .from("documentos").select("id,draft_snapshot")
    .eq("tipo", "PGR")
    .order("created_at", { ascending: false }).limit(1);
  if (contratoId) q = q.eq("contrato_id", contratoId);
  else q = q.eq("empresa_id", empresaId);
  const { data } = await q.maybeSingle();
  return data?.draft_snapshot || null;
}

/** Mescla agentes do PGR sem apagar exames/campos já preenchidos no PCMSO. */
export function mergePgrAgentsIntoSetores(base: PcmsoSetor[], snap: any | null): PcmsoSetor[] {
  if (!snap) return base.map(normalizePcmsoSetor);
  const pgrSetores = snap?.setores && typeof snap.setores === "object" ? snap.setores : {};
  return base.map((s) => {
    const riscos = asArray<any>(pgrSetores[s.setor_id || ""]?.riscos);
    const copy = normalizePcmsoSetor(s);
    riscos.forEach((r: any) => {
      const key = TIPO_MAP[String(r.tipo_agente || r.tipo || "").toLowerCase().trim()];
      if (!key) return;
      const arr = copy[key] as string[];
      const nome = r.agente_nome || r.nome;
      if (nome && !arr.includes(nome)) arr.push(nome);
    });
    return copy;
  });
}

export async function copyPgrSnapshotIntoSetores(
  empresaId: string, base: PcmsoSetor[], contratoId?: string
): Promise<PcmsoSetor[]> {
  const snap = await getLatestPgrSnapshot(empresaId, contratoId);
  return mergePgrAgentsIntoSetores(base, snap);
}

export async function copyPgrEpiBlocos(empresaId: string, contratoId?: string): Promise<PcmsoEpiBloco[]> {
  const snap = await getLatestPgrSnapshot(empresaId, contratoId);
  return asArray<any>(snap?.epi_blocos).map((b) => normalizePcmsoEpiBloco({
    ...b,
    id: crypto.randomUUID(),
    epis: asArray<any>(b?.epis).map((e) => ({ ...e, id: crypto.randomUUID() })),
  }));
}

export async function copyPgrTreinBlocos(empresaId: string, contratoId?: string): Promise<PcmsoTreinBloco[]> {
  const snap = await getLatestPgrSnapshot(empresaId, contratoId);
  return asArray<any>(snap?.treinamento_blocos).map((b) => normalizePcmsoTreinBloco({
    ...b,
    id: crypto.randomUUID(),
  }));
}
