import { formatDateOnly, normalizeDateOnly } from "@/lib/dateOnly";
import { descricaoTecnicaGravada, ltcatEvaluationFields, ltcatRiskFields } from "@/lib/ltcatRiskFields";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Plus, Trash2, FileDown, Loader2, FileText, Settings, Copy, AlertTriangle, Search, X, Save, ShieldCheck, AlertCircle, Calculator, Sun, CloudOff, Thermometer, Pencil } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useSetoresFuncoesSync } from "@/hooks/useSetoresFuncoesSync";
import { useAuth } from "@/hooks/useAuth";

import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";
import { saveAs } from "file-saver";
import { renderHtmlTemplateToDocx } from "@/lib/htmlTemplate";
import { computePresentBlocks, stripConditionalBlocksDocx } from "@/lib/conditionalBlocks";
import { avaliacaoValida as _avaliacaoValidaLib, riscoExiste as _riscoExisteLib, sanitizeRisco, sanitizeSetores } from "@/lib/riscoContext";
import { buildCalorFlags, buildMediaIbutg } from "@/lib/calorContext";
import { buildAgentFlags, buildMetalQuantitativeFlags, aggregateAgentFlags, isAgenteRuido } from "@/lib/agentFlags";
import { createAgentScopedParser } from "@/lib/setorLoopScope";
import { LtcatListagemSetores } from "@/components/ltcat/LtcatListagemSetores";
import { NenCalculator, type NenResultado } from "@/components/NenCalculator";
import { QuimicoCalculator, type QuimicoResultado } from "@/components/QuimicoCalculator";
import { sortByGes, gesOrder } from "@/lib/sortGes";
import {
  CONTRATO_INDEPENDENTE_SLUG,
  empresaSemContrato,
  contratoIdPersistivel,
} from "@/lib/empresaEscopo";
import { tiposEquipamentoPorAgente } from "@/lib/equipamentoTipos";
import { usePersistedState, clearPersistedState } from "@/hooks/usePersistedState";
import {
  createLtcatBaseline,
  createLtcatDatabaseSnapshot,
  createLtcatPersistedSnapshot,
  resolveLtcatHydration,
  createSerialSaveQueue,
  diffLtcatEvaluations,
  LatestRequestGuard,
  podeReidratarLtcat,
  sanitizeLtcatDocumentPatch,
  sanitizeLtcatEvaluationForSave,
  stableFingerprint,
  type LtcatPersistenceBaseline,
  type LtcatSaveAck,
  type LtcatSerializedEvaluation,
} from "@/lib/ltcatPersistence";
import {
  createIndexedDbLtcatQueue,
  createPendingOperation,
  canReusePendingOperation,
  operationNeedsSync,
  isTransientSaveError,
  isVersionConflictMessage,
  pendingOperationKey,
  retryDelayMs,
  type LtcatPendingOperation,
} from "@/lib/ltcatOfflineQueue";

const steps = ["Identificação", "Riscos", "Listagem", "Gerar Documento"];

interface RiscoEntry {
  id: string;
  ficha_tecnica_resultado_id?: string;
  setor_id: string;
  setor_nome: string;
  funcoes_ges?: string;
  data_avaliacao?: string;
  tempo_coleta?: string;
  unidade_tempo_coleta?: string;
  items: {
    id: string;
    colaborador: string;
    funcao_id: string;
    funcao_nome: string;
  }[];
  tipo_avaliacao: string;
  tipo_agente: string;
  agente_id: string;
  agente_nome: string;
  codigo_esocial: string;
  descricao_esocial: string;
  propagacao: string;
  tipo_exposicao: string;
  fonte_geradora: string;
  danos_saude: string;
  medidas_controle: string;
  descricao_tecnica: string;
  descricao_avaliacao?: string;
  tecnica_id: string;
  equipamento_id: string;
  resultado: string;
  unidade_resultado_id: string;
  limite_tolerancia: string;
  unidade_limite_id: string;
  parecer_tecnico?: string;
  aposentadoria_especial?: string;
  resultados_detalhados?: any[];
  resultados_componentes?: any[];
  resultados_vibracao?: any[];
  resultados_calor?: any[];
  epi_id?: string;
  epi_ca?: string;
  epi_atenuacao?: string;
  epi_eficaz?: string;
  epc_id?: string;
  epc_eficaz?: string;
  epi_epc_id?: string;
  equipamentos_avaliacao?: any[];
}

interface Revision {
  revisao: string;
  data_revisao: string;
  motivo: string;
  responsavel: string;
}

interface ResultadoBase {
  id: string;
  resultado: string;
  unidade_resultado_id: string;
  limite_tolerancia: string;
  unidade_limite_id: string;
  componente?: string;
  parecer_tecnico?: string;
  aposentadoria_especial?: string;
}

const normalizeIdentity = (value: any) => String(value || "").trim().toLowerCase();

const buildPessoaFuncaoKey = (row: any) => {
  const funcaoId = row?.funcao_id || "";
  const colaborador = normalizeIdentity(row?.colaborador);
  return `${funcaoId}|${colaborador}`;
};

/** Agrupa avaliações do mesmo cartão de risco (setor+agente+técnica…), sem olhar colaborador. */
const buildRiskGroupKey = (row: {
  setor_id?: string;
  agente_id?: string;
  tipo_avaliacao?: string;
  tipo_agente?: string;
  tecnica_id?: string;
  tipo_exposicao?: string;
  descricao_tecnica?: string;
}) =>
  [
    row.setor_id || "",
    row.agente_id || "",
    row.tipo_avaliacao || "",
    row.tipo_agente || "",
    row.tecnica_id || "",
    row.tipo_exposicao || "",
    row.descricao_tecnica || "",
  ].join("|");

/** Remove só linhas com o mesmo id estável — nunca colapsa por nome/data/resultado iguais. */
const dedupeRows = <T,>(rows: T[], getKey: (row: T) => string) => {
  const seen = new Set<string>();
  return rows.filter((row, index) => {
    const rawKey = getKey(row);
    const key = rawKey || `__idx_${index}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const rowStableId = (row: any) => String(row?.id || "").trim();

// O DOCX é um pacote de arquivos XML 1.0. Caracteres de controle e os
// não-caracteres U+FFFE/U+FFFF podem vir de textos colados no cadastro e
// tornam o document.xml inválido, fazendo o Word recusar o arquivo inteiro.
const sanitizeXmlText = (value: string): string =>
  value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");

const sanitizeTemplateData = (value: any, seen = new WeakMap<object, any>()): any => {
  if (typeof value === "string") return sanitizeXmlText(value);
  if (value == null || typeof value !== "object") return value;
  if (value instanceof Date) return value;
  if (seen.has(value)) return seen.get(value);

  if (Array.isArray(value)) {
    const clean: any[] = [];
    seen.set(value, clean);
    value.forEach((item) => clean.push(sanitizeTemplateData(item, seen)));
    return clean;
  }

  const clean: Record<string, any> = {};
  seen.set(value, clean);
  Object.entries(value).forEach(([key, item]) => {
    clean[key] = sanitizeTemplateData(item, seen);
  });
  return clean;
};



const mergeLoadedRiscos = (rows: RiscoEntry[]): RiscoEntry[] => {
  const grouped = new Map<string, RiscoEntry>();

  rows.forEach((row) => {
    const groupKey = buildRiskGroupKey(row);
    const current = grouped.get(groupKey);

    if (!current) {
      grouped.set(groupKey, {
        ...row,
        // Deduplica só por id: mesmo colaborador / mesma data / mesmo valor são linhas distintas.
        items: dedupeRows([...(row.items || [])], (item: any) => rowStableId(item) || `__idx_${item?.colaborador || ""}`),
        resultados_detalhados: dedupeRows([...(row.resultados_detalhados || [])], (item: any) => rowStableId(item)),
        resultados_componentes: dedupeRows([...(row.resultados_componentes || [])], (item: any) => rowStableId(item)),
        resultados_vibracao: dedupeRows([...(row.resultados_vibracao || [])], (item: any) => rowStableId(item)),
        resultados_calor: dedupeRows([...(row.resultados_calor || [])], (item: any) => rowStableId(item)),
        equipamentos_avaliacao: dedupeRows([...(row.equipamentos_avaliacao || [])], (item: any) => rowStableId(item)),
      });
      return;
    }

    current.items = dedupeRows(
      [...(current.items || []), ...(row.items || [])],
      (item: any) => rowStableId(item),
    );
    current.resultados_detalhados = dedupeRows(
      [...(current.resultados_detalhados || []), ...(row.resultados_detalhados || [])],
      (item: any) => rowStableId(item),
    );
    current.resultados_componentes = dedupeRows(
      [...(current.resultados_componentes || []), ...(row.resultados_componentes || [])],
      (item: any) => rowStableId(item),
    );
    current.resultados_vibracao = dedupeRows(
      [...(current.resultados_vibracao || []), ...(row.resultados_vibracao || [])],
      (item: any) => rowStableId(item),
    );
    current.resultados_calor = dedupeRows(
      [...(current.resultados_calor || []), ...(row.resultados_calor || [])],
      (item: any) => rowStableId(item),
    );
    current.equipamentos_avaliacao = dedupeRows(
      [...(current.equipamentos_avaliacao || []), ...(row.equipamentos_avaliacao || [])],
      (item: any) => rowStableId(item),
    );

    current.codigo_esocial = current.codigo_esocial || row.codigo_esocial;
    current.descricao_esocial = current.descricao_esocial || row.descricao_esocial;
    current.propagacao = current.propagacao || row.propagacao;
    current.tipo_exposicao = current.tipo_exposicao || row.tipo_exposicao;
    current.fonte_geradora = current.fonte_geradora || row.fonte_geradora;
    current.danos_saude = current.danos_saude || row.danos_saude;
    current.medidas_controle = current.medidas_controle || row.medidas_controle;
    current.descricao_tecnica = current.descricao_tecnica || row.descricao_tecnica;
    current.tecnica_id = current.tecnica_id || row.tecnica_id;
    current.equipamento_id = current.equipamento_id || row.equipamento_id;
    current.resultado = current.resultado || row.resultado;
    current.unidade_resultado_id = current.unidade_resultado_id || row.unidade_resultado_id;
    current.limite_tolerancia = current.limite_tolerancia || row.limite_tolerancia;
    current.unidade_limite_id = current.unidade_limite_id || row.unidade_limite_id;
    current.tempo_coleta = current.tempo_coleta || row.tempo_coleta;
    current.unidade_tempo_coleta = current.unidade_tempo_coleta || row.unidade_tempo_coleta;
    current.funcoes_ges = current.funcoes_ges || row.funcoes_ges;
    current.data_avaliacao = current.data_avaliacao || row.data_avaliacao;
    current.parecer_tecnico = current.parecer_tecnico || row.parecer_tecnico;
    current.aposentadoria_especial = current.aposentadoria_especial || row.aposentadoria_especial;
    current.epi_id = current.epi_id || row.epi_id;
    current.epi_ca = current.epi_ca || row.epi_ca;
    current.epi_atenuacao = current.epi_atenuacao || row.epi_atenuacao;
    current.epi_eficaz = current.epi_eficaz || row.epi_eficaz;
    current.epc_id = current.epc_id || row.epc_id;
    current.epc_eficaz = current.epc_eficaz || row.epc_eficaz;
  });

  return Array.from(grouped.values());
};

// Agentes que usam o fluxo de componentes por amostra (Nível 1 + Nível 2)
const AGENTES_COMPONENTES = [
  "poeira respirável", "poeira respiravel",
  "sílica", "silica",
  "fumos metálicos", "fumos metalicos",
  "poeira metálica", "poeira metalica",
  "vapores orgânicos", "vapores organicos",
  "varredura de metais",
  "químicos quantitativos", "quimicos quantitativos",
  "névoas e gases", "nevoas e gases",
  "poeira total",
];

const isAgentComponentes = (agentNome: string, tipoAgente?: string, tipoAvaliacao?: string) => {
  const n = (agentNome || "").toLowerCase();
  if (AGENTES_COMPONENTES.some(k => n.includes(k))) return true;
  // Regra padrão: todo agente Químico com avaliação Quantitativa usa o fluxo de componentes
  const ta = (tipoAgente || "").toLowerCase();
  const tv = (tipoAvaliacao || "").toLowerCase();
  const isQuim = ta.includes("quími") || ta.includes("quimi");
  const isQuant = tv.includes("quantitativ");
  if (isQuim && isQuant) return true;
  return false;
};

// Vibração helpers
const isAgentVCI = (agentNome: string) => {
  const n = agentNome.toLowerCase();
  return n.includes("corpo inteiro") || n.includes("vci");
};

const getEquipamentoDisplayName = (equipamento: any) => {
  if (!equipamento) return "";
  if (equipamento.tipo === "Outro") {
    return equipamento.nome ? `Outro — ${equipamento.nome}` : "Outro";
  }
  return equipamento.tipo || equipamento.nome || "";
};

const getEquipamentoNumeroSerie = (registro: any) => {
  const numero = registro?.numero_serie;
  return typeof numero === "string" ? numero.trim() : "";
};

const getResultadoEquipamentoRegistroId = (resultado: any, equipamentos: any[]) => {
  const directId = resultado?.equipamento_registro_id;
  if (typeof directId === "string" && directId.trim()) return directId;

  const numeroSerie = [resultado?.serie_equipamento, resultado?.numero_serie]
    .find((value) => typeof value === "string" && value.trim())
    ?.trim();

  if (!numeroSerie) return "";

  if (resultado?.equipamento_id) {
    const equipamento = equipamentos.find((e: any) => e.id === resultado.equipamento_id);
    const registro = equipamento?.equipamentos_ho_registros?.find(
      (r: any) => getEquipamentoNumeroSerie(r) === numeroSerie,
    );
    if (registro?.id) return registro.id;
  }

  for (const equipamento of equipamentos) {
    const registro = equipamento?.equipamentos_ho_registros?.find(
      (r: any) => getEquipamentoNumeroSerie(r) === numeroSerie,
    );
    if (registro?.id) return registro.id;
  }

  return "";
};

const hydrateResultadoEquipamento = (resultado: any, equipamentos: any[]) => {
  const registroId = getResultadoEquipamentoRegistroId(resultado, equipamentos);
  if (!registroId) return resultado;

  for (const equipamento of equipamentos) {
    const registro = equipamento?.equipamentos_ho_registros?.find((r: any) => r.id === registroId);
    if (!registro) continue;

    return {
      ...resultado,
      equipamento_registro_id: registroId,
      equipamento_id: resultado?.equipamento_id || equipamento.id || "",
      equipamento_nome: resultado?.equipamento_nome || getEquipamentoDisplayName(equipamento),
      serie_equipamento: getEquipamentoNumeroSerie(registro),
      marca_modelo: registro?.marca_modelo || resultado?.marca_modelo || "",
      data_calibracao: registro?.data_calibracao || resultado?.data_calibracao || "",
    };
  }

  return {
    ...resultado,
    equipamento_registro_id: registroId,
  };
};

const isAgentVMB = (agentNome: string) => {
  const n = agentNome.toLowerCase();
  return (n.includes("vibra") && (n.includes("mãos") || n.includes("braços") || n.includes("maos") || n.includes("bracos") || n.includes("vmb")));
};

const isAgentVibracao = (agentNome: string) => isAgentVCI(agentNome) || isAgentVMB(agentNome);

/**
 * Converte tempo de exposição em horas. Aceita:
 *  - número puro (assumido em horas)
 *  - "HH:MM" (horas:minutos)
 *  - "Xh Ym" / "X h Y min" / "X horas Y minutos"
 *  - "120 min" / "120m"
 */
const parseTempoExposicaoHoras = (raw: any): number => {
  if (raw == null) return 0;
  const s = String(raw).trim().toLowerCase().replace(",", ".");
  if (!s) return 0;
  // HH:MM
  if (/^\d+:\d{1,2}$/.test(s)) {
    const [h, m] = s.split(":").map(Number);
    return h + (m || 0) / 60;
  }
  // captura horas e minutos
  const hMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:h(?:oras?)?|hr)/);
  const mMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:min(?:utos?)?|m\b)/);
  if (hMatch || mMatch) {
    const h = hMatch ? parseFloat(hMatch[1]) : 0;
    const m = mMatch ? parseFloat(mMatch[1]) : 0;
    return h + m / 60;
  }
  // somente número → horas
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
};

/**
 * Cálculo de Média Ponderada de Vibração — A(8).
 *  - VCI:  A(8) = √( Σ(a²·T) / 8 )
 *  - VMB:  A(8) = √( Σ(a² · 8/T) )
 * Considera somente linhas com tempo > 0 e aceleração válida.
 * Retorna número ou null.
 */
const computeMediaVibracaoA8 = (
  rows: any[],
  campoAceleracao: "aren_resultado" | "vdvr_resultado",
  modo: "vci" | "vmb",
): number | null => {
  if (!rows || !rows.length) return null;
  let soma = 0;
  let count = 0;
  for (const r of rows) {
    const a = parseFloat(String(r?.[campoAceleracao] ?? "").replace(",", "."));
    const T = parseTempoExposicaoHoras(r?.tempo_exposicao);
    if (isNaN(a) || a <= 0 || T <= 0) continue;
    if (modo === "vci") {
      soma += (a * a) * T;
    } else {
      soma += (a * a) * (8 / T);
    }
    count++;
  }
  if (!count) return null;
  if (modo === "vci") return Math.sqrt(soma / 8);
  return Math.sqrt(soma);
};

// Calor helpers
const isAgentCalor = (agentNome: string) => {
  return agentNome.toLowerCase() === "calor" || agentNome.toLowerCase().includes("calor");
};

/**
 * Faz o parse de uma string com múltiplos números separados por vírgula, ponto-e-vírgula
 * ou quebras de linha. Aceita vírgula como separador decimal ("28,1; 29.2"). Retorna até `max` valores.
 */
export const parseMultiNumeros = (input: string, max = 60): number[] => {
  if (!input) return [];
  // Split por ; \n e tabs primeiro (mantém vírgula como possível decimal)
  const parts = String(input).split(/[\n\r;\t]+/).flatMap((p) => {
    // Se a parte tem múltiplas vírgulas, é provável que sejam separadores
    const commas = (p.match(/,/g) || []).length;
    const dots = (p.match(/\./g) || []).length;
    if (commas >= 2 && dots === 0) {
      // tratar vírgula como separador decimal? Não — múltiplas vírgulas: separador
      return p.split(",");
    }
    return [p];
  });
  const nums: number[] = [];
  for (const raw of parts) {
    const t = String(raw).trim();
    if (!t) continue;
    // Substitui vírgula decimal por ponto
    const norm = t.replace(",", ".");
    const n = parseFloat(norm);
    if (isFinite(n)) nums.push(n);
    if (nums.length >= max) break;
  }
  return nums;
};

/** IBUTG com carga solar = 0.7*Tbn + 0.2*Tg + 0.1*Tbs */
export const calcIbutgComCargaSolar = (
  tbnVals: number[], tgVals: number[], tbsVals: number[],
): { tbn: number; tg: number; tbs: number; ibutg: number } | null => {
  if (!tbnVals.length || !tgVals.length || !tbsVals.length) return null;
  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const tbn = avg(tbnVals);
  const tg = avg(tgVals);
  const tbs = avg(tbsVals);
  const ibutg = 0.7 * tbn + 0.2 * tg + 0.1 * tbs;
  return { tbn, tg, tbs, ibutg };
};

/** IBUTG sem carga solar = 0.7*Tbn + 0.3*Tg */
export const calcIbutgSemCargaSolar = (
  tbnVals: number[], tgVals: number[],
): { tbn: number; tg: number; ibutg: number } | null => {
  if (!tbnVals.length || !tgVals.length) return null;
  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const tbn = avg(tbnVals);
  const tg = avg(tgVals);
  const ibutg = 0.7 * tbn + 0.3 * tg;
  return { tbn, tg, ibutg };
};

/** Valor de IBUTG de uma linha de calor (aceita fallbacks do formulário). */
export const getIbutgValor = (r: any): number => {
  const raw = r?.ibutg_resultado ?? r?.ibutg_medido ?? r?.exposicao ?? r?.resultado_calor ?? r?.resultado ?? "";
  return parseFloat(String(raw).replace(",", "."));
};

/**
 * IBUTG médio ponderado pelo tempo de exposição: Σ(IBUTG_i * T_i) / ΣT_i.
 * Quando os tempos de exposição não estiverem informados, cai para a média
 * aritmética simples dos IBUTG válidos (para não suprimir o bloco de média).
 */
export const calcIbutgMedio = (rows: any[]): number | null => {
  if (!rows || !rows.length) return null;
  let num = 0, den = 0;
  const simples: number[] = [];
  for (const r of rows) {
    const ib = getIbutgValor(r);
    if (!isFinite(ib) || ib <= 0) continue;
    simples.push(ib);
    const T = parseTempoExposicaoHoras(r?.tempo_exposicao);
    if (T <= 0) continue;
    num += ib * T;
    den += T;
  }
  if (den > 0) return num / den;
  if (simples.length) return simples.reduce((a, b) => a + b, 0) / simples.length;
  return null;
};


// ---------------------------------------------------------------------------
// Helpers de cálculo de variáveis derivadas (NEN, dose média, química)
// ---------------------------------------------------------------------------
const _toNumber = (v: any): number | null => {
  if (v == null) return null;
  const s = String(v).replace("%", "").replace(",", ".").trim();
  if (!s) return null;
  const n = Number(s);
  return isFinite(n) ? n : null;
};
const _parseDoseDecimal = (v: any): number | null => {
  const n = _toNumber(v);
  if (n == null || n <= 0) return null;
  return n > 10 ? n / 100 : n; // 80 => 0.8 ; 0.8 => 0.8
};

/** NEN médio (energético) — NHO-01 a partir das doses (%) cadastradas. "" se não houver ≥2 medições. */
export function computeNenMedio(resultados: any[] | undefined): string {
  const doses = (resultados || [])
    .map((r) => _parseDoseDecimal(r?.dose_percentual ?? r?.dose))
    .filter((x): x is number => x != null);
  if (doses.length < 2) return "";
  const nens = doses.map((d) => 85 + 10 * Math.log10(d));
  const li = nens.map((n) => Math.pow(10, n / 10));
  const media = li.reduce((a, b) => a + b, 0) / li.length;
  return (Math.round(10 * Math.log10(media) * 10) / 10).toFixed(1);
}

/** Dose média (%) — média aritmética simples das doses cadastradas. "" se não houver. */
export function computeDoseMedia(resultados: any[] | undefined): string {
  const doses = (resultados || [])
    .map((r) => _toNumber(r?.dose_percentual ?? r?.dose))
    .filter((x): x is number => x != null && x > 0);
  if (!doses.length) return "";
  const m = doses.reduce((a, b) => a + b, 0) / doses.length;
  return m.toFixed(2);
}

/** Média de concentração e de limite de tolerância para QUÍMICOS (achatando componentes). */
export function computeQuimicoMedias(resultadosComponentes: any[] | undefined): { media_concentracao: string; media_limite_tolerancia: string } {
  const flat: { res: number | null; lt: number | null }[] = [];
  (resultadosComponentes || []).forEach((row: any) => {
    const comps = row?.componentes;
    if (Array.isArray(comps) && comps.length) {
      comps.forEach((c: any) => flat.push({ res: _toNumber(c?.resultado), lt: _toNumber(c?.limite_tolerancia) }));
    } else {
      flat.push({ res: _toNumber(row?.resultado), lt: _toNumber(row?.limite_tolerancia) });
    }
  });
  const reses = flat.map((f) => f.res).filter((x): x is number => x != null);
  const lts = flat.map((f) => f.lt).filter((x): x is number => x != null);
  const mC = reses.length ? reses.reduce((a, b) => a + b, 0) / reses.length : null;
  const mL = lts.length ? lts.reduce((a, b) => a + b, 0) / lts.length : null;
  return {
    media_concentracao: mC == null ? "" : (Math.round(mC * 1000) / 1000).toString(),
    media_limite_tolerancia: mL == null ? "" : (Math.round(mL * 1000) / 1000).toString(),
  };
}

/** Resumo agrupado por componente_avaliado: média da concentração, média do LT e unidade. */
export function computeComponentesResumo(
  resultadosComponentes: any[] | undefined,
  unidadesList: any[] = [],
): Array<{ componente_nome: string; media_concentracao: string; media_limite_tolerancia: string; unidade: string }> {
  const grupos: Record<string, { reses: number[]; lts: number[]; unidade: string }> = {};
  const resolveUnidade = (row: any, comp?: any): string => {
    const direct = comp?.unidade || comp?.unidade_resultado || row?.unidade || row?.unidade_resultado || "";
    if (direct) return String(direct);
    const id = comp?.unidade_resultado_id || row?.unidade_resultado_id;
    if (id && Array.isArray(unidadesList)) {
      const u = unidadesList.find((x: any) => x?.id === id);
      if (u?.simbolo) return String(u.simbolo);
    }
    return "";
  };
  (resultadosComponentes || []).forEach((row: any) => {
    const comps = Array.isArray(row?.componentes) && row.componentes.length ? row.componentes : null;
    if (comps) {
      comps.forEach((c: any) => {
        const nome = String(c?.componente_avaliado || c?.componente || "").trim();
        if (!nome) return;
        if (!grupos[nome]) grupos[nome] = { reses: [], lts: [], unidade: resolveUnidade(row, c) };
        if (!grupos[nome].unidade) grupos[nome].unidade = resolveUnidade(row, c);
        const r = _toNumber(c?.resultado); const l = _toNumber(c?.limite_tolerancia);
        if (r != null) grupos[nome].reses.push(r);
        if (l != null) grupos[nome].lts.push(l);
      });
    } else {
      const nome = String(row?.componente_avaliado || row?.componente || "").trim();
      if (!nome) return;
      if (!grupos[nome]) grupos[nome] = { reses: [], lts: [], unidade: resolveUnidade(row) };
      if (!grupos[nome].unidade) grupos[nome].unidade = resolveUnidade(row);
      const r = _toNumber(row?.resultado); const l = _toNumber(row?.limite_tolerancia);
      if (r != null) grupos[nome].reses.push(r);
      if (l != null) grupos[nome].lts.push(l);
    }
  });
  const fmt = (n: number) => (Math.round(n * 1000) / 1000).toString();
  return Object.entries(grupos).map(([componente_nome, g]) => {
    const mC = g.reses.length ? g.reses.reduce((a, b) => a + b, 0) / g.reses.length : null;
    const mL = g.lts.length ? g.lts.reduce((a, b) => a + b, 0) / g.lts.length : null;
    return {
      componente_nome: componente_nome || "",
      media_concentracao: mC == null ? "" : fmt(mC),
      media_limite_tolerancia: mL == null ? "" : fmt(mL),
      unidade: g.unidade || "",
    };
  });
}

/**
 * Estrutura para o template DOCX/HTML — loop {{#componentes_calculo}}.
 * Mantém precisão total no agrupamento por componente (NHO-08), só arredonda na exibição.
 */
export function computeComponentesCalculo(
  resultadosComponentes: any[] | undefined,
  unidadesList: any[] = [],
): Array<{ componente: string; media_concentracao: string; media_limite: string; unidade: string; situacao: string }> {
  const resumo = computeComponentesResumo(resultadosComponentes, unidadesList);
  return resumo.map((g) => {
    const mc = parseFloat(g.media_concentracao);
    const ml = parseFloat(g.media_limite_tolerancia);
    let situacao = "Sem LT";
    if (!isNaN(mc) && !isNaN(ml)) {
      situacao = mc >= ml ? "Acima do limite" : "Abaixo do limite";
    }
    return {
      componente: g.componente_nome,
      media_concentracao: g.media_concentracao,
      media_limite: g.media_limite_tolerancia,
      unidade: g.unidade,
      situacao,
    };
  });
}

type WizardModo = "ltcat" | "insalubridade" | "periculosidade";

export default function LtcatWizard({ modo = "ltcat" }: { modo?: WizardModo } = {}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { documentoId } = useParams<{ documentoId?: string }>();
  const isEditMode = !!documentoId;
  const tipoDocumento: WizardModo = modo;
  const isPericulosidade = modo === "periculosidade";
  const tipoDocLabel =
    modo === "insalubridade" ? "INSALUBRIDADE"
    : modo === "periculosidade" ? "PERICULOSIDADE"
    : "LTCAT";
  const tituloDocumento =
    modo === "insalubridade" ? "Laudo de Insalubridade"
    : modo === "periculosidade" ? "Laudo de Periculosidade"
    : "LTCAT";
  const [step, setStep] = useState(0);
  const [docLoaded, setDocLoaded] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  // 🔒 PERSISTÊNCIA DE MODAIS/FORMULÁRIOS DO WIZARD
  // Mantém os dados preenchidos (incluindo seleções como "Nº de Série")
  // ao trocar de rota ou perder o foco da aba do navegador.
  // Escopo por documento (ou "new" para rascunhos).
  const persistScope = `ltcat-wizard:${modo}:${documentoId || "new"}`;
  const PK = (k: string) => `${persistScope}:${k}`;
  const PERSISTED_KEYS = [
    "riskDialogOpen", "resultsModalOpen", "tempResultados",
    "componentesModalOpen", "tempFuncaoRows", "amostraModalOpen", "currentAmostraIndex", "tempComponentes",
    "vibracaoModalOpen", "tempVibracaoRows", "vibracaoAmostraModalOpen", "currentVibracaoIndex", "tempVibAmostra",
    "calorModalOpen", "tempCalorRows", "calorAmostraModalOpen", "currentCalorIndex", "tempCalorAmostra",
    "riskForm", "currentRiskSetor",
  ];
  const clearWizardPersistedState = () => {
    PERSISTED_KEYS.forEach(k => clearPersistedState(PK(k)));
  };

  const [riskDialogOpen, setRiskDialogOpen] = usePersistedState<boolean>(PK("riskDialogOpen"), false);
  const [resultsModalOpen, setResultsModalOpen] = usePersistedState<boolean>(PK("resultsModalOpen"), false);
  const [tempResultados, setTempResultados] = usePersistedState<any[]>(PK("tempResultados"), []);

  // Componentes flow (Nivel 1 + Nivel 2)
  const [componentesModalOpen, setComponentesModalOpen] = usePersistedState<boolean>(PK("componentesModalOpen"), false);
  const [tempFuncaoRows, setTempFuncaoRows] = usePersistedState<any[]>(PK("tempFuncaoRows"), []);
  const [amostraModalOpen, setAmostraModalOpen] = usePersistedState<boolean>(PK("amostraModalOpen"), false);
  const [currentAmostraIndex, setCurrentAmostraIndex] = usePersistedState<number>(PK("currentAmostraIndex"), -1);
  const [tempComponentes, setTempComponentes] = usePersistedState<any[]>(PK("tempComponentes"), []);

  // Vibração flow VCI/VMB (Nivel 1 + Nivel 2)
  const [vibracaoModalOpen, setVibracaoModalOpen] = usePersistedState<boolean>(PK("vibracaoModalOpen"), false);
  const [tempVibracaoRows, setTempVibracaoRows] = usePersistedState<any[]>(PK("tempVibracaoRows"), []);
  const [vibracaoAmostraModalOpen, setVibracaoAmostraModalOpen] = usePersistedState<boolean>(PK("vibracaoAmostraModalOpen"), false);
  const [currentVibracaoIndex, setCurrentVibracaoIndex] = usePersistedState<number>(PK("currentVibracaoIndex"), -1);
  const [tempVibAmostra, setTempVibAmostra] = usePersistedState<any>(PK("tempVibAmostra"), {});
  // Modal de Cálculo da Média de Vibração (VCI / VMB)
  const [mediaVibracaoOpen, setMediaVibracaoOpen] = useState(false);
  const [mediaVibracaoTipo, setMediaVibracaoTipo] = useState<"vci" | "vmb">("vci");

  // Calor flow (Nivel 1 + Nivel 2)
  const [calorModalOpen, setCalorModalOpen] = usePersistedState<boolean>(PK("calorModalOpen"), false);
  const [tempCalorRows, setTempCalorRows] = usePersistedState<any[]>(PK("tempCalorRows"), []);
  const [calorAmostraModalOpen, setCalorAmostraModalOpen] = usePersistedState<boolean>(PK("calorAmostraModalOpen"), false);
  const [currentCalorIndex, setCurrentCalorIndex] = usePersistedState<number>(PK("currentCalorIndex"), -1);
  const [tempCalorAmostra, setTempCalorAmostra] = usePersistedState<any>(PK("tempCalorAmostra"), {});
  // IBUTG sub-modais
  const [ibutgModalOpen, setIbutgModalOpen] = useState(false);
  const [ibutgRowIndex, setIbutgRowIndex] = useState<number>(-1);
  const [ibutgTipo, setIbutgTipo] = useState<"com_carga_solar" | "sem_carga_solar">("com_carga_solar");
  const [ibutgTbnInput, setIbutgTbnInput] = useState("");
  const [ibutgTgInput, setIbutgTgInput] = useState("");
  const [ibutgTbsInput, setIbutgTbsInput] = useState("");
  const [mediaIbutgModalOpen, setMediaIbutgModalOpen] = useState(false);
  const [generating, setGenerating] = useState(false);

  // EPI/EPC form state inside risk dialog
  const [epiEpcRiskForm, setEpiEpcRiskForm] = useState({
    epi_id: "",
    epi_ca: "",
    epi_atenuacao: "",
    epi_eficaz: "",
    epc_id: "",
    epc_eficaz: "",
  });

  const [editingRiskId, setEditingRiskId] = useState<string | null>(null);
  /** Ao editar um cartão, todas as avaliações irmãs (mesmo agente/setor) são substituídas no save. */
  const editingSiblingIdsRef = useRef<string[]>([]);
  const [deleteItemsModalOpen, setDeleteItemsModalOpen] = useState(false);
  const [riskToDeleteItems, setRiskToDeleteItems] = useState<RiscoEntry | null>(null);
  const [selectedItemsToDelete, setSelectedItemsToDelete] = useState<string[]>([]);

  // Copiar riscos de outro setor → setor atual (cópia independente).
  const [copyRiscosTarget, setCopyRiscosTarget] = useState<any | null>(null);
  const [copyRiscosSources, setCopyRiscosSources] = useState<string[]>([]);

  // (Parecer Técnico agora é preenchido exclusivamente na Seção 7 do modal de risco)

  // Step 1
  const [empresaId, setEmpresaId] = useState("");

  // 🔗 SINCRONIZAÇÃO LTCAT ↔ INSALUBRIDADE:
  // Insalubridade é um "espelho ao vivo" do LTCAT — ambos consultam o mesmo
  // pool de avaliações/pareceres da empresa (gravados como tipo_documento='ltcat').
  // Periculosidade mantém seu próprio escopo isolado.
  const tipoEscopoLeitura = tipoDocumento === "insalubridade" ? "ltcat" : tipoDocumento;

  const { data: cachedPareceres = [] } = useQuery({
    queryKey: ["ltcat_pareceres", empresaId, tipoEscopoLeitura],
    queryFn: async () => {
      if (!empresaId) return [];
      const { data, error } = await supabase
        .from("ltcat_pareceres")
        .select("*")
        .eq("empresa_id", empresaId)
        .eq("tipo_documento", tipoEscopoLeitura)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!empresaId,
  });

  // Realtime: invalida cache quando LTCAT/Insalubridade da mesma empresa muda
  useRealtimeSync(
    [
      { table: "ltcat_avaliacoes", queryKey: ["ltcat_avaliacoes", empresaId, tipoEscopoLeitura] },
      { table: "ltcat_pareceres", queryKey: ["ltcat_pareceres", empresaId, tipoEscopoLeitura] },
      { table: "ltcat_av_componentes", queryKey: ["ltcat_avaliacoes", empresaId, tipoEscopoLeitura] },
      { table: "ltcat_av_calor", queryKey: ["ltcat_avaliacoes", empresaId, tipoEscopoLeitura] },
      { table: "ltcat_av_vibracao", queryKey: ["ltcat_avaliacoes", empresaId, tipoEscopoLeitura] },
      { table: "ltcat_av_resultados", queryKey: ["ltcat_avaliacoes", empresaId, tipoEscopoLeitura] },
      { table: "pareceres_tecnicos", queryKey: ["pareceres_tecnicos"] },
      { table: "equipamentos_ho", queryKey: ["equipamentos_ho", "wizard-detalhado"] },
      { table: "equipamentos_ho_registros", queryKey: ["equipamentos_ho", "wizard-detalhado"] },
    ],
    `ltcat-insal-sync-${empresaId || "none"}`
  );
  const [responsavel, setResponsavel] = useState("");
  const [crea, setCrea] = useState("");
  const [cargo, setCargo] = useState("");
  const [dataElab, setDataElab] = useState("");
  const [alteracoesDoc, setAlteracoesDoc] = useState("");
  const [revisoes, setRevisoes] = useState<Revision[]>([]);
  const [contratoId, setContratoId] = useState<string>("");
  const [fichaImportPromptOpen, setFichaImportPromptOpen] = useState(false);
  const [importingFicha, setImportingFicha] = useState(false);
  const fichaPromptedRef = useRef(new Set<string>());
  const [currentDraftId, setCurrentDraftId] = useState<string | null>(documentoId || null);
  const currentDraftIdRef = useRef<string | null>(documentoId || null);
  const documentVersionRef = useRef<number | null>(null);
  const evaluationBaselineRef = useRef<LtcatPersistenceBaseline>(createLtcatBaseline([]));
  const explicitDeletedEvaluationIdsRef = useRef(new Set<string>());
  const loadGuardRef = useRef(new LatestRequestGuard());
  const localEditGenerationRef = useRef(0);
  const reloadDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: empresas = [] } = useQuery({
    queryKey: ["empresas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("empresas").select("id, razao_social, nome_fantasia, cnpj, cnae_principal, grau_risco, endereco, numero_funcionarios_fem, numero_funcionarios_masc, total_funcionarios, jornada_trabalho, sem_contrato").order("razao_social");
      if (error) throw error;
      return data;
    },
  });

  const empresaAtualLtcat = (empresas as any[]).find((e: any) => e.id === empresaId);
  const independenteLtcat = empresaSemContrato(empresaAtualLtcat);
  const ltcatEscopoPronto = !!empresaId && (independenteLtcat || !!contratoId);

  // Reabre documento independente com contrato_id null: restaura o slug de UI.
  useEffect(() => {
    if (!empresaId || !independenteLtcat) return;
    if (contratoId && contratoId !== CONTRATO_INDEPENDENTE_SLUG) return;
    if (contratoId === CONTRATO_INDEPENDENTE_SLUG) return;
    setContratoId(CONTRATO_INDEPENDENTE_SLUG);
  }, [empresaId, independenteLtcat, contratoId]);

  const { data: contratosEmpresa = [] } = useQuery({
    queryKey: ["contratos-empresa", empresaId],
    queryFn: async () => {
      if (!empresaId) return [];
      const { data, error } = await supabase
        .from("contratos")
        .select("id, numero_contrato, nome_contratante, vigencia_inicio, vigencia_fim")
        .eq("empresa_id", empresaId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!empresaId && !independenteLtcat,
  });

  // Detalhe COMPLETO do contrato selecionado — usado para popular variáveis do template
  // (campos de contrato vivem em `contratos`, não mais em `empresas`).
  const { data: contratoSelecionado = null } = useQuery({
    queryKey: ["contrato-detalhe", contratoId],
    queryFn: async () => {
      if (!contratoId) return null;
      const { data, error } = await supabase
        .from("contratos")
        .select("*")
        .eq("id", contratoId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!contratoId && !independenteLtcat,
  });

  const { data: fichaResultadosCount = 0 } = useQuery({
    queryKey: ["ficha-tecnica-disponivel", empresaId, contratoId],
    queryFn: async () => {
      if (!empresaId || isPericulosidade) return 0;
      let q = (supabase as any)
        .from("ficha_tecnica_resultados")
        .select("id", { count: "exact", head: true })
        .eq("empresa_id", empresaId);
      if (independenteLtcat || contratoId === CONTRATO_INDEPENDENTE_SLUG) q = q.is("contrato_id", null);
      else { if (!contratoId) return 0; q = q.eq("contrato_id", contratoId); }
      const { count, error } = await q;
      if (error) throw error;
      return count || 0;
    },
    enabled: ltcatEscopoPronto && !isPericulosidade,
  });

  useEffect(() => {
    if (!ltcatEscopoPronto || !fichaResultadosCount || isPericulosidade) return;
    const key = `${tipoDocumento}:${currentDraftId || documentoId || "novo"}:${empresaId}:${contratoId}`;
    if (fichaPromptedRef.current.has(key)) return;
    fichaPromptedRef.current.add(key);
    setFichaImportPromptOpen(true);
  }, [empresaId, contratoId, fichaResultadosCount, isPericulosidade, tipoDocumento, currentDraftId, documentoId]);


  // Step 2
  const [currentRiskSetor, setCurrentRiskSetor] = usePersistedState<any>(PK("currentRiskSetor"), null);

  // Risk Management
  const [riscos, setRiscos] = useState<RiscoEntry[]>([]);
  const [riskForm, setRiskForm] = usePersistedState<any>(PK("riskForm"), {
    items: [{ id: crypto.randomUUID(), colaborador: "", funcao_id: "", funcao_nome: "" }],
    tipo_avaliacao: "qualitativa",
    tipo_agente: isPericulosidade ? "Acidente" : "",
    agente_id: "",
    agente_nome: "",
    codigo_esocial: "",
    descricao_esocial: "",
    propagacao: "",
    tipo_exposicao: "",
    fonte_geradora: "",
    danos_saude: "",
    medidas_controle: "",
    descricao_tecnica: "",
    tecnica_id: "",
    equipamento_id: "",
    resultado: "",
    unidade_resultado_id: "",
    limite_tolerancia: "",
    unidade_limite_id: "",
    resultados_detalhados: [] as any[],
    resultados_componentes: [] as any[],
    resultados_vibracao: [] as any[],
    resultados_calor: [] as any[],
    funcoes_ges: "",
    data_avaliacao: "",
    equipamentos_avaliacao: [] as any[],
    tempo_coleta: "",
    unidade_tempo_coleta: "",
    parecer_tecnico: "",
    aposentadoria_especial: "",
  });

  const { data: epiEpcCatalog = [] } = useQuery({
    queryKey: ["epi_epc"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("epi_epc")
        .select("*, epi_epc_riscos(risco_id)")
        .order("nome");
      if (error) throw error;
      return data;
    },
  });

  // Filter EPIs/EPCs by the current risco being evaluated
  const episFiltrados = epiEpcCatalog.filter(
    (item: any) =>
      item.tipo === "EPI" &&
      (item.epi_epc_riscos?.some((r: any) => r.risco_id === riskForm.agente_id) ||
        item.epi_epc_riscos?.length === 0)
  );
  const epcsFiltrados = epiEpcCatalog.filter(
    (item: any) =>
      item.tipo === "EPC" &&
      (item.epi_epc_riscos?.some((r: any) => r.risco_id === riskForm.agente_id) ||
        item.epi_epc_riscos?.length === 0)
  );


  // Step 4
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [templateErrors, setTemplateErrors] = useState<any[]>([]);
  const [templateErrorsOpen, setTemplateErrorsOpen] = useState(false);
  const [validating, setValidating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [documentValidated, setDocumentValidated] = useState(false);
  const [smartErrorModalOpen, setSmartErrorModalOpen] = useState(false);
  const [smartErrors, setSmartErrors] = useState<{ tipo: string; mensagem: string; explicacao: string; correcao: string; severidade: "erro" | "aviso" }[]>([]);

  const { data: templates = [] } = useQuery({
    queryKey: ["templates"],
    queryFn: async () => {
      const { data, error } = await supabase.from("templates").select("id, title, file_path, created_at, is_system").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: setores = [] as any[], isLoading: loadingSetores } = useQuery({
    queryKey: ["setores", empresaId, contratoId],
    queryFn: async (): Promise<any[]> => {
      if (!empresaId) return [];
      let q = (supabase as any).from("setores").select("id, empresa_id, contrato_id, nome_setor, ghe_ges, descricao_ambiente");
      if (independenteLtcat || contratoId === CONTRATO_INDEPENDENTE_SLUG) q = q.is("contrato_id", null).eq("empresa_id", empresaId);
      else if (contratoId) q = q.eq("contrato_id", contratoId);
      else q = q.eq("empresa_id", empresaId);
      const { data, error } = await q;
      if (error) throw error;
      return sortByGes((data as any[]) || []) as any[];
    },
    enabled: !!empresaId,
  });

  const { data: funcoes = [], isLoading: loadingFuncoes } = useQuery({
    queryKey: ["funcoes", empresaId],
    queryFn: async () => {
      if (!empresaId || setores.length === 0) return [];
      const setorIds = setores.map((s: any) => s.id);
      const { data, error } = await supabase.from("funcoes").select("id, setor_id, nome_funcao, cbo_codigo, cbo_descricao, descricao_atividades, expostos").in("setor_id", setorIds).order("nome_funcao");
      if (error) throw error;
      return data;
    },
    enabled: setores.length > 0,
  });

  // ===== Sincronização automática com o módulo Setores e Funções =====
  useSetoresFuncoesSync();


  const { data: catRiscos = [] } = useQuery({
    queryKey: ["riscos-catalog"],
    queryFn: async () => {
      const { data, error } = await supabase.from("riscos").select("id, nome, tipo, codigo_esocial, descricao_esocial, propagacao, tipo_exposicao, fonte_geradora, danos_saude, medidas_controle, tipo_epi, epi_eficaz").order("nome");
      if (error) throw error;
      return data;
    },
  });

  const { data: tecnicas = [] } = useQuery({
    queryKey: ["tecnicas_amostragem"],
    queryFn: async () => {
      const { data, error } = await supabase.from("tecnicas_amostragem").select("id, nome, referencia").order("nome");
      if (error) throw error;
      return data;
    },
  });

  const { data: equipamentos = [] } = useQuery({
    queryKey: ["equipamentos_ho", "wizard-detalhado"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("equipamentos_ho")
        .select("id, nome, marca, tipo, equipamentos_ho_registros(id, numero_serie, marca_modelo, data_calibracao, situacao_operacional)")
        .order("nome");
      if (error) throw error;
      return data;
    },
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
  });

  const { data: pareceresCadastro = [] } = useQuery({
    queryKey: ["pareceres_tecnicos"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("pareceres_tecnicos")
        .select("id, documento, situacao, parecer_tecnico, risco_id");
      if (error) throw error;
      return data || [];
    },
  });

  const { data: unidades = [] } = useQuery({
    queryKey: ["unidades"],
    queryFn: async () => {
      const { data, error } = await supabase.from("unidades").select("id, simbolo, nome").order("simbolo");
      if (error) throw error;
      return data;
    },
  });

  const [savingDraft, setSavingDraft] = useState(false);
  const isPersistingRef = useRef(false);
  const saveQueueRef = useRef(createSerialSaveQueue());
  const durableQueueRef = useRef(createIndexedDbLtcatQueue());
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingProtectedRef = useRef(false);
  const unsavedRef = useRef(false);
  const savingDraftRef = useRef(false);
  savingDraftRef.current = savingDraft;
  // 🛡️ Janela de supressão para evitar que o próprio save dispare a re-hidratação
  // via realtime (que reseta `riscos` e provoca loop de "salvando..." + perda de dados).
  const suppressReloadUntilRef = useRef(0);
  /** Pareceres do risco em finalização — anexados à próxima operação de save. */
  const pendingPareceresRef = useRef<Record<string, unknown>[]>([]);
  const [lastSavedAt, setLastSavedAt] = useState("");
  const [lastSaveMode, setLastSaveMode] = useState<"manual" | "auto" | null>(null);
  // Estado REAL da persistência no banco (não apenas da interface)
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "pending" | "offline" | "syncing" | "conflict" | "error">("idle");
  const [saveError, setSaveError] = useState<string>("");
  const lastSavedFingerprintRef = useRef("");
  const lastCheckpointFingerprintRef = useRef("");


  const buildDraftSnapshot = (overrides: Record<string, any> = {}) => ({
    empresaId: overrides.empresaId ?? overrides.empresa_id ?? empresaId,
    contratoId: overrides.contratoId ?? overrides.contrato_id ?? contratoId,
    selectedTemplate: overrides.selectedTemplate ?? overrides.template_id ?? selectedTemplate,
    responsavel: overrides.responsavel ?? overrides.responsavel_tecnico ?? responsavel,
    crea: overrides.crea ?? crea,
    cargo: overrides.cargo ?? cargo,
    dataElab: overrides.dataElab ?? overrides.data_elaboracao ?? dataElab,
    alteracoesDoc: overrides.alteracoesDoc ?? overrides.alteracoes_documento ?? alteracoesDoc,
    revisoes: overrides.revisoes ?? revisoes,
    step: overrides.step ?? overrides.current_step ?? step,
    riscos: overrides.riscos ?? riscos,
    riskForm: overrides.riskForm ?? riskForm,
    currentRiskSetor: overrides.currentRiskSetor ?? currentRiskSetor,
    editingRiskId: overrides.editingRiskId ?? editingRiskId,
    tipoDocumento,
    // Campos do documento (não entram no draft_snapshot; alimentam o patch)
    status: overrides.status,
    file_path: overrides.file_path,
  });

  const currentDraftSnapshot = useMemo(
    () => buildDraftSnapshot(),
    [
      empresaId,
      contratoId,
      selectedTemplate,
      responsavel,
      crea,
      cargo,
      dataElab,
      alteracoesDoc,
      revisoes,
      step,
      riscos,
      riskForm,
      currentRiskSetor,
      editingRiskId,
      tipoDocumento,
    ],
  );

  const currentDraftFingerprint = useMemo(
    () => JSON.stringify(currentDraftSnapshot),
    [currentDraftSnapshot],
  );
  const currentPersistedFingerprint = useMemo(
    () => stableFingerprint(createLtcatPersistedSnapshot(currentDraftSnapshot)),
    [currentDraftSnapshot],
  );

  const hasUnsavedChanges =
    !!empresaId && currentPersistedFingerprint !== lastSavedFingerprintRef.current;
  unsavedRef.current = hasUnsavedChanges;
  const hasLocalRecoveryChanges =
    !!empresaId && currentDraftFingerprint !== lastCheckpointFingerprintRef.current;

  useEffect(() => {
    if (!docLoaded || !hasUnsavedChanges) return;
    localEditGenerationRef.current += 1;
    loadGuardRef.current.invalidate();
  }, [currentDraftFingerprint, docLoaded, hasUnsavedChanges]);

  const markSnapshotAsSaved = (
    snapshot: Record<string, any>,
    mode: "manual" | "auto" | "load" = "manual",
  ) => {
    lastSavedFingerprintRef.current = stableFingerprint(createLtcatPersistedSnapshot(snapshot));
    lastCheckpointFingerprintRef.current = JSON.stringify(snapshot);
    if (mode === "load") return;
    setLastSaveMode(mode === "auto" ? "auto" : "manual");
    setLastSavedAt(
      new Date().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    );
  };

  const applyRecoveredSnapshot = (snapshot: Record<string, any>) => {
    if (snapshot.empresaId) setEmpresaId(snapshot.empresaId);
    setContratoId(snapshot.contratoId || "");
    setSelectedTemplate(snapshot.selectedTemplate || "");
    setResponsavel(snapshot.responsavel || "");
    setCrea(snapshot.crea || "");
    setCargo(snapshot.cargo || "");
    setDataElab(snapshot.dataElab || "");
    setAlteracoesDoc(snapshot.alteracoesDoc || "");
    setRevisoes(Array.isArray(snapshot.revisoes) ? snapshot.revisoes : []);
    if (typeof snapshot.step === "number") setStep(snapshot.step);
    if (Array.isArray(snapshot.riscos)) setRiscos(snapshot.riscos as RiscoEntry[]);
    if (snapshot.riskForm) setRiskForm(snapshot.riskForm);
    if (snapshot.currentRiskSetor) setCurrentRiskSetor(snapshot.currentRiskSetor);
    setEditingRiskId(snapshot.editingRiskId || null);
  };

  // Aviso ao sair com possíveis alterações não salvas
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!empresaId) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [empresaId]);

  // Load existing document data in edit mode (HIDRATAÇÃO COMPLETA)
  useEffect(() => {
    if (!isEditMode) return;
    if (docLoaded && reloadTick === 0) return;
    // 🛡️ Não re-hidratar enquanto um save está em andamento — evita zerar `riscos`
    // no meio do delete-then-insert e provocar perda de dados/loop.
    if (isPersistingRef.current) return;
    if (Date.now() < suppressReloadUntilRef.current) return;
    const isReload = docLoaded && reloadTick > 0;
    const loadDocument = async () => {
      const requestGeneration = loadGuardRef.current.begin();
      const editGeneration = localEditGenerationRef.current;
      const canApplyResponse = () =>
        loadGuardRef.current.isCurrent(requestGeneration) &&
        localEditGenerationRef.current === editGeneration &&
        !isPersistingRef.current;
      try {
        const initialPendingKey = user?.id && documentoId
          ? pendingOperationKey(user.id, tipoDocumento, documentoId)
          : "";
        const initialPending = initialPendingKey ? await durableQueueRef.current.get(initialPendingKey) : null;
        const { data: doc, error: docErr } = await supabase
          .from("documentos")
          .select("id, empresa_id, contrato_id, template_id, responsavel_tecnico, crea, cargo, data_elaboracao, alteracoes_documento, revisoes, current_step, draft_snapshot, row_version")
          .eq("id", documentoId).single();
        if (docErr || !doc) {
          if (initialPending && canApplyResponse()) {
            setCurrentDraftId(initialPending.documentId);
            currentDraftIdRef.current = initialPending.documentId;
            documentVersionRef.current = initialPending.expectedVersion;
            evaluationBaselineRef.current = createLtcatBaseline([]);
            explicitDeletedEvaluationIdsRef.current = new Set(initialPending.changes.deleteEvaluationIds);
            applyRecoveredSnapshot(initialPending.snapshot);
            pendingProtectedRef.current = true;
            setSaveState(navigator.onLine ? "pending" : "offline");
            setSaveError("Alterações locais protegidas aguardando sincronização.");
            setDocLoaded(true);
            return;
          }
          console.error("📋 [LTCAT EDIT] Documento não encontrado:", docErr);
          toast.error("Documento não encontrado");
          return;
        }
        if (!canApplyResponse()) return;

        const pendingKey = user?.id && documentoId
          ? pendingOperationKey(user.id, tipoDocumento, documentoId)
          : "";
        const pending = pendingKey ? await durableQueueRef.current.get(pendingKey) : null;
        if (!canApplyResponse()) return;
        // draft_snapshot não inclui riscos: igualdade de meta NÃO prova sync concluído.
        // Só descarta fila já marcada como sincronizada (needsSync === false).
        if (pending && pending.needsSync === false) {
          await durableQueueRef.current.removeIfRevision(pending.key, pending.revision);
          pendingProtectedRef.current = false;
        }
        documentVersionRef.current = Number((doc as any).row_version || 1);
        let draftSnapshot: any = null;
        if (!isReload) {
          setCurrentDraftId(doc.id);
          if (doc.empresa_id) setEmpresaId(doc.empresa_id);
          if (doc.template_id) setSelectedTemplate(doc.template_id);
          // contrato_id null + draft "independente" = empresa sem contrato (slug só de UI).
          if ((doc as any).contrato_id) setContratoId((doc as any).contrato_id);
          else if ((doc as any).draft_snapshot?.contratoId === CONTRATO_INDEPENDENTE_SLUG) {
            setContratoId(CONTRATO_INDEPENDENTE_SLUG);
          }
          if ((doc as any).responsavel_tecnico) setResponsavel((doc as any).responsavel_tecnico);
          if ((doc as any).crea) setCrea((doc as any).crea);
          if ((doc as any).cargo) setCargo((doc as any).cargo);
          if ((doc as any).data_elaboracao) setDataElab((doc as any).data_elaboracao);
          if ((doc as any).alteracoes_documento) setAlteracoesDoc((doc as any).alteracoes_documento);
          if (Array.isArray((doc as any).revisoes) && (doc as any).revisoes.length) setRevisoes((doc as any).revisoes);
          if (typeof (doc as any).current_step === "number") setStep((doc as any).current_step);

          draftSnapshot = (doc as any).draft_snapshot;
        }

        // O documento é a fronteira definitiva de persistência. Nunca carregar o
        // conjunto inteiro da empresa, pois isso mistura documentos independentes.
        const { data: avaliacoes = [], error: avErr } = await supabase
          .from("ltcat_avaliacoes")
          .select("*")
          .eq("documento_id", documentoId)
          .order("created_at", { ascending: true });
        if (avErr) throw avErr;

        if (avaliacoes.length === 0) {
          if (!canApplyResponse()) return;
          evaluationBaselineRef.current = createLtcatBaseline([]);
          console.log("📋 [LTCAT EDIT] Documento sem avaliações:", doc);
          const emptySnapshot = draftSnapshot && typeof draftSnapshot === "object"
              ? draftSnapshot
              : buildDraftSnapshot({
                  empresaId: doc.empresa_id || "",
                  contratoId: (doc as any).contrato_id
                    || ((doc as any).draft_snapshot?.contratoId === CONTRATO_INDEPENDENTE_SLUG
                      ? CONTRATO_INDEPENDENTE_SLUG
                      : ""),
                  selectedTemplate: doc.template_id || "",
                  responsavel: (doc as any).responsavel_tecnico || "",
                  crea: (doc as any).crea || "",
                  cargo: (doc as any).cargo || "",
                  dataElab: (doc as any).data_elaboracao || "",
                  alteracoesDoc: (doc as any).alteracoes_documento || "",
                  revisoes: (doc as any).revisoes || [],
                  step: typeof (doc as any).current_step === "number" ? (doc as any).current_step : 0,
                  riscos: [],
                });
          const hydration = resolveLtcatHydration([], pending, (doc as any).draft_snapshot);
          if (hydration.discardPending && pending) {
            await durableQueueRef.current.removeIfRevision(pending.key, pending.revision);
            pendingProtectedRef.current = false;
          }
          if (hydration.usePendingUi && pending && operationNeedsSync(pending)) {
            applyRecoveredSnapshot({ ...pending.snapshot, riscos: hydration.riscos });
            explicitDeletedEvaluationIdsRef.current = new Set(pending.changes.deleteEvaluationIds);
            pendingProtectedRef.current = true;
            setSaveState(Number((doc as any).row_version || 1) === pending.expectedVersion ? "pending" : "conflict");
            setSaveError(Number((doc as any).row_version || 1) === pending.expectedVersion
              ? "Alterações locais protegidas aguardando sincronização."
              : "Existe uma versão mais recente no banco. Suas alterações locais foram preservadas.");
            lastSavedFingerprintRef.current = stableFingerprint(createLtcatPersistedSnapshot(emptySnapshot));
          } else {
            explicitDeletedEvaluationIdsRef.current.clear();
            if (Array.isArray(emptySnapshot.riscos)) setRiscos(emptySnapshot.riscos as RiscoEntry[]);
            if (emptySnapshot.riskForm) setRiskForm(emptySnapshot.riskForm);
            if (emptySnapshot.currentRiskSetor) setCurrentRiskSetor(emptySnapshot.currentRiskSetor);
            markSnapshotAsSaved(emptySnapshot, "load");
          }
          setDocLoaded(true);
          return;
        }

        const avIds = avaliacoes.map(a => a.id);

        // Carregar todos os subdados em paralelo
        const [
          { data: componentes = [] },
          { data: calor = [] },
          { data: vibracao = [] },
          { data: resultados = [] },
          { data: equipamentosAvDb = [] },
          { data: epiEpc = [] },
        ] = await Promise.all([
          supabase.from("ltcat_av_componentes").select("*").in("avaliacao_id", avIds),
          supabase.from("ltcat_av_calor").select("*").in("avaliacao_id", avIds),
          supabase.from("ltcat_av_vibracao").select("*").in("avaliacao_id", avIds),
          supabase.from("ltcat_av_resultados").select("*").in("avaliacao_id", avIds),
          supabase.from("ltcat_av_equipamentos").select("*").in("avaliacao_id", avIds),
          supabase.from("ltcat_av_epi_epc").select("*").in("avaliacao_id", avIds),
        ]);

        const byAv = (rows: any[] | null) => {
          const m: Record<string, any[]> = {};
          (rows || []).forEach(r => { (m[r.avaliacao_id] ||= []).push(r); });
          return m;
        };
        const compByAv = byAv(componentes);
        const calorByAv = byAv(calor);
        const vibByAv  = byAv(vibracao);
        const resByAv  = byAv(resultados);
        const eqByAv   = byAv(equipamentosAvDb);
        const epiByAv: Record<string, any> = {};
        (epiEpc || []).forEach((r: any) => { epiByAv[r.avaliacao_id] = r; });

        // HIDRATAÇÃO: buscar nomes de setores, funções e agentes referenciados
        const setorIdsRef = Array.from(new Set(avaliacoes.map(a => a.setor_id).filter(Boolean)));
        const funcaoIdsRef = Array.from(new Set(avaliacoes.map(a => a.funcao_id).filter(Boolean)));
        const agenteIdsRef = Array.from(new Set(avaliacoes.map(a => a.agente_id).filter(Boolean)));

        const [setoresHidrat, funcoesHidrat, agentesHidrat] = await Promise.all([
          setorIdsRef.length
            ? supabase.from("setores").select("id, nome_setor, ghe_ges").in("id", setorIdsRef)
            : Promise.resolve({ data: [] as any[] }),
          funcaoIdsRef.length
            ? supabase.from("funcoes").select("id, nome_funcao").in("id", funcaoIdsRef)
            : Promise.resolve({ data: [] as any[] }),
          agenteIdsRef.length
            ? supabase.from("riscos").select("id, nome, tipo").in("id", agenteIdsRef)
            : Promise.resolve({ data: [] as any[] }),
        ]);

        const setorMap = new Map<string, any>((setoresHidrat.data || []).map((s: any) => [s.id, s]));
        const funcaoMap = new Map<string, any>((funcoesHidrat.data || []).map((f: any) => [f.id, f]));
        const agenteMap = new Map<string, any>((agentesHidrat.data || []).map((a: any) => [a.id, a]));

        // Hidrata também funções dentro dos resultados detalhados (que têm funcao_id)
        const allFuncIdsExtra = new Set<string>();
        [...resultados, ...componentes, ...calor, ...vibracao].forEach((r: any) => {
          if (r.funcao_id) allFuncIdsExtra.add(r.funcao_id);
        });
        const missingFuncIds = Array.from(allFuncIdsExtra).filter(id => !funcaoMap.has(id));
        if (missingFuncIds.length) {
          const { data: extraFuncs } = await supabase
            .from("funcoes").select("id, nome_funcao").in("id", missingFuncIds);
          (extraFuncs || []).forEach((f: any) => funcaoMap.set(f.id, f));
        }

        const hydrateRow = (r: any) => {
          const hydrated = hydrateResultadoEquipamento(r, equipamentos as any[]);
          return {
            ...hydrated,
            funcao_nome: hydrated.funcao_nome || funcaoMap.get(hydrated.funcao_id)?.nome_funcao || "",
          };
        };

        const loadedRiscos = avaliacoes.map((av: any) => {
          const epi = epiByAv[av.id] || {};
          const setor = setorMap.get(av.setor_id);
          const funcao = funcaoMap.get(av.funcao_id);
          const agente = agenteMap.get(av.agente_id);
          return {
            id: av.id,
            ficha_tecnica_resultado_id: av.ficha_tecnica_resultado_id || "",
            setor_id: av.setor_id || "",
            setor_nome: setor?.nome_setor || "Setor não informado",
            funcoes_ges: av.funcoes_ges || "",
            data_avaliacao: av.data_avaliacao || "",
            items: [{
              // O item representa exatamente a linha-pai no banco.
              id: av.id,
              colaborador: av.colaborador || "",
              funcao_id: av.funcao_id || "",
              funcao_nome: funcao?.nome_funcao || "",
            }],
            tipo_avaliacao: av.tipo_avaliacao || "qualitativa",
            tipo_agente: av.tipo_agente || agente?.tipo || "",
            agente_id: av.agente_id || "",
            agente_nome: agente?.nome || "",
            codigo_esocial: av.codigo_esocial || "",
            descricao_esocial: av.descricao_esocial || "",
            propagacao: av.propagacao || "",
            tipo_exposicao: av.tipo_exposicao || "",
            fonte_geradora: av.fonte_geradora || "",
            danos_saude: av.danos_saude || "",
            medidas_controle: av.medidas_controle || "",
            descricao_tecnica: descricaoTecnicaGravada(av, [...(resByAv[av.id] || []), ...(compByAv[av.id] || [])]),
            tecnica_id: av.tecnica_id || "",
            equipamento_id: av.equipamento_id || "",
            resultado: av.resultado?.toString() || "",
            unidade_resultado_id: av.unidade_resultado_id || "",
            limite_tolerancia: av.limite_tolerancia?.toString() || "",
            unidade_limite_id: av.unidade_limite_id || "",
            tempo_coleta: av.tempo_coleta || "",
            unidade_tempo_coleta: av.unidade_tempo_coleta || "",
            parecer_tecnico: av.parecer_tecnico || "",
            aposentadoria_especial: av.aposentadoria_especial || "",
            resultados_detalhados: (resByAv[av.id] || []).map(r => hydrateRow({ ...r, id: r.id })),
            resultados_componentes: (() => {
              // Uma amostra por avaliação: mesmo colaborador/data/valores em outras
              // avaliações permanecem linhas independentes (não colapsar por nome).
              const flat = (compByAv[av.id] || []).map(r => hydrateRow({ ...r, id: r.id }));
              if (!flat.length) return [];
              const head = flat[0];
              const componentes = flat.flatMap((r: any) => {
                const compNome = (r.componente || "").toString();
                const compRes = r.resultado;
                const compLT = r.limite_tolerancia;
                if (!compNome && (compRes == null || compRes === "") && (compLT == null || compLT === "")) return [];
                return [{
                  id: r.id || crypto.randomUUID(),
                  componente: compNome,
                  cas: r.cas || "",
                  resultado: compRes ?? "",
                  unidade_resultado_id: r.unidade_resultado_id || "",
                  limite_tolerancia: compLT ?? "",
                  unidade_limite_id: r.unidade_limite_id || "",
                  tempo_coleta: r.tempo_coleta || "",
                  unidade_tempo_coleta: r.unidade_tempo_coleta || "",
                  dose_percentual: r.dose_percentual ?? "",
                  situacao: r.situacao || "",
                  cod_gfip: r.cod_gfip || "",
                  amostrador: r.amostrador || "",
                }];
              });
              return [{
                id: av.id,
                colaborador: head.colaborador || av.colaborador || "",
                funcao_id: head.funcao_id || av.funcao_id || "",
                funcao_nome: head.funcao_nome || funcao?.nome_funcao || "",
                data_avaliacao: head.data_avaliacao || av.data_avaliacao || "",
                cod_gfip: head.cod_gfip || "",
                numero_serie_bomba: head.numero_serie_bomba || "",
                amostrador: head.amostrador || "",
                descricao_avaliacao: head.descricao_avaliacao || "",
                componentes,
              }];
            })(),
            resultados_vibracao: (vibByAv[av.id] || []).map(r => hydrateRow({ ...r, id: r.id })),
              resultados_calor: (calorByAv[av.id] || []).map(r => {
              const _eqCat = (equipamentos as any[]).find((e: any) => e.id === (r as any).equipamento_id);
              const _ibutg = (r as any).ibutg_resultado ?? ((r as any).ibutg_medido != null ? String((r as any).ibutg_medido) : "");
              const _limite = (r as any).ibutg_limite != null ? String((r as any).ibutg_limite) : "";
              return hydrateRow({
                ...r,
                id: r.id,
                ibutg_resultado: _ibutg,
                // Repopula os campos do formulário (Exposição / Limite) a partir do banco
                exposicao: (r as any).exposicao ?? _ibutg,
                limite_tolerancia: (r as any).limite_tolerancia ?? _limite,
                equipamento_nome: getEquipamentoDisplayName(_eqCat) || "",
                numero_serie_equipamento:
                  (r as any).numero_serie_equipamento ||
                  _eqCat?.equipamentos_ho_registros?.[0]?.numero_serie || "",
              });
            }),

            equipamentos_avaliacao: (eqByAv[av.id] || []).map(r => {
              // Back-populate equipamento_id e registro_id a partir do catálogo
              // 1) tenta match por nome do equipamento; 2) fallback por número de série
              let eqCat = (equipamentos as any[]).find((e: any) => {
                const nome = getEquipamentoDisplayName(e);
                return nome && r.nome_equipamento && nome === r.nome_equipamento;
              });
              if (!eqCat && r.serie_equipamento) {
                eqCat = (equipamentos as any[]).find((e: any) =>
                  (e.equipamentos_ho_registros || []).some((rg: any) => rg.numero_serie === r.serie_equipamento)
                );
              }
              const reg = eqCat?.equipamentos_ho_registros?.find(
                (rg: any) => rg.numero_serie && rg.numero_serie === r.serie_equipamento
              );
              return {
                ...r,
                id: r.id,
                equipamento_id: eqCat?.id || "",
                registro_id: reg?.id || "",
                nome_equipamento: r.nome_equipamento || getEquipamentoDisplayName(eqCat) || "",
                modelo_equipamento: r.modelo_equipamento || reg?.marca_modelo || "",
                serie_equipamento: r.serie_equipamento || reg?.numero_serie || "",
                data_calibracao: r.data_calibracao || reg?.data_calibracao || "",
                data_avaliacao: r.data_avaliacao || "",
              };
            }),
            epi_id: epi.epi_id || "",
            epi_epc_id: epi.id || "",
            epi_ca: epi.epi_ca || "",
            epi_atenuacao: epi.epi_atenuacao || "",
            epi_eficaz: epi.epi_eficaz || "",
            epc_id: epi.epc_id || "",
            epc_eficaz: epi.epc_eficaz || "",
          } as RiscoEntry;
        });

        if (!canApplyResponse()) return;

        evaluationBaselineRef.current = createLtcatBaseline(buildAvaliacoesPayload(loadedRiscos));
        explicitDeletedEvaluationIdsRef.current.clear();

        console.log("📋 [LTCAT EDIT DATA]", { doc, avaliacoes: avaliacoes.length, loadedRiscos });
        console.log("📦 [RASCUNHO CARREGADO]", {
          setores: loadedRiscos.map(r => ({
            setor_id: r.setor_id,
            setor_nome: r.setor_nome,
            agente_nome: r.agente_nome,
            funcoes: r.items.map(i => ({ funcao_id: i.funcao_id, funcao_nome: i.funcao_nome })),
          })),
        });
        const loadedSnapshot = buildDraftSnapshot({
          empresaId: doc.empresa_id || "",
          contratoId: (doc as any).contrato_id
            || ((doc as any).draft_snapshot?.contratoId === CONTRATO_INDEPENDENTE_SLUG
              ? CONTRATO_INDEPENDENTE_SLUG
              : ""),
          selectedTemplate: doc.template_id || "",
          responsavel: (doc as any).responsavel_tecnico || "",
          crea: (doc as any).crea || "",
          cargo: (doc as any).cargo || "",
          dataElab: (doc as any).data_elaboracao || "",
          alteracoesDoc: (doc as any).alteracoes_documento || "",
          revisoes: (doc as any).revisoes || [],
          step: typeof (doc as any).current_step === "number" ? (doc as any).current_step : 0,
          riscos: loadedRiscos,
        });
        const hydration = resolveLtcatHydration(loadedRiscos, pending, (doc as any).draft_snapshot);
        if (hydration.discardPending && pending) {
          await durableQueueRef.current.removeIfRevision(pending.key, pending.revision);
          pendingProtectedRef.current = false;
        }
        let syncPendingAfterLoad = false;
        if (hydration.usePendingUi && pending && operationNeedsSync(pending)) {
          // Mostra mescla (banco + fila) sem apagar o PostgreSQL; sync em seguida confirma no banco.
          applyRecoveredSnapshot({ ...pending.snapshot, riscos: hydration.riscos as RiscoEntry[] });
          explicitDeletedEvaluationIdsRef.current = new Set(pending.changes.deleteEvaluationIds);
          pendingProtectedRef.current = true;
          const versaoOk = Number((doc as any).row_version || 1) === pending.expectedVersion;
          setSaveState(versaoOk ? "pending" : "conflict");
          setSaveError(versaoOk
            ? "Alterações locais protegidas aguardando sincronização."
            : "Existe uma versão mais recente no banco. Suas alterações locais foram preservadas.");
          lastSavedFingerprintRef.current = stableFingerprint(createLtcatPersistedSnapshot(loadedSnapshot));
          syncPendingAfterLoad = versaoOk && typeof navigator !== "undefined" && navigator.onLine;
        } else {
          setRiscos(hydration.riscos as RiscoEntry[]);
          markSnapshotAsSaved({
            ...loadedSnapshot,
            riscos: hydration.riscos,
          }, "load");
        }
        setDocLoaded(true);
        if (syncPendingAfterLoad) {
          void handleSaveDraft(true, { riscos: hydration.riscos }, true);
        }
        if (isReload) {
          console.log(`🔄 [LISTAGEM] Re-hidratada com ${loadedRiscos.length} avaliação(ões) do banco`);
        } else {
          toast.success(`${loadedRiscos.length} avaliação(ões) carregada(s) para edição`);
        }
      } catch (err) {
        console.error("📋 [LTCAT EDIT] Erro ao carregar:", err);
        if (!isReload) toast.error("Erro ao carregar documento para edição");
      }
    };
    loadDocument();
  }, [isEditMode, documentoId, docLoaded, reloadTick, user?.id]);

  // 🔄 Re-hidratar Listagem ao retornar para etapa, focar na aba ou detectar
  // mudanças em tempo real (dados criados em outro dispositivo com o mesmo login).
  useEffect(() => {
    if (!isEditMode || !documentoId || !empresaId) return;
    const trigger = () => {
      // Não substitui edição local, gravação em andamento nem fila ainda não confirmada.
      if (!podeReidratarLtcat({
        persisting: isPersistingRef.current,
        unsaved: unsavedRef.current,
        pendingProtected: pendingProtectedRef.current,
      })) return;
      if (Date.now() < suppressReloadUntilRef.current) return;
      if (reloadDebounceRef.current) clearTimeout(reloadDebounceRef.current);
      reloadDebounceRef.current = setTimeout(() => setReloadTick(t => t + 1), 500);
    };

    const onFocus = () => trigger();
    const onVisibility = () => { if (document.visibilityState === "visible") trigger(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    // Realtime: qualquer mudança nas avaliações da empresa força refetch
    const channel = supabase.channel(`ltcat-listagem-sync-${documentoId}`);
    [
      "ltcat_avaliacoes",
      "ltcat_av_componentes",
      "ltcat_av_calor",
      "ltcat_av_vibracao",
      "ltcat_av_resultados",
      "ltcat_av_equipamentos",
      "ltcat_av_epi_epc",
      "setores",
      "funcoes",
    ].forEach(table => {
      (channel as any).on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => trigger()
      );
    });
    channel.subscribe();

    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      if (reloadDebounceRef.current) clearTimeout(reloadDebounceRef.current);
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditMode, documentoId, empresaId, step]);

  const funcoesBySetor = (setorId: string) => funcoes.filter((f: any) => f.setor_id === setorId);

  const openRiskModal = (setor: any, editRisk?: RiscoEntry) => {
    setCurrentRiskSetor(setor);
    if (editRisk) {
      const siblings = riscos.filter((r) => buildRiskGroupKey(r) === buildRiskGroupKey(editRisk));
      const group = siblings.length > 0 ? siblings : [editRisk];
      const primary = group.find((r) => r.id === editRisk.id) || group[0];
      editingSiblingIdsRef.current = group.map((r) => r.id).filter(Boolean);
      setEditingRiskId(primary.id);
      setRiskForm({
        items: group.flatMap((r) => r.items || []).map((i) => ({
          id: i.id as `${string}-${string}-${string}-${string}-${string}`,
          colaborador: i.colaborador,
          funcao_id: i.funcao_id,
          funcao_nome: i.funcao_nome,
        })),
        tipo_avaliacao: primary.tipo_avaliacao,
        tipo_agente: primary.tipo_agente,
        agente_id: primary.agente_id,
        agente_nome: primary.agente_nome,
        codigo_esocial: primary.codigo_esocial,
        descricao_esocial: primary.descricao_esocial,
        propagacao: primary.propagacao,
        tipo_exposicao: primary.tipo_exposicao,
        fonte_geradora: primary.fonte_geradora,
        danos_saude: primary.danos_saude,
        medidas_controle: primary.medidas_controle,
        descricao_tecnica: primary.descricao_tecnica,
        tecnica_id: primary.tecnica_id,
        equipamento_id: primary.equipamento_id,
        resultado: primary.resultado,
        unidade_resultado_id: primary.unidade_resultado_id,
        limite_tolerancia: primary.limite_tolerancia,
        unidade_limite_id: primary.unidade_limite_id,
        resultados_detalhados: group.flatMap((r) => r.resultados_detalhados || []),
        resultados_componentes: group.flatMap((r) => r.resultados_componentes || []),
        resultados_vibracao: group.flatMap((r) => r.resultados_vibracao || []),
        resultados_calor: group.flatMap((r) => r.resultados_calor || []),
        funcoes_ges: primary.funcoes_ges || "",
        data_avaliacao: primary.data_avaliacao || "",
        equipamentos_avaliacao: group.flatMap((r) => r.equipamentos_avaliacao || []),
        tempo_coleta: (primary as any).tempo_coleta || "",
        unidade_tempo_coleta: (primary as any).unidade_tempo_coleta || "",
        parecer_tecnico: primary.parecer_tecnico || "",
        aposentadoria_especial: primary.aposentadoria_especial || "",
        epi_epc_id: primary.epi_epc_id || "",
        nen_calc: (primary as any).nen_calc,
        quimico_calc: (primary as any).quimico_calc,
      } as any);
      setEpiEpcRiskForm({
        epi_id: primary.epi_id || "",
        epi_ca: primary.epi_ca || "",
        epi_atenuacao: primary.epi_atenuacao || "",
        epi_eficaz: primary.epi_eficaz || "",
        epc_id: primary.epc_id || "",
        epc_eficaz: primary.epc_eficaz || "",
      });
      setTempCalorRows(group.flatMap((r) => r.resultados_calor || []));
      setTempVibracaoRows(group.flatMap((r) => r.resultados_vibracao || []));
      setTempFuncaoRows(group.flatMap((r) => r.resultados_componentes || []));
    } else {
      editingSiblingIdsRef.current = [];
      setEditingRiskId(null);
      // PERSISTÊNCIA: pré-preencher Funções do GES com o valor já salvo no setor
      const setorIdAtual = setor?.id;
      const existingGes = riscos.find(r => r.setor_id === setorIdAtual && r.funcoes_ges)?.funcoes_ges || "";
      setRiskForm({
        items: [{ id: crypto.randomUUID(), colaborador: "", funcao_id: "", funcao_nome: "" }],
        tipo_avaliacao: "qualitativa",
        tipo_agente: "",
        agente_id: "",
        agente_nome: "",
        codigo_esocial: "",
        descricao_esocial: "",
        propagacao: "",
        tipo_exposicao: "",
        fonte_geradora: "",
        danos_saude: "",
        medidas_controle: "",
        descricao_tecnica: "",
        tecnica_id: "",
        equipamento_id: "",
        resultado: "",
        unidade_resultado_id: "",
        limite_tolerancia: "",
        unidade_limite_id: "",
        resultados_detalhados: [],
        resultados_componentes: [],
        resultados_vibracao: [],
        resultados_calor: [],
        funcoes_ges: existingGes,
        data_avaliacao: "",
        equipamentos_avaliacao: [],
        tempo_coleta: "",
        unidade_tempo_coleta: "",
        parecer_tecnico: "",
        aposentadoria_especial: "",
        epi_epc_id: "",
      });
      setEpiEpcRiskForm({
        epi_id: "",
        epi_ca: "",
        epi_atenuacao: "",
        epi_eficaz: "",
        epc_id: "",
        epc_eficaz: "",
      });
      setTempCalorRows([]);
      setTempVibracaoRows([]);
      setTempFuncaoRows([]);
    }
    setRiskDialogOpen(true);
  };

  const handleAgentSelect = (agentId: string) => {
    const agent = catRiscos.find((r: any) => r.id === agentId);
    if (agent) {
      setRiskForm({
        ...riskForm,
        agente_id: agentId,
        // Periculosidade: tipo_agente é sempre "Acidente"
        tipo_agente: isPericulosidade ? "Acidente" : (agent.tipo || ""),
        agente_nome: agent.nome || "",
        codigo_esocial: agent.codigo_esocial || "",
        descricao_esocial: agent.descricao_esocial || "",
        propagacao: agent.propagacao?.join(", ") || "",
        tipo_exposicao: agent.tipo_exposicao || "",
        fonte_geradora: agent.fonte_geradora || "",
        danos_saude: agent.danos_saude || "",
        medidas_controle: agent.medidas_controle || "",
      });
    }
  };

  const addItemBlock = () => {
    setRiskForm({
      ...riskForm,
      items: [...riskForm.items, { id: crypto.randomUUID(), colaborador: "", funcao_id: "", funcao_nome: "" }]
    });
  };

  const updateItemBlock = (index: number, field: string, value: string) => {
    const newItems = [...riskForm.items];
    if (field === "funcao_id") {
      const fn = funcoes.find((f: any) => f.id === value);
      newItems[index] = { ...newItems[index], [field]: value, funcao_nome: fn?.nome_funcao || "" };
    } else {
      newItems[index] = { ...newItems[index], [field]: value };
    }
    setRiskForm({ ...riskForm, items: newItems });
  };

  const handleSaveRisk = async (inlineResults?: any[], inlineComponentes?: any[], inlineVibracao?: any[], inlineCalor?: any[]) => {
    if (!riskForm.agente_id) {
      toast.error("Selecione um agente");
      return;
    }

    const agent = catRiscos.find((r: any) => r.id === riskForm.agente_id);
    const tipoAgenteStr = (riskForm.tipo_agente || "").toLowerCase();
    const isFisico = tipoAgenteStr.includes("físi") || tipoAgenteStr.includes("fisi");
    const isComponentes = isAgentComponentes(riskForm.agente_nome || "", riskForm.tipo_agente || "", riskForm.tipo_avaliacao || "");

    const isQualitative = !isComponentes && (riskForm.tipo_avaliacao === "qualitativa" ||
      tipoAgenteStr.includes("biológic") || tipoAgenteStr.includes("biologic") ||
      tipoAgenteStr.includes("químicos - qualitat") || tipoAgenteStr.includes("quimicos - qualitat") ||
      tipoAgenteStr.includes("radiação não ionizante") || tipoAgenteStr.includes("radiacao nao ionizante") ||
      tipoAgenteStr.includes("frio"));

    let finalItems = riskForm.items;
    let finalResultados = riskForm.resultados_detalhados;
    let finalComponentes = riskForm.resultados_componentes || [];
    let finalVibracao = riskForm.resultados_vibracao || [];
    let finalCalor = riskForm.resultados_calor || [];

    const isVib = isAgentVibracao(riskForm.agente_nome || "");
    const isCalor = isAgentCalor(riskForm.agente_nome || "");

    if (isCalor) {
      if (inlineCalor) finalCalor = inlineCalor;
      if (!finalCalor || finalCalor.length === 0) {
        toast.error("Adicione ao menos um resultado de calor");
        return;
      }
      if (finalCalor.some(r => !r.colaborador || !r.funcao_id)) {
        toast.error("Preencha colaborador e função em todos os registros");
        return;
      }
      finalCalor = finalCalor.map((r) => ({ ...r, id: r.id || crypto.randomUUID() }));
      finalItems = finalCalor.map((r) => ({
        // Mantém o id do resultado para não regenerar UUIDs a cada save.
        id: r.id,
        colaborador: r.colaborador,
        funcao_id: r.funcao_id,
        funcao_nome: r.funcao_nome,
      }));
    } else if (isVib) {
      if (inlineVibracao) finalVibracao = inlineVibracao;

      if (!finalVibracao || finalVibracao.length === 0) {
        toast.error("Adicione ao menos um resultado de vibração");
        return;
      }
      if (finalVibracao.some(r => !r.colaborador || !r.funcao_id)) {
        toast.error("Preencha colaborador e função em todos os registros");
        return;
      }
      finalVibracao = finalVibracao.map((r) => ({ ...r, id: r.id || crypto.randomUUID() }));
      finalItems = finalVibracao.map((r) => ({
        id: r.id,
        colaborador: r.colaborador,
        funcao_id: r.funcao_id,
        funcao_nome: r.funcao_nome,
      }));
    } else if (isComponentes) {
      if (inlineComponentes) finalComponentes = inlineComponentes;
      if (!finalComponentes || finalComponentes.length === 0) {
        toast.error("Adicione ao menos uma função com componentes avaliados");
        return;
      }
      if (finalComponentes.some(r => !r.colaborador || !r.funcao_id || !r.componentes?.length)) {
        toast.error("Preencha colaborador, função e ao menos um componente em cada linha");
        return;
      }
      finalComponentes = finalComponentes.map((r) => ({ ...r, id: r.id || crypto.randomUUID() }));
      finalItems = finalComponentes.map((r) => ({
        id: r.id,
        colaborador: r.colaborador,
        funcao_id: r.funcao_id,
        funcao_nome: r.funcao_nome,
      }));
    } else if (isQualitative) {
      if (!riskForm.descricao_tecnica?.trim()) {
        toast.error("Preencha a Descrição da Avaliação Técnica");
        return;
      }
      if (riskForm.items.some(item => !item.colaborador || !item.funcao_id)) {
        toast.error("Preencha todos os colaboradores e funções na Seção 1");
        return;
      }
      finalResultados = [];
    } else {
      if (isFisico) {
        if (inlineResults) {
          finalResultados = inlineResults;
        }
        if (!finalResultados || finalResultados.length === 0) {
          toast.error("Adicione ao menos um resultado");
          return;
        }
        if (finalResultados.some(r => !r.colaborador || !r.funcao_id || !r.resultado || !r.unidade_resultado_id)) {
          toast.error("Preencha todos os campos obrigatórios nos resultados");
          return;
        }
        // Mesmo colaborador, data e valor iguais: cada linha recebe id próprio e permanece independente.
        finalResultados = finalResultados.map((r) => ({ ...r, id: r.id || crypto.randomUUID() }));
        finalItems = finalResultados.map((r) => ({
          id: r.id,
          colaborador: r.colaborador,
          funcao_id: r.funcao_id,
          funcao_nome: r.funcao_nome
        }));
      } else {
        if (riskForm.items.some(item => !item.colaborador || !item.funcao_id)) {
          toast.error("Preencha todos os colaboradores e funções na Seção 1");
          return;
        }
      }
    }

    // ------------------------------------------------------------
    // SEÇÃO 7 OBRIGATÓRIA: Parecer Técnico + Aposentadoria Especial
    // ------------------------------------------------------------
    if (!riskForm.parecer_tecnico?.trim()) {
      toast.error("Preencha o parecer técnico antes de finalizar este risco.");
      document.getElementById("secao-7-parecer")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!riskForm.aposentadoria_especial) {
      toast.error("Selecione a conclusão sobre aposentadoria especial.");
      document.getElementById("secao-7-parecer")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    // Duplicidade de colaborador + função + data + resultado é PERMITIDA
    // (inclusive dentro do mesmo risco) — cada registro permanece independente.

    const riskBase = {
      setor_id: currentRiskSetor.id,
      setor_nome: currentRiskSetor.nome_setor,
      tipo_avaliacao: riskForm.tipo_avaliacao,
      tipo_agente: riskForm.tipo_agente,
      agente_id: riskForm.agente_id,
      agente_nome: agent?.nome || "",
      codigo_esocial: riskForm.codigo_esocial,
      descricao_esocial: riskForm.descricao_esocial,
      propagacao: riskForm.propagacao,
      tipo_exposicao: riskForm.tipo_exposicao,
      fonte_geradora: riskForm.fonte_geradora,
      danos_saude: riskForm.danos_saude,
      medidas_controle: riskForm.medidas_controle,
      descricao_tecnica: riskForm.descricao_tecnica,
      tecnica_id: riskForm.tecnica_id,
      equipamento_id: riskForm.equipamento_id,
      resultado: riskForm.resultado,
      unidade_resultado_id: riskForm.unidade_resultado_id,
      limite_tolerancia: riskForm.limite_tolerancia,
      unidade_limite_id: riskForm.unidade_limite_id,
      resultados_detalhados: finalResultados,
      resultados_componentes: finalComponentes,
      resultados_vibracao: finalVibracao,
      resultados_calor: finalCalor,
      epi_id: epiEpcRiskForm.epi_id,
      epi_epc_id: (riskForm as any).epi_epc_id || "",
      epi_ca: epiEpcRiskForm.epi_ca,
      epi_atenuacao: epiEpcRiskForm.epi_atenuacao,
      epi_eficaz: epiEpcRiskForm.epi_eficaz,
      epc_id: epiEpcRiskForm.epc_id,
      epc_eficaz: epiEpcRiskForm.epc_eficaz,
      funcoes_ges: riskForm.funcoes_ges,
      data_avaliacao: riskForm.data_avaliacao,
      equipamentos_avaliacao: riskForm.equipamentos_avaliacao,
      tempo_coleta: riskForm.tempo_coleta,
      unidade_tempo_coleta: riskForm.unidade_tempo_coleta,
      parecer_tecnico: riskForm.parecer_tecnico,
      aposentadoria_especial: riskForm.aposentadoria_especial,
      nen_calc: (riskForm as any).nen_calc,
      quimico_calc: (riskForm as any).quimico_calc,
    };

    // Cada pessoa/medição é uma avaliação independente. Nunca manter várias
    // linhas do banco escondidas dentro de um único objeto da interface.
    // Cada medição (ruído/vibração/calor/componentes) vira uma avaliação.
    // Associar filhos pelo id da linha — NÃO por colaborador+função, senão os N
    // resultados se replicam em N avaliações com o mesmo UUID e o save falha
    // (ON CONFLICT) a partir de ~5+ linhas.
    const splitFromMeasurements = Boolean(isFisico || isVib || isCalor || isComponentes);
    const newRisks: RiscoEntry[] = finalItems.map((item) => {
      const owns = (row: any) => {
        if (row?.id && item.id && row.id === item.id) return true;
        if (splitFromMeasurements) return false;
        return buildPessoaFuncaoKey(row) === buildPessoaFuncaoKey(item);
      };
      return {
        ...riskBase,
        id: item.id,
        // Cada avaliação tem sua própria linha epi_epc (unique por avaliacao_id).
        epi_epc_id: "",
        items: [item],
        resultados_detalhados: (finalResultados || []).filter(owns),
        resultados_componentes: (finalComponentes || []).filter(owns),
        resultados_vibracao: (finalVibracao || []).filter(owns),
        resultados_calor: (finalCalor || []).filter(owns),
      } as RiscoEntry;
    });

    try {
      const previousRiscos = riscos;
      const novoGes = (riskForm.funcoes_ges || "").trim();
      let nextRiscos: RiscoEntry[] = [];
      if (editingRiskId) {
        const editingGroupKey = buildRiskGroupKey({
          setor_id: currentRiskSetor.id,
          agente_id: riskForm.agente_id,
          tipo_avaliacao: riskForm.tipo_avaliacao,
          tipo_agente: riskForm.tipo_agente,
          tecnica_id: riskForm.tecnica_id,
          tipo_exposicao: riskForm.tipo_exposicao,
          descricao_tecnica: riskForm.descricao_tecnica,
        });
        const siblingIds = new Set(
          (editingSiblingIdsRef.current.length > 0
            ? editingSiblingIdsRef.current
            : [editingRiskId]
          ).filter(Boolean),
        );
        // Remove todas as avaliações irmãs do cartão e reinsere as linhas atuais
        // (aceita N resultados com o mesmo colaborador/data/valor).
        const kept = riscos.filter((r) => {
          if (siblingIds.has(r.id)) return false;
          if (buildRiskGroupKey(r) === editingGroupKey) return false;
          return true;
        }).map((r) => (
          novoGes && r.setor_id === currentRiskSetor.id ? { ...r, funcoes_ges: novoGes } : r
        ));
        const removedIds = riscos
          .filter((r) => siblingIds.has(r.id) || buildRiskGroupKey(r) === editingGroupKey)
          .map((r) => r.id)
          .filter((id) => id && !newRisks.some((nr) => nr.id === id));
        removedIds.forEach((id) => explicitDeletedEvaluationIdsRef.current.add(id));
        nextRiscos = [...kept, ...newRisks];
        setRiscos(nextRiscos);
        editingSiblingIdsRef.current = newRisks.map((r) => r.id).filter(Boolean);
      } else {
        const propagated = novoGes
          ? riscos.map(r => r.setor_id === currentRiskSetor.id ? { ...r, funcoes_ges: novoGes } : r)
          : riscos;
        nextRiscos = [...propagated, ...newRisks];
        setRiscos(nextRiscos);
      }

      // Pareceres vão na mesma RPC do draft (sem round-trip extra antes do save).
      const tipoEscopoEscrita = tipoDocumento === "insalubridade" ? "ltcat" : tipoDocumento;
      const pareceresPayload =
        empresaId && finalItems.length > 0
          ? finalItems.map((itemRow) => ({
              empresa_id: empresaId,
              setor_id: currentRiskSetor.id,
              funcao_id: itemRow.funcao_id,
              agente_id: riskForm.agente_id,
              colaborador_nome: itemRow.colaborador || "",
              parecer_tecnico: riskForm.parecer_tecnico,
              aposentadoria_especial: riskForm.aposentadoria_especial,
              tipo_documento: tipoEscopoEscrita,
            }))
          : [];
      pendingPareceresRef.current = pareceresPayload;

      const ack = await handleSaveDraft(true, { riscos: nextRiscos, step: 2 }, true);
      pendingPareceresRef.current = [];
      if (ack === "failed") {
        setRiscos(previousRiscos);
        return;
      }
      if (ack === "confirmed") toast.success("Risco finalizado com sucesso!");
      else toast.info("Avaliação protegida neste dispositivo. A confirmação no banco continua automaticamente.");
      editingSiblingIdsRef.current = [];
      setEditingRiskId(null);
      setRiskDialogOpen(false);
      setResultsModalOpen(false);
      setComponentesModalOpen(false);
      setVibracaoModalOpen(false);
      setCalorModalOpen(false);
      clearWizardPersistedState();
      setStep(2);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar avaliação");
    }
  };

  const openDeleteSelectiveModal = (risk: RiscoEntry) => {
    setRiskToDeleteItems(risk);
    setSelectedItemsToDelete([]);
    setDeleteItemsModalOpen(true);
  };

  const handleConfirmSelectiveDelete = async () => {
    if (!riskToDeleteItems || selectedItemsToDelete.length === 0) return;

    const previousRiscos = riscos;
    const previousDeletedIds = new Set(explicitDeletedEvaluationIdsRef.current);
    selectedItemsToDelete.forEach((id) => explicitDeletedEvaluationIdsRef.current.add(id));
    const nextRiscos = riscos.map(r => {
      if (r.id === riskToDeleteItems.id) {
        const remainingItems = r.items.filter(i => !selectedItemsToDelete.includes(i.id));

        // Also clean up detailed results if they exist for these items
        const filterSubResults = (arr?: any[]) => arr?.filter(sub => !selectedItemsToDelete.includes(sub.id)) || [];

        return {
          ...r,
          items: remainingItems,
          resultados_calor: filterSubResults(r.resultados_calor),
          resultados_vibracao: filterSubResults(r.resultados_vibracao),
          resultados_componentes: filterSubResults(r.resultados_componentes),
          resultados_detalhados: filterSubResults(r.resultados_detalhados),
        };
      }
      return r;
    }).filter(r => r.items.length > 0); // Remove risk entry if no items left

    setRiscos(nextRiscos);
    try {
      const ack = await handleSaveDraft(true, { riscos: nextRiscos }, true);
      if (ack === "failed") throw new Error("O banco não confirmou a exclusão.");
      setDeleteItemsModalOpen(false);
      if (ack === "confirmed") toast.success("Itens removidos com sucesso");
      else toast.info("Exclusão protegida neste dispositivo e aguardando confirmação do banco.");
    } catch (error) {
      explicitDeletedEvaluationIdsRef.current = previousDeletedIds;
      setRiscos(previousRiscos);
      toast.error(error instanceof Error ? error.message : "Erro ao excluir avaliação");
    }
  };

  // Parecer técnico/aposentadoria especial agora são preenchidos exclusivamente
  // na Seção 7 do modal "Avaliação de Risco por Setor" e persistidos via handleSaveRisk.


  const canAdvance = () => {
    if (step === 0) return !!empresaId;
    return true;
  };

  const openComponentesModal = () => {
    const initial = riskForm.resultados_componentes?.length
      ? riskForm.resultados_componentes
      : [{ id: crypto.randomUUID(), colaborador: "", funcao_id: "", funcao_nome: "", componentes: [] }];
    setTempFuncaoRows(initial);
    setComponentesModalOpen(true);
  };

  const openResultadosModal = async () => {
    let source: any[] = riskForm.resultados_detalhados || [];

    // DEFESA: ao editar um risco existente, recarrega do banco para garantir
    // que TODOS os resultados anteriores apareçam (mesmo se o estado em memória
    // tenha perdido dados por race/merge/refresh).
    if (editingRiskId && documentoId && currentRiskSetor?.id) {
      try {
        const { data: avs } = await supabase
          .from("ltcat_avaliacoes")
          .select("id")
          .eq("documento_id", documentoId)
          .eq("setor_id", currentRiskSetor.id)
          .eq("agente_id", riskForm.agente_id || "")
          .eq("tipo_avaliacao", riskForm.tipo_avaliacao || "")
          .eq("tipo_agente", riskForm.tipo_agente || "");
        const avIds = (avs || []).map((a: any) => a.id);
        if (avIds.length) {
          const { data: rows } = await supabase
            .from("ltcat_av_resultados")
            .select("*")
            .in("avaliacao_id", avIds)
            .order("ordem", { ascending: true });
          if (rows && rows.length) {
            // hidrata nomes de função
            const funcIds = Array.from(new Set(rows.map((r: any) => r.funcao_id).filter(Boolean))) as string[];
            const funcMap = new Map<string, string>();
            if (funcIds.length) {
              const { data: fns } = await supabase
                .from("funcoes").select("id, nome_funcao").in("id", funcIds);
              (fns || []).forEach((f: any) => funcMap.set(f.id, f.nome_funcao));
            }
            source = rows.map((r: any) => hydrateResultadoEquipamento({
              ...r,
              resultado: r.resultado != null ? String(r.resultado) : "",
              limite_tolerancia: r.limite_tolerancia != null ? String(r.limite_tolerancia) : "",
              dose_percentual: r.dose_percentual != null ? String(r.dose_percentual) : "",
              funcao_nome: funcMap.get(r.funcao_id) || "",
            }, equipamentos as any[]));
            // sincroniza estado do risco para que listagem/persistência usem os mesmos dados
            setRiskForm((prev: any) => ({ ...prev, resultados_detalhados: source }));
          }
        }
      } catch (err) {
        console.warn("[openResultadosModal] re-fetch falhou:", err);
      }
    }

    const initial = source.length
      ? source.map((row: any) => hydrateResultadoEquipamento(row, equipamentos as any[]))
      : [{ id: crypto.randomUUID(), data_avaliacao: "", colaborador: "", funcao_id: "", funcao_nome: "", componente_avaliado: "", dose_percentual: "", resultado: "", unidade_resultado_id: "", limite_tolerancia: "", unidade_limite_id: "", cod_gfip: "" }];

    setTempResultados(initial);
    setResultsModalOpen(true);
  };

  useEffect(() => {
    if (!resultsModalOpen || tempResultados.length === 0 || (equipamentos as any[]).length === 0) return;

    setTempResultados((prev) => {
      const hydrated = prev.map((row: any) => hydrateResultadoEquipamento(row, equipamentos as any[]));
      const changed = hydrated.some((row: any, index: number) => JSON.stringify(row) !== JSON.stringify(prev[index]));
      return changed ? hydrated : prev;
    });
  }, [resultsModalOpen, equipamentos, setTempResultados]);

  const openVibracaoModal = () => {
    const initial = riskForm.resultados_vibracao?.length
      ? riskForm.resultados_vibracao
      : [{ id: crypto.randomUUID(), data_avaliacao: "", colaborador: "", funcao_id: "", funcao_nome: "", equipamento_avaliado: "", tempo_coleta: "", tempo_exposicao: "", metodologia_utilizada: "", cod_gfip: "", aren_resultado: "", aren_unidade_id: "", aren_limite: "", aren_limite_unidade_id: "", vdvr_resultado: "", vdvr_unidade_id: "", vdvr_limite: "", vdvr_limite_unidade_id: "" }];
    setTempVibracaoRows(initial);
    setVibracaoModalOpen(true);
  };

  const openCalorModal = () => {
    const blank = {
      id: crypto.randomUUID(),
      colaborador: "",
      funcao_id: "",
      funcao_nome: "",
      data_avaliacao: "",
      local_atividade: "",
      equipamento_id: "",
      equipamento_nome: "",
      tipo_atividade: "",
      taxa_metabolica: "",
      tempo_exposicao: "",
      ibutg_resultado: "",
      ibutg_tipo: "",
      tbn_valores: "",
      tg_valores: "",
      tbs_valores: "",
      exposicao: "",
      unidade_exposicao_id: "",
      limite_tolerancia: "",
      unidade_limite_id: "",
      cod_gfip: "",
    };
    const initial = riskForm.resultados_calor?.length ? riskForm.resultados_calor : [blank];
    setTempCalorRows(initial);
    setCalorModalOpen(true);
  };

  const buildTemplateData = () => {
    const activeSectorIds = new Set(riscos.map(r => r.setor_id));
    // Ordena pelos setores já ordenados por GES
    const activeSectors = sortByGes(setores.filter((s: any) => activeSectorIds.has(s.id)))
      .map((s: any) => s.id);
    const empresa = empresas.find((e: any) => e.id === empresaId);
    const contrato: any = contratoSelecionado || {};
    // Helper: prioriza contrato; cai para empresa quando contrato não tiver o valor (legado).
    const cf = (key: string) => (contrato as any)?.[key] ?? (empresa as any)?.[key] ?? "";
    const fmtDate = (d: any) => d ? formatDateOnly(d) : "";


    const findDBParecer = (colab: string, funcId: string, setorId: string, agenteId: string) => {
      return cachedPareceres.find(p =>
        p.setor_id === setorId &&
        p.agente_id === agenteId &&
        p.funcao_id === funcId &&
        (p.colaborador_nome === colab || !colab)
      );
    };

    const getEpiEpcNames = (epiId: string, epcId: string) => {
      const epi = epiEpcCatalog.find(e => e.id === epiId)?.nome || "";
      const epc = epiEpcCatalog.find(e => e.id === epcId)?.nome || "";
      return { epi_nome: epi, epc_nome: epc };
    };

    const setoresData = activeSectors.map(sId => {
      const sectorRisks = riscos.filter(r => r.setor_id === sId);
      const sector = setores.find(s => s.id === sId);

      const riskKey = (r: RiscoEntry) => `${r.agente_id}|${r.tipo_avaliacao}`;
      const uniqueAgents = Array.from(new Set(sectorRisks.map(riskKey)));

      const riscosLoop = uniqueAgents.map(aId => {
        const agentEntries = sectorRisks.filter(r => riskKey(r) === aId);
        const first = agentEntries[0];
        const agentId = first.agente_id;

        // Parecer técnico no nível do RISCO (para {{#setores}}{{#riscos}}{{parecer_tecnico}})
        const dbParecerRisco = cachedPareceres.find((p: any) =>
          p.agente_id === agentId && p.setor_id === sId
        );
        const allResultsRisco = agentEntries.flatMap((r: any) => [
          ...(r.resultados_detalhados || []),
          ...(r.resultados_componentes || []),
          ...(r.resultados_vibracao || []),
          ...(r.resultados_calor || []),
        ]);
        const riscoParecerTecnico =
          first.parecer_tecnico ||
          allResultsRisco.find((x: any) => x?.parecer_tecnico)?.parecer_tecnico ||
          dbParecerRisco?.parecer_tecnico ||
          "";
        const riscoAposentadoria =
          first.aposentadoria_especial ||
          allResultsRisco.find((x: any) => x?.aposentadoria_especial)?.aposentadoria_especial ||
          dbParecerRisco?.aposentadoria_especial ||
          "";

        // Equipamentos da avaliação (mapeados uma vez por risco/agente)
        // 🛡️ DEDUP: mesmo equipamento (nome+série) só aparece UMA vez por risco/setor,
        // mesmo que esteja vinculado a múltiplas avaliações/itens. Evita repetições no DOCX.
        const equipamentosAvaliacaoLoop = (() => {
          const seenEq = new Set<string>();
          const all: any[] = [];
          agentEntries.forEach((r: any) => {
            (r.equipamentos_avaliacao || []).forEach((eq: any) => {
              const nome = eq.nome_equipamento || "";
              const serie = eq.serie_equipamento || "";
              const key = `${nome}|${serie}`;
              if (!nome && !serie) return;
              if (seenEq.has(key)) return;
              seenEq.add(key);
              all.push({
                agente_nome: eq.agente_nome || r.agente_nome || "",
                nome,
                nome_equipamento: nome,
                numero_serie: serie,
                serie_equipamento: serie,
                marca_modelo: eq.modelo_equipamento || "",
                modelo_equipamento: eq.modelo_equipamento || "",
                data_avaliacao: eq.data_avaliacao ? formatDateOnly(eq.data_avaliacao) : "",
                data_calibracao: eq.data_calibracao ? formatDateOnly(eq.data_calibracao) : "",
              });
            });
          });
          return all;
        })();
        if (equipamentosAvaliacaoLoop.length > 0) {
          console.log(`🔧 [LTCAT] EQUIPAMENTOS (${first.agente_nome}):`, equipamentosAvaliacaoLoop);
        }


        // Helper para enriquecer avaliacao com dados da função (CBO, descrição) e equipamentos
        const enrichWithFuncao = (av: any, funcaoId: string) => {
          const f = funcoes.find((x: any) => x.id === funcaoId);
          return {
            ...av,
            cbo_codigo: f?.cbo_codigo || "",
            cbo_descricao: f?.cbo_descricao || "",
            descricao_atividades: f?.descricao_atividades || "",
            descricao_atividade: f?.descricao_atividades || "", // alias
            equipamentos_avaliacao: equipamentosAvaliacaoLoop,
            equipamentos: equipamentosAvaliacaoLoop,
          };
        };

        const avaliacoes: any[] = agentEntries.flatMap((r: any) => {
          const _eqRiscoBase = equipamentos.find((e: any) => e.id === r.equipamento_id);
          const equipamentoNomeRiscoBase = getEquipamentoDisplayName(_eqRiscoBase);
          const base = {
            ...ltcatEvaluationFields(r, r, tecnicas),
            setor: sector?.nome_setor || "",
            agente_nome: r.agente_nome || "",
            tipo: r.tipo_agente || "",
            tipo_agente: r.tipo_agente || "",
            // Equipamento vinculado ao risco (modal "Avaliação de Risco por Setor")
            equipamento: equipamentoNomeRiscoBase,
            // Nome do equipamento — disponível em qualquer bloco de agente ({{#is_ruido}}, {{#is_calor}}, ...)
            nome_equipamento: equipamentoNomeRiscoBase || equipamentosAvaliacaoLoop[0]?.nome_equipamento || "",
          };

          const { epi_nome, epc_nome } = getEpiEpcNames(r.epi_id, r.epc_id);

          const mapResult = (res: any) => {
            const dbParecer = findDBParecer(res.colaborador, res.funcao_id, sId, agentId);
            const resNum = parseFloat(res.resultado || res.exposicao);
            const ltNum = parseFloat(res.limite_tolerancia || res.aren_limite);
            const hasBoth = !isNaN(resNum) && !isNaN(ltNum) && ltNum > 0;
            // Vibração: regra automática (NOCIVO se AREN OU VDVR ultrapassar)
            const arenN = parseFloat(res.aren_resultado);
            const arenLt = parseFloat(res.aren_limite);
            const vdvrN = parseFloat(res.vdvr_resultado);
            const vdvrLt = parseFloat(res.vdvr_limite);
            const arenExc = !isNaN(arenN) && !isNaN(arenLt) && arenLt > 0 && arenN > arenLt;
            const vdvrExc = !isNaN(vdvrN) && !isNaN(vdvrLt) && vdvrLt > 0 && vdvrN > vdvrLt;
            const hasVibData = !isNaN(arenN) || !isNaN(vdvrN);
            const situacaoVib = hasVibData ? ((arenExc || vdvrExc) ? "Nocivo" : "Seguro") : "";
            // Calor: situação automática com base no IBUTG x Limite
            const _ibN = getIbutgValor(res);
            const _ibLtN = parseFloat(
              String(res.ibutg_limite ?? res.limite_tolerancia_calor ?? res.limite_tolerancia ?? "").replace(",", "."),
            );
            const situacaoCalor =
              isFinite(_ibN) && _ibN > 0 && isFinite(_ibLtN) && _ibLtN > 0
                ? (_ibN <= _ibLtN ? "Seguro" : "Nocivo")
                : "";
            const situacao = res.situacao || situacaoVib || situacaoCalor || (hasBoth ? (resNum <= ltNum ? "Segura" : "Nocivo") : "");

            const f = funcoes.find((x: any) => x.id === res.funcao_id);
            const _eqRow: any = res.equipamento_id
              ? equipamentos.find((e: any) => e.id === res.equipamento_id)
              : null;
            const _nomeEqRow =
              (_eqRow ? getEquipamentoDisplayName(_eqRow) : "") ||
              res.equipamento_nome ||
              res.nome_equipamento ||
              (base as any).nome_equipamento ||
              "";
            return {
              ...base,
              nome_equipamento: _nomeEqRow,
              equipamento: _nomeEqRow || (base as any).equipamento || "",
              colaborador: res.colaborador || "",
              funcao: res.funcao_nome || f?.nome_funcao || "",
              nome_funcao: res.funcao_nome || f?.nome_funcao || "",
              cbo_codigo: f?.cbo_codigo || "",
              cbo_descricao: f?.cbo_descricao || "",
              descricao_atividades: f?.descricao_atividades || "",
              descricao_atividade: f?.descricao_atividades || "", // alias para template
              equipamentos_avaliacao: equipamentosAvaliacaoLoop,
            equipamentos: equipamentosAvaliacaoLoop,
              data_avaliacao: res.data_avaliacao ? formatDateOnly(res.data_avaliacao) : "",
              componente_avaliado: res.componente_avaliado || res.componente || res.nome_componente || "",
              componente: res.componente_avaliado || res.componente || res.nome_componente || "",
              dose_percentual: res.dose_percentual || "",
              resultado: res.resultado || res.aren_resultado || (isFinite(_ibN) && _ibN > 0 ? String(res.ibutg_resultado ?? res.ibutg_medido ?? res.exposicao ?? "") : "") || "",
              unidade_resultado: unidades.find(u => u.id === (res.unidade_resultado_id || res.aren_unidade_id))?.simbolo || ((isFinite(_ibN) && _ibN > 0) ? "°C" : ""),
              unidade: unidades.find(u => u.id === (res.unidade_resultado_id || res.aren_unidade_id))?.simbolo || ((isFinite(_ibN) && _ibN > 0) ? "°C" : ""),
              limite_tolerancia: res.limite_tolerancia || res.aren_limite || (res.ibutg_limite != null ? String(res.ibutg_limite) : "") || "",
              unidade_limite: unidades.find(u => u.id === (res.unidade_limite_id || res.aren_limite_unidade_id))?.simbolo || ((isFinite(_ibLtN) && _ibLtN > 0) ? "°C" : ""),

              situacao,
              cod_gfip: res.cod_gfip || "",
              codigo_gfip: res.cod_gfip || "",
              tempo_coleta: res.tempo_coleta || (r as any).tempo_coleta || "",
              unidade_tempo_coleta: res.unidade_tempo_coleta || (r as any).unidade_tempo_coleta || "",
              metodologia_utilizada: res.metodologia_utilizada || tecnicas.find((t: any) => t.id === r.tecnica_id)?.nome || "",
              metodologia: res.metodologia_utilizada || tecnicas.find((t: any) => t.id === r.tecnica_id)?.nome || "", // alias curto
              descricao_avaliacao: res.descricao_avaliacao || res.descricao_tecnica || (r as any).descricao_tecnica || "",
              parecer_tecnico: res.parecer_tecnico || dbParecer?.parecer_tecnico || "",
              aposentadoria_especial: res.aposentadoria_especial || dbParecer?.aposentadoria_especial || "",
              epi_nome,
              epc_nome,
              // Nº Série do Equipamento (Cadastro de Resultados / Calor)
              ...(() => {
                const _eqCat = equipamentos.find((e: any) => e.id === res.equipamento_id);
                const _serie =
                  res.serie_equipamento || res.numero_serie || res.numero_serie_equipamento ||
                  _eqCat?.equipamentos_ho_registros?.[0]?.numero_serie ||
                  (_eqCat as any)?.certificado || "";
                return {
                  numero_serie_equipamento: _serie,
                  serie_equipamento: _serie,
                  numero_serie: _serie,
                  n_serie_equipamento: _serie,
                };
              })(),

              // Vibração fields
              equipamento_avaliado: res.equipamento_avaliado || "",
              aren_resultado: res.aren_resultado || "",
              aren_unidade: unidades.find(u => u.id === res.aren_unidade_id)?.simbolo || "",
              aren_limite: res.aren_limite || "",
              aren_limite_unidade: unidades.find(u => u.id === res.aren_limite_unidade_id)?.simbolo || "",
              vdvr_resultado: res.vdvr_resultado || "",
              vdvr_unidade: unidades.find(u => u.id === res.vdvr_unidade_id)?.simbolo || "",
              vdvr_limite: res.vdvr_limite || "",
              vdvr_limite_unidade: unidades.find(u => u.id === res.vdvr_limite_unidade_id)?.simbolo || "",
              // Vibração — aliases conforme spec do template
              resultado_aren: res.aren_resultado || "",
              unidade_aren: unidades.find(u => u.id === res.aren_unidade_id)?.simbolo || "",
              limite_aren: res.aren_limite || "",
              unidade_limite_aren: unidades.find(u => u.id === res.aren_limite_unidade_id)?.simbolo || "",
              resultado_vdvr: res.vdvr_resultado || "",
              unidade_vdvr: unidades.find(u => u.id === res.vdvr_unidade_id)?.simbolo || "",
              limite_vdvr: res.vdvr_limite || "",
              unidade_limite_vdvr: unidades.find(u => u.id === res.vdvr_limite_unidade_id)?.simbolo || "",
              // Calor fields (modal específico)
              tipo_atividade: res.tipo_atividade || res.atividade_avaliada || "",
              local_avaliado: res.local_avaliado || res.local_atividade || "",
              local_atividade: res.local_atividade || res.local_avaliado || "",
              atividade_avaliada: res.atividade_avaliada || res.tipo_atividade || "",
              taxa_metabolica: res.taxa_metabolica || "",
              tempo_exposicao: res.tempo_exposicao || "",
              equipamento_utilizado: (() => { const _e = equipamentos.find((e: any) => e.id === res.equipamento_id); return getEquipamentoDisplayName(_e) || (res.equipamento_nome || ""); })(),
              // IBUTG por avaliação
              // IBUTG por avaliação — aceita valor do cálculo IBUTG OU do campo
              // "Exposição" do formulário (fallbacks encadeados).
              ...(() => {
                // Motor único de calor (src/lib/calorContext.ts) — garante que
                // {{#ibutg_com_carga_solar}} / {{#ibutg_sem_carga_solar}},
                // limite e situação sejam sempre derivados da mesma regra.
                const flags = buildCalorFlags(res);
                const ibutgStr = flags.ibutg_resultado;
                const limiteStr = flags.ibutg_limite;
                const uniRes = unidades.find(u => u.id === (res.unidade_exposicao_id || res.unidade_resultado_id))?.simbolo || (ibutgStr ? "°C" : "");
                const uniLim = unidades.find(u => u.id === (res.unidade_limite_calor_id || res.unidade_limite_id))?.simbolo || (limiteStr ? "°C" : "");
                return {
                  ibutg_resultado: ibutgStr,
                  ibutg_medido: ibutgStr,
                  ibutg_limite: limiteStr,
                  ibutg_tipo: flags.ibutg_tipo,
                  ibutg_com_carga_solar: flags.ibutg_com_carga_solar,
                  ibutg_sem_carga_solar: flags.ibutg_sem_carga_solar,
                  ...(ibutgStr && flags.situacao ? { situacao: flags.situacao } : {}),
                  tbn_valores: res.tbn_valores || "",
                  tg_valores: res.tg_valores || "",
                  tbs_valores: res.tbs_valores || "",
                  exposicao: ibutgStr || res.exposicao || res.resultado || "",
                  unidade_exposicao: uniRes,
                  resultado_calor: ibutgStr || res.resultado_calor || res.exposicao || res.resultado || "",
                  unidade_resultado_calor: uniRes,
                  limite_tolerancia_calor: limiteStr || res.limite_tolerancia_calor || res.limite_tolerancia || "",
                  unidade_limite_calor: uniLim,
                };
              })(),

              m_kcal_h: res.m_kcal_h != null ? String(res.m_kcal_h) : "",
              descricao_atividade_calor: res.descricao_atividade || "",
            };
          };

          if (r.resultados_calor?.length) return r.resultados_calor.map(mapResult);
          if (r.resultados_vibracao?.length) return r.resultados_vibracao.map(mapResult);
          if (r.resultados_componentes?.length) {
            // Explode componentes em avaliacoes individuais (1 linha por componente)
            // E também anexa um loop {{#componentes_amostra}} por avaliação (mesma colaborador/função)
            // contendo TODOS os componentes daquele rc, para uso em templates de tabela.
            const rows: any[] = [];
            r.resultados_componentes.forEach((rc: any) => {
              // Monta o array componentes_amostra desse rc (uma vez só)
              const componentes_amostra = (rc.componentes || []).map((c: any) => {
                const uRes = unidades.find((u: any) => u.id === c.unidade_resultado_id)?.simbolo || "";
                const uLim = unidades.find((u: any) => u.id === c.unidade_limite_id)?.simbolo || "";
                const resN = parseFloat(String(c.resultado).replace(",", "."));
                const ltN = parseFloat(String(c.limite_tolerancia).replace(",", "."));
                let situacao = c.situacao || "";
                if (!situacao && !isNaN(resN) && !isNaN(ltN) && ltN > 0) {
                  situacao = resN > ltN ? "Nocivo" : "Seguro";
                }
                const resultadoStr = c.resultado != null ? String(c.resultado) : "";
                const limiteStr = c.limite_tolerancia != null ? String(c.limite_tolerancia) : "";
                return {
                  componente_avaliado: c.componente || c.nome_componente || "",
                  resultado: resultadoStr,
                  limite_tolerancia: limiteStr,
                  unidade: uRes,
                  unidade_resultado: uRes,
                  unidade_limite: uLim,
                  situacao,
                  codigo_gfip: c.cod_gfip || rc.cod_gfip || "",
                  cod_gfip: c.cod_gfip || rc.cod_gfip || "",
                  amostrador: c.amostrador || rc.amostrador || "",
                };
              });
              const dbParecer = findDBParecer(rc.colaborador, rc.funcao_id, sId, agentId);
              const f = funcoes.find((x: any) => x.id === rc.funcao_id);
              const dataAv = rc.data_avaliacao ? formatDateOnly(rc.data_avaliacao) : "";
              const _eqRisco = equipamentos.find((e: any) => e.id === r.equipamento_id);
              const equipamentoNomeRisco = getEquipamentoDisplayName(_eqRisco);
              const baseRow = {
                ...base,
                colaborador: rc.colaborador || "",
                funcao: rc.funcao_nome || f?.nome_funcao || "",
                nome_funcao: rc.funcao_nome || f?.nome_funcao || "",
                cbo_codigo: f?.cbo_codigo || "",
                cbo_descricao: f?.cbo_descricao || "",
                descricao_atividades: f?.descricao_atividades || "",
                descricao_atividade: f?.descricao_atividades || "",
                equipamentos_avaliacao: equipamentosAvaliacaoLoop,
            equipamentos: equipamentosAvaliacaoLoop,
                // Loop dos componentes pertencentes a esta avaliação (rc atual)
                componentes_amostra,
                // Equipamento do risco (modal "Avaliação de Risco por Setor")
                equipamento: equipamentoNomeRisco,
                data_avaliacao: dataAv,
                descricao_avaliacao: rc.descricao_avaliacao || rc.descricao_tecnica || (r as any).descricao_tecnica || "",
                dose_percentual: "",
                parecer_tecnico: rc.parecer_tecnico || dbParecer?.parecer_tecnico || "",
                aposentadoria_especial: rc.aposentadoria_especial || dbParecer?.aposentadoria_especial || "",
                numero_serie_bomba_amostragem: rc.numero_serie_bomba || "",
                numero_serie_bomba: rc.numero_serie_bomba || "",
                amostrador: rc.amostrador || (rc.componentes || []).find((c: any) => c?.amostrador)?.amostrador || "",
                epi_nome,
                epc_nome,
                equipamento_avaliado: "",
                aren_resultado: "", aren_unidade: "", aren_limite: "", aren_limite_unidade: "",
                vdvr_resultado: "", vdvr_unidade: "", vdvr_limite: "", vdvr_limite_unidade: "",
                local_avaliado: "", atividade_avaliada: "", taxa_metabolica: "",
                resultado_calor: "", unidade_resultado_calor: "", limite_tolerancia_calor: "", unidade_limite_calor: "",
              };
              // 🛡️ ANTI-DUPLICAÇÃO: emitir UMA única linha por colaborador (rc) na lista de avaliações.
              // Os componentes individuais ficam disponíveis pelo sub-loop {{#componentes_amostra}}
              // já populado em baseRow. Antes, cada componente virava uma avaliação extra (bug).
              const comps = rc.componentes || [];
              const primeiro = comps[0] || {};
              const uRes = unidades.find((u: any) => u.id === primeiro.unidade_resultado_id)?.simbolo || "";
              const uLim = unidades.find((u: any) => u.id === primeiro.unidade_limite_id)?.simbolo || "";
              const resN = parseFloat(String(primeiro.resultado).replace(",", "."));
              const ltN = parseFloat(String(primeiro.limite_tolerancia).replace(",", "."));
              let situacao = primeiro.situacao || rc.situacao || "";
              if (!situacao && !isNaN(resN) && !isNaN(ltN) && ltN > 0) {
                situacao = resN > ltN ? "Nocivo" : "Seguro";
              }
              // Se houver pelo menos um componente nocivo, a avaliação é nociva
              if (comps.some((c: any) => String(c.situacao || "").toLowerCase() === "nocivo")) {
                situacao = "Nocivo";
              }
              rows.push({
                ...baseRow,
                componente_avaliado: primeiro.componente || primeiro.nome_componente || rc.componente || "",
                componente: primeiro.componente || primeiro.nome_componente || rc.componente || "",
                resultado: primeiro.resultado != null ? String(primeiro.resultado) : "",
                unidade_resultado: uRes,
                unidade: uRes,
                limite_tolerancia: primeiro.limite_tolerancia != null ? String(primeiro.limite_tolerancia) : "",
                unidade_limite: uLim,
                situacao,
                cod_gfip: primeiro.cod_gfip || rc.cod_gfip || "",
                codigo_gfip: primeiro.cod_gfip || rc.cod_gfip || "",
              });
            });
            return rows;
          }
          if (r.resultados_detalhados?.length) return r.resultados_detalhados.map(mapResult);

          return r.items.map(item => {
            const dbParecer = findDBParecer(item.colaborador, item.funcao_id, sId, agentId);
            const f = funcoes.find((x: any) => x.id === item.funcao_id);
            return {
              ...base,
              colaborador: item.colaborador || "",
              funcao: item.funcao_nome || f?.nome_funcao || "",
              nome_funcao: item.funcao_nome || f?.nome_funcao || "",
              cbo_codigo: f?.cbo_codigo || "",
              cbo_descricao: f?.cbo_descricao || "",
              descricao_atividades: f?.descricao_atividades || "",
              descricao_atividade: f?.descricao_atividades || "",
              equipamentos_avaliacao: equipamentosAvaliacaoLoop,
            equipamentos: equipamentosAvaliacaoLoop,
              data_avaliacao: formatDateOnly(r.data_avaliacao),
              componente_avaliado: item.componente_avaliado || "",
              descricao_avaliacao:
                (item as any).descricao_avaliacao
                || (r as any).descricao_tecnica
                || (r as any).descricao_avaliacao
                || base.descricao_avaliacao
                || "",
              dose_percentual: "",
              resultado: r.resultado || "",
              unidade_resultado: unidades.find(u => u.id === r.unidade_resultado_id)?.simbolo || "",
              unidade: unidades.find(u => u.id === r.unidade_resultado_id)?.simbolo || "",
              limite_tolerancia: r.limite_tolerancia || "",
              unidade_limite: unidades.find(u => u.id === r.unidade_limite_id)?.simbolo || "",
              situacao: (item as any).situacao || "",
              cod_gfip: "",
              parecer_tecnico: (item as any).parecer_tecnico || r.parecer_tecnico || dbParecer?.parecer_tecnico || "",
              aposentadoria_especial: (item as any).aposentadoria_especial || r.aposentadoria_especial || dbParecer?.aposentadoria_especial || "",
              epi_nome,
              epc_nome,
              equipamento_avaliado: "",
              aren_resultado: "", aren_unidade: "", aren_limite: "", aren_limite_unidade: "",
              vdvr_resultado: "", vdvr_unidade: "", vdvr_limite: "", vdvr_limite_unidade: "",
              local_avaliado: "", atividade_avaliada: "", taxa_metabolica: "",
              resultado_calor: "", unidade_resultado_calor: "", limite_tolerancia_calor: "", unidade_limite_calor: "",
            };
          });
        });

        // EPIs and EPCs
        const episIds = Array.from(new Set(agentEntries.map(r => r.epi_id).filter(Boolean)));
        const epis = episIds.map(id => {
          const e = epiEpcCatalog.find(item => item.id === id);
          const entryWithDetails = agentEntries.find(r => r.epi_id === id);
          return {
            nome: e?.nome || "EPI",
            epi_nome: e?.nome || "EPI",
            ca: entryWithDetails?.epi_ca || "",
            epi_ca: entryWithDetails?.epi_ca || "",
            atenuacao: entryWithDetails?.epi_atenuacao || "",
            epi_atenuacao: entryWithDetails?.epi_atenuacao || "",
            eficaz: entryWithDetails?.epi_eficaz || "",
            epi_eficaz: entryWithDetails?.epi_eficaz || "",
          };
        });

        const epcsIds = Array.from(new Set(agentEntries.map(r => r.epc_id).filter(Boolean)));
        const epcs = epcsIds.map(id => {
          const e = epiEpcCatalog.find(item => item.id === id);
          const entryWithDetails = agentEntries.find(r => r.epc_id === id);
          return {
            nome: e?.nome || "EPC",
            epc_nome: e?.nome || "EPC",
            eficaz: entryWithDetails?.epc_eficaz || "",
            epc_eficaz: entryWithDetails?.epc_eficaz || "",
          };
        });

        // Flags de tipo de agente para uso condicional no template
        const tipoAgenteUpper = (first.tipo_agente || "").toUpperCase();
        const agenteNomeLower = (first.agente_nome || "").toLowerCase().trim();
        const normalized_agente_nome = (first.agente_nome || "")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .trim();
        const FISICOS_NOMES = ["ruido", "calor", "vibracao", "radiacao nao ionizante", "frio", "umidade", "pressao"];
        const QUIMICOS_NOMES = ["poeira", "vapor", "fumo", "nevoa", "neblina", "gas", "gases", "solvente", "silica", "benzeno", "cimento", "hidrocarboneto"];
        const is_quimico = tipoAgenteUpper.includes("QUIMI") || tipoAgenteUpper.includes("QUÍMI");
        const is_fisico = tipoAgenteUpper.includes("FISI") || tipoAgenteUpper.includes("FÍSI");
        const is_biologico = tipoAgenteUpper.includes("BIOLOG") || tipoAgenteUpper.includes("BIOLÓG");
        // Flags por NOME do agente (para coloração condicional no template DOCX)
        const is_agente_fisico = is_fisico || FISICOS_NOMES.some(n => normalized_agente_nome.includes(n));
        const is_agente_quimico = is_quimico || QUIMICOS_NOMES.some(n => normalized_agente_nome.includes(n));
        const is_agente_biologico = is_biologico || normalized_agente_nome.includes("biolog") || normalized_agente_nome.includes("virus") || normalized_agente_nome.includes("bacter") || normalized_agente_nome.includes("fung");
        const is_ruido = isAgenteRuido(first.agente_nome);
        const temDadosCalor = agentEntries.some((r: any) => (r.resultados_calor || []).length > 0);
        const is_calor = normalized_agente_nome.includes("calor") || agenteNomeLower.includes("calor") || temDadosCalor;
        const is_vibracao = agenteNomeLower.includes("vibra");
        const is_vibracao_corpo_inteiro = isAgentVCI(first.agente_nome || "");
        const is_vibracao_maos_bracos = isAgentVMB(first.agente_nome || "");
        const is_hidroxido_sodio = normalized_agente_nome.includes("hidroxido de sodio")
          || normalized_agente_nome.includes("hidroxido sodio")
          || normalized_agente_nome.includes("soda caustica")
          || normalized_agente_nome.replace(/\s/g, "").includes("naoh");
        const tipoAvalLower = String(first.tipo_avaliacao || "").toLowerCase();
        const tipoAgenteLower = String(first.tipo_agente || "").toLowerCase();
        // Alinha com a regra de salvamento: biológico / químico-qualitativo / frio / radiação N.I. são qualitativos
        const is_qualitativo =
          tipoAvalLower.includes("qualitativ")
          || tipoAgenteLower.includes("biológic") || tipoAgenteLower.includes("biologic")
          || tipoAgenteLower.includes("químicos - qualitat") || tipoAgenteLower.includes("quimicos - qualitat")
          || tipoAgenteLower.includes("radiação não ionizante") || tipoAgenteLower.includes("radiacao nao ionizante")
          || tipoAgenteLower.includes("frio")
          || normalized_agente_nome.includes("frio")
          || normalized_agente_nome.includes("umidade");
        const is_quantitativo = !is_qualitativo && tipoAvalLower.includes("quantitativ");
        // Blocos condicionais específicos: Qualitativa + tipo de agente
        const is_qualitativo_quimico = is_qualitativo && (is_quimico || is_agente_quimico);
        const is_qualitativo_biologico = is_qualitativo && (is_biologico || is_agente_biologico);
        const is_qualitativo_fisico = is_qualitativo && (is_fisico || is_agente_fisico);
        console.log("🎨 [LTCAT] AGENTE NORMALIZADO:", normalized_agente_nome, { is_agente_fisico, is_agente_quimico, is_agente_biologico });

        // Enriquecer cada avaliação com is_nocivo/is_seguro para coloração condicional no template
        const avaliacoesEnriched = (avaliacoes || []).map((a: any) => {
          const sit = String(a.situacao || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
          return {
            ...a,
            situacao: a.situacao || "",
            is_nocivo: sit === "nocivo",
            is_seguro: sit === "seguro" || sit === "segura",
          };
        });
        console.log("🟥🟩 [LTCAT] SITUAÇÕES:", avaliacoesEnriched.map((a: any) => ({ colab: a.colaborador, situacao: a.situacao, is_nocivo: a.is_nocivo, is_seguro: a.is_seguro })));

        return {
          agente_nome: first.agente_nome || "",
          tipo_agente: first.tipo_agente || "",
          is_periculosidade: tipoDocumento === "periculosidade",
          is_insalubridade: tipoDocumento === "insalubridade",
          is_ltcat: tipoDocumento === "ltcat",
          is_quimico,
          is_fisico,
          is_biologico,
          is_agente_fisico,
          is_agente_quimico,
          is_agente_biologico,
          normalized_agente_nome,
          is_ruido,
          is_calor,
          is_vibracao,
          is_vibracao_corpo_inteiro,
          is_vibracao_maos_bracos,
          is_hidroxido_sodio,
          // Flags automáticas por agente (escalável — ver src/lib/agentFlags.ts)
          ...buildAgentFlags(first.agente_nome),
          // Fumos/poeiras metálicas exigem avaliação quantitativa com resultado.
          ...buildMetalQuantitativeFlags({
            ...first,
            is_quantitativo,
            avaliacoes: avaliacoesEnriched,
            resultados_componentes: agentEntries.flatMap((entry: any) => entry.resultados_componentes || []),
          }),
          is_qualitativo,
          is_quantitativo,
          // Blocos condicionais Qualitativa + tipo de agente (mesmo contexto de is_qualitativo)
          is_qualitativo_quimico,
          is_qualitativo_biologico,
          is_qualitativo_fisico,
          // aliases
          is_quimico_qualitativo: is_qualitativo_quimico,
          is_biologico_qualitativo: is_qualitativo_biologico,
          is_fisico_qualitativo: is_qualitativo_fisico,
          tipo_avaliacao: first.tipo_avaliacao || "qualitativa",
          descricao_tecnica: first.descricao_tecnica || "",
          propagacao: first.propagacao || "",
          tipo_exposicao: first.tipo_exposicao || "",
          fonte_geradora: first.fonte_geradora || "",
          danos_saude: first.danos_saude || "",
          medidas_controle: first.medidas_controle || "",
          tecnica: tecnicas.find(t => t.id === first.tecnica_id)?.nome || "",
          tecnica_amostragem: tecnicas.find(t => t.id === first.tecnica_id)?.nome || "",
          equipamento: (() => { const _e: any = equipamentos.find(e => e.id === first.equipamento_id); return getEquipamentoDisplayName(_e); })(),
          nome_equipamento: (() => { const _e: any = equipamentos.find(e => e.id === first.equipamento_id); return getEquipamentoDisplayName(_e); })(),
          serie_equipamento: (equipamentos.find(e => e.id === first.equipamento_id) as any)?.serie_equipamento || "",
          data_calibracao: (equipamentos.find(e => e.id === first.equipamento_id) as any)?.data_calibracao ? formatDateOnly((equipamentos.find(e => e.id === first.equipamento_id) as any)?.data_calibracao) : "",
          codigo_esocial: first.codigo_esocial || "",
          descricao_esocial: first.descricao_esocial || "",
          // Keep old names as aliases for backwards compat
          esocial_codigo: first.codigo_esocial || "",
          esocial_desc: first.descricao_esocial || "",
          data_avaliacao: first.data_avaliacao ? formatDateOnly(first.data_avaliacao) : "",
          funcoes_ges: first.funcoes_ges || "",
          tempo_coleta: (first as any).tempo_coleta || "",
          unidade_tempo_coleta: (first as any).unidade_tempo_coleta || "",
          parecer_tecnico: riscoParecerTecnico,
          aposentadoria_especial: riscoAposentadoria,
          ...ltcatRiskFields(agentEntries, avaliacoesEnriched, tecnicas),
          avaliacoes: avaliacoesEnriched,
          epis,
          epcs,
          // Loop completo com TODOS os aliases para o template (nome/numero_serie/marca_modelo)
          equipamentos_avaliacao: equipamentosAvaliacaoLoop,
          equipamentos: equipamentosAvaliacaoLoop,
          tem_equipamentos: equipamentosAvaliacaoLoop.length > 0,
          // ---- Variáveis de cálculo (NEN / Dose média / Químicos) ----
          ...(() => {
            const allRes = agentEntries.flatMap((r: any) => r.resultados_detalhados || []);
            const allComp = agentEntries.flatMap((r: any) => r.resultados_componentes || []);
            const nenSaved = agentEntries.find((r: any) => (r as any).nen_calc?.nen_medio != null) as any;
            const quimicoSaved = agentEntries.find((r: any) => (r as any).quimico_calc) as any;
            const nen_medio =
              nenSaved?.nen_calc?.nen_medio != null
                ? Number(nenSaved.nen_calc.nen_medio).toFixed(1)
                : computeNenMedio(allRes);
            const dose_media =
              nenSaved?.nen_calc?.dose_media != null
                ? Number(nenSaved.nen_calc.dose_media).toFixed(2)
                : computeDoseMedia(allRes);
            const q = computeQuimicoMedias(allComp);
            const media_concentracao =
              quimicoSaved?.quimico_calc?.media_concentracao_manual != null && String(quimicoSaved.quimico_calc.media_concentracao_manual).trim() !== ""
                ? String(quimicoSaved.quimico_calc.media_concentracao_manual)
                : quimicoSaved?.quimico_calc?.media_concentracao != null
                ? String(quimicoSaved.quimico_calc.media_concentracao)
                : q.media_concentracao;
            const media_limite_tolerancia =
              quimicoSaved?.quimico_calc?.media_limite_tolerancia_manual != null && String(quimicoSaved.quimico_calc.media_limite_tolerancia_manual).trim() !== ""
                ? String(quimicoSaved.quimico_calc.media_limite_tolerancia_manual)
                : quimicoSaved?.quimico_calc?.media_limite_tolerancia != null
                ? String(quimicoSaved.quimico_calc.media_limite_tolerancia)
                : q.media_limite_tolerancia;
            const _nenMedioFinal = nen_medio || "";

            // ---- Média ponderada A(8) — Vibração (VCI / VMB) ----
            const allVib = agentEntries.flatMap((r: any) => r.resultados_vibracao || []);
            const vibValidas = allVib.filter((r: any) => parseTempoExposicaoHoras(r?.tempo_exposicao) > 0);
            const isVCI = isAgentVCI(first.agente_nome || "");
            const isVMB = isAgentVMB(first.agente_nome || "");
            // Só calcula com >1 medição (regra: média não se aplica a medição única)
            const podeCalcular = vibValidas.length > 1;
            const _mediaVciAren = (isVCI && podeCalcular) ? computeMediaVibracaoA8(vibValidas, "aren_resultado", "vci") : null;
            const _mediaVciVdvr = (isVCI && podeCalcular) ? computeMediaVibracaoA8(vibValidas, "vdvr_resultado", "vci") : null;
            const _mediaVmbAren = (isVMB && podeCalcular) ? computeMediaVibracaoA8(vibValidas, "aren_resultado", "vmb") : null;
            const fmtMed = (n: number | null) => (n == null ? "" : n.toFixed(4));
            const media_vci_aren = fmtMed(_mediaVciAren);
            const media_vci_vdvr = fmtMed(_mediaVciVdvr);
            const media_vmb_aren = fmtMed(_mediaVmbAren);
            const exibir_media_vibracao_vci = !!(media_vci_aren || media_vci_vdvr);
            const exibir_media_vibracao_vmb = !!media_vmb_aren;

            // ---- IBUTG (Calor) — média ponderada por tempo ----
            const allCalor = agentEntries.flatMap((r: any) => r.resultados_calor || []);
            const { ibutg_medio, exibir_media_ibutg } = buildMediaIbutg(allCalor);

            return {
              nen_medio: _nenMedioFinal,
              dose_media: dose_media || "",
              media_concentracao: media_concentracao || "",
              media_limite_tolerancia: media_limite_tolerancia || "",
              componentes_resumo: computeComponentesResumo(allComp, unidades),
              componentes_calculo: computeComponentesCalculo(allComp, unidades),
              // Controle de exibição da tabela "MÉDIA DOS RESULTADOS"
              // true somente quando houver valor real em nen_medio OU ibutg_medio
              exibir_media_resultados: !!(_nenMedioFinal && String(_nenMedioFinal).trim() !== "") || exibir_media_ibutg || !!(media_concentracao && String(media_concentracao).trim() !== "") || !!(media_limite_tolerancia && String(media_limite_tolerancia).trim() !== ""),
              // Médias de Vibração (A(8))
              media_vci_aren,
              media_vci_vdvr,
              media_vmb_aren,
              exibir_media_vibracao_vci,
              exibir_media_vibracao_vmb,
              // IBUTG (Calor)
              ibutg_medio,
              exibir_media_ibutg,
            };
          })(),
        };
      });

      // Funções deste setor (vindas do cadastro de funções)
      const sectorFuncoes = funcoes
        .filter((f: any) => f.setor_id === sId)
        .map((f: any) => ({
          funcao: f.nome_funcao || "",
          nome_funcao: f.nome_funcao || "",
          cbo_codigo: f.cbo_codigo || "",
          cbo_descricao: f.cbo_descricao || "",
          descricao_atividades: f.descricao_atividades || "",
        }));

      // funcoes_ges agregado a partir dos riscos do setor (fallback "")
      const funcoesGesSetor = Array.from(
        new Set(sectorRisks.map(r => r.funcoes_ges).filter(Boolean))
      ).join(", ") || "";

      return {
        setor: sector?.nome_setor || "Setor",
        nome_setor: sector?.nome_setor || "Setor",
        ghe_ges: sector?.ghe_ges || "",
        descricao_ambiente: sector?.descricao_ambiente || "",
        local_trabalho: cf("local_trabalho"),
        jornada_trabalho: cf("jornada_trabalho"),

        funcoes_ges: funcoesGesSetor,
        funcoes: sectorFuncoes,
        riscos: riscosLoop
      };
    });

    // ─────────────────────────────────────────────────────────────
    // FILTRO GENÉRICO: só renderizar setores (GHE) que possuem
    // avaliação válida do agente. Uma avaliação é válida quando há
    // Resultado OU Avaliação/Parecer Técnico preenchidos.
    // Vale para qualquer agente (calor, ruído, químicos, biológicos…),
    // sem depender do nome do agente.
    // ─────────────────────────────────────────────────────────────
    const _avaliacaoValida = _avaliacaoValidaLib;
    const _riscoTemAvaliacao = _riscoExisteLib;

    const setoresFiltrados = setoresData
      .map((s: any) => {
        const riscosValidos = (s.riscos || [])
          .filter(_riscoTemAvaliacao)
          .map((r: any) => {
            const avaliacoesValidas = Array.isArray(r.avaliacoes)
              ? r.avaliacoes.filter(_avaliacaoValida)
              : r.avaliacoes;
            const contextoSetor = {
              setor: s.setor,
              nome_setor: s.nome_setor,
              ghe_ges: s.ghe_ges,
              descricao_ambiente: s.descricao_ambiente,
              local_trabalho: s.local_trabalho,
              jornada_trabalho: s.jornada_trabalho,
              funcoes_ges: s.funcoes_ges,
              funcoes: s.funcoes,
              // Delimitadores visuais do template: não devem imprimir texto.
              inicio_setor: "",
              fim_setor: "",
            };
            return {
              ...r,
              avaliacoes: avaliacoesValidas,
              ...contextoSetor,
              // Permite {{#riscos}}{{#is_calor}}{{#setores}} … apenas com
              // o setor que realmente possui a avaliação do agente.
              // As flags is_* são copiadas para o setor aninhado para que o
              // escopo automático por agente reconheça o bloco.
              setores: [{
                ...contextoSetor,
                ...Object.fromEntries(
                  Object.entries(r).filter(([k, v]) => k.startsWith("is_") && v === true),
                ),
                avaliacoes: avaliacoesValidas,
                riscos: [],
              }],
            };
          });
        return {
          ...s,
          inicio_setor: "",
          fim_setor: "",
          // Flags de agentes existentes no GHE/Setor (true/false)
          ...aggregateAgentFlags(riscosValidos),
          riscos: riscosValidos,
        };
      })
      // Setor sem nenhum agente avaliado não deve aparecer no documento.
      .filter((s: any) => (s.riscos || []).length > 0);

    // Limpeza final: remove coleções vazias e blocos condicionais falsos,
    // de modo que o template nunca receba estruturas sem dados.
    const setoresLimpos = sanitizeSetores(setoresFiltrados);

    // Agrupamento por AGENTE → apenas setores com avaliação válida daquele agente.
    const riscosAgrupados = (() => {
      const byAgent = new Map<string, any>();
      setoresFiltrados.forEach((s: any) => {
        (s.riscos || []).forEach((r: any) => {
          const key = `${String(r.agente_nome || "").toLowerCase().trim()}|${r.tipo_avaliacao}`;
          if (!byAgent.has(key)) {
            byAgent.set(key, { ...r, setores: [] });
          }
          byAgent.get(key).setores.push(r.setores[0]);
        });
      });
      return Array.from(byAgent.values());
    })();



    // Loop de riscos consolidado (parecer por risco)
    // Busca parecer/aposentadoria em qualquer fonte: nível raiz, resultados ou cache do BD
    const riscosConsolidados = riscos.map(r => {
      const allResults = [
        ...(r.resultados_detalhados || []),
        ...(r.resultados_componentes || []),
        ...(r.resultados_vibracao || []),
        ...(r.resultados_calor || []),
      ];
      const resultadoComParecer = allResults.find((x: any) => x?.parecer_tecnico);
      const resultadoComAposent = allResults.find((x: any) => x?.aposentadoria_especial);
      const dbParecer = cachedPareceres.find((p: any) => p.agente_id === r.agente_id);

      const parecer_tecnico =
        r.parecer_tecnico ||
        resultadoComParecer?.parecer_tecnico ||
        dbParecer?.parecer_tecnico ||
        "";
      const aposentadoria_especial =
        r.aposentadoria_especial ||
        resultadoComAposent?.aposentadoria_especial ||
        dbParecer?.aposentadoria_especial ||
        "";

      const tipoAgenteUpper = (r.tipo_agente || "").toUpperCase();
      const agenteNomeLower = (r.agente_nome || "").toLowerCase().trim();
      const normalized_agente_nome = (r.agente_nome || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      const FISICOS_NOMES = ["ruido", "calor", "vibracao", "radiacao nao ionizante", "frio", "umidade", "pressao"];
      const QUIMICOS_NOMES = ["poeira", "vapor", "fumo", "nevoa", "neblina", "gas", "gases", "solvente", "silica", "benzeno", "cimento", "hidrocarboneto"];
      const _isQ = tipoAgenteUpper.includes("QUIMI") || tipoAgenteUpper.includes("QUÍMI");
      const _isF = tipoAgenteUpper.includes("FISI") || tipoAgenteUpper.includes("FÍSI");
      const _isB = tipoAgenteUpper.includes("BIOLOG") || tipoAgenteUpper.includes("BIOLÓG");
      const _aQ = _isQ || QUIMICOS_NOMES.some(n => normalized_agente_nome.includes(n));
      const _aF = _isF || FISICOS_NOMES.some(n => normalized_agente_nome.includes(n));
      const _aB = _isB || normalized_agente_nome.includes("biolog") || normalized_agente_nome.includes("virus") || normalized_agente_nome.includes("bacter") || normalized_agente_nome.includes("fung");
      const tipoAgenteStr = (r.tipo_agente || "").toLowerCase();
      const _isQual =
        String(r.tipo_avaliacao || "").toLowerCase().includes("qualitativ")
        || tipoAgenteStr.includes("biológic") || tipoAgenteStr.includes("biologic")
        || tipoAgenteStr.includes("químicos - qualitat") || tipoAgenteStr.includes("quimicos - qualitat")
        || tipoAgenteStr.includes("radiação não ionizante") || tipoAgenteStr.includes("radiacao nao ionizante")
        || tipoAgenteStr.includes("frio")
        || normalized_agente_nome.includes("frio")
        || normalized_agente_nome.includes("umidade");
      const _isQuant = !_isQual && String(r.tipo_avaliacao || "").toLowerCase().includes("quantitativ");
      // Linhas da tabela qualitativa/quantitativa no loop consolidado {{#riscos}}{{#avaliacoes}}
      const avaliacoesConsolidadas = (r.items || []).length
        ? (r.items || []).map((item: any) => {
            const f = funcoes.find((x: any) => x.id === item.funcao_id);
            const fields = ltcatEvaluationFields(r, item, tecnicas);
            return {
              ...fields,
              colaborador: item.colaborador || fields.colaborador || "",
              funcao: item.funcao_nome || f?.nome_funcao || "",
              nome_funcao: item.funcao_nome || f?.nome_funcao || "",
              cbo_codigo: f?.cbo_codigo || "",
              cbo_descricao: f?.cbo_descricao || "",
              descricao_atividades: f?.descricao_atividades || "",
              descricao_atividade: f?.descricao_atividades || "",
              data_avaliacao: formatDateOnly(item.data_avaliacao || r.data_avaliacao),
              descricao_avaliacao:
                fields.descricao_avaliacao
                || item.descricao_avaliacao
                || r.descricao_tecnica
                || r.descricao_avaliacao
                || "",
              parecer_tecnico: item.parecer_tecnico || parecer_tecnico || "",
              aposentadoria_especial: item.aposentadoria_especial || aposentadoria_especial || "",
              situacao: item.situacao || "",
              resultado: item.resultado || r.resultado || "",
              componente_avaliado: item.componente_avaliado || "",
            };
          })
        : allResults.map((row: any) => {
            const f = funcoes.find((x: any) => x.id === row.funcao_id);
            const fields = ltcatEvaluationFields(r, row, tecnicas);
            return {
              ...fields,
              ...row,
              colaborador: row.colaborador || fields.colaborador || "",
              funcao: row.funcao_nome || f?.nome_funcao || "",
              nome_funcao: row.funcao_nome || f?.nome_funcao || "",
              data_avaliacao: formatDateOnly(row.data_avaliacao || r.data_avaliacao),
              descricao_avaliacao:
                fields.descricao_avaliacao
                || row.descricao_avaliacao
                || r.descricao_tecnica
                || r.descricao_avaliacao
                || "",
              parecer_tecnico: row.parecer_tecnico || parecer_tecnico || "",
              aposentadoria_especial: row.aposentadoria_especial || aposentadoria_especial || "",
            };
          });
      return {
        agente_nome: r.agente_nome || "",
        tipo_agente: r.tipo_agente || "",
        is_periculosidade: tipoDocumento === "periculosidade",
        is_insalubridade: tipoDocumento === "insalubridade",
        is_ltcat: tipoDocumento === "ltcat",
        normalized_agente_nome,
        is_quimico: _isQ,
        is_fisico: _isF,
        is_biologico: _isB,
        is_agente_fisico: _aF,
        is_agente_quimico: _aQ,
        is_agente_biologico: _aB,
        is_ruido: isAgenteRuido(r.agente_nome),
        is_calor: normalized_agente_nome.includes("calor") || (r.resultados_calor || []).length > 0,
        is_vibracao: agenteNomeLower.includes("vibra"),
        is_vibracao_corpo_inteiro: isAgentVCI(r.agente_nome || ""),
        is_vibracao_maos_bracos: isAgentVMB(r.agente_nome || ""),
        is_hidroxido_sodio: normalized_agente_nome.includes("hidroxido de sodio")
          || normalized_agente_nome.includes("hidroxido sodio")
          || normalized_agente_nome.includes("soda caustica")
          || normalized_agente_nome.replace(/\s/g, "").includes("naoh"),
        ...buildAgentFlags(r.agente_nome),
        ...buildMetalQuantitativeFlags({
          ...r,
          is_quantitativo: _isQuant,
          avaliacoes: [
            ...(r.resultados_detalhados || []),
            ...(r.resultados_componentes || []),
          ],
        }),
        is_qualitativo: _isQual,
        is_quantitativo: _isQuant,
        is_qualitativo_quimico: _isQual && _aQ,
        is_qualitativo_biologico: _isQual && _aB,
        is_qualitativo_fisico: _isQual && _aF,
        is_quimico_qualitativo: _isQual && _aQ,
        is_biologico_qualitativo: _isQual && _aB,
        is_fisico_qualitativo: _isQual && _aF,
        tipo_avaliacao: r.tipo_avaliacao || "",
        setor: setores.find(s => s.id === r.setor_id)?.nome_setor || "",
        ...ltcatRiskFields([r], [...avaliacoesConsolidadas, ...allResults.map(row => ltcatEvaluationFields(r, row, tecnicas))], tecnicas),
        avaliacoes: avaliacoesConsolidadas,
        parecer_tecnico,
        aposentadoria_especial,
        // ---- Variáveis de cálculo (NEN / Dose média / Químicos) ----
        nen_medio: ((r as any).nen_calc?.nen_medio != null
          ? Number((r as any).nen_calc.nen_medio).toFixed(1)
          : computeNenMedio(r.resultados_detalhados)) || "",
        dose_media: ((r as any).nen_calc?.dose_media != null
          ? Number((r as any).nen_calc.dose_media).toFixed(2)
          : computeDoseMedia(r.resultados_detalhados)) || "",
        media_concentracao: ((r as any).quimico_calc?.media_concentracao_manual != null && String((r as any).quimico_calc.media_concentracao_manual).trim() !== ""
          ? String((r as any).quimico_calc.media_concentracao_manual)
          : (r as any).quimico_calc?.media_concentracao != null
          ? String((r as any).quimico_calc.media_concentracao)
          : computeQuimicoMedias(r.resultados_componentes).media_concentracao) || "",
        media_limite_tolerancia: ((r as any).quimico_calc?.media_limite_tolerancia_manual != null && String((r as any).quimico_calc.media_limite_tolerancia_manual).trim() !== ""
          ? String((r as any).quimico_calc.media_limite_tolerancia_manual)
          : (r as any).quimico_calc?.media_limite_tolerancia != null
          ? String((r as any).quimico_calc.media_limite_tolerancia)
          : computeQuimicoMedias(r.resultados_componentes).media_limite_tolerancia) || "",
        componentes_resumo: computeComponentesResumo(r.resultados_componentes, unidades),
        componentes_calculo: computeComponentesCalculo(r.resultados_componentes, unidades),
        // Controle de exibição da tabela "MÉDIA DOS RESULTADOS"
        // true quando houver valor real em nen_medio OU médias químicas manuais
        exibir_media_resultados: !!(((r as any).nen_calc?.nen_medio != null
          ? Number((r as any).nen_calc.nen_medio).toFixed(1)
          : computeNenMedio(r.resultados_detalhados)) || "")
          || !!((r as any).quimico_calc?.media_concentracao_manual && String((r as any).quimico_calc.media_concentracao_manual).trim() !== "")
          || !!((r as any).quimico_calc?.media_limite_tolerancia_manual && String((r as any).quimico_calc.media_limite_tolerancia_manual).trim() !== ""),
        // ---- Médias A(8) — Vibração (consolidado por risco) ----
        ...(() => {
          const allVib = (r.resultados_vibracao || []) as any[];
          const valid = allVib.filter((x: any) => parseTempoExposicaoHoras(x?.tempo_exposicao) > 0);
          const isVCI = isAgentVCI(r.agente_nome || "");
          const isVMB = isAgentVMB(r.agente_nome || "");
          const podeCalc = valid.length > 1;
          const mAren = (isVCI && podeCalc) ? computeMediaVibracaoA8(valid, "aren_resultado", "vci")
                       : (isVMB && podeCalc) ? computeMediaVibracaoA8(valid, "aren_resultado", "vmb") : null;
          const mVdvr = (isVCI && podeCalc) ? computeMediaVibracaoA8(valid, "vdvr_resultado", "vci") : null;
          const fmtM = (n: number | null) => (n == null ? "" : n.toFixed(4));
          const media_vci_aren = isVCI ? fmtM(mAren) : "";
          const media_vci_vdvr = isVCI ? fmtM(mVdvr) : "";
          const media_vmb_aren = isVMB ? fmtM(mAren) : "";
          // ---- IBUTG (Calor) — média ponderada por tempo (consolidado por risco) ----
          const { ibutg_medio, exibir_media_ibutg } = buildMediaIbutg((r.resultados_calor || []) as any[]);
          return {
            media_vci_aren,
            media_vci_vdvr,
            media_vmb_aren,
            exibir_media_vibracao_vci: !!(media_vci_aren || media_vci_vdvr),
            exibir_media_vibracao_vmb: !!media_vmb_aren,
            ibutg_medio,
            exibir_media_ibutg,
          };
        })(),
      };
    });

    const templateData = {
      // Empresa
      empresa: empresa?.razao_social || empresa?.nome_fantasia || "",
      razao_social: empresa?.razao_social || "",
      nome_fantasia: empresa?.nome_fantasia || "",
      cnpj: empresa?.cnpj || "",
      cnae_principal: empresa?.cnae_principal || "",
      cnae: empresa?.cnae_principal || "",
      grau_risco: empresa?.grau_risco || "",
      endereco: empresa?.endereco || "",
      numero_funcionarios_fem: (contrato?.numero_funcionarios_fem ?? empresa?.numero_funcionarios_fem ?? 0).toString(),
      numero_funcionarios_masc: (contrato?.numero_funcionarios_masc ?? empresa?.numero_funcionarios_masc ?? 0).toString(),
      total_funcionarios: (contrato?.total_funcionarios ?? empresa?.total_funcionarios ?? 0).toString(),
      jornada_trabalho: cf("jornada_trabalho"),
      local_trabalho: cf("local_trabalho"),

      // Contrato (lidos da tabela `contratos`; fallback para `empresas` por compatibilidade)
      numero_contrato: cf("numero_contrato"),
      cnpj_contratante: cf("cnpj_contratante"),
      nome_contratante: cf("nome_contratante"),
      vigencia_inicio: fmtDate(contrato?.vigencia_inicio),
      vigencia_fim: fmtDate(contrato?.vigencia_fim),
      escopo_contrato: cf("escopo_contrato"),

      // Responsáveis
      gestor_nome: cf("gestor_nome"),
      gestor_email: cf("gestor_email"),
      gestor_telefone: cf("gestor_telefone"),
      fiscal_nome: cf("fiscal_nome"),
      fiscal_email: cf("fiscal_email"),
      fiscal_telefone: cf("fiscal_telefone"),
      preposto_nome: cf("preposto_nome"),
      preposto_email: cf("preposto_email"),
      preposto_telefone: cf("preposto_telefone"),


      // Documento
      responsavel,
      crea,
      cargo,
      data: dataElab ? formatDateOnly(dataElab) : "",

      // Revisões
      revisoes: revisoes.map(r => ({
        revisao: r.revisao || "",
        data_revisao: r.data_revisao ? formatDateOnly(r.data_revisao) : "",
        motivo: r.motivo || "",
        responsavel: r.responsavel || ""
      })),

      // Flags globais de agentes presentes no documento
      ...aggregateAgentFlags(setoresFiltrados.flatMap((s: any) => s.riscos || [])),

      // Setores com funções e riscos
      setores: setoresLimpos,
      // Agentes agrupados, cada um já com apenas os setores que possuem avaliação válida
      riscos_agrupados: riscosAgrupados
        .map((r: any) => sanitizeRisco(r))
        .filter((r: any) => Array.isArray(r.setores) && r.setores.length > 0),

      // Loop de riscos consolidado (parecer por risco)
      riscos: riscosConsolidados.filter(_riscoTemAvaliacao).map((r: any) => sanitizeRisco(r)),


      // Loop GLOBAL de equipamentos (agregado de todas as avaliações de risco).
      // Permite uso de {{#equipamentos}}...{{/equipamentos}} no nível raiz do template.
      // IMPORTANTE: lê direto de `riscos` (store), pois `riscosConsolidados` não inclui equipamentos_avaliacao.
      equipamentos: (() => {
        const all: any[] = [];
        const seen = new Set<string>();
        (riscos || []).forEach((r: any) => {
          (r.equipamentos_avaliacao || []).forEach((eq: any) => {
            const nome = eq.nome_equipamento || eq.nome || "";
            const serie = eq.serie_equipamento || eq.numero_serie || "";
            const dataAval = eq.data_avaliacao || "";
            const key = `${nome}|${serie}|${dataAval}`;
            if (seen.has(key)) return;
            seen.add(key);
            all.push({
              agente_nome: eq.agente_nome || r.agente_nome || "",
              nome,
              nome_equipamento: nome,
              numero_serie: serie,
              serie_equipamento: serie,
              marca_modelo: eq.modelo_equipamento || eq.marca_modelo || "",
              modelo_equipamento: eq.modelo_equipamento || eq.marca_modelo || "",
              data_avaliacao: dataAval ? formatDateOnly(dataAval) : "",
              data_calibracao: eq.data_calibracao ? formatDateOnly(eq.data_calibracao) : "",
            });
          });
        });
        return all;
      })(),
    };

    console.log("📋 [LTCAT] JSON enviado ao template:", JSON.stringify(templateData, null, 2));
    console.log("🧪 [LTCAT] RISCOS COM PARECER:", templateData.setores.flatMap((s: any) => s.riscos).map((r: any) => ({
      agente: r.agente_nome,
      parecer_tecnico: r.parecer_tecnico,
      aposentadoria_especial: r.aposentadoria_especial,
    })));
    if (modo === "insalubridade") {
      console.log("INSALUBRIDADE - DADOS:", templateData);
    }
    console.log("🏷️ [LTCAT] RISCOS COM FLAGS:", templateData.setores.flatMap((s: any) => s.riscos).map((r: any) => ({
      agente: r.agente_nome, tipo: r.tipo_agente,
      is_ruido: r.is_ruido, is_calor: r.is_calor, is_vibracao: r.is_vibracao,
      is_vibracao_corpo_inteiro: r.is_vibracao_corpo_inteiro, is_vibracao_maos_bracos: r.is_vibracao_maos_bracos,
      is_quimico: r.is_quimico, is_biologico: r.is_biologico, is_fisico: r.is_fisico,
    })));
    const qualitativosFlat = templateData.setores.flatMap((s: any) => s.riscos).filter((r: any) => r.is_qualitativo);
    console.log("📝 [LTCAT] QUALITATIVOS JSON:", qualitativosFlat);
    console.log("📝 [LTCAT] QUALITATIVOS AVALIACOES:", qualitativosFlat.flatMap((r: any) => (r.avaliacoes || []).map((a: any) => ({
      agente: r.agente_nome,
      data_avaliacao: a.data_avaliacao,
      colaborador: a.colaborador,
      funcao: a.funcao,
      descricao_avaliacao: a.descricao_avaliacao,
    }))));
    const quimicosFlat = templateData.setores.flatMap((s: any) => s.riscos).filter((r: any) => r.is_quimico);
    console.log("🧪 [LTCAT] QUIMICOS JSON:", quimicosFlat);
    console.log("🧪 [LTCAT] QUIMICOS AVALIACOES:", quimicosFlat.flatMap((r: any) => (r.avaliacoes || []).map((a: any) => ({
      agente: r.agente_nome,
      data_avaliacao: a.data_avaliacao,
      colaborador: a.colaborador,
      funcao: a.funcao,
      componente_avaliado: a.componente_avaliado,
      resultado: a.resultado,
      unidade_resultado: a.unidade_resultado,
      limite_tolerancia: a.limite_tolerancia,
      unidade_limite: a.unidade_limite,
      situacao: a.situacao,
      cod_gfip: a.cod_gfip,
    }))));
    // Validação: químicos sem componente/resultado/limite
    const quimicosIncompletos = quimicosFlat.flatMap((r: any) =>
      (r.avaliacoes || [])
        .filter((a: any) => !a.componente_avaliado || !a.resultado || !a.limite_tolerancia)
        .map((a: any) => ({ agente: r.agente_nome, colaborador: a.colaborador, faltando: ["componente_avaliado", "resultado", "limite_tolerancia"].filter(k => !a[k]) }))
    );
    if (quimicosIncompletos.length) {
      console.warn("⚠️ [LTCAT] QUIMICOS incompletos:", quimicosIncompletos);
      toast.warning(`Dados de componentes químicos incompletos em ${quimicosIncompletos.length} avaliação(ões). Verifique o console.`);
    }
    console.log("🔥 [LTCAT] AVALIACOES CALOR:", templateData.setores.flatMap((s: any) => s.riscos).filter((r: any) => r.is_calor).flatMap((r: any) => r.avaliacoes || []));
    console.log("📳 [LTCAT] VIBRACAO VCI:", templateData.setores.flatMap((s: any) => s.riscos).filter((r: any) => r.is_vibracao_corpo_inteiro));
    console.log("🤚 [LTCAT] VIBRACAO VMB:", templateData.setores.flatMap((s: any) => s.riscos).filter((r: any) => r.is_vibracao_maos_bracos));

    // 🔍 Diagnóstico: lista campos vazios por avaliação para detectar mapeamento ausente
    const allAvals = templateData.setores.flatMap((s: any) =>
      s.riscos.flatMap((r: any) => (r.avaliacoes || []).map((a: any) => ({ agente: r.agente_nome, ...a })))
    );
    const checkFields = ["data_avaliacao", "colaborador", "funcao", "resultado", "limite_tolerancia", "situacao", "cod_gfip"];
    const empty = allAvals.map(a => {
      const missing = checkFields.filter(k => !a[k] || a[k] === "");
      return missing.length ? { agente: a.agente, colaborador: a.colaborador, missing } : null;
    }).filter(Boolean);
    if (empty.length) console.warn("⚠️ [LTCAT] AVALIACOES com campos vazios:", empty);

    const riscosSemParecer = templateData.setores
      .flatMap((s: any) => s.riscos)
      .filter((r: any) => !r.parecer_tecnico || !r.aposentadoria_especial);
    if (riscosSemParecer.length > 0) {
      const nomes = riscosSemParecer.map((r: any) => r.agente_nome || "—").join(", ");
      console.warn("⚠️ [LTCAT] Riscos sem parecer:", nomes);
      (templateData as any).__pareceres_incompletos = nomes;
    }

    return templateData;
  };

  const parseDocxErrors = (err: any): any[] => {
    if (err?.properties?.errors) {
      return err.properties.errors.map((e: any) => {
        const id = e.properties?.id || "unknown";
        const explanation = e.properties?.explanation || e.message || "Erro desconhecido";
        const xtag = e.properties?.xtag || "";
        const file = e.properties?.file || "document.xml";

        let tipo = "Desconhecido";
        let correcao = "";

        if (id === "unopened_tag" || id === "unopened_loop") {
          tipo = "Loop fechado sem abertura";
          correcao = `Adicione {{#${xtag}}} antes de {{/${xtag}}} no template`;
        } else if (id === "unclosed_tag" || id === "unclosed_loop") {
          tipo = "Loop aberto sem fechamento";
          correcao = `Adicione {{/${xtag}}} após {{#${xtag}}} no template`;
        } else if (id === "closing_tag_does_not_match_opening_tag") {
          tipo = "Tag de fechamento não corresponde à abertura";
          correcao = `Verifique se {{#tag}} e {{/tag}} usam o mesmo nome`;
        } else if (id === "undefined_tag" || id === "scopeparser_execution_failed") {
          tipo = "Variável inexistente nos dados";
          // Sugestão "Você quis dizer..."
          const knownVars = [
            "descricao_atividades", "cbo_codigo", "cbo_descricao", "nome_funcao", "funcao",
            "agente_nome", "parecer_tecnico", "aposentadoria_especial",
            "nome_equipamento", "amostrador", "modelo_equipamento", "serie_equipamento", "data_avaliacao", "data_calibracao",
            "razao_social", "cnpj", "cnae_principal", "grau_risco", "endereco",
            "setor", "ghe_ges", "descricao_ambiente", "local_trabalho", "jornada_trabalho",
            "codigo_esocial", "descricao_esocial", "fonte_geradora", "danos_saude", "medidas_controle",
            "tipo_exposicao", "propagacao", "tipo_avaliacao", "tipo_agente",
            "resultado", "unidade_resultado", "limite_tolerancia", "unidade_limite",
            "epi_nome", "epi_ca", "epi_atenuacao", "epi_eficaz", "epc_nome", "epc_eficaz",
          ];
          const suggestion = knownVars.find(k => k.toLowerCase().startsWith(xtag.toLowerCase().slice(0, 5)) || k.includes(xtag.replace(/s$/, "")));
          correcao = suggestion
            ? `A variável {{${xtag}}} não existe. Você quis dizer {{${suggestion}}}?`
            : `A variável {{${xtag}}} não existe nos dados enviados. Verifique o nome ou remova do template`;
        } else if (id === "multi_error") {
          tipo = "Múltiplos erros";
        } else if (id === "raw_xml_tag_not_in_paragraph") {
          tipo = "Tag XML fora de parágrafo";
          correcao = "Mova a tag para dentro de um parágrafo no .docx";
        } else {
          correcao = explanation;
        }

        return { id, tipo, variavel: xtag, explicacao: explanation, arquivo: file, correcao };
      });
    }
    return [{ id: "generic", tipo: "Erro genérico", variavel: "", explicacao: err.message || String(err), arquivo: "", correcao: "Verifique o template .docx" }];
  };

  // Smart data validation - checks if all required data exists
  const validateDataCompleteness = (templateData: any): { tipo: string; mensagem: string; explicacao: string; correcao: string; severidade: "erro" | "aviso" }[] => {
    const issues: { tipo: string; mensagem: string; explicacao: string; correcao: string; severidade: "erro" | "aviso" }[] = [];

    if (!templateData.empresa) issues.push({ tipo: "Dados", mensagem: "Empresa não selecionada", explicacao: "O campo empresa está vazio nos dados do documento.", correcao: "Volte ao passo 1 e selecione uma empresa.", severidade: "erro" });
    if (!templateData.cnpj) issues.push({ tipo: "Dados", mensagem: "CNPJ não preenchido", explicacao: "O CNPJ da empresa não foi encontrado no cadastro.", correcao: "Edite a empresa e preencha o CNPJ.", severidade: "aviso" });
    if (!templateData.setores || templateData.setores.length === 0) issues.push({ tipo: "Dados", mensagem: "Nenhum setor com risco cadastrado", explicacao: "Não há setores com avaliações de risco.", correcao: "Volte ao passo 2 e adicione riscos por setor.", severidade: "erro" });

    if (templateData.setores) {
      templateData.setores.forEach((s: any, si: number) => {
        if (!s.riscos || s.riscos.length === 0) {
          issues.push({ tipo: "Dados", mensagem: `Setor "${s.setor}" sem riscos`, explicacao: "O setor não possui agentes de risco cadastrados.", correcao: `Adicione riscos ao setor ${s.setor}.`, severidade: "aviso" });
        }
        s.riscos?.forEach((r: any) => {
          if (!r.avaliacoes || r.avaliacoes.length === 0) {
            issues.push({ tipo: "Dados", mensagem: `Agente "${r.agente_nome}" em "${s.setor}" sem avaliações`, explicacao: "Nenhuma avaliação registrada para este agente.", correcao: "Adicione resultados de avaliação para o agente.", severidade: "aviso" });
          }
          r.avaliacoes?.forEach((av: any) => {
            if (!av.colaborador) issues.push({ tipo: "Dados", mensagem: `Avaliação sem colaborador em "${r.agente_nome}"`, explicacao: "O campo colaborador está vazio.", correcao: "Preencha o nome do colaborador na avaliação.", severidade: "aviso" });
            if (!av.parecer_tecnico) issues.push({ tipo: "Dados", mensagem: `Sem parecer técnico para "${r.agente_nome}" - "${av.colaborador || 'N/A'}"`, explicacao: "O parecer técnico não foi preenchido.", correcao: "Edite o risco e preencha a Seção 7 — Parecer Técnico.", severidade: "aviso" });
          });
        });
      });
    }

    return issues;
  };

  // Helper: load template (supports .docx via Docxtemplater and .html via Mustache→DOCX)
  // Returns a uniform object with render() and toBlob() so callers stay agnostic.
  const loadTemplateDoc = async () => {
    const template = templates.find((t: any) => t.id === selectedTemplate);
    if (!template) throw new Error("Template não encontrado");

    const { data: fileData, error: downloadError } = await supabase.storage
      .from("templates")
      .download(template.file_path);
    if (downloadError) throw downloadError;

    const path: string = String(template.file_path || "").toLowerCase();
    const isHtml = path.endsWith(".html") || path.endsWith(".htm");

    if (isHtml) {
      const htmlSource = await fileData.text();
      let lastData: any = null;
      const wrapper: any = {
        kind: "html",
        render(data: any) { lastData = data; },
        async toBlob() { return await renderHtmlTemplateToDocx(htmlSource, lastData ?? {}); },
        // Compat: expose getZip().generate() shape used by current callers
        getZip() {
          return {
            generate: async () => await renderHtmlTemplateToDocx(htmlSource, lastData ?? {}),
          };
        },
      };
      return wrapper;
    }

    const arrayBuffer = await fileData.arrayBuffer();
    const zip = new PizZip(arrayBuffer);
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      delimiters: { start: "{{", end: "}}" },
      // Regra global: o que não existe no cadastro é removido do contexto
      // (ver src/lib/riscoContext.ts). Sem nullGetter, o Docxtemplater
      // imprimiria "undefined" nessas tags e quebraria a limpeza.
      nullGetter: () => "",
      // Escopo automático dos loops por agente: cada bloco {{#setores}} do
      // template recebe apenas os setores/riscos do agente usado dentro dele
      // (ver src/lib/setorLoopScope.ts). Evita cabeçalhos de GHE repetidos e
      // tabelas vazias em templates com uma seção por agente.
      parser: createAgentScopedParser(),
    });
    return doc;
  };

  // function declaration: hoisted — evita TDZ se o load chamar antes da linha const.
  function buildAvaliacoesPayload(
    riscosSource: RiscoEntry[] = riscos,
    contratoIdFonte: string = contratoId,
  ) {
    const asNumber = (value: any) => {
      if (value == null || value === "") return null;
      const parsed = Number(String(value).replace(",", "."));
      return Number.isFinite(parsed) ? parsed : null;
    };
    /** IDs únicos em todo o payload (não só dentro de um array) — evita ON CONFLICT entre avaliações. */
    const seenIds = new Set<string>();
    const ensureUniqueRowIds = <T extends { id?: string }>(rows: T[]): T[] => {
      return rows.map((row) => {
        let id = String(row.id || "").trim();
        if (!id || seenIds.has(id)) id = crypto.randomUUID();
        seenIds.add(id);
        return { ...row, id };
      });
    };
    const belongsToItem = (row: any, item: any, itemsLen: number) => {
      // Nunca associar por nome de colaborador: vários resultados iguais (mesmo
      // nome/data/valor) precisam permanecer linhas independentes.
      if (row?.id && item?.id && String(row.id) === String(item.id)) return true;
      if (itemsLen <= 1) return true;
      return false;
    };
    const flattenComponentes = (rows: any[]) => rows.flatMap((row: any) => {
      const components = Array.isArray(row.componentes) && row.componentes.length
        ? row.componentes
        : (row.componente || row.componente_avaliado || row.resultado != null ? [row] : []);
      return components.map((component: any, ordem: number) => ({
        id: component.id || crypto.randomUUID(),
        ordem,
        componente: component.componente_avaliado || component.componente || row.componente || "",
        cas: component.cas || "",
        resultado: asNumber(component.resultado ?? row.resultado),
        unidade_resultado_id: component.unidade_resultado_id || row.unidade_resultado_id || "",
        limite_tolerancia: asNumber(component.limite_tolerancia ?? row.limite_tolerancia),
        unidade_limite_id: component.unidade_limite_id || row.unidade_limite_id || "",
        tempo_coleta: component.tempo_coleta || row.tempo_coleta || "",
        unidade_tempo_coleta: component.unidade_tempo_coleta || row.unidade_tempo_coleta || "",
        dose_percentual: asNumber(component.dose_percentual ?? row.dose_percentual),
        situacao: component.situacao || row.situacao || "",
        cod_gfip: component.cod_gfip || row.cod_gfip || "",
        colaborador: row.colaborador || "",
        funcao_id: row.funcao_id || "",
        data_avaliacao: normalizeDateOnly(row.data_avaliacao || ""),
        descricao_avaliacao: row.descricao_avaliacao || row.descricao_tecnica || "",
        parecer_tecnico: row.parecer_tecnico || "",
        aposentadoria_especial: row.aposentadoria_especial || "",
        numero_serie_bomba: component.numero_serie_bomba || row.numero_serie_bomba || "",
        amostrador: component.amostrador || row.amostrador || "",
      }));
    });

    return riscosSource.flatMap((risk) => {
      const items = risk.items || [];
      return items.map((item, index) => {
      const filter = (rows?: any[]) => (rows || []).filter((row) => belongsToItem(row, item, items.length));
      return sanitizeLtcatEvaluationForSave({
        id: item.id,
        ficha_tecnica_resultado_id: risk.ficha_tecnica_resultado_id || "",
        contrato_id: contratoIdPersistivel(contratoIdFonte) ?? "",
        setor_id: risk.setor_id || "",
        funcao_id: item.funcao_id || "",
        colaborador: item.colaborador || "",
        tipo_avaliacao: risk.tipo_avaliacao || "",
        tipo_agente: risk.tipo_agente || "",
        agente_id: risk.agente_id || "",
        tecnica_id: risk.tecnica_id || "",
        equipamento_id: risk.equipamento_id || "",
        resultado: asNumber(risk.resultado),
        unidade_resultado_id: risk.unidade_resultado_id || "",
        limite_tolerancia: asNumber(risk.limite_tolerancia),
        unidade_limite_id: risk.unidade_limite_id || "",
        codigo_esocial: risk.codigo_esocial || "",
        descricao_esocial: risk.descricao_esocial || "",
        propagacao: Array.isArray(risk.propagacao)
          ? risk.propagacao
          : String(risk.propagacao || "").split(",").map((v) => v.trim()).filter(Boolean),
        tipo_exposicao: risk.tipo_exposicao || "",
        fonte_geradora: risk.fonte_geradora || "",
        danos_saude: risk.danos_saude || "",
        medidas_controle: risk.medidas_controle || "",
        descricao_avaliacao: descricaoTecnicaGravada(risk, [item]),
        parecer_tecnico: risk.parecer_tecnico || "",
        aposentadoria_especial: risk.aposentadoria_especial || "",
        data_avaliacao: normalizeDateOnly(risk.data_avaliacao || ""),
        funcoes_ges: risk.funcoes_ges || "",
        tempo_coleta: risk.tempo_coleta || "",
        unidade_tempo_coleta: risk.unidade_tempo_coleta || "",
        componentes: ensureUniqueRowIds(flattenComponentes(filter(risk.resultados_componentes))),
        calor: ensureUniqueRowIds(filter(risk.resultados_calor).map((row, ordem) => ({
          ...row, id: row.id || crypto.randomUUID(),
          ordem,
          data_avaliacao: normalizeDateOnly(row.data_avaliacao || ""),
          ibutg_medido: asNumber(row.ibutg_resultado ?? row.ibutg_medido ?? row.exposicao ?? row.resultado_calor),
          ibutg_limite: asNumber(row.ibutg_limite ?? row.limite_tolerancia ?? row.limite_tolerancia_calor),
          m_kcal_h: asNumber(row.m_kcal_h),
        }))),
        vibracao: ensureUniqueRowIds(filter(risk.resultados_vibracao).map((row, ordem) => ({
          ...row, id: row.id || crypto.randomUUID(),
          ordem,
          data_avaliacao: normalizeDateOnly(row.data_avaliacao || ""),
          aren: asNumber(row.aren_resultado ?? row.aren),
          vdvr: asNumber(row.vdvr_resultado ?? row.vdvr),
          aren_limite: asNumber(row.aren_limite),
          vdvr_limite: asNumber(row.vdvr_limite),
          tempo_exposicao: row.tempo_exposicao || row.tempo_coleta || "",
        }))),
        resultados: ensureUniqueRowIds(filter(risk.resultados_detalhados).map((row, ordem) => ({
          ...row, id: row.id || crypto.randomUUID(),
          ordem,
          data_avaliacao: normalizeDateOnly(row.data_avaliacao || ""),
          resultado: asNumber(row.resultado),
          limite_tolerancia: asNumber(row.limite_tolerancia),
          dose_percentual: asNumber(row.dose_percentual),
        }))),
        equipamentos: ensureUniqueRowIds(index === 0 ? (risk.equipamentos_avaliacao || []).map((row, ordem) => ({
          ...row, id: row.id || crypto.randomUUID(),
          ordem,
          data_avaliacao: normalizeDateOnly(row.data_avaliacao || ""),
          data_calibracao: normalizeDateOnly(row.data_calibracao || ""),
        })) : []),
        epi_epc: risk.epi_id || risk.epc_id || risk.epi_eficaz || risk.epc_eficaz ? {
          // Sempre vazio: a RPC resolve por avaliacao_id (evita PK duplicada entre avaliações).
          id: "",
          epi_id: risk.epi_id || "", epi_ca: risk.epi_ca || "",
          epi_atenuacao: risk.epi_atenuacao || "", epi_eficaz: risk.epi_eficaz || "",
          epc_id: risk.epc_id || "", epc_eficaz: risk.epc_eficaz || "",
        } : {},
      }, contratoIdFonte);
    });
    }) as LtcatSerializedEvaluation[];
  }

  const sendPendingOperation = async (operation: LtcatPendingOperation) => {
    if (!navigator.onLine) throw new Error("offline");

    // Fronteira UUID/data: sanitiza patch e avaliações (inclui fila antiga inválida).
    const documentPatch = sanitizeLtcatDocumentPatch(operation.documentPatch || {});
    const contratoHint =
      typeof operation.snapshot?.contratoId === "string"
        ? operation.snapshot.contratoId
        : typeof documentPatch.contrato_id === "string"
          ? documentPatch.contrato_id
          : null;
    const avaliacoes = operation.changes.upserts.map((row) =>
      sanitizeLtcatEvaluationForSave(row, contratoHint),
    );

    if (operation.createDocument) {
      const { error: insertError } = await supabase.from("documentos").insert({
        id: operation.documentId,
        tipo: operation.tipoDocLabel,
        file_path: null,
        ...documentPatch,
      } as any);
      if (insertError && !/duplicate|unique/i.test(insertError.message)) throw insertError;
    }

    const rpcArgs = {
      _documento_id: operation.documentId,
      _empresa_id: operation.empresaId,
      _tipo_documento: operation.tipoDocumento,
      _expected_row_version: operation.expectedVersion,
      _document_patch: documentPatch,
      _avaliacoes: avaliacoes,
      _delete_avaliacao_ids: operation.changes.deleteEvaluationIds,
      _delete_child_ids: operation.changes.deleteChildIds,
      _pareceres: Array.isArray(operation.pareceres) ? operation.pareceres : [],
    };
    let { data, error } = await (supabase as any).rpc("save_ltcat_documento_v2", rpcArgs);
    // Compat: banco ainda sem migration do 9º parâmetro (_pareceres).
    if (error && /pareceres|Could not find the function|function.*does not exist|PGRST202/i.test(error.message || "")) {
      const { _pareceres: _ignored, ...legacyArgs } = rpcArgs;
      ({ data, error } = await (supabase as any).rpc("save_ltcat_documento_v2", legacyArgs));
      if (!error && rpcArgs._pareceres.length > 0) {
        const { error: parecerError } = await supabase.from("ltcat_pareceres").upsert(
          rpcArgs._pareceres as any[],
          { onConflict: "empresa_id,setor_id,funcao_id,agente_id,colaborador_nome" },
        );
        if (parecerError) console.warn("[LTCAT] pareceres pós-save:", parecerError.message);
      }
    }
    if (error) throw new Error(`Falha ao gravar avaliações: ${error.message}`);
    if (data?.conflict) {
      const { data: current } = await supabase
        .from("documentos")
        .select("row_version, draft_snapshot")
        .eq("id", operation.documentId)
        .maybeSingle();
      {
        const pendingDbSnap = operation.databaseSnapshot
          ?? createLtcatDatabaseSnapshot(operation.snapshot || {});
        if (stableFingerprint((current as any)?.draft_snapshot) === stableFingerprint(pendingDbSnap)) {
          return { rowVersion: Number((current as any)?.row_version || data.current_row_version), alreadyConfirmed: true };
        }
      }
      throw new Error("Existem alterações mais recentes neste documento. Seus dados locais foram preservados; revise antes de sincronizar novamente.");
    }
    if (!data?.ok || data.count !== avaliacoes.length) {
      throw new Error("O banco não confirmou todas as alterações enviadas.");
    }
    return { rowVersion: Number(data.row_version), alreadyConfirmed: false };
  };

  const confirmPendingOperation = async (operation: LtcatPendingOperation, rowVersion: number) => {
    const removed = await durableQueueRef.current.removeIfRevision(operation.key, operation.revision);
    if (!removed) return false;
    documentVersionRef.current = rowVersion;
    evaluationBaselineRef.current = createLtcatBaseline(operation.evaluations);
    explicitDeletedEvaluationIdsRef.current.clear();
    pendingProtectedRef.current = false;
    markSnapshotAsSaved(operation.snapshot, "auto");
    setSaveState("saved");
    setSaveError("");
    return true;
  };

  const schedulePendingRetry = (operation: LtcatPendingOperation) => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    const attempts = operation.attempts + 1;
    const delay = retryDelayMs(attempts - 1);
    const next = { ...operation, attempts, nextAttemptAt: Date.now() + delay };
    durableQueueRef.current.put(next).catch(console.error);
    retryTimerRef.current = setTimeout(() => {
      if (!navigator.onLine) return;
      setSaveState("syncing");
      saveQueueRef.current(async () => {
        const latest = await durableQueueRef.current.get(operation.key);
        if (!latest || latest.conflict) return false;
        try {
          const result = await sendPendingOperation(latest);
          return confirmPendingOperation(latest, result.rowVersion);
        } catch (error) {
          if (isVersionConflictMessage(error instanceof Error ? error.message : String(error))) {
            await durableQueueRef.current.put({ ...latest, conflict: true });
            setSaveState("conflict");
            setSaveError("Existe uma versão mais recente no banco. Suas alterações locais continuam protegidas.");
          } else if (isTransientSaveError(error)) {
            setSaveState(navigator.onLine ? "pending" : "offline");
            schedulePendingRetry(latest);
          } else {
            setSaveState("pending");
            setSaveError(error instanceof Error ? error.message : "Falha temporária ao sincronizar.");
          }
          return false;
        }
      });
    }, delay);
  };

  const stagePendingSnapshot = async (snapshot: Record<string, any>) => {
    if (!user?.id || !snapshot.empresaId) throw new Error("Sessão e empresa são obrigatórias.");
    if (isEditMode && documentVersionRef.current == null) {
      throw new Error("Versão do documento indisponível. Recarregue o documento antes de salvar.");
    }
    const selectedEmpObj = empresas.find((e: any) => e.id === snapshot.empresaId);
    const empresaNome = selectedEmpObj?.razao_social || selectedEmpObj?.nome_fantasia || "Empresa";
    const databaseSnapshot = createLtcatDatabaseSnapshot(snapshot);
    const snapshotFingerprint = stableFingerprint(snapshot);
    const documentPatch = sanitizeLtcatDocumentPatch({
      empresa_id: snapshot.empresaId,
      empresa_nome: empresaNome,
      // UI usa o slug "independente"; a coluna documentos.contrato_id é uuid|null.
      contrato_id: contratoIdPersistivel(snapshot.contratoId),
      template_id: snapshot.selectedTemplate || null,
      responsavel_tecnico: snapshot.responsavel || null,
      crea: snapshot.crea || null,
      cargo: snapshot.cargo || null,
      data_elaboracao: normalizeDateOnly(snapshot.dataElab || "") || null,
      alteracoes_documento: snapshot.alteracoesDoc || null,
      revisoes: snapshot.revisoes || [],
      current_step: snapshot.step ?? 0,
      draft_snapshot: databaseSnapshot,
      status: typeof snapshot.status === "string" && snapshot.status
        ? snapshot.status
        : "rascunho",
      ...(typeof snapshot.file_path === "string" && snapshot.file_path
        ? { file_path: snapshot.file_path }
        : {}),
    });
    const docId = currentDraftIdRef.current || crypto.randomUUID();
    const expectedVersion = documentVersionRef.current ?? 1;
    const evaluations = buildAvaliacoesPayload(snapshot.riscos || [], snapshot.contratoId || contratoId) || [];
    const ids = evaluations.map((row) => row.id);
    if (new Set(ids).size !== ids.length) throw new Error("Foram encontrados identificadores repetidos nas avaliações.");
    const key = pendingOperationKey(user.id, tipoDocumento, docId);
    const previous = await durableQueueRef.current.get(key);
    const needsSync = stableFingerprint(createLtcatPersistedSnapshot(snapshot)) !== lastSavedFingerprintRef.current || Boolean(previous?.needsSync);
    const pareceresPendentes = pendingPareceresRef.current;
    const operation = createPendingOperation({
      userId: user.id,
      documentId: docId,
      empresaId: snapshot.empresaId,
      tipoDocumento,
      tipoDocLabel,
      expectedVersion,
      createDocument: previous?.createDocument ?? !currentDraftIdRef.current,
      documentPatch,
      changes: diffLtcatEvaluations(evaluations, evaluationBaselineRef.current, explicitDeletedEvaluationIdsRef.current),
      evaluations,
      pareceres: pareceresPendentes.length > 0 ? pareceresPendentes : previous?.pareceres,
      snapshot,
      snapshotFingerprint,
      databaseSnapshot,
      needsSync,
    }, previous);
    await durableQueueRef.current.put(operation);
    lastCheckpointFingerprintRef.current = JSON.stringify(snapshot);
    pendingProtectedRef.current = needsSync;
    if (!currentDraftIdRef.current) {
      setCurrentDraftId(docId);
      currentDraftIdRef.current = docId;
      documentVersionRef.current = expectedVersion;
      navigate(`/documentos/${tipoDocumento}/editar/${docId}`, { replace: true });
    }
    return operation;
  };

  // SALVAR - persiste snapshot completo + avaliações normalizadas
  const handleSaveDraftInner = async (
    silent = false,
    overrides: Record<string, any> = {},
    force = false,
  ): Promise<LtcatSaveAck> => {
    const snapshot = buildDraftSnapshot(overrides);
    const fingerprint = stableFingerprint(createLtcatPersistedSnapshot(snapshot));

    if (!snapshot.empresaId) {
      if (!silent) toast.error("Selecione uma empresa antes de salvar");
      return "failed";
    }

    if (!force && fingerprint === lastSavedFingerprintRef.current && !pendingProtectedRef.current) {
      if (!silent) toast.info("Nenhuma alteração para salvar");
      return "confirmed";
    }

    isPersistingRef.current = true;
    setSavingDraft(true);
    setSaveState(navigator.onLine ? "saving" : "offline");
    setSaveError("");
    try {

      const pendingKey = user?.id && currentDraftIdRef.current
        ? pendingOperationKey(user.id, tipoDocumento, currentDraftIdRef.current)
        : "";
      const staged = pendingKey ? await durableQueueRef.current.get(pendingKey) : null;
      const canReuse =
        canReusePendingOperation(staged, stableFingerprint(snapshot))
        && pendingPareceresRef.current.length === 0;
      const operation = canReuse
        ? staged as LtcatPendingOperation
        : await stagePendingSnapshot(snapshot);
      const docId = operation.documentId;
      const createDocument = operation.createDocument;
      setSaveState(navigator.onLine ? "saving" : "offline");
      if (!navigator.onLine) {
        schedulePendingRetry(operation);
        if (!silent) toast.info("Sem conexão — suas alterações estão protegidas e serão sincronizadas automaticamente.");
        return "queued";
      }

      try {
        const result = await sendPendingOperation(operation);
        const confirmed = await confirmPendingOperation(operation, result.rowVersion);
        if (!confirmed) {
          const latest = await durableQueueRef.current.get(operation.key);
          if (latest) {
            const rebased = {
              ...latest,
              expectedVersion: result.rowVersion,
              createDocument: false,
              changes: diffLtcatEvaluations(
                latest.evaluations,
                createLtcatBaseline(operation.evaluations),
                latest.changes.deleteEvaluationIds,
              ),
            };
            await durableQueueRef.current.put(rebased);
            setSaveState("pending");
            schedulePendingRetry(rebased);
          }
          return "queued";
        }
        markSnapshotAsSaved(snapshot, silent ? "auto" : "manual");
        if (!silent) toast.success("Salvo com sucesso");
        return "confirmed";
      } catch (error) {
        if (isVersionConflictMessage(error instanceof Error ? error.message : String(error))) {
          await durableQueueRef.current.put({ ...operation, conflict: true });
          setSaveState("conflict");
          setSaveError("Existe uma versão mais recente no banco. Suas alterações locais continuam protegidas.");
          toast.error("Existe uma alteração mais recente. Seus dados locais foram preservados para revisão.");
          return "conflict";
        }
        if (isTransientSaveError(error) || !navigator.onLine) {
          setSaveState(navigator.onLine ? "pending" : "offline");
          setSaveError("Alterações protegidas e pendentes de sincronização.");
          schedulePendingRetry(operation);
          if (!silent) toast.info("Alterações protegidas. A sincronização continuará automaticamente.");
          return "queued";
        }
        throw error;
      }
    } catch (err: any) {
      console.error("[handleSaveDraft]", err);
      if (!pendingProtectedRef.current) setSaveState("error");
      setSaveError(err?.message || "Erro desconhecido");
      // Autosave silencioso: só atualiza o indicador na tela — evita spam de toast a cada 5s.
      if (!silent) {
        toast.error(
          "Não foi possível salvar as alterações. Seus dados foram mantidos nesta tela. Tente novamente." +
            (err?.message ? ` (${err.message})` : ""),
        );
      }
      return "failed";
    } finally {
      setSavingDraft(false);
      isPersistingRef.current = false;
      // Mantém a supressão por 5s após o término para absorver ecos do realtime.
      suppressReloadUntilRef.current = Date.now() + 5_000;
    }

  };

  const handleSaveDraft = (
    silent = false,
    overrides: Record<string, any> = {},
    force = false,
  ): Promise<LtcatSaveAck> => saveQueueRef.current(() => handleSaveDraftInner(silent, overrides, force));

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const syncPending = async () => {
      if (cancelled || !navigator.onLine) {
        if (!navigator.onLine && pendingProtectedRef.current) setSaveState("offline");
        return;
      }
      const docId = currentDraftIdRef.current || documentoId;
      if (!docId) return;
      const key = pendingOperationKey(user.id, tipoDocumento, docId);
      const pending = await durableQueueRef.current.get(key);
      if (!pending || !operationNeedsSync(pending) || pending.conflict || cancelled) return;
      pendingProtectedRef.current = true;
      setSaveState("syncing");
      await saveQueueRef.current(async () => {
        const latest = await durableQueueRef.current.get(key);
        if (!latest || !operationNeedsSync(latest) || latest.conflict || cancelled) return false;
        try {
          const result = await sendPendingOperation(latest);
          const confirmed = await confirmPendingOperation(latest, result.rowVersion);
          if (confirmed && latest.createDocument) {
            navigate(`/documentos/${tipoDocumento}/editar/${latest.documentId}`, { replace: true });
          }
          if (confirmed) setSaveState("saved");
          return confirmed;
        } catch (error) {
          if (isVersionConflictMessage(error instanceof Error ? error.message : String(error))) {
            await durableQueueRef.current.put({ ...latest, conflict: true });
            setSaveState("conflict");
            setSaveError("Existe uma versão mais recente no banco. Suas alterações locais continuam protegidas.");
          } else {
            setSaveState(navigator.onLine ? "pending" : "offline");
            schedulePendingRetry(latest);
          }
          return false;
        }
      });
    };
    const online = () => { void syncPending(); };
    const offline = () => { if (pendingProtectedRef.current) setSaveState("offline"); };
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    void syncPending();
    return () => {
      cancelled = true;
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [user?.id, documentoId, tipoDocumento, docLoaded]);

  const deleteRiskEntries = async (entries: RiscoEntry[], successMessage: string) => {
    const idsToRemove = entries.flatMap((entry) => entry.items.map((item) => item.id));
    const previousRiscos = riscos;
    const previousDeletedIds = new Set(explicitDeletedEvaluationIdsRef.current);
    idsToRemove.forEach((id) => explicitDeletedEvaluationIdsRef.current.add(id));
    const nextRiscos = riscos.filter((risk) => !idsToRemove.includes(risk.id));
    setRiscos(nextRiscos);
    const ack = await handleSaveDraft(true, { riscos: nextRiscos }, true);
    if (ack === "failed") {
      explicitDeletedEvaluationIdsRef.current = previousDeletedIds;
      setRiscos(previousRiscos);
      return;
    }
    if (ack === "confirmed") toast.success(successMessage);
    else toast.info("Exclusão protegida neste dispositivo e aguardando confirmação do banco.");
  };

  const deleteRiskItem = async (agenteId: string, setorId: string, itemId: string) => {
    const previousRiscos = riscos;
    const previousDeletedIds = new Set(explicitDeletedEvaluationIdsRef.current);
    explicitDeletedEvaluationIdsRef.current.add(itemId);
    const nextRiscos = riscos.map((risk) => {
      if (risk.agente_id !== agenteId || risk.setor_id !== setorId) return risk;
      return {
        ...risk,
        items: risk.items.filter((item) => item.id !== itemId),
        resultados_calor: risk.resultados_calor?.filter((row) => row.id !== itemId),
        resultados_vibracao: risk.resultados_vibracao?.filter((row) => row.id !== itemId),
        resultados_componentes: risk.resultados_componentes?.filter((row) => row.id !== itemId),
        resultados_detalhados: risk.resultados_detalhados?.filter((row) => row.id !== itemId),
      };
    }).filter((risk) => risk.items.length > 0);
    setRiscos(nextRiscos);
    const ack = await handleSaveDraft(true, { riscos: nextRiscos }, true);
    if (ack === "failed") {
      explicitDeletedEvaluationIdsRef.current = previousDeletedIds;
      setRiscos(previousRiscos);
      return;
    }
    if (ack === "confirmed") toast.success("Avaliação removida com sucesso");
    else toast.info("Exclusão protegida neste dispositivo e aguardando confirmação do banco.");
  };

  const importFichaTecnica = async () => {
    if (!empresaId || !contratoId) return;
    setImportingFicha(true);
    try {
      const ack = await handleSaveDraft(true, {}, true);
      if (ack !== "confirmed") throw new Error("Não foi possível confirmar o documento no banco antes da importação.");
      const docId = currentDraftIdRef.current || currentDraftId || documentoId;
      if (!docId) throw new Error("Documento sem identificador permanente.");
      const { data, error } = await (supabase as any).rpc("import_ficha_tecnica_resultados", {
        _documento_id: docId,
        _empresa_id: empresaId,
        _contrato_id: contratoIdPersistivel(contratoId),
        _tipo_documento: tipoDocumento,
      });
      if (error) throw error;
      setFichaImportPromptOpen(false);
      suppressReloadUntilRef.current = 0;
      setDocLoaded(false);
      setReloadTick((value) => value + 1);
      toast.success(`${data?.imported || 0} resultado(s) importado(s). ${data?.existing || 0} já estavam neste documento.`);
    } catch (error: any) {
      toast.error(error?.message || "Não foi possível importar os resultados da Ficha Técnica.");
    } finally {
      setImportingFicha(false);
    }
  };

  // Autosave consolidado: uma única gravação após a sequência de alterações.
  // O checkpoint local é criado rapidamente e não gera chamada ao banco.
  useEffect(() => {
    if (!empresaId || !hasLocalRecoveryChanges || savingDraft || !user?.id) return;
    if (isEditMode && !docLoaded) return;
    const snapshot = currentDraftSnapshot;
    const timer = setTimeout(() => {
      stagePendingSnapshot(snapshot)
        .then(() => {
          setSaveState(navigator.onLine ? "pending" : "offline");
          setSaveError("Alterações protegidas e pendentes de sincronização.");
        })
        .catch((error) => {
          console.error("[LTCAT checkpoint local]", error);
          setSaveState("error");
          setSaveError("Não foi possível proteger as alterações neste dispositivo.");
        });
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDraftFingerprint, empresaId, hasLocalRecoveryChanges, savingDraft, docLoaded, user?.id]);

  useEffect(() => {
    if (!empresaId || !hasUnsavedChanges || savingDraft) return;
    if (isEditMode && !docLoaded) return;
    const t = setTimeout(() => { handleSaveDraft(true); }, 5000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDraftFingerprint, empresaId, hasUnsavedChanges, savingDraft, docLoaded]);


  // SALVAR DOCUMENTO - Smart validation + save
  const handleSaveDocument = async () => {
    if (!selectedTemplate) {
      toast.error("Selecione um template");
      return;
    }

    setSaving(true);
    setDocumentValidated(false);
    const allErrors: typeof smartErrors = [];

    try {
      // ETAPA 1: Load and compile template
      let doc: any;
      try {
        doc = await loadTemplateDoc();
      } catch (compileErr: any) {
        const errors = parseDocxErrors(compileErr);
        errors.forEach(e => {
          allErrors.push({
            tipo: "Template",
            mensagem: `${e.tipo}: ${e.variavel || ""}`,
            explicacao: e.explicacao,
            correcao: e.correcao,
            severidade: "erro",
          });
        });
        setSmartErrors(allErrors);
        setSmartErrorModalOpen(true);
        return;
      }

      // ETAPA 2: Build template data from DB
      const templateData = sanitizeTemplateData(buildTemplateData());

      // ETAPA 3: Validate data completeness
      const dataIssues = validateDataCompleteness(templateData);
      allErrors.push(...dataIssues);

      // ETAPA 4: Try rendering to catch template errors
      try {
        doc.render(templateData);
      } catch (renderErr: any) {
        const errors = parseDocxErrors(renderErr);
        errors.forEach(e => {
          allErrors.push({
            tipo: "Template",
            mensagem: `${e.tipo}: ${e.variavel || ""}`,
            explicacao: e.explicacao,
            correcao: e.correcao,
            severidade: "erro",
          });
        });
      }

      // Check for any blocking errors
      const blockingErrors = allErrors.filter(e => e.severidade === "erro");

      if (blockingErrors.length > 0) {
        setSmartErrors(allErrors);
        setSmartErrorModalOpen(true);
        toast.error(`${blockingErrors.length} erro(s) impedem a geração do documento`);
        return;
      }

      const selectedEmpObj = empresas.find((e: any) => e.id === empresaId);
      const empresaNome = selectedEmpObj?.razao_social || selectedEmpObj?.nome_fantasia || "Empresa";
      const baseFields: any = {
        empresa_id: empresaId || null,
        empresa_nome: empresaNome,
        contrato_id: contratoIdPersistivel(contratoId),
        template_id: selectedTemplate,
        responsavel_tecnico: responsavel || null,
        crea: crea || null,
        cargo: cargo || null,
        data_elaboracao: dataElab || null,
        alteracoes_documento: alteracoesDoc || null,
        revisoes: revisoes || [],
        current_step: step,
        status: "rascunho",
      };

      const ack = await handleSaveDraft(false, baseFields, true);
      if (ack !== "confirmed") throw new Error("O banco não confirmou o salvamento do documento.");

      if (allErrors.length > 0) {
        setSmartErrors(allErrors);
        setSmartErrorModalOpen(true);
        toast.info("Documento salvo com avisos. Revise antes de validar.");
      } else {
        toast.success("✅ Documento salvo! Pronto para validação.");
      }
    } catch (err: any) {
      toast.error("Erro ao salvar documento: " + (err.message || ""));
    } finally {
      setSaving(false);
    }
  };

  // VALIDAR DOCUMENTO - Final validation
  const handleValidateTemplate = async () => {
    if (!selectedTemplate) {
      toast.error("Selecione um template");
      return;
    }

    setValidating(true);
    setDocumentValidated(false);
    try {
      let doc: any;
      try {
        doc = await loadTemplateDoc();
      } catch (compileErr: any) {
        const errors = parseDocxErrors(compileErr);
        setTemplateErrors(errors);
        setSmartErrors(errors.map(e => ({ tipo: "Template", mensagem: `${e.tipo}: ${e.variavel || ""}`, explicacao: e.explicacao, correcao: e.correcao, severidade: "erro" as const })));
        setSmartErrorModalOpen(true);
        toast.error(`${errors.length} erro(s) de estrutura no template`);
        return;
      }

      const templateData = buildTemplateData();
      const dataIssues = validateDataCompleteness(templateData);
      const blockingData = dataIssues.filter(d => d.severidade === "erro");

      if (blockingData.length > 0) {
        setSmartErrors(dataIssues);
        setSmartErrorModalOpen(true);
        toast.error("Dados incompletos impedem a validação");
        return;
      }

      try {
        doc.render(templateData);
        setTemplateErrors([]);
        setDocumentValidated(true);

        // Update status in documentos table
        const ack = await handleSaveDraft(false, { status: "concluido" }, true);
        if (ack !== "confirmed") throw new Error("O banco não confirmou a validação do documento.");

        toast.success("Documento validado com sucesso!", {
          description: "Você já pode clicar em 'Gerar Documento' para baixar o arquivo final.",
          duration: 6000,
        });
      } catch (renderErr: any) {
        const errors = parseDocxErrors(renderErr);
        setTemplateErrors(errors);
        setSmartErrors(errors.map(e => ({ tipo: "Template", mensagem: `${e.tipo}: ${e.variavel || ""}`, explicacao: e.explicacao, correcao: e.correcao, severidade: "erro" as const })));
        setSmartErrorModalOpen(true);
        toast.error(`${errors.length} erro(s) encontrado(s) no template`);
      }
    } catch (err: any) {
      toast.error("Erro ao carregar template: " + (err.message || ""));
    } finally {
      setValidating(false);
    }
  };

  // GERAR DOCUMENTO - Only after validation
  const handleGenerateDocument = async () => {
    if (!documentValidated) {
      toast.error("🚫 Valide o documento antes de gerar!");
      return;
    }
    if (!selectedTemplate) {
      toast.error("Selecione um template");
      return;
    }

    setGenerating(true);
    try {
      const doc = await loadTemplateDoc();
      const templateData = buildTemplateData();

      if ((templateData as any).__pareceres_incompletos) {
        toast.error(`🚫 Parecer técnico não encontrado para: ${(templateData as any).__pareceres_incompletos}`);
        return;
      }

      try {
        doc.render(templateData);
      } catch (renderErr: any) {
        const errors = parseDocxErrors(renderErr);
        setSmartErrors(errors.map(e => ({ tipo: "Template", mensagem: `${e.tipo}: ${e.variavel || ""}`, explicacao: e.explicacao, correcao: e.correcao, severidade: "erro" as const })));
        setSmartErrorModalOpen(true);
        toast.error("Erro ao gerar. Valide novamente.");
        setDocumentValidated(false);
        return;
      }

      const rawOutput: Blob = doc.kind === "html"
        ? await doc.toBlob()
        : doc.getZip().generate({
            type: "blob",
            mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          });

      // Blocos condicionais: remove seções de riscos não cadastrados
      // (#inicio_texto_risco_ruido ... #fim_texto_risco_ruido, etc.)
      const presentBlocks = computePresentBlocks(templateData);
      console.log("🧩 [LTCAT] Blocos condicionais presentes:", Array.from(presentBlocks));
      const output: Blob = await stripConditionalBlocksDocx(rawOutput, presentBlocks);

      const selectedEmpObj = empresas.find((e: any) => e.id === empresaId);
      const empresaNome = selectedEmpObj?.razao_social || selectedEmpObj?.nome_fantasia || "Empresa";
      const year = new Date().getFullYear();
      const fileName = `${tipoDocLabel}_${empresaNome.replace(/[^a-zA-Z0-9]/g, "_")}_${year}.docx`;

      // Upload to storage
      const storagePath = `documentos/${Date.now()}_${fileName}`;
      const { error: uploadErr } = await supabase.storage
        .from("templates")
        .upload(storagePath, output);

      // 🔒 Anti-duplicação: usa o documento corrente (rascunho) e atualiza o file_path
      const ack = await handleSaveDraft(false, {
        file_path: storagePath,
        status: uploadErr ? "erro" : "emitido",
      }, true);
      if (ack !== "confirmed") throw new Error("O banco não confirmou a geração do documento.");
      if (uploadErr) throw uploadErr;

      saveAs(output, fileName);
      toast.success("📄 Documento emitido com sucesso!");
    } catch (err: any) {
      console.error(err);
      toast.error("Erro ao gerar documento: " + (err.message || "Tente novamente"));
    } finally {
      setGenerating(false);
    }
  };

      return (
        <div>
          <div className="flex items-center gap-3 mb-6">
            <Button variant="ghost" size="icon" onClick={() => navigate("/documentos")}>
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <h1 className="text-2xl font-heading font-bold">Novo LTCAT</h1>
          </div>

          {/* Stepper */}
          <div className="flex items-center gap-1 mb-8 overflow-x-auto pb-2">
            {steps.map((s, i) => (
              <div key={i} className="flex items-center gap-1 shrink-0">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition-colors ${i < step ? "bg-success text-success-foreground" : i === step ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"
                  }`}>
                  {i < step ? <Check className="w-4 h-4" /> : i + 1}
                </div>
                <span className={`text-xs font-medium hidden sm:inline ${i === step ? "text-foreground" : "text-muted-foreground"}`}>{s}</span>
                {i < steps.length - 1 && <div className="w-8 h-px bg-border mx-1" />}
              </div>
            ))}
          </div>

          {/* Step 1: Identificação */}
          {step === 0 && (
            <div className="glass-card rounded-xl p-6 max-w-2xl space-y-4">
              <div>
                <Label>Empresa <span className="text-destructive">*</span></Label>
                <Select value={empresaId} onValueChange={(value) => {
                  setEmpresaId(value);
                  const emp = (empresas as any[]).find((e: any) => e.id === value);
                  setContratoId(empresaSemContrato(emp) ? CONTRATO_INDEPENDENTE_SLUG : "");
                }}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione a empresa" /></SelectTrigger>
                  <SelectContent>
                    {empresas.map((e: any) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.razao_social || e.nome_fantasia} {e.cnpj ? `(${e.cnpj})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {empresaId && independenteLtcat && (
                <p className="text-sm text-muted-foreground">Empresa independente — sem seleção de contrato.</p>
              )}

              {empresaId && !independenteLtcat && (
                <div>
                  <Label>Contrato {contratosEmpresa.length === 0 && <span className="text-xs text-muted-foreground font-normal">(nenhum cadastrado)</span>}</Label>
                  <Select value={contratoId} onValueChange={setContratoId} disabled={contratosEmpresa.length === 0}>
                    <SelectTrigger className="mt-1"><SelectValue placeholder={contratosEmpresa.length ? "Selecione o contrato" : "Cadastre um contrato em Empresas & Contratos"} /></SelectTrigger>
                    <SelectContent>
                      {contratosEmpresa.map((c: any) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.numero_contrato || "Sem número"}{c.nome_contratante ? ` — ${c.nome_contratante}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div><Label>Responsável Técnico</Label><Input className="mt-1" value={responsavel} onChange={(e) => setResponsavel(e.target.value)} placeholder="Nome completo" /></div>
                <div><Label>CREA</Label><Input className="mt-1" value={crea} onChange={(e) => setCrea(e.target.value)} placeholder="00000/D-SP" /></div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div><Label>Cargo</Label><Input className="mt-1" value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Engenheiro de Segurança" /></div>
                <div><Label>Data de Elaboração</Label><Input className="mt-1" type="date" lang="pt-BR" value={normalizeDateOnly(dataElab)} onChange={(e) => setDataElab(normalizeDateOnly(e.target.value))} /></div>
              </div>

              <div>
                <Label>Alterações do Documento</Label>
                <Textarea className="mt-1" value={alteracoesDoc} onChange={(e) => setAlteracoesDoc(e.target.value)} placeholder="Descreva as alterações realizadas neste documento" />
              </div>

              <Dialog open={fichaImportPromptOpen} onOpenChange={setFichaImportPromptOpen}>
                <DialogContent className="max-w-lg">
                  <DialogHeader><DialogTitle>Resultados disponíveis na Ficha Técnica</DialogTitle></DialogHeader>
                  <p className="text-sm text-muted-foreground">
                    Esta empresa possui riscos cadastrados com resultados no módulo Ficha Técnica. Deseja trazer os resultados para este documento?
                  </p>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setFichaImportPromptOpen(false)} disabled={importingFicha}>Não</Button>
                    <Button onClick={importFichaTecnica} disabled={importingFicha}>
                      {importingFicha && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Sim
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              {/* Subseção: Alterações do Documento */}
              <div className="pt-4 border-t border-border/50">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-heading font-bold uppercase tracking-tight">Alterações do Documento</h3>
                  <Button 
                    type="button" 
                    variant="outline" 
                    size="sm" 
                    className="gap-2 text-accent border-accent/20"
                    onClick={() => setRevisoes([...revisoes, { revisao: "", data_revisao: "", motivo: "", responsavel: "" }])}
                  >
                    <Plus className="w-4 h-4" /> Adicionar Revisão
                  </Button>
                </div>

                {revisoes.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">Nenhuma revisão registrada.</p>
                ) : (
                  <div className="space-y-4">
                    {revisoes.map((rev, index) => (
                      <div key={index} className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-muted/20 p-4 rounded-xl relative group">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-background border border-border opacity-0 group-hover:opacity-100 transition-opacity text-destructive"
                          onClick={() => setRevisoes(revisoes.filter((_, i) => i !== index))}
                        >
                          <X className="w-3 h-3" />
                        </Button>
                        <div>
                          <Label className="text-[10px] font-bold uppercase">Revisão</Label>
                          <Input 
                            className="mt-1 h-8 text-xs" 
                            value={rev.revisao} 
                            onChange={(e) => {
                              const newRevs = [...revisoes];
                              newRevs[index].revisao = e.target.value;
                              setRevisoes(newRevs);
                            }} 
                            placeholder="00" 
                          />
                        </div>
                        <div>
                          <Label className="text-[10px] font-bold uppercase">Data</Label>
                          <Input
                            className="mt-1 h-8 text-xs"
                            type="date"
                            lang="pt-BR"
                            value={normalizeDateOnly(rev.data_revisao)}
                            onChange={(e) => {
                              const newRevs = [...revisoes];
                              newRevs[index].data_revisao = normalizeDateOnly(e.target.value);
                              setRevisoes(newRevs);
                            }}
                          />
                        </div>
                        <div>
                          <Label className="text-[10px] font-bold uppercase">Motivo</Label>
                          <Input 
                            className="mt-1 h-8 text-xs" 
                            value={rev.motivo} 
                            onChange={(e) => {
                              const newRevs = [...revisoes];
                              newRevs[index].motivo = e.target.value;
                              setRevisoes(newRevs);
                            }} 
                            placeholder="Emissão Inicial" 
                          />
                        </div>
                        <div>
                          <Label className="text-[10px] font-bold uppercase">Responsável</Label>
                          <Input 
                            className="mt-1 h-8 text-xs" 
                            value={rev.responsavel} 
                            onChange={(e) => {
                              const newRevs = [...revisoes];
                              newRevs[index].responsavel = e.target.value;
                              setRevisoes(newRevs);
                            }} 
                            placeholder="Nome" 
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 2: Riscos (Nova Estrutura) */}
          {step === 1 && empresaId && (
            <div className="space-y-4 max-w-4xl">
              <div className="glass-card rounded-xl p-6">
                <h2 className="text-xl font-heading font-bold mb-2">Avaliação de Riscos</h2>
                <p className="text-muted-foreground mb-6">Mapeie os setores da empresa e informe os riscos. Clique em um setor para avaliar.</p>

                {loadingSetores || loadingFuncoes ? (
                  <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-muted-foreground" /></div>
                ) : setores.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">Nenhum setor cadastrado para esta empresa.</div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {setores.map((setor: any) => {
                      const setorRiscos = riscos.filter(r => r.setor_id === setor.id).length;
                      return (
                      <div
                        key={setor.id}
                        className="glass-card rounded-xl p-5 border border-border hover:border-accent hover:shadow-md transition-all cursor-pointer group relative"
                        onClick={() => openRiskModal(setor)}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCopyRiscosSources([]);
                            setCopyRiscosTarget(setor);
                          }}
                          title="Copiar riscos de outro setor"
                          className="absolute top-3 right-3 h-8 w-8 rounded-md flex items-center justify-center text-foreground/75 transition-all hover:bg-card hover:text-foreground hover:shadow-[var(--shadow-hover-soft)]"
                        >
                          <Copy className="w-4 h-4" />
                        </button>

                        <div className="mb-3 space-y-1 pr-9">
                          {setor.ghe_ges ? (
                            <>
                              <h3 className="font-heading text-lg font-semibold leading-snug tracking-tight text-foreground">
                                <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground/55">
                                  GHE/GES
                                </span>
                                {setor.ghe_ges}
                              </h3>
                              <p className="text-sm font-semibold leading-snug text-foreground/80">
                                {setor.nome_setor}
                              </p>
                            </>
                          ) : (
                            <h3 className="font-heading text-lg font-semibold leading-snug tracking-tight text-foreground">
                              {setor.nome_setor}
                            </h3>
                          )}
                        </div>

                        <div className="mt-4">
                          <Label className="text-xs font-semibold text-muted-foreground mb-2 block uppercase tracking-wider">FUNÇÕES:</Label>
                          {funcoesBySetor(setor.id).length === 0 ? (
                            <p className="text-xs text-muted-foreground/60 italic">Nenhuma função vinculada</p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {funcoesBySetor(setor.id).map((f: any) => (
                                <Badge key={f.id} variant="outline" className="text-[10px] font-normal leading-tight px-1.5 py-0 min-h-0 bg-background/50">
                                  {f.nome_funcao}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="mt-5 pt-3 border-t border-border/50 flex justify-between items-center text-xs text-muted-foreground">
                          <span className="opacity-70">{setorRiscos} risco(s)</span>
                          <span className="flex items-center gap-1 text-accent opacity-0 group-hover:opacity-100 transition-opacity">
                            Avaliar <ArrowRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {riscos.length > 0 && (
                <div className="glass-card rounded-xl p-4 flex items-center justify-between">
                  <span className="text-sm font-medium">{riscos.length} risco(s) cadastrado(s)</span>
                  <Button variant="ghost" size="sm" onClick={() => setStep(2)}>Ver Listagem</Button>
                </div>
              )}
            </div>
          )}

          {step === 2 && modo === "ltcat" && (
            <LtcatListagemSetores
              riscos={riscos}
              setores={setores}
              unidades={unidades || []}
              saving={savingDraft}
              onBack={() => setStep(1)}
              onEdit={(entryId) => {
                const entry = riscos.find((risk) => risk.id === entryId);
                if (!entry) return;
                openRiskModal(setores.find((setor: any) => setor.id === entry.setor_id) || { id: entry.setor_id, nome_setor: entry.setor_nome }, entry);
              }}
              onDelete={(agenteId, setorId, itemId) => { void deleteRiskItem(agenteId, setorId, itemId); }}
            />
          )}

          {/* Step 3: Listagem dos demais laudos que compartilham este assistente */}
          {step === 2 && modo !== "ltcat" && (
            <div className="space-y-8 animate-in fade-in duration-500">
              {(() => {
                const sectorsWithRisks = Array.from(new Set(riscos.map(r => r.setor_id)))
                  .sort((a, b) => {
                    const sa = setores.find((s: any) => s.id === a);
                    const sb = setores.find((s: any) => s.id === b);
                    const da = gesOrder(sa?.ghe_ges);
                    const db = gesOrder(sb?.ghe_ges);
                    if (da !== db) return da - db;
                    const na = sa?.nome_setor || riscos.find(r => r.setor_id === a)?.setor_nome || "";
                    const nb = sb?.nome_setor || riscos.find(r => r.setor_id === b)?.setor_nome || "";
                    return String(na).localeCompare(String(nb), "pt-BR");
                  });

                if (riscos.length === 0) {
                  return (
                    <div className="glass-card rounded-xl p-16 text-center text-muted-foreground border-dashed border-2 flex flex-col items-center">
                      <FileText className="w-16 h-16 mb-4 opacity-10" />
                      <p className="text-xl font-heading font-medium">Nenhum risco com avaliação finalizada.</p>
                      <p className="text-sm max-w-xs mx-auto mb-6">Mapeie os riscos nos setores da empresa na etapa anterior para visualizá-los aqui.</p>
                      <Button variant="outline" size="sm" onClick={() => setStep(1)} className="gap-2">
                        <ArrowLeft className="w-4 h-4" /> Voltar para Avaliação
                      </Button>
                    </div>
                  );
                }

                return sectorsWithRisks.map(setorId => {
                  const setorRiscos = riscos.filter(r => r.setor_id === setorId);
                  const setorNome = setorRiscos[0]?.setor_nome || "Setor Não Identificado";

                  return (
                    <div key={setorId} className="space-y-6">
                      <div className="flex items-end gap-4 border-b-2 border-accent/20 pb-2 mb-2">
                        <h2 className="text-4xl font-heading font-black text-foreground uppercase tracking-tighter leading-none">
                          {setorNome}
                        </h2>
                        <Badge className="mb-1 bg-accent/10 text-accent hover:bg-muted border-accent/20">
                          {setorRiscos.length} RISCO(S)
                        </Badge>
                      </div>

                      <div className="grid grid-cols-1 gap-6">
                        {(() => {
                          // Grouping: In this Sector, find all unique Agents
                          const uniqueAgents = Array.from(new Set(setorRiscos.map(r => r.agente_id)));

                          return uniqueAgents.map(agenteId => {
                            // Find all entries for this specific agent in this sector
                            const entriesForAgent = setorRiscos.filter(r => r.agente_id === agenteId);
                            const firstEntry = entriesForAgent[0];

                            // Consolidate all items from all entries (avoiding UI duplicates if they exist in state)
                            // We use the ID to ensure we don't list the exact same sub-entry twice if the groupings overlap
                            const allItems = entriesForAgent.flatMap(e => e.items);

                            return (
                              <div key={agenteId} className="glass-card rounded-2xl overflow-hidden border border-border/50 bg-background/60 shadow-sm hover:shadow-md transition-all">
                                {/* Risk Header */}
                                <div className="p-6 border-b border-border/50 flex justify-between items-center bg-accent/[0.02]">
                                  <div className="space-y-1">
                                    <h3 className="text-2xl font-heading font-black text-foreground uppercase tracking-tight">
                                      {firstEntry.agente_nome}
                                    </h3>
                                    <div className="flex items-center gap-2">
                                      <Badge variant="outline" className="text-[10px] uppercase font-bold tracking-widest px-2 py-0 border-accent/30 text-accent/70">
                                        {firstEntry.tipo_agente}
                                      </Badge>
                                      <span className="text-[10px] uppercase font-bold text-muted-foreground opacity-60 tracking-tighter italic">
                                        Avaliação Global: {firstEntry.tipo_avaliacao}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Button
                                      variant="ghost" size="sm" className="h-8 gap-2 text-[10px] font-bold uppercase transition-all hover:bg-muted"
                                      onClick={() => openRiskModal(setores.find(s => s.id === firstEntry.setor_id), firstEntry)}
                                    >
                                      <Settings className="w-3.5 h-3.5" /> Editar Risco
                                    </Button>
                                    <Button
                                      variant="ghost" size="sm" className="h-8 gap-2 text-[10px] font-bold uppercase text-destructive hover:bg-destructive/10"
                                      onClick={() => void deleteRiskEntries(entriesForAgent, "Agente removido do setor")}
                                      disabled={savingDraft}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" /> Excluir Card
                                    </Button>
                                  </div>
                                </div>

                                {/* Functions List - One below the other as requested */}
                                <div className="divide-y divide-border/30 bg-background/40">
                                  {allItems.map((item) => {
                                    // Look for result data in all entries
                                    const itemEntry = entriesForAgent.find((entry) =>
                                      entry.id === item.id || entry.items.some((entryItem) => entryItem.id === item.id)
                                    ) || firstEntry;
                                    const findRes = () => {
                                      // Só por id da linha — mesmo colaborador em várias medições não compartilham resultado.
                                      for (const e of entriesForAgent) {
                                        if (e.id !== item.id && !e.items.some((entryItem) => entryItem.id === item.id)) continue;
                                        const rc = e.resultados_calor?.find((r) => r.id === item.id) || (e.resultados_calor?.length === 1 ? e.resultados_calor[0] : undefined);
                                        if (rc) return { type: 'calor', data: rc, entry: e };
                                        const rv = e.resultados_vibracao?.find((r) => r.id === item.id) || (e.resultados_vibracao?.length === 1 ? e.resultados_vibracao[0] : undefined);
                                        if (rv) return { type: 'vibracao', data: rv, entry: e };
                                        const rcp = e.resultados_componentes?.find((r) => r.id === item.id) || (e.resultados_componentes?.length === 1 ? e.resultados_componentes[0] : undefined);
                                        if (rcp) return { type: 'componentes', data: rcp, entry: e };
                                        const rd = e.resultados_detalhados?.find((r) => r.id === item.id) || (e.resultados_detalhados?.length === 1 ? e.resultados_detalhados[0] : undefined);
                                        if (rd) return { type: 'detalhado', data: rd, entry: e };
                                      }
                                      return null;
                                    };
                                    const res = findRes();
                                    const itemParecer = res?.data?.parecer_tecnico || firstEntry.parecer_tecnico;

                                    return (
                                      <div key={item.id} className="group/line flex items-center justify-between p-4 hover:bg-accent/[0.02] transition-colors">
                                        <div className="flex items-center gap-4">
                                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs ${itemParecer ? "bg-success/10 text-success border border-success/20" : "bg-muted text-muted-foreground border border-border/50"}`}>
                                            {itemParecer ? <Check className="w-4 h-4" /> : "!"}
                                          </div>
                                          <div className="space-y-0.5">
                                            <p className="text-sm font-black uppercase text-foreground leading-none">{item.funcao_nome}</p>
                                            <p className="text-[10px] text-muted-foreground font-semibold uppercase tracking-tight">COLABORADOR: {item.colaborador}</p>
                                            {res && (
                                              <div className="flex gap-3 text-[9px] font-mono font-bold text-accent uppercase tracking-widest mt-1">
                                                {res.type === 'calor' && <span>CALOR: {res.data.resultado}</span>}
                                                {res.type === 'vibracao' && <span>AREN: {res.data.aren_resultado}</span>}
                                                {res.type === 'detalhado' && <span>RES: {res.data.resultado}</span>}
                                              </div>
                                            )}
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-2">
                                          <Button
                                            size="sm" variant="ghost" className="h-8 w-8 p-0 text-accent hover:bg-muted rounded-lg"
                                            title="Editar este risco"
                                            onClick={() => openRiskModal(setores.find(s => s.id === itemEntry.setor_id), itemEntry)}
                                          >
                                            <Pencil className="w-3.5 h-3.5" />
                                          </Button>
                                          <Button
                                            size="sm" variant="ghost" className="h-8 w-8 p-0 text-destructive opacity-0 group-hover/line:opacity-100 transition-all hover:bg-destructive/10 rounded-lg"
                                            onClick={() => void deleteRiskItem(agenteId, setorId, item.id)}
                                            disabled={savingDraft}
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </Button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}


          {/* Step 4: Generate */}
          {step === 3 && (
            <div className="space-y-6 max-w-2xl">
              <div className="glass-card rounded-xl p-8 text-center">
                <FileDown className="w-12 h-12 mx-auto text-accent mb-4" />
                <h2 className="font-heading text-xl font-bold mb-2">Gerar Documento {tituloDocumento}</h2>
                <p className="text-muted-foreground mb-6">Selecione o template, salve, valide e gere o documento final</p>
                <Select value={selectedTemplate} onValueChange={(v) => { setSelectedTemplate(v); setTemplateErrors([]); setDocumentValidated(false); }}>
                  <SelectTrigger className="max-w-xs mx-auto mb-4"><SelectValue placeholder="Selecione um template" /></SelectTrigger>
                  <SelectContent>
                    {templates.map((t: any) => (
                      <SelectItem key={t.id} value={t.id}>{t.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Step indicators */}
                <div className="flex items-center justify-center gap-2 mb-6 text-xs font-medium text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-accent text-accent-foreground flex items-center justify-center text-[10px] font-bold">1</span>
                    Salvar
                  </div>
                  <div className="w-6 h-px bg-border" />
                  <div className="flex items-center gap-1.5">
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${documentValidated ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground"}`}>2</span>
                    Validar
                  </div>
                  <div className="w-6 h-px bg-border" />
                  <div className="flex items-center gap-1.5">
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${documentValidated ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"}`}>3</span>
                    Gerar
                  </div>
                </div>

                <div className="flex gap-3 justify-center flex-wrap">
                  <Button
                    variant="outline"
                    onClick={handleSaveDocument}
                    disabled={saving || !selectedTemplate}
                    className="gap-2"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Salvar Documento
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleValidateTemplate}
                    disabled={validating || !selectedTemplate}
                    className={`gap-2 ${documentValidated ? "border-emerald-500 text-emerald-600" : ""}`}
                  >
                    {validating ? <Loader2 className="w-4 h-4 animate-spin" /> : documentValidated ? <ShieldCheck className="w-4 h-4" /> : <Search className="w-4 h-4" />}
                    {documentValidated ? "Validado ✓" : "Validar Documento"}
                  </Button>
                  <Button
                    className={`gap-2 ${documentValidated ? "bg-accent text-accent-foreground hover:bg-accent/90" : "bg-muted text-muted-foreground cursor-not-allowed"}`}
                    onClick={handleGenerateDocument}
                    disabled={generating || !selectedTemplate || !documentValidated}
                  >
                    {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                    Gerar Documento
                  </Button>
                </div>

                {!documentValidated && selectedTemplate && (
                  <p className="text-xs text-muted-foreground mt-3 italic">
                    🔒 Salve e valide o documento antes de gerar o arquivo final
                  </p>
                )}
              </div>

              {/* Template Errors Display (inline) */}
              {templateErrors.length > 0 && (
                <div className="glass-card rounded-xl p-6 border-destructive/30 border">
                  <div className="flex items-center gap-2 mb-4">
                    <AlertTriangle className="w-5 h-5 text-destructive" />
                    <h3 className="font-heading font-bold text-destructive">
                      {templateErrors.length} erro(s) encontrado(s) no template
                    </h3>
                  </div>
                  <p className="text-sm text-muted-foreground mb-4">
                    Corrija esses erros no arquivo .docx e faça upload novamente em Templates.
                  </p>
                  <div className="space-y-3 max-h-[400px] overflow-y-auto">
                    {templateErrors.map((err, i) => (
                      <div key={i} className="bg-muted/50 rounded-lg p-4 border border-border text-left">
                        <div className="flex items-start gap-2">
                          <span className="bg-destructive text-destructive-foreground text-xs font-bold rounded px-2 py-0.5 shrink-0">
                            ERRO {i + 1}
                          </span>
                          <div className="space-y-1 text-sm min-w-0">
                            <p><span className="font-semibold">Tipo:</span> {err.tipo}</p>
                            {err.variavel && (
                              <p><span className="font-semibold">Variável/Tag:</span> <code className="bg-muted px-1 rounded">{err.variavel}</code></p>
                            )}
                            <p><span className="font-semibold">Detalhe:</span> {err.explicacao}</p>
                            {err.correcao && (
                              <p className="text-accent font-medium">
                                <span className="font-semibold">✏️ Correção:</span> {err.correcao}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Navigation */}
          <div className="flex justify-between items-center gap-3 mt-6 max-w-2xl flex-wrap">
            <Button variant="outline" onClick={() => step > 0 ? setStep(step - 1) : navigate("/documentos")} className="gap-2">
              <ArrowLeft className="w-4 h-4" />{step === 0 ? "Voltar" : "Anterior"}
            </Button>
            <div className="flex gap-2 items-center">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleSaveDraft(false)}
                disabled={savingDraft || !empresaId}
                className="gap-2"
                title="Salva o progresso atual sem validar"
              >
                {savingDraft ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Salvar
              </Button>
              {saveState === "saving" ? (
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" /> 🟡 Salvando...
                </span>
              ) : saveState === "syncing" ? (
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" /> 🔄 Sincronizando...
                </span>
              ) : saveState === "offline" ? (
                <span className="text-xs text-destructive flex items-center gap-1" title={saveError}>
                  <CloudOff className="w-3 h-3" /> 🔴 Sem conexão — alterações protegidas
                </span>
              ) : saveState === "pending" ? (
                <span className="text-xs text-accent-foreground" title={saveError}>🟠 Alterações pendentes</span>
              ) : saveState === "conflict" ? (
                <span className="text-xs text-destructive" title={saveError}>🟠 Alteração mais recente — revisão necessária</span>
              ) : saveState === "error" ? (
                <span className="text-xs text-destructive" title={saveError}>Erro ao salvar</span>
              ) : lastSavedAt ? (
                <span className="text-xs text-muted-foreground">
                  🟢 {lastSaveMode === "auto" ? "Sincronizado" : "Salvo"} • Última atualização: {lastSavedAt}
                </span>
              ) : null}
              {step < steps.length - 1 && (
                <Button
                  onClick={async () => {
                    // Grava e avança: confirmed ou queued (fila local + sync em background).
                    // Conflict/failed bloqueiam para não perder dados na emissão.
                    if (empresaId) {
                      if (isEditMode && !docLoaded) {
                        toast.error("Aguarde o documento terminar de carregar antes de avançar.");
                        return;
                      }
                      const ack = await handleSaveDraft(true);
                      if (ack === "failed") {
                        toast.error("Não foi possível salvar. Corrija o erro antes de avançar.");
                        return;
                      }
                      if (ack === "conflict") {
                        toast.info("Há uma versão mais recente no banco. Revise antes de avançar.");
                        return;
                      }
                      if (ack === "queued") {
                        toast.info("Avançando — a sincronização continua em segundo plano.");
                      }
                    }
                    setStep(step + 1);
                  }}
                  disabled={!canAdvance() || savingDraft}
                  className="bg-accent text-accent-foreground hover:bg-accent/90 gap-2"
                >

                  Avançar<ArrowRight className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>

          {/* Risk Dialog */}
          <Dialog open={riskDialogOpen} onOpenChange={setRiskDialogOpen}>
            <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto p-0">
              <DialogHeader className="p-6 pb-0">
                <DialogTitle className="font-heading text-2xl font-bold text-accent uppercase tracking-tight">Avaliação de Risco por Setor ({tipoDocLabel})</DialogTitle>
              </DialogHeader>

              <div className="p-8 pt-4 space-y-10">
                {/* SEÇÃO 1: CLASSIFICAÇÃO DA AVALIAÇÃO */}
                <section className="space-y-6">
                  <div className="flex items-center gap-3 border-b border-accent/10 pb-3">
                    <div className="bg-accent/10 p-2 rounded-lg text-accent"><Settings className="w-5 h-5" /></div>
                    <h3 className="font-heading font-bold text-base uppercase tracking-wider text-foreground">SEÇÃO 1: CLASSIFICAÇÃO DA AVALIAÇÃO</h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8 bg-muted/5 p-6 rounded-xl border border-muted-foreground/10">
                    <div className="space-y-2">
                      <Label className="text-xs font-bold uppercase text-muted-foreground">Tipo de Avaliação *</Label>
                      <Select
                        value={riskForm.tipo_avaliacao}
                        onValueChange={(v) => setRiskForm({ ...riskForm, tipo_avaliacao: v })}
                        disabled={isPericulosidade}
                      >
                        <SelectTrigger className="mt-1 h-12 text-base border-muted-foreground/20 hover:border-accent/50 transition-colors"><SelectValue placeholder="Selecione o tipo" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="qualitativa">Qualitativa</SelectItem>
                          {!isPericulosidade && <SelectItem value="quantitativa">Quantitativa</SelectItem>}
                        </SelectContent>
                      </Select>
                      {isPericulosidade && (
                        <p className="text-[10px] text-muted-foreground">Periculosidade é sempre qualitativa.</p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs font-bold uppercase text-muted-foreground">Tipo de Agente</Label>
                      <Select
                        value={riskForm.tipo_agente}
                        onValueChange={(v) => setRiskForm({
                          ...riskForm,
                          tipo_agente: v,
                          agente_id: "",
                          agente_nome: "",
                          codigo_esocial: "",
                          descricao_esocial: "",
                          propagacao: "",
                          tipo_exposicao: "",
                          fonte_geradora: "",
                          danos_saude: "",
                          medidas_controle: "",
                        })}
                        disabled={isPericulosidade}
                      >
                        <SelectTrigger className="mt-1 h-12 border-muted-foreground/20 hover:border-accent/50 transition-colors">
                          <SelectValue placeholder={isPericulosidade ? "Acidente" : "Selecione o tipo de agente"} />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from(new Set((catRiscos || []).map((r: any) => r.tipo).filter(Boolean)))
                            .sort((a: any, b: any) => String(a).localeCompare(String(b)))
                            .map((t: any) => (
                              <SelectItem key={t as string} value={t as string}>{t as string}</SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                      {isPericulosidade && (
                        <p className="text-[10px] text-muted-foreground">Periculosidade é sempre "Acidente".</p>
                      )}
                    </div>
                  </div>
                </section>

                {/* SEÇÃO 2: IDENTIFICAÇÃO */}
                <section className="space-y-6">
                  <div className="flex items-center gap-3 border-b border-accent/10 pb-3">
                    <div className="bg-accent/10 p-2 rounded-lg text-accent"><Check className="w-5 h-5" /></div>
                    <h3 className="font-heading font-bold text-base uppercase tracking-wider text-foreground">SEÇÃO 2: IDENTIFICAÇÃO</h3>
                  </div>
                  <div className="space-y-6 bg-muted/5 p-6 rounded-xl border border-muted-foreground/10">
                    <div className="grid grid-cols-1 gap-6">
                      <div className="space-y-2">
                        <Label className="text-xs font-bold uppercase text-muted-foreground">Setor Avaliado</Label>
                        <Input value={currentRiskSetor?.nome_setor || ""} readOnly className="mt-1 h-12 bg-muted/30 border-muted-foreground/20 font-medium" />
                      </div>

                      {/* Campo: Funções do GES */}
                      <div className="space-y-2">
                        <Label className="text-xs font-bold uppercase text-muted-foreground">Funções do GES</Label>
                        <Input
                          className="mt-1 h-12 border-muted-foreground/20 focus-visible:ring-accent"
                          placeholder="Descreva as funções do GES"
                          value={riskForm.funcoes_ges}
                          onChange={(e) => setRiskForm({ ...riskForm, funcoes_ges: e.target.value })}
                        />
                      </div>

                      {riskForm.tipo_avaliacao === "qualitativa" && (
                        <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                          <Label className="text-xs font-bold uppercase text-muted-foreground">Colaboradores e Funções Avaliadas</Label>
                          <div className="space-y-4">
                            {riskForm.items.map((item, index) => (
                              <div key={index} className="flex gap-4 items-end group animate-in fade-in slide-in-from-top-1">
                                <div className="flex-[1.5] space-y-1.5">
                                  <Input
                                    className="h-11 border-muted-foreground/20 focus-visible:ring-accent"
                                    placeholder="Nome do Colaborador"
                                    value={item.colaborador}
                                    onChange={(e) => updateItemBlock(index, "colaborador", e.target.value)}
                                   />
                                </div>
                                <div className="flex-1 space-y-1.5">
                                  <Select value={item.funcao_id} onValueChange={(v) => updateItemBlock(index, "funcao_id", v)}>
                                    <SelectTrigger className="h-11 border-muted-foreground/20 focus-visible:ring-accent"><SelectValue placeholder="Selecione a Função" /></SelectTrigger>
                                    <SelectContent>
                                      {funcoesBySetor(currentRiskSetor?.id).map((f: any) => (
                                        <SelectItem key={f.id} value={f.id}>{f.nome_funcao}</SelectItem>
                                      ))}
                                    </SelectContent>
                                   </Select>
                                 </div>
                                 <div className="flex-[0.8] space-y-1.5">
                                   <Input
                                     type="date"
                                     lang="pt-BR"
                                     className="h-11 border-muted-foreground/20 focus-visible:ring-accent"
                                     value={normalizeDateOnly(riskForm.data_avaliacao)}
                                     onChange={(e) => setRiskForm({ ...riskForm, data_avaliacao: normalizeDateOnly(e.target.value) })}
                                   />
                                 </div>
                                {index > 0 && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="text-destructive h-11 w-11 shrink-0 hover:bg-destructive/10 hover:text-destructive transition-colors"
                                    onClick={() => {
                                      const newItems = riskForm.items.filter((_, i) => i !== index);
                                      setRiskForm({ ...riskForm, items: newItems });
                                    }}
                                  >
                                    <Trash2 className="w-5 h-5" />
                                  </Button>
                                )}
                              </div>
                            ))}
                          </div>
                          <Button
                            variant="outline"
                            size="lg"
                            onClick={addItemBlock}
                            className="mt-2 text-accent border-accent/20 hover:bg-accent/5 gap-2 font-semibold h-11"
                          >
                            <Plus className="w-5 h-5" />Adicionar Colaborador/Função
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* SEÇÃO 3: AGENTE */}
                <section className="space-y-4">
                  <div className="flex items-center gap-2 border-b pb-2">
                    <div className="bg-accent/10 p-1.5 rounded text-accent"><Check className="w-4 h-4" /></div>
                    <h3 className="font-heading font-bold text-sm uppercase tracking-wider">SEÇÃO 3: AGENTE</h3>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <Label>Agente {riskForm.tipo_agente && <span className="text-muted-foreground font-normal">({riskForm.tipo_agente})</span>}</Label>
                      <Select value={riskForm.agente_id} onValueChange={handleAgentSelect} disabled={!riskForm.tipo_agente && !isPericulosidade}>
                        <SelectTrigger className="mt-1">
                          <SelectValue placeholder={
                            !riskForm.tipo_agente && !isPericulosidade
                              ? "Selecione primeiro o Tipo de Agente"
                              : "Selecione o Agente"
                          } />
                        </SelectTrigger>
                        <SelectContent>
                          {catRiscos
                            .filter((r: any) => !riskForm.tipo_agente || r.tipo === riskForm.tipo_agente)
                            .map((r: any) => (
                              <SelectItem key={r.id} value={r.id}>{r.nome}</SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div><Label>Código eSocial</Label><Input value={riskForm.codigo_esocial} onChange={e => setRiskForm({ ...riskForm, codigo_esocial: e.target.value })} className="mt-1" /></div>
                      <div><Label>Descrição eSocial</Label><Input value={riskForm.descricao_esocial} onChange={e => setRiskForm({ ...riskForm, descricao_esocial: e.target.value })} className="mt-1" /></div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div><Label>Propagação</Label><Input value={riskForm.propagacao} onChange={e => setRiskForm({ ...riskForm, propagacao: e.target.value })} className="mt-1" /></div>
                      <div><Label>Tipo de Exposição</Label><Input value={riskForm.tipo_exposicao} onChange={e => setRiskForm({ ...riskForm, tipo_exposicao: e.target.value })} className="mt-1" /></div>
                    </div>

                    <div><Label>Fonte Geradora</Label><Input value={riskForm.fonte_geradora} onChange={e => setRiskForm({ ...riskForm, fonte_geradora: e.target.value })} className="mt-1" /></div>
                    <div><Label>Danos à Saúde</Label><Input value={riskForm.danos_saude} onChange={e => setRiskForm({ ...riskForm, danos_saude: e.target.value })} className="mt-1" /></div>
                    <div><Label>Medidas de Controle Existentes</Label><Input value={riskForm.medidas_controle} onChange={e => setRiskForm({ ...riskForm, medidas_controle: e.target.value })} className="mt-1" /></div>
                  </div>
                </section>

                {/* SEÇÃO 4: AVALIAÇÃO TÉCNICA */}
                {(() => {
                  const tipoAgenteStr = (riskForm.tipo_agente || "").toLowerCase();
                  const isQualitative = riskForm.tipo_avaliacao === "qualitativa" ||
                    tipoAgenteStr.includes("biológic") || tipoAgenteStr.includes("biologic") ||
                    tipoAgenteStr.includes("químicos - qualitat") || tipoAgenteStr.includes("quimicos - qualitat") ||
                    tipoAgenteStr.includes("radiação não ionizante") || tipoAgenteStr.includes("radiacao nao ionizante") ||
                    tipoAgenteStr.includes("frio");

                  return (
                    <section className="space-y-4">
                      <div className="flex items-center gap-2 border-b pb-2">
                        <div className="bg-accent/10 p-1.5 rounded text-accent"><Check className="w-4 h-4" /></div>
                        <h3 className="font-heading font-bold text-sm uppercase tracking-wider">SEÇÃO 4: AVALIAÇÃO TÉCNICA</h3>
                      </div>
                      {isQualitative ? (
                        <div>
                          <Label>Descrição da Avaliação Técnica <span className="text-destructive">*</span></Label>
                          <Textarea
                            className="mt-1"
                            placeholder="Descreva tecnicamente a avaliação qualitativa do agente..."
                            value={riskForm.descricao_tecnica}
                            onChange={(e) => setRiskForm({ ...riskForm, descricao_tecnica: e.target.value })}
                          />
                        </div>
                      ) : (
                        <>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <Label>Técnica de Amostragem</Label>
                            <Select value={riskForm.tecnica_id} onValueChange={(v) => setRiskForm({ ...riskForm, tecnica_id: v })}>
                              <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione" /></SelectTrigger>
                              <SelectContent>
                                {tecnicas.map((t: any) => (
                                  <SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>Equipamento</Label>
                             {(() => {
                               const tiposPermitidos = tiposEquipamentoPorAgente(riskForm.agente_nome, riskForm.tipo_avaliacao);
                               const seen = new Set<string>();
                               const todos = (equipamentos as any[]).filter((e: any) => {
                                 if (!e?.id || seen.has(e.id)) return false;
                                 seen.add(e.id);
                                 return true;
                               });
                               const preferidos = tiposPermitidos.length > 0
                                 ? todos.filter((e: any) => tiposPermitidos.includes(e.tipo))
                                 : todos;
                               // Fallback: se nenhum equipamento do tipo preferido foi cadastrado,
                               // mostra TODOS para o usuário poder selecionar mesmo assim.
                               const equipamentosFiltrados = preferidos.length > 0 ? preferidos : todos;
                               return (
                                 <Select value={riskForm.equipamento_id || ""} onValueChange={(v) => setRiskForm({ ...riskForm, equipamento_id: v })}>
                                   <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione" /></SelectTrigger>
                                   <SelectContent>
                                     {equipamentosFiltrados.length === 0 ? (
                                       <SelectItem value="__none" disabled>Nenhum equipamento cadastrado</SelectItem>
                                     ) : (
                                        equipamentosFiltrados.map((e: any) => (
                                          <SelectItem key={e.id} value={e.id}>
                                            {getEquipamentoDisplayName(e)}
                                          </SelectItem>
                                        ))
                                     )}
                                   </SelectContent>
                                 </Select>
                               );
                             })()}
                          </div>
                        </div>
                        {(() => {
                          const ta = (riskForm.tipo_agente || "").toLowerCase();
                          const showTempo = (ta.includes("físi") || ta.includes("fisi") || ta.includes("quími") || ta.includes("quimi"));
                          if (!showTempo) return null;
                          return (
                            <div className="grid grid-cols-2 gap-4 mt-4 animate-in fade-in slide-in-from-top-1">
                              <div>
                                <Label>Tempo de Coleta</Label>
                                <Input
                                  className="mt-1"
                                  placeholder="Ex: 480"
                                  value={riskForm.tempo_coleta}
                                  onChange={(e) => setRiskForm({ ...riskForm, tempo_coleta: e.target.value })}
                                />
                              </div>
                              <div>
                                <Label>Unidade do Tempo</Label>
                                <Select value={riskForm.unidade_tempo_coleta} onValueChange={(v) => setRiskForm({ ...riskForm, unidade_tempo_coleta: v })}>
                                  <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione" /></SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="Min">Min</SelectItem>
                                    <SelectItem value="Horas">Horas</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                            </div>
                          );
                        })()}
                        </>
                      )}
                    </section>
                  );
                })()}

                {/* SEÇÃO 5: EPI / EPC — Always here, either as the last section (qualitative) or before results (quantitative) */}
                {(() => {
                  const isRuido = (riskForm.agente_nome || "").toLowerCase().includes("ruído") ||
                    (riskForm.agente_nome || "").toLowerCase().includes("ruido");

                  return (
                    <section className="space-y-4 animate-in fade-in slide-in-from-top-2">
                      <div className="flex items-center gap-2 border-b pb-2">
                        <div className="bg-accent/10 p-1.5 rounded text-accent"><Check className="w-4 h-4" /></div>
                        <h3 className="font-heading font-bold text-sm uppercase tracking-wider">SEÇÃO 5: EPI / EPC</h3>
                      </div>

                      {/* EPI block */}
                      <div className="space-y-3">
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">EPI — Equipamento de Proteção Individual</p>

                        <div>
                          <Label>EPI</Label>
                          <Select value={epiEpcRiskForm.epi_id} onValueChange={(v) => setEpiEpcRiskForm({ ...epiEpcRiskForm, epi_id: v })}>
                            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione o EPI" /></SelectTrigger>
                            <SelectContent>
                              {episFiltrados.length === 0 ? (
                                <SelectItem value="__none" disabled>Nenhum EPI vinculado a este agente</SelectItem>
                              ) : (
                                episFiltrados.map((item: any) => (
                                  <SelectItem key={item.id} value={item.id}>{item.nome}</SelectItem>
                                ))
                              )}
                            </SelectContent>
                          </Select>
                        </div>

                        <div>
                          <Label>CA (Certificado de Aprovação)</Label>
                          <Input className="mt-1" placeholder="Ex: CA 12345" value={epiEpcRiskForm.epi_ca} onChange={e => setEpiEpcRiskForm({ ...epiEpcRiskForm, epi_ca: e.target.value })} />
                        </div>

                        {isRuido && (
                          <div className="animate-in fade-in slide-in-from-top-1">
                            <Label>Atenuação</Label>
                            <Input className="mt-1" placeholder="Ex: 20 dB(A)" value={epiEpcRiskForm.epi_atenuacao} onChange={e => setEpiEpcRiskForm({ ...epiEpcRiskForm, epi_atenuacao: e.target.value })} />
                          </div>
                        )}

                        <div>
                          <Label>É eficaz?</Label>
                          <Select value={epiEpcRiskForm.epi_eficaz} onValueChange={(v) => setEpiEpcRiskForm({ ...epiEpcRiskForm, epi_eficaz: v })}>
                            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Sim">Sim</SelectItem>
                              <SelectItem value="Não">Não</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {/* EPC block */}
                      <div className="space-y-3 pt-2 border-t">
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">EPC — Equipamento de Proteção Coletiva</p>

                        <div>
                          <Label>EPC</Label>
                          <Select value={epiEpcRiskForm.epc_id} onValueChange={(v) => setEpiEpcRiskForm({ ...epiEpcRiskForm, epc_id: v })}>
                            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione o EPC" /></SelectTrigger>
                            <SelectContent>
                              {epcsFiltrados.length === 0 ? (
                                <SelectItem value="__none" disabled>Nenhum EPC vinculado a este agente</SelectItem>
                              ) : (
                                epcsFiltrados.map((item: any) => (
                                  <SelectItem key={item.id} value={item.id}>{item.nome}</SelectItem>
                                ))
                              )}
                            </SelectContent>
                          </Select>
                        </div>

                        <div>
                          <Label>É eficaz?</Label>
                          <Select value={epiEpcRiskForm.epc_eficaz} onValueChange={(v) => setEpiEpcRiskForm({ ...epiEpcRiskForm, epc_eficaz: v })}>
                            <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Sim">Sim</SelectItem>
                              <SelectItem value="Não">Não</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </section>
                  );
                })()}

                {/* SEÇÃO 6: RESULTADOS — Only for quantitative evaluations (oculta em Periculosidade) */}
                {(() => {
                  if (isPericulosidade) return null;
                  const tipoAgenteStr = (riskForm.tipo_agente || "").toLowerCase();
                  const isFisico = tipoAgenteStr.includes("físi") || tipoAgenteStr.includes("fisi");
                  const isCompAgent = isAgentComponentes(riskForm.agente_nome || "", riskForm.tipo_agente || "", riskForm.tipo_avaliacao || "");
                  const isQualitative = !isCompAgent && (riskForm.tipo_avaliacao === "qualitativa" ||
                    tipoAgenteStr.includes("biológic") || tipoAgenteStr.includes("biologic") ||
                    tipoAgenteStr.includes("químicos - qualitat") || tipoAgenteStr.includes("quimicos - qualitat") ||
                    tipoAgenteStr.includes("radiação não ionizante") || tipoAgenteStr.includes("radiacao nao ionizante") ||
                    tipoAgenteStr.includes("frio"));

                  if (isQualitative) return null;

                  return (
                    <section className="space-y-4 animate-in fade-in slide-in-from-top-2">
                      <div className="flex items-center gap-2 border-b pb-2">
                        <div className="bg-accent/10 p-1.5 rounded text-accent"><Check className="w-4 h-4" /></div>
                         <h3 className="font-heading font-bold text-sm uppercase tracking-wider">SEÇÃO 6: RESULTADOS</h3>
                      </div>

                      {/* Data da Avaliação moved to Results modal */}

                      {/* Equipamentos da Avaliação */}
                      {(isFisico || tipoAgenteStr.includes("quími") || tipoAgenteStr.includes("quimi")) && (
                        <div className="space-y-3 animate-in fade-in slide-in-from-top-1">
                          <div className="flex items-center justify-between">
                            <Label className="text-xs font-bold uppercase text-muted-foreground">Equipamentos Utilizados na Avaliação</Label>
                            <Button
                              variant="outline"
                              size="sm"
                              className="gap-1.5 text-accent border-accent/20 hover:bg-accent/5"
                              onClick={() => {
                                setRiskForm(prev => ({
                                  ...prev,
                                  equipamentos_avaliacao: [
                                    ...prev.equipamentos_avaliacao,
                                    { id: crypto.randomUUID(), agente_nome: prev.agente_nome, nome_equipamento: "", modelo_equipamento: "", serie_equipamento: "", data_avaliacao: prev.data_avaliacao, data_calibracao: "" }
                                  ]
                                }));
                              }}
                            >
                              <Plus className="w-3 h-3" /> Equipamento
                            </Button>
                          </div>
                          {riskForm.equipamentos_avaliacao.map((eq: any, eqi: number) => {
                            const eqSelected = (equipamentos as any[]).find((x: any) => x.id === eq.equipamento_id);
                            const registrosOpts = eqSelected?.equipamentos_ho_registros || [];
                            return (
                              <div key={eq.id} className="grid grid-cols-6 gap-2 items-end bg-muted/10 p-3 rounded-lg border">
                                <div className="col-span-2">
                                  <Label className="text-[10px] font-bold uppercase">Equipamento</Label>
                                  <Select
                                    value={eq.equipamento_id || ""}
                                    onValueChange={(v) => {
                                      const eqObj = (equipamentos as any[]).find((x: any) => x.id === v);
                                      const updated = [...riskForm.equipamentos_avaliacao];
                                      updated[eqi] = {
                                        ...updated[eqi],
                                        equipamento_id: v,
                                        nome_equipamento: getEquipamentoDisplayName(eqObj),
                                        registro_id: "",
                                        serie_equipamento: "",
                                        modelo_equipamento: "",
                                        data_calibracao: "",
                                      };
                                      setRiskForm(prev => ({ ...prev, equipamentos_avaliacao: updated }));
                                    }}
                                  >
                                    <SelectTrigger className="mt-1 h-8 text-xs"><SelectValue placeholder="Selecione" /></SelectTrigger>
                                    <SelectContent>
                                       {(() => {
                                         const tiposPermitidos = tiposEquipamentoPorAgente(riskForm.agente_nome, riskForm.tipo_avaliacao);
                                         const seen = new Set<string>();
                                         const todos = (equipamentos as any[]).filter((x: any) => {
                                           if (!x?.id || seen.has(x.id)) return false;
                                           seen.add(x.id);
                                           return true;
                                         });
                                         const preferidos = tiposPermitidos.length > 0
                                           ? todos.filter((x: any) => tiposPermitidos.includes(x.tipo))
                                           : todos;
                                         const lista = preferidos.length > 0 ? preferidos : todos;
                                         if (lista.length === 0) {
                                           return (
                                             <SelectItem value="__none" disabled>Nenhum equipamento</SelectItem>
                                           );
                                         }
                                          return lista.map((x: any) => (
                                            <SelectItem key={x.id} value={x.id}>
                                              {getEquipamentoDisplayName(x)}
                                            </SelectItem>
                                          ));
                                       })()}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div>
                                  <Label className="text-[10px] font-bold uppercase">Nº Série</Label>
                                  <Select
                                    value={eq.registro_id || ""}
                                    onValueChange={async (v) => {
                                      const reg = registrosOpts.find((r: any) => r.id === v);
                                      const novaSerie = reg?.numero_serie || "";

                                      // Validação: impedir duplicidade de Nº de Série em outros setores da mesma empresa (apenas LTCAT)
                                      if (novaSerie && empresaId && currentRiskSetor?.id) {
                                        const conflitoMem = (riscos as any[]).find((r: any) =>
                                          r.setor_id && r.setor_id !== currentRiskSetor.id &&
                                          (r.equipamentos_avaliacao || []).some((e: any) => (e?.serie_equipamento || "") === novaSerie)
                                        );
                                        if (conflitoMem) {
                                          toast.error(`Nº de Série "${novaSerie}" já está vinculado ao setor "${conflitoMem.setor_nome || "outro setor"}" desta empresa.`);
                                          return;
                                        }
                                        try {
                                          const { data: avs } = await supabase
                                            .from("ltcat_avaliacoes")
                                            .select("id, setor_id")
                                            .eq("empresa_id", empresaId)
                                            .eq("tipo_documento", "ltcat")
                                            .neq("setor_id", currentRiskSetor.id);
                                          const avIds = (avs || []).map((a: any) => a.id);
                                          if (avIds.length > 0) {
                                            const { data: eqs } = await supabase
                                              .from("ltcat_av_equipamentos")
                                              .select("serie_equipamento, avaliacao_id")
                                              .in("avaliacao_id", avIds)
                                              .eq("serie_equipamento", novaSerie)
                                              .limit(1);
                                            if (eqs && eqs.length > 0) {
                                              const setorConflitoId = (avs || []).find((a: any) => a.id === eqs[0].avaliacao_id)?.setor_id;
                                              const nomeSetor = (setores as any[]).find((s: any) => s.id === setorConflitoId)?.nome_setor || "outro setor";
                                              toast.error(`Nº de Série "${novaSerie}" já está vinculado ao setor "${nomeSetor}" desta empresa.`);
                                              return;
                                            }
                                          }
                                        } catch (err) {
                                          console.warn("Falha ao validar duplicidade de série:", err);
                                        }
                                      }

                                      const updated = [...riskForm.equipamentos_avaliacao];
                                      updated[eqi] = {
                                        ...updated[eqi],
                                        registro_id: v,
                                        serie_equipamento: novaSerie,
                                        modelo_equipamento: reg?.marca_modelo || "",
                                        data_calibracao: reg?.data_calibracao || "",
                                      };
                                      setRiskForm(prev => ({ ...prev, equipamentos_avaliacao: updated }));
                                    }}
                                    disabled={!eq.equipamento_id || registrosOpts.length === 0}
                                  >
                                    <SelectTrigger className="mt-1 h-8 text-xs">
                                      <SelectValue placeholder={!eq.equipamento_id ? "Selecione equip." : registrosOpts.length === 0 ? "Sem registros" : "Selecione"} />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {registrosOpts.map((r: any) => (
                                        <SelectItem key={r.id} value={r.id}>{r.numero_serie}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div>
                                  <Label className="text-[10px] font-bold uppercase">Marca/Modelo</Label>
                                  <Input className="mt-1 h-8 text-xs bg-muted/40" readOnly value={eq.modelo_equipamento || ""} placeholder="—" />
                                </div>
                                <div>
                                  <Label className="text-[10px] font-bold uppercase">Data Calib.</Label>
                                  <Input className="mt-1 h-8 text-xs bg-muted/40" readOnly value={eq.data_calibracao ? formatDateOnly(eq.data_calibracao + "T00:00:00") : ""} placeholder="—" />
                                </div>
                                <div>
                                  <Label className="text-[10px] font-bold uppercase">Data Aval.</Label>
                                  <div className="flex gap-1 items-end">
                                    <Input type="date" lang="pt-BR" className="mt-1 h-8 text-xs flex-1" value={normalizeDateOnly(eq.data_avaliacao || "")} onChange={(e) => {
                                      const updated = [...riskForm.equipamentos_avaliacao];
                                      updated[eqi] = { ...updated[eqi], data_avaliacao: normalizeDateOnly(e.target.value) };
                                      setRiskForm(prev => ({ ...prev, equipamentos_avaliacao: updated }));
                                    }} />
                                    <Button variant="ghost" size="icon" className="text-destructive h-8 w-8 shrink-0" onClick={() => {
                                      setRiskForm(prev => ({ ...prev, equipamentos_avaliacao: prev.equipamentos_avaliacao.filter((_: any, i: number) => i !== eqi) }));
                                    }}>
                                      <Trash2 className="w-3 h-3" />
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* VIBRAÇÃO */}
                      {isAgentVibracao(riskForm.agente_nome || "") && (
                        <div className="space-y-4">
                          <div className="flex flex-wrap gap-2 items-center">
                            <Button variant="outline" className="text-accent border-accent/20 hover:bg-accent/5 gap-2" onClick={openVibracaoModal}>
                              <Plus className="w-4 h-4" /> + Resultado
                            </Button>
                            {/* Botão de Cálculo da Média — só com >1 registro */}
                            {(riskForm.resultados_vibracao?.length ?? 0) > 1 && isAgentVCI(riskForm.agente_nome || "") && (
                              <Button
                                variant="outline"
                                className="gap-2 border-primary/30 text-primary hover:bg-primary/5"
                                onClick={() => {
                                  setMediaVibracaoTipo("vci");
                                  setMediaVibracaoOpen(true);
                                }}
                              >
                                <FileText className="w-4 h-4" /> Cálculo da Média VCI
                              </Button>
                            )}
                            {(riskForm.resultados_vibracao?.length ?? 0) > 1 && isAgentVMB(riskForm.agente_nome || "") && (
                              <Button
                                variant="outline"
                                className="gap-2 border-primary/30 text-primary hover:bg-primary/5"
                                onClick={() => {
                                  setMediaVibracaoTipo("vmb");
                                  setMediaVibracaoOpen(true);
                                }}
                              >
                                <FileText className="w-4 h-4" /> Cálculo da Média VMB
                              </Button>
                            )}
                          </div>
                          {riskForm.resultados_vibracao && riskForm.resultados_vibracao.length > 0 && (
                            <div className="space-y-2">
                              {riskForm.resultados_vibracao.map((row: any, ri: number) => (
                                <div key={ri} className="p-3 border rounded-lg bg-muted/20">
                                  <div className="font-bold text-sm">{row.funcao_nome} — {row.colaborador}</div>
                                  {row.aren_resultado && <div className="text-xs ml-2">AREN: {row.aren_resultado} {unidades.find((u: any) => u.id === row.aren_unidade_id)?.simbolo}</div>}
                                  {row.tempo_exposicao && <div className="text-xs ml-2 text-muted-foreground">Tempo Exp.: {row.tempo_exposicao}</div>}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* CALOR */}
                      {isAgentCalor(riskForm.agente_nome || "") && (
                        <div className="space-y-4">
                          <Button variant="outline" className="text-accent border-accent/20 hover:bg-accent/5 gap-2" onClick={openCalorModal}>
                            <Plus className="w-4 h-4" /> + Resultado
                          </Button>
                          {riskForm.resultados_calor && riskForm.resultados_calor.length > 0 && (
                            <div className="space-y-2">
                              {riskForm.resultados_calor.map((row: any, ri: number) => (
                                <div key={ri} className="p-3 border rounded-lg bg-muted/20">
                                  <div className="font-bold text-sm">{row.funcao_nome} — {row.colaborador}</div>
                                  {row.resultado && <div className="text-xs ml-2">Res: {row.resultado} {unidades.find((u: any) => u.id === row.unidade_resultado_id)?.simbolo}</div>}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* COMPONENTES QUÍMICOS */}
                      {isCompAgent && (
                        <div className="space-y-4">
                          <div className="flex flex-wrap gap-2 items-center">
                            <Button variant="outline" className="text-accent border-accent/20 hover:bg-accent/5 gap-2" onClick={openComponentesModal}>
                              <Plus className="w-4 h-4" /> + Resultado
                            </Button>
                            {(() => {
                              const tipoUp = (riskForm.tipo_agente || "").toUpperCase();
                              const isQuim = tipoUp.includes("QUIMI") || tipoUp.includes("QUÍMI");
                              if (!isQuim) return null;
                              // Achata resultados_componentes em formato esperado
                              // Compatível com 2 shapes:
                              //  (a) novo (modal): { colaborador, funcao_id, componentes: [{componente,resultado,...}] }
                              //  (b) carregado do BD: linha já flat com { componente, resultado, ... }
                              const flat: any[] = [];
                              (riskForm.resultados_componentes || []).forEach((row: any) => {
                                const uSym = unidades.find((u: any) => u.id === row.unidade_resultado_id)?.simbolo || "";
                                if (Array.isArray(row.componentes) && row.componentes.length > 0) {
                                  row.componentes.forEach((c: any) => {
                                    flat.push({
                                      componente_avaliado: c.componente || c.nome_componente || c.componente_avaliado || "",
                                      resultado: c.resultado,
                                      limite_tolerancia: c.limite_tolerancia ?? c.lt,
                                      unidade: c.unidade || uSym || "",
                                    });
                                  });
                                } else if (row.componente || row.componente_avaliado) {
                                  flat.push({
                                    componente_avaliado: row.componente || row.componente_avaliado || "",
                                    resultado: row.resultado,
                                    limite_tolerancia: row.limite_tolerancia,
                                    unidade: uSym || "",
                                  });
                                }
                              });
                              // Mostra o ícone sempre que houver 2+ medições (qualquer combinação de componentes)
                              if (flat.length < 2) return null;
                              return (
                                <QuimicoCalculator
                                  enabled
                                  resultados={flat}
                                  value={(riskForm as any).quimico_calc as QuimicoResultado | undefined}
                                  onChange={(r) => setRiskForm(prev => ({ ...prev, quimico_calc: r } as any))}
                                  contexto={{
                                    empresa: empresas.find((e: any) => e.id === empresaId)?.razao_social || empresas.find((e: any) => e.id === empresaId)?.nome_fantasia || "",
                                    setor: currentRiskSetor?.nome_setor || "",
                                    colaboradores: Array.from(new Set((riskForm.resultados_componentes || []).map((i: any) => i.colaborador).filter(Boolean))).join(", "),
                                    funcoes: Array.from(new Set((riskForm.resultados_componentes || []).map((i: any) => i.funcao_nome).filter(Boolean))).join(", "),
                                    agente: riskForm.agente_nome || "",
                                  }}
                                />
                              );
                           })()}
                          </div>
                          {/* Médias manuais para o template ({{media_concentracao}} / {{media_limite_tolerancia}}) */}
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <Label>Média concentração</Label>
                              <Input
                                value={(riskForm as any).quimico_calc?.media_concentracao_manual ?? ""}
                                onChange={(e) => setRiskForm(prev => ({
                                  ...prev,
                                  quimico_calc: { ...((prev as any).quimico_calc || {}), media_concentracao_manual: e.target.value }
                                } as any))}
                                placeholder="Ex.: 0,5 mg/m³"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Média LT</Label>
                              <Input
                                value={(riskForm as any).quimico_calc?.media_limite_tolerancia_manual ?? ""}
                                onChange={(e) => setRiskForm(prev => ({
                                  ...prev,
                                  quimico_calc: { ...((prev as any).quimico_calc || {}), media_limite_tolerancia_manual: e.target.value }
                                } as any))}
                                placeholder="Ex.: 1,0 mg/m³"
                              />
                            </div>
                          </div>
                          {riskForm.resultados_componentes && riskForm.resultados_componentes.length > 0 && (() => {
                            // Agrupa linhas por colaborador+funcao para evitar duplicar o cabeçalho
                            // quando há múltiplos componentes para a mesma pessoa (ex: Poeira + Sílica).
                            const grupos = new Map<string, { funcao_nome: string; colaborador: string; comps: { componente: string; resultado: any }[] }>();
                            (riskForm.resultados_componentes || []).forEach((row: any) => {
                              const key = `${row.funcao_id || row.funcao_nome || ""}|${row.colaborador || ""}`;
                              if (!grupos.has(key)) {
                                grupos.set(key, { funcao_nome: row.funcao_nome || "", colaborador: row.colaborador || "", comps: [] });
                              }
                              const g = grupos.get(key)!;
                              if (Array.isArray(row.componentes) && row.componentes.length > 0) {
                                row.componentes.forEach((c: any) => {
                                  const nome = c.componente || c.nome_componente || c.componente_avaliado || "";
                                  if (!nome && c.resultado == null) return;
                                  // Dedup
                                  if (!g.comps.some(x => x.componente === nome && String(x.resultado) === String(c.resultado))) {
                                    g.comps.push({ componente: nome, resultado: c.resultado });
                                  }
                                });
                              } else if (row.componente || row.componente_avaliado) {
                                const nome = row.componente || row.componente_avaliado;
                                if (!g.comps.some(x => x.componente === nome && String(x.resultado) === String(row.resultado))) {
                                  g.comps.push({ componente: nome, resultado: row.resultado });
                                }
                              }
                            });
                            return (
                              <div className="space-y-2">
                                {Array.from(grupos.values()).map((g, ri) => (
                                  <div key={ri} className="p-3 border rounded-lg bg-muted/20">
                                    <div className="font-bold text-sm">{g.funcao_nome} — {g.colaborador}</div>
                                    {g.comps.map((c, ci) => (
                                      <div key={ci} className="text-xs text-muted-foreground ml-2">• {c.componente}: {c.resultado}</div>
                                    ))}
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                        </div>
                      )}

                      {/* FÍSICO PADRÃO (apenas não-ruído/vibração/calor) */}
                      {!isCompAgent && !isFisico && !isAgentVibracao(riskForm.agente_nome || "") && !isAgentCalor(riskForm.agente_nome || "") && (
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label>Resultado</Label>
                            <div className="flex gap-2">
                              <Input type="number" step="0.01" value={riskForm.resultado} onChange={e => setRiskForm({ ...riskForm, resultado: e.target.value })} />
                              <Select value={riskForm.unidade_resultado_id} onValueChange={(v) => setRiskForm({ ...riskForm, unidade_resultado_id: v })}>
                                <SelectTrigger className="w-[120px]"><SelectValue placeholder="Unid." /></SelectTrigger>
                                <SelectContent>{unidades.map((u: any) => <SelectItem key={u.id} value={u.id}>{u.simbolo}</SelectItem>)}</SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="space-y-2">
                            <Label>Limite (LT)</Label>
                            <div className="flex gap-2">
                              <Input type="number" step="0.01" value={riskForm.limite_tolerancia} onChange={e => setRiskForm({ ...riskForm, limite_tolerancia: e.target.value })} />
                              <Select value={riskForm.unidade_limite_id} onValueChange={(v) => setRiskForm({ ...riskForm, unidade_limite_id: v })}>
                                <SelectTrigger className="w-[120px]"><SelectValue placeholder="Unid." /></SelectTrigger>
                                <SelectContent>{unidades.map((u: any) => <SelectItem key={u.id} value={u.id}>{u.simbolo}</SelectItem>)}</SelectContent>
                              </Select>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* RUÍDO — múltiplas medições (botão exclusivo) */}
                      {!isCompAgent && isFisico && !isAgentVibracao(riskForm.agente_nome || "") && !isAgentCalor(riskForm.agente_nome || "") && (
                        <div className="space-y-4">
                          <div className="flex flex-wrap gap-2 items-center">
                            <Button variant="outline" className="text-accent border-accent/20 hover:bg-accent/5 gap-2" onClick={openResultadosModal}>
                              <Plus className="w-4 h-4" /> + Resultados
                            </Button>
                            {(() => {
                              const nomeLow = (riskForm.agente_nome || "").toLowerCase();
                              const isRuidoCI = nomeLow.includes("ruído contínuo") || nomeLow.includes("ruido continuo") || nomeLow.includes("ruído intermitente") || nomeLow.includes("ruido intermitente") || (nomeLow.includes("ruído") && nomeLow.includes("intermitente")) || (nomeLow.includes("ruido") && nomeLow.includes("intermitente"));
                              const qtd = riskForm.resultados_detalhados?.length || 0;
                              if (!isRuidoCI || qtd <= 1) return null;
                              return (
                                <NenCalculator
                                  enabled
                                  modo={modo}
                                  resultados={riskForm.resultados_detalhados || []}
                                  value={(riskForm as any).nen_calc as NenResultado | undefined}
                                  onChange={(r) => setRiskForm(prev => ({ ...prev, nen_calc: r } as any))}
                                  contexto={{
                                    empresa: empresas.find((e: any) => e.id === empresaId)?.razao_social || empresas.find((e: any) => e.id === empresaId)?.nome_fantasia || "",
                                    setor: currentRiskSetor?.nome_setor || "",
                                    colaboradores: (riskForm.items || []).map((i: any) => i.colaborador).filter(Boolean).join(", "),
                                    funcoes: (riskForm.items || []).map((i: any) => i.funcao_nome).filter(Boolean).join(", "),
                                    agente: riskForm.agente_nome || "",
                                  }}
                                />
                              );
                            })()}
                          </div>
                          {riskForm.resultados_detalhados && riskForm.resultados_detalhados.length > 0 && (
                            <div className="text-sm text-foreground p-3 border rounded-lg bg-muted/20">
                              <strong>{riskForm.resultados_detalhados.length}</strong> resultado(s) cadastrado(s).
                              {(riskForm as any).nen_calc?.nen_medio != null && modo === "insalubridade" && (
                                <span className="ml-2">• <strong>NEN Médio:</strong> {Number((riskForm as any).nen_calc.nen_medio).toFixed(1)} dB</span>
                              )}
                              {(riskForm as any).nen_calc?.dose_media != null && (
                                <span className="ml-2">• <strong>Dose Média:</strong> {Number((riskForm as any).nen_calc.dose_media).toFixed(2)}% (informativo)</span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  );
                })()}
              </div>

              {/* SEÇÃO 7: PARECER TÉCNICO (obrigatória) */}
              <section
                id="secao-7-parecer"
                className="space-y-4 mx-8 mb-6 p-6 rounded-xl border-2 border-accent/30 bg-accent/5 animate-in fade-in slide-in-from-top-2"
              >
                <div className="flex items-center gap-2 border-b border-accent/20 pb-2">
                  <div className="bg-accent/20 p-1.5 rounded text-accent"><FileText className="w-4 h-4" /></div>
                  <h3 className="font-heading font-bold text-sm uppercase tracking-wider text-accent">SEÇÃO 7: PARECER TÉCNICO *</h3>
                </div>
                <div className="space-y-4">
                  {/* Auto-fill: Risco + Situação a partir do cadastro Parecer Técnico */}
                  {(() => {
                    const tipoDocLabel = tipoDocumento === "insalubridade" ? "Insalubridade" : tipoDocumento === "periculosidade" ? "Periculosidade" : "LTCAT";
                    const pareceresFiltrados = (pareceresCadastro as any[]).filter((p: any) => {
                      const docMatch = (p.documento || "").toLowerCase() === tipoDocLabel.toLowerCase();
                      const riscoMatch = !p.risco_id || p.risco_id === riskForm.agente_id;
                      return docMatch && riscoMatch;
                    });
                    const riscoNome = riskForm.agente_nome || "—";
                    return (
                      <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-background/60 border border-accent/20">
                        <div>
                          <Label className="text-[10px] font-bold uppercase text-muted-foreground">Risco / Agente</Label>
                          <Input className="mt-1 h-9 text-sm bg-muted/40" readOnly value={riscoNome} />
                        </div>
                        <div>
                          <Label className="text-[10px] font-bold uppercase text-muted-foreground">Situação (do cadastro Parecer Técnico)</Label>
                          <Select
                            value=""
                            onValueChange={(v) => {
                              const p = pareceresFiltrados.find((x: any) => x.id === v);
                              if (p?.parecer_tecnico) {
                                setRiskForm({ ...riskForm, parecer_tecnico: p.parecer_tecnico });
                                toast.success("Parecer preenchido automaticamente. Você pode editar abaixo.");
                              }
                            }}
                          >
                            <SelectTrigger className="mt-1 h-9 text-sm">
                              <SelectValue placeholder={pareceresFiltrados.length === 0 ? "Nenhum parecer cadastrado" : "Selecione situação"} />
                            </SelectTrigger>
                            <SelectContent>
                              {pareceresFiltrados.map((p: any) => (
                                <SelectItem key={p.id} value={p.id}>{p.situacao}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <p className="text-[11px] text-muted-foreground col-span-2">
                          Cadastre pareceres reutilizáveis em <strong>Cadastros &gt; Parecer Técnico</strong>. Após preencher, o texto pode ser editado livremente.
                        </p>
                      </div>
                    );
                  })()}

                  <div>
                    <Label className="text-xs font-bold uppercase text-muted-foreground">Conclusão Técnica / Parecer do Engenheiro *</Label>
                    <Textarea
                      className="mt-1 min-h-[120px]"
                      placeholder="Descreva a conclusão técnica do engenheiro/responsável sobre a exposição avaliada..."
                      value={riskForm.parecer_tecnico || ""}
                      onChange={(e) => setRiskForm({ ...riskForm, parecer_tecnico: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs font-bold uppercase text-muted-foreground">Ensejador de aposentadoria especial? *</Label>
                    <Select
                      value={riskForm.aposentadoria_especial || ""}
                      onValueChange={(v) => setRiskForm({ ...riskForm, aposentadoria_especial: v })}
                    >
                      <SelectTrigger className="mt-1 h-11"><SelectValue placeholder="Selecione a conclusão previdenciária" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="SIM, CARACTERIZADO">SIM, CARACTERIZADO</SelectItem>
                        <SelectItem value="NÃO CARACTERIZADO">NÃO CARACTERIZADO</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </section>

              <DialogFooter className="sticky bottom-0 bg-background pt-4 border-t mt-4 px-8 pb-6">
                <Button variant="outline" onClick={() => { setRiskDialogOpen(false); clearWizardPersistedState(); }}>Cancelar</Button>
                <Button className="bg-accent text-accent-foreground hover:bg-accent/90 font-bold uppercase tracking-wide" onClick={() => handleSaveRisk()}>FINALIZAR</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* ============================================================ */}
          {/* MODAL NÍVEL 1: RESULTADOS POR FUNÇÃO (Componentes)           */}
          {/* ============================================================ */}
          <Dialog open={componentesModalOpen} onOpenChange={setComponentesModalOpen}>
            <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-heading text-xl uppercase">RESULTADOS — {riskForm.agente_nome}</DialogTitle>
              </DialogHeader>

              <div className="space-y-4 py-4">
                {tempFuncaoRows.map((row, ri) => (
                  <div key={row.id} className="border rounded-xl p-4 bg-muted/10 space-y-3">
                    {/* Cabeçalho da linha */}
                    <div className="flex gap-3 items-end flex-wrap">
                      <div className="w-40">
                        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Data Avaliação</Label>
                        <Input
                          type="date"
                          lang="pt-BR"
                          className="mt-1"
                          value={normalizeDateOnly(row.data_avaliacao || "")}
                          onChange={(e) => {
                            const updated = [...tempFuncaoRows];
                            updated[ri] = { ...updated[ri], data_avaliacao: normalizeDateOnly(e.target.value) };
                            setTempFuncaoRows(updated);
                          }}
                        />
                      </div>
                      {/* N° de série do equipamento (Bomba de Amostragem) — só Químico Quantitativo */}
                      {(() => {
                        const tipoAg = (riskForm.tipo_agente || "").toLowerCase();
                        const tipoAv = (riskForm.tipo_avaliacao || "").toLowerCase();
                        const isQuimQuant = (tipoAg.includes("quími") || tipoAg.includes("quimi")) && tipoAv.includes("quanti");
                        if (!isQuimQuant) return null;
                        const bombas = (equipamentos as any[]).filter((e: any) =>
                          (e?.tipo || "").toLowerCase().includes("bomba")
                        );
                        const serieOpts = bombas.flatMap((e: any) =>
                          (e.equipamentos_ho_registros || []).map((rg: any) => ({
                            id: rg.id,
                            numero_serie: rg.numero_serie,
                            equipamento_nome: getEquipamentoDisplayName(e),
                          }))
                        );
                        return (
                          <div className="w-56">
                            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Nº de Série (Bomba)</Label>
                            <Select
                              value={row.numero_serie_bomba || ""}
                              onValueChange={(v) => {
                                const updated = [...tempFuncaoRows];
                                updated[ri] = { ...updated[ri], numero_serie_bomba: v };
                                setTempFuncaoRows(updated);
                              }}
                            >
                              <SelectTrigger className="mt-1"><SelectValue placeholder={serieOpts.length === 0 ? "Cadastre uma bomba" : "Selecione"} /></SelectTrigger>
                              <SelectContent>
                                {serieOpts.length === 0 ? (
                                  <SelectItem value="__none" disabled>Nenhuma bomba cadastrada</SelectItem>
                                ) : (
                                  serieOpts.map((o: any) => (
                                    <SelectItem key={o.id + o.numero_serie} value={o.numero_serie}>
                                      {o.numero_serie} — {o.equipamento_nome}
                                    </SelectItem>
                                  ))
                                )}
                              </SelectContent>
                            </Select>
                          </div>
                        );
                      })()}
                      <div className="flex-1 min-w-[180px]">
                        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Colaborador</Label>
                        <Input
                          className="mt-1"
                          placeholder="Nome do colaborador"
                          value={row.colaborador}
                          onChange={e => {
                            const updated = [...tempFuncaoRows];
                            updated[ri] = { ...updated[ri], colaborador: e.target.value };
                            setTempFuncaoRows(updated);
                          }}
                        />
                      </div>
                      <div className="flex-1 min-w-[180px]">
                        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Função Avaliada</Label>
                        <Select
                          value={row.funcao_id}
                          onValueChange={v => {
                            const fn = funcoes.find((f: any) => f.id === v);
                            const updated = [...tempFuncaoRows];
                            updated[ri] = { ...updated[ri], funcao_id: v, funcao_nome: fn?.nome_funcao || "" };
                            setTempFuncaoRows(updated);
                          }}
                        >
                          <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione a função" /></SelectTrigger>
                          <SelectContent>
                            {funcoesBySetor(currentRiskSetor?.id).map((f: any) => (
                              <SelectItem key={f.id} value={f.id}>{f.nome_funcao}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5 text-accent border-accent/20 hover:bg-accent/5 shrink-0"
                        onClick={() => {
                          setCurrentAmostraIndex(ri);
                          setTempComponentes(row.componentes?.length ? row.componentes : [{ id: crypto.randomUUID(), componente: "", resultado: "", unidade_resultado_id: "", limite_tolerancia: "", unidade_limite_id: "", situacao: "", cod_gfip: "" }]);
                          setAmostraModalOpen(true);
                        }}
                      >
                        <FileText className="w-4 h-4" /> Amostra
                      </Button>
                      {ri > 0 && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive shrink-0"
                          onClick={() => setTempFuncaoRows(tempFuncaoRows.filter((_, i) => i !== ri))}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>

                    {/* Preview dos componentes cadastrados para esta função */}
                    {row.componentes && row.componentes.length > 0 && (
                      <div className="pl-3 border-l-2 border-accent/30 space-y-0.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">{row.funcao_nome || "Função"}</p>
                        {row.componentes.map((c: any, ci: number) => (
                          <div key={ci} className="text-sm">
                            <span className="font-medium">{c.componente}</span>:{" "}
                            <span className="font-mono">{c.resultado} {unidades.find((u: any) => u.id === c.unidade_resultado_id)?.simbolo}</span>
                            {c.limite_tolerancia && (
                              <span className="text-muted-foreground text-xs ml-2">(LT: {c.limite_tolerancia} {unidades.find((u: any) => u.id === c.unidade_limite_id)?.simbolo})</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 text-accent border-accent/20 hover:bg-accent/5"
                  onClick={() => setTempFuncaoRows([...tempFuncaoRows, { id: crypto.randomUUID(), data_avaliacao: "", colaborador: "", funcao_id: "", funcao_nome: "", componentes: [] }])}
                >
                  <Plus className="w-4 h-4" /> Adicionar Função
                </Button>
              </div>

              <DialogFooter className="sticky bottom-0 bg-background pt-4 border-t mt-4">
                <Button variant="outline" onClick={() => setComponentesModalOpen(false)}>Cancelar</Button>
                <Button
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                  onClick={() => {
                    setRiskForm(prev => ({ ...prev, resultados_componentes: tempFuncaoRows }));
                    setComponentesModalOpen(false);
                    toast.success(`${tempFuncaoRows.length} resultado(s) salvo(s). Preencha o Parecer Técnico (Seção 7) para finalizar.`);
                    setTimeout(() => {
                      const el = document.getElementById("secao-7-parecer");
                      if (el) {
                        el.scrollIntoView({ behavior: "smooth", block: "center" });
                        el.classList.add("ring-4", "ring-accent/60");
                        setTimeout(() => el.classList.remove("ring-4", "ring-accent/60"), 2000);
                      }
                    }, 200);
                  }}
                >
                  Salvar Resultados
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* ============================================================ */}
          {/* MODAL NÍVEL 2: CADASTRO DE COMPONENTES DA AMOSTRA           */}
          {/* ============================================================ */}
          <Dialog open={amostraModalOpen} onOpenChange={setAmostraModalOpen}>
            <DialogContent
              className="sm:max-w-2xl max-h-[85vh] overflow-y-auto z-[80]"
              onInteractOutside={(e) => e.preventDefault()}
            >
              <DialogHeader>
                <DialogTitle className="font-heading text-lg uppercase">Cadastro de Componentes — Amostra</DialogTitle>
              </DialogHeader>

              <div className="space-y-3 py-4">
                <div className="bg-muted/10 p-3 rounded-lg border">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Amostrador</Label>
                  <Input
                    className="mt-1"
                    placeholder="Ex: SKC AirChek XR5000, GilAir Plus, Quest EVM-7"
                    value={(currentAmostraIndex >= 0 ? tempFuncaoRows[currentAmostraIndex]?.amostrador : "") || ""}
                    onChange={e => {
                      if (currentAmostraIndex < 0) return;
                      const v = e.target.value;
                      const updated = [...tempFuncaoRows];
                      updated[currentAmostraIndex] = { ...updated[currentAmostraIndex], amostrador: v };
                      setTempFuncaoRows(updated);
                      setRiskForm(prev => ({ ...prev, resultados_componentes: updated }));
                    }}
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">Disponível nos templates pela variável <code>{"{{amostrador}}"}</code>.</p>
                </div>
                {tempComponentes.map((comp, ci) => (
                  <div key={comp.id} className="grid grid-cols-12 gap-2 items-end bg-muted/10 p-3 rounded-lg border">
                    <div className="col-span-12 sm:col-span-4">
                      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Componente Avaliado</Label>
                      <Input
                        className="mt-1"
                        placeholder="Ex: Sílica Livre, Poeira Respirável"
                        value={comp.componente ?? ""}
                        onChange={e => {
                          const updated = [...tempComponentes];
                          updated[ci] = { ...updated[ci], componente: e.target.value };
                          setTempComponentes(updated);
                        }}
                      />
                    </div>
                    <div className="col-span-6 sm:col-span-2">
                      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Resultado</Label>
                      <Input
                        className="mt-1"
                        type="number"
                        step="0.001"
                        placeholder="0.00"
                        value={comp.resultado ?? ""}
                        onChange={e => {
                          const updated = [...tempComponentes];
                          updated[ci] = { ...updated[ci], resultado: e.target.value };
                          setTempComponentes(updated);
                        }}
                      />
                    </div>
                    <div className="col-span-6 sm:col-span-2">
                      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Unidade</Label>
                      <Select
                        value={comp.unidade_resultado_id ?? ""}
                        onValueChange={v => {
                          const updated = [...tempComponentes];
                          updated[ci] = { ...updated[ci], unidade_resultado_id: v };
                          setTempComponentes(updated);
                        }}
                      >
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Unid." /></SelectTrigger>
                        <SelectContent className="z-[100] bg-popover">
                          {unidades.length === 0 ? (
                            <div className="px-3 py-2 text-sm text-muted-foreground">Nenhuma unidade cadastrada</div>
                          ) : (
                            unidades.map((u: any) => <SelectItem key={u.id} value={u.id}>{u.simbolo}</SelectItem>)
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-6 sm:col-span-2">
                      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Limite (LT)</Label>
                      <Input
                        className="mt-1"
                        type="number"
                        step="0.001"
                        placeholder="0.00"
                        value={comp.limite_tolerancia ?? ""}
                        onChange={e => {
                          const updated = [...tempComponentes];
                          updated[ci] = { ...updated[ci], limite_tolerancia: e.target.value };
                          setTempComponentes(updated);
                        }}
                      />
                    </div>
                    <div className="col-span-6 sm:col-span-2">
                      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Unid. LT</Label>
                      <Select
                        value={comp.unidade_limite_id ?? ""}
                        onValueChange={v => {
                          const updated = [...tempComponentes];
                          updated[ci] = { ...updated[ci], unidade_limite_id: v };
                          setTempComponentes(updated);
                        }}
                      >
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Unid." /></SelectTrigger>
                        <SelectContent className="z-[100] bg-popover">
                          {unidades.length === 0 ? (
                            <div className="px-3 py-2 text-sm text-muted-foreground">Nenhuma unidade cadastrada</div>
                          ) : (
                            unidades.map((u: any) => <SelectItem key={u.id} value={u.id}>{u.simbolo}</SelectItem>)
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                    {/* Linha 2: Situação automática + GFIP + Excluir */}
                    <div className="col-span-12 sm:col-span-5">
                      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Situação (automática)</Label>
                      {(() => {
                        const r = parseFloat(String(comp.resultado).replace(",", "."));
                        const lt = parseFloat(String(comp.limite_tolerancia).replace(",", "."));
                        const sit = (!isNaN(r) && !isNaN(lt) && lt > 0) ? (r > lt ? "Nocivo" : "Seguro") : "—";
                        const cls = sit === "Nocivo" ? "text-destructive" : sit === "Seguro" ? "text-success" : "text-muted-foreground";
                        return <div className={`mt-1 h-10 px-3 py-2 text-sm rounded-md border bg-muted/20 font-semibold ${cls}`}>{sit}</div>;
                      })()}
                    </div>
                    <div className="col-span-10 sm:col-span-6">
                      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Cód. GFIP</Label>
                      <Select
                        value={comp.cod_gfip ?? ""}
                        onValueChange={v => {
                          const updated = [...tempComponentes];
                          updated[ci] = { ...updated[ci], cod_gfip: v };
                          setTempComponentes(updated);
                        }}
                      >
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione o código GFIP" /></SelectTrigger>
                        <SelectContent className="z-[100] bg-popover">
                          <SelectItem value="01">01 — Sem exposição</SelectItem>
                          <SelectItem value="02">02 — Exposição não enseja aposentadoria especial</SelectItem>
                          <SelectItem value="03">03 — Aposentadoria especial 25 anos</SelectItem>
                          <SelectItem value="04">04 — Aposentadoria especial 20 anos</SelectItem>
                          <SelectItem value="05">05 — Aposentadoria especial 15 anos</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-2 sm:col-span-1 flex justify-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive mt-5"
                        onClick={() => setTempComponentes(tempComponentes.filter((_, i) => i !== ci))}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}

                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 text-accent border-accent/20 hover:bg-accent/5 mt-2"
                  onClick={() => setTempComponentes([...tempComponentes, { id: crypto.randomUUID(), componente: "", resultado: "", unidade_resultado_id: "", limite_tolerancia: "", unidade_limite_id: "", situacao: "", cod_gfip: "" }])}
                >
                  <Plus className="w-4 h-4" /> Adicionar Componente
                </Button>
              </div>

              <DialogFooter className="sticky bottom-0 bg-background pt-4 border-t mt-4">
                <Button variant="outline" onClick={() => setAmostraModalOpen(false)}>Cancelar</Button>
                <Button
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                  onClick={() => {
                    if (currentAmostraIndex >= 0) {
                      const updated = [...tempFuncaoRows];
                      updated[currentAmostraIndex] = { ...updated[currentAmostraIndex], componentes: tempComponentes };
                      setTempFuncaoRows(updated);
                      // 🔒 Sincroniza com riskForm para que snapshot/auto-save preservem TODOS os componentes
                      setRiskForm(prev => ({ ...prev, resultados_componentes: updated }));
                    }
                    setAmostraModalOpen(false);
                    toast.success(`${tempComponentes.length} componente(s) salvo(s).`);
                  }}
                >
                  OK — Salvar Componentes
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Nested Results Dialog */}
          <Dialog open={resultsModalOpen} onOpenChange={setResultsModalOpen}>
            <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-heading text-xl uppercase">CADASTRO DE RESULTADOS</DialogTitle>
              </DialogHeader>

              <div className="space-y-4 py-4 overflow-x-auto">
                <div className="min-w-[900px] space-y-4">
                  {tempResultados.map((res, index) => {
                    const resNum = parseFloat(res.resultado);
                    const ltNum = parseFloat(res.limite_tolerancia);
                    const hasBoth = !isNaN(resNum) && !isNaN(ltNum) && ltNum > 0;
                    const situacao = hasBoth ? (resNum <= ltNum ? "Segura" : "Nocivo") : "";
                    
                    return (
                    <div key={res.id} className="group animate-in fade-in slide-in-from-top-1 bg-muted/10 p-4 rounded-lg border space-y-3">
                      {/* LINHA 1: Data, Nº Série Equip., Colaborador, Função, Dose */}
                      {(() => {
                         const tiposPermitidos = tiposEquipamentoPorAgente(riskForm.agente_nome, riskForm.tipo_avaliacao);
                         const showSerie = (riskForm.tipo_avaliacao || "").toLowerCase().includes("quanti");
                         const todos = (equipamentos as any[]);
                         const preferidos = tiposPermitidos.length > 0
                           ? todos.filter((e: any) => tiposPermitidos.includes(e.tipo))
                           : todos;
                         // Fallback: se não houver equipamento do tipo esperado, usa todos
                          const equipamentosFiltrados = preferidos.length > 0 ? preferidos : todos;
                          const equipamentoRegistroSelecionado = getResultadoEquipamentoRegistroId(res, todos);
                          const equipamentosComSelecionado = equipamentoRegistroSelecionado
                            ? Array.from(new Map(
                                [...equipamentosFiltrados, ...todos.filter((e: any) =>
                                  (e.equipamentos_ho_registros || []).some((r: any) => r.id === equipamentoRegistroSelecionado),
                                )].map((e: any) => [e.id, e]),
                              ).values())
                            : equipamentosFiltrados;
                           const serieOpts = equipamentosComSelecionado.flatMap((e: any) => {
                            const eqLabel = getEquipamentoDisplayName(e);
                            return (e.equipamentos_ho_registros || [])
                              .map((r: any) => {
                                const numeroSerie = getEquipamentoNumeroSerie(r);
                                if (!numeroSerie) return null;
                                return {
                                  id: r.id,
                                  label: eqLabel ? `${numeroSerie} — ${eqLabel}` : numeroSerie,
                                  equipamento_id: e.id,
                                  equipamento_nome: eqLabel,
                                  numero_serie: numeroSerie,
                                  marca_modelo: r.marca_modelo,
                                  data_calibracao: r.data_calibracao,
                                };
                              })
                              .filter(Boolean);
                          });
                        return (
                      <div className={`grid ${showSerie ? "grid-cols-5" : "grid-cols-4"} gap-3 items-end`}>
                        <div>
                          <Label className="text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold">Data da Avaliação</Label>
                          <Input type="date" lang="pt-BR" value={normalizeDateOnly(res.data_avaliacao || "")} onChange={(e) => {
                            const updated = [...tempResultados];
                            updated[index].data_avaliacao = normalizeDateOnly(e.target.value);
                            setTempResultados(updated);
                          }} />
                        </div>
                        {showSerie && (
                          <div>
                            <Label className="text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold">
                              Nº Série Equip. <span className="text-destructive">*</span>
                            </Label>
                            <Select
                              value={
                                res.equipamento_registro_id ||
                                getResultadoEquipamentoRegistroId(res, equipamentos as any[]) ||
                                ""
                              }
                              onValueChange={v => {
                              const opt = serieOpts.find((o: any) => o.id === v);
                              const updated = [...tempResultados];
                              updated[index] = {
                                ...updated[index],
                                equipamento_registro_id: v,
                                equipamento_id: opt?.equipamento_id || "",
                                equipamento_nome: opt?.equipamento_nome || "",
                                serie_equipamento: opt?.numero_serie || "",
                                marca_modelo: opt?.marca_modelo || "",
                                data_calibracao: opt?.data_calibracao || "",
                              };
                              setTempResultados(updated);
                            }}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder={serieOpts.length === 0 ? "Sem equip. cadastrado" : "Selecione"} />
                              </SelectTrigger>
                              <SelectContent>
                                {serieOpts.map((o: any) => (
                                  <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                        <div>
                          <Label className="text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold">Colaborador</Label>
                          <Input placeholder="Nome" value={res.colaborador || ""} onChange={e => {
                            const updated = [...tempResultados];
                            updated[index].colaborador = e.target.value;
                            setTempResultados(updated);
                          }} />
                        </div>
                        <div>
                          <Label className="text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold">Função Avaliada</Label>
                          <Select value={res.funcao_id || ""} onValueChange={v => {
                            const updated = [...tempResultados];
                            updated[index].funcao_id = v;
                            const fn = funcoes.find((f: any) => f.id === v);
                            updated[index].funcao_nome = fn?.nome_funcao || "";
                            setTempResultados(updated);
                          }}>
                            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                            <SelectContent>
                              {funcoesBySetor(currentRiskSetor?.id).map((f: any) => (
                                <SelectItem key={f.id} value={f.id}>{f.nome_funcao}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label className="text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold">Dose %</Label>
                          <Input type="number" step="0.01" placeholder="Ex: 50" value={res.dose_percentual || ""} onChange={e => {
                            const updated = [...tempResultados];
                            updated[index].dose_percentual = e.target.value;
                            setTempResultados(updated);
                          }} />
                        </div>
                      </div>
                        );
                      })()}
                      {/* COMPONENTE AVALIADO — apenas para QUÍMICO */}
                      {(riskForm.tipo_agente || "").toUpperCase().includes("QUIMI") && (
                        <div className="grid grid-cols-1 gap-3 items-end">
                          <div>
                            <Label className="text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold">
                              Componente Avaliado <span className="text-accent">(Químico)</span>
                            </Label>
                            <Input
                              placeholder="Ex: Benzeno, Sílica Livre, Poeira Respirável"
                              value={res.componente_avaliado || ""}
                              onChange={e => {
                                const updated = [...tempResultados];
                                updated[index].componente_avaliado = e.target.value;
                                setTempResultados(updated);
                              }}
                            />
                          </div>
                        </div>
                      )}
                      {/* LINHA 2: Resultado, Unidade, Limite, Unidade Limite */}
                      <div className="grid grid-cols-4 gap-3 items-end">
                        <div>
                          <Label className="text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold">Resultado</Label>
                          <Input type="number" placeholder="0.00" step="0.01" value={res.resultado ?? ""} onChange={e => {
                            const updated = [...tempResultados];
                            updated[index].resultado = e.target.value;
                            setTempResultados(updated);
                          }} />
                        </div>
                        <div>
                          <Label className="text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold">Unidade</Label>
                          <Select value={res.unidade_resultado_id || ""} onValueChange={v => {
                            const updated = [...tempResultados];
                            updated[index].unidade_resultado_id = v;
                            setTempResultados(updated);
                          }}>
                            <SelectTrigger><SelectValue placeholder="Unid." /></SelectTrigger>
                            <SelectContent>
                              {unidades.map((u: any) => (
                                <SelectItem key={u.id} value={u.id}>{u.simbolo}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label className="text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold">Limite (LT)</Label>
                          <Input type="number" placeholder="0.00" step="0.01" value={res.limite_tolerancia ?? ""} onChange={e => {
                            const updated = [...tempResultados];
                            updated[index].limite_tolerancia = e.target.value;
                            setTempResultados(updated);
                          }} />
                        </div>
                        <div>
                          <Label className="text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold">Unid. Limite</Label>
                          <Select value={res.unidade_limite_id || ""} onValueChange={v => {
                            const updated = [...tempResultados];
                            updated[index].unidade_limite_id = v;
                            setTempResultados(updated);
                          }}>
                            <SelectTrigger><SelectValue placeholder="Unid." /></SelectTrigger>
                            <SelectContent>
                              {unidades.map((u: any) => (
                                <SelectItem key={u.id} value={u.id}>{u.simbolo}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      {/* LINHA 3: Situação (auto) + Cod. GFIP + Delete */}
                      <div className="grid grid-cols-4 gap-3 items-end">
                        <div>
                          <Label className="text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold">Situação</Label>
                          <div className={`h-10 flex items-center px-3 rounded-md border text-sm font-bold ${
                            situacao === "Segura" ? "bg-[#00ff5f]/10 text-[#00ff5f] border-[#00ff5f]/30" :
                            situacao === "Nocivo" ? "bg-[#ff3b1f]/10 text-[#ff3b1f] border-[#ff3b1f]/30" :
                            "bg-muted/30 text-muted-foreground border-muted-foreground/20"
                          }`}>
                            {situacao || "—"}
                          </div>
                        </div>
                        <div>
                          <Label className="text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold">Cod. GFIP</Label>
                          <Select value={res.cod_gfip || ""} onValueChange={v => {
                            const updated = [...tempResultados];
                            updated[index].cod_gfip = v;
                            setTempResultados(updated);
                          }}>
                            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="01">01</SelectItem>
                              <SelectItem value="02">02</SelectItem>
                              <SelectItem value="03">03</SelectItem>
                              <SelectItem value="04">04</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="col-span-2 flex justify-end">
                          <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10" onClick={() => {
                            setTempResultados(tempResultados.filter((_, i) => i !== index));
                          }}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                    );
                  })}
                </div>

                <Button variant="outline" size="sm" onClick={() => {
                  setTempResultados([...tempResultados, { id: crypto.randomUUID(), data_avaliacao: "", colaborador: "", funcao_id: "", funcao_nome: "", componente_avaliado: "", dose_percentual: "", resultado: "", unidade_resultado_id: "", limite_tolerancia: "", unidade_limite_id: "", cod_gfip: "", equipamento_registro_id: "" }]);
                }} className="mt-2 text-accent border-accent/20 hover:bg-accent/5">
                  <Plus className="w-4 h-4 mr-2" /> Adicionar Linha
                </Button>
              </div>

              <DialogFooter className="sticky bottom-0 bg-background pt-4 border-t mt-4">
                <Button variant="outline" onClick={() => setResultsModalOpen(false)}>Cancelar</Button>
                <Button className="bg-accent text-accent-foreground hover:bg-accent/90" onClick={() => {
                  // Persistir resultados no riskForm e voltar ao modal principal
                  setRiskForm(prev => ({ ...prev, resultados_detalhados: tempResultados }));
                  setResultsModalOpen(false);
                  toast.success(`${tempResultados.length} resultado(s) salvo(s). Preencha o Parecer Técnico (Seção 7) para finalizar.`);
                  // Scroll automático até Seção 7 com destaque
                  setTimeout(() => {
                    const el = document.getElementById("secao-7-parecer");
                    if (el) {
                      el.scrollIntoView({ behavior: "smooth", block: "center" });
                      el.classList.add("ring-4", "ring-accent/60");
                      setTimeout(() => el.classList.remove("ring-4", "ring-accent/60"), 2000);
                    }
                  }, 200);
                }}>
                  Salvar Resultados
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* ============================================================ */}
          {/* MODAL NÍVEL 1: RESULTADO DE VIBRAÇÃO (VCI / VMB)             */}
          {/* ============================================================ */}
          <Dialog open={vibracaoModalOpen} onOpenChange={setVibracaoModalOpen}>
            <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-heading text-xl uppercase">Cadastro de Resultados — {isAgentVCI(riskForm.agente_nome || "") ? "Vibração de Corpo Inteiro (VCI)" : "Vibração de Mãos e Braços (VMB)"}</DialogTitle>
              </DialogHeader>

              <div className="space-y-4 py-4">
                {tempVibracaoRows.map((row, ri) => (
                  <div key={row.id} className="bg-muted/10 p-3 rounded-lg border border-border space-y-3">
                    {/* LINHA 0: Data, Tempo Coleta, Tempo Exposição (obrig.), Metodologia, Cod GFIP */}
                    <div className="grid grid-cols-5 gap-3 items-end">
                      <div>
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Data da Avaliação</Label>
                        <Input
                          type="date" lang="pt-BR" className="mt-1 h-8 text-sm"
                          value={normalizeDateOnly(row.data_avaliacao || "")}
                          onChange={(e) => {
                            const updated = [...tempVibracaoRows];
                            updated[ri].data_avaliacao = normalizeDateOnly(e.target.value);
                            setTempVibracaoRows(updated);
                          }}
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Tempo Coleta</Label>
                        <Input
                          className="mt-1 h-8 text-sm" placeholder="Ex: 480 min" value={row.tempo_coleta || ""}
                          onChange={e => {
                            const updated = [...tempVibracaoRows];
                            updated[ri].tempo_coleta = e.target.value;
                            setTempVibracaoRows(updated);
                          }}
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-destructive">
                          Tempo de Exposição *
                        </Label>
                        <Input
                          className={`mt-1 h-8 text-sm ${!row.tempo_exposicao ? "border-destructive/60" : ""}`}
                          placeholder="Ex: 6h 30min ou 6:30"
                          value={row.tempo_exposicao || ""}
                          onChange={e => {
                            const updated = [...tempVibracaoRows];
                            updated[ri].tempo_exposicao = e.target.value;
                            setTempVibracaoRows(updated);
                          }}
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Metodologia</Label>
                        <Input
                          className="mt-1 h-8 text-sm" placeholder="Ex: NHO-09 / NHO-10" value={row.metodologia_utilizada || ""}
                          onChange={e => {
                            const updated = [...tempVibracaoRows];
                            updated[ri].metodologia_utilizada = e.target.value;
                            setTempVibracaoRows(updated);
                          }}
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Cod. GFIP</Label>
                        <Select value={row.cod_gfip || ""} onValueChange={v => {
                          const updated = [...tempVibracaoRows];
                          updated[ri].cod_gfip = v;
                          setTempVibracaoRows(updated);
                        }}>
                          <SelectTrigger className="mt-1 h-8 text-sm"><SelectValue placeholder="Sel." /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="01">01</SelectItem>
                            <SelectItem value="02">02</SelectItem>
                            <SelectItem value="03">03</SelectItem>
                            <SelectItem value="04">04</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="flex gap-3 items-end">
                      <div className="flex-[2]">
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Colaborador</Label>
                        <Input
                          className="mt-1 h-8 text-sm" placeholder="Nome" value={row.colaborador}
                          onChange={e => {
                            const updated = [...tempVibracaoRows];
                            updated[ri].colaborador = e.target.value;
                            setTempVibracaoRows(updated);
                          }}
                        />
                      </div>
                      <div className="flex-[2]">
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Função Avaliada</Label>
                        <Select
                          value={row.funcao_id}
                          onValueChange={v => {
                            const updated = [...tempVibracaoRows];
                            updated[ri].funcao_id = v;
                            const fn = funcoes.find((f: any) => f.id === v);
                            updated[ri].funcao_nome = fn?.nome_funcao || "";
                            setTempVibracaoRows(updated);
                          }}
                        >
                          <SelectTrigger className="mt-1 h-8 text-sm"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                          <SelectContent>
                            {funcoesBySetor(currentRiskSetor?.id).map((f: any) => (
                              <SelectItem key={f.id} value={f.id}>{f.nome_funcao}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex-[2]">
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Equipamento Avaliado</Label>
                        <Input
                          className="mt-1 h-8 text-sm" placeholder="Ex: Empilhadeira" value={row.equipamento_avaliado}
                          onChange={e => {
                            const updated = [...tempVibracaoRows];
                            updated[ri].equipamento_avaliado = e.target.value;
                            setTempVibracaoRows(updated);
                          }}
                        />
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5 text-accent border-accent/20 hover:bg-accent/5 shrink-0 h-8"
                        onClick={() => {
                          setCurrentVibracaoIndex(ri);
                          setTempVibAmostra({ ...row });
                          setVibracaoAmostraModalOpen(true);
                        }}
                      >
                        {isAgentVCI(riskForm.agente_nome || "") ? (
                          <><FileText className="w-4 h-4" /> Amostra VCI</>
                        ) : (
                          <><Settings className="w-4 h-4" /> Amostra VMB</>
                        )}
                      </Button>
                      {ri > 0 && (
                        <Button
                          variant="ghost" size="icon" className="text-destructive shrink-0 h-8 w-8"
                          onClick={() => setTempVibracaoRows(tempVibracaoRows.filter((_, i) => i !== ri))}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>

                    {/* Preview VCI / VMB */}
                    {(row.aren_resultado || row.vdvr_resultado) && (
                      <div className="pl-3 border-l-2 border-accent/30 space-y-0.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">{row.funcao_nome || "Função"}</p>
                        {row.aren_resultado && (
                          <div className="text-sm">
                            <span className="font-medium">AREN</span>:{" "}
                            <span className="font-mono">{row.aren_resultado} {unidades.find((u: any) => u.id === row.aren_unidade_id)?.simbolo}</span>
                            {row.aren_limite && (
                              <span className="text-muted-foreground text-xs ml-2">(LT: {row.aren_limite} {unidades.find((u: any) => u.id === row.aren_limite_unidade_id)?.simbolo})</span>
                            )}
                          </div>
                        )}
                        {row.vdvr_resultado && (
                          <div className="text-sm">
                            <span className="font-medium">VDVR</span>:{" "}
                            <span className="font-mono">{row.vdvr_resultado} {unidades.find((u: any) => u.id === row.vdvr_unidade_id)?.simbolo}</span>
                            {row.vdvr_limite && (
                              <span className="text-muted-foreground text-xs ml-2">(LT: {row.vdvr_limite} {unidades.find((u: any) => u.id === row.vdvr_limite_unidade_id)?.simbolo})</span>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                <Button
                  variant="outline" size="sm" className="gap-2 text-accent border-accent/20 hover:bg-accent/5"
                  onClick={() => setTempVibracaoRows([...tempVibracaoRows, { id: crypto.randomUUID(), data_avaliacao: "", colaborador: "", funcao_id: "", funcao_nome: "", equipamento_avaliado: "", tempo_coleta: "", tempo_exposicao: "", metodologia_utilizada: "", cod_gfip: "", aren_resultado: "", aren_unidade_id: "", aren_limite: "", aren_limite_unidade_id: "", vdvr_resultado: "", vdvr_unidade_id: "", vdvr_limite: "", vdvr_limite_unidade_id: "" }])}
                >
                  <Plus className="w-4 h-4" /> Adicionar Função
                </Button>
              </div>

              <DialogFooter className="sticky bottom-0 bg-background pt-4 border-t mt-4">
                <Button variant="outline" onClick={() => setVibracaoModalOpen(false)}>Cancelar</Button>
                <Button
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                  onClick={() => {
                    // Validação: Tempo de Exposição é obrigatório em todas as linhas
                    const linhaInvalida = tempVibracaoRows.findIndex(
                      (r: any) => !r.tempo_exposicao || !String(r.tempo_exposicao).trim(),
                    );
                    if (linhaInvalida >= 0) {
                      toast.error(
                        `Linha ${linhaInvalida + 1}: o campo "Tempo de Exposição" é obrigatório para o cálculo da média.`,
                      );
                      return;
                    }
                    setRiskForm(prev => ({ ...prev, resultados_vibracao: tempVibracaoRows }));
                    setVibracaoModalOpen(false);
                    toast.success(`${tempVibracaoRows.length} resultado(s) salvo(s). Preencha o Parecer Técnico (Seção 7) para finalizar.`);
                    setTimeout(() => {
                      const el = document.getElementById("secao-7-parecer");
                      if (el) {
                        el.scrollIntoView({ behavior: "smooth", block: "center" });
                        el.classList.add("ring-4", "ring-accent/60");
                        setTimeout(() => el.classList.remove("ring-4", "ring-accent/60"), 2000);
                      }
                    }, 200);
                  }}
                >
                  Salvar Resultados
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* ============================================================ */}
          {/* MODAL NÍVEL 2: DADOS DA AMOSTRA DE VIBRAÇÃO                  */}
          {/* ============================================================ */}
          <Dialog open={vibracaoAmostraModalOpen} onOpenChange={setVibracaoAmostraModalOpen}>
            <DialogContent
              className="sm:max-w-3xl max-h-[85vh] overflow-y-auto z-[80]"
              onInteractOutside={(e) => e.preventDefault()}
            >
              <DialogHeader>
                <DialogTitle className="font-heading text-lg uppercase">
                  Dados da Amostra — {isAgentVCI(riskForm.agente_nome || "") ? "VCI" : "VMB"}
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-6 py-4">
                {/* AREN */}
                <div className="space-y-3">
                  <h4 className="font-bold border-b pb-1">Medição: AREN</h4>
                  <div className="grid grid-cols-4 gap-3 items-end">
                    <div>
                      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Resultado AREN</Label>
                      <Input type="number" step="0.01" className="mt-1" value={tempVibAmostra.aren_resultado || ""} onChange={e => setTempVibAmostra({ ...tempVibAmostra, aren_resultado: e.target.value })} />
                    </div>
                    <div>
                      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Unidade</Label>
                      <Select value={tempVibAmostra.aren_unidade_id || ""} onValueChange={v => setTempVibAmostra({ ...tempVibAmostra, aren_unidade_id: v })}>
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Unid." /></SelectTrigger>
                        <SelectContent className="z-[120]">{unidades.map((u: any) => <SelectItem key={u.id} value={u.id}>{u.simbolo}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Limite (LT)</Label>
                      <Input type="number" step="0.01" className="mt-1" value={tempVibAmostra.aren_limite || ""} onChange={e => setTempVibAmostra({ ...tempVibAmostra, aren_limite: e.target.value })} />
                    </div>
                    <div>
                      <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Unid. LT</Label>
                      <Select value={tempVibAmostra.aren_limite_unidade_id || ""} onValueChange={v => setTempVibAmostra({ ...tempVibAmostra, aren_limite_unidade_id: v })}>
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Unid." /></SelectTrigger>
                        <SelectContent className="z-[120]">{unidades.map((u: any) => <SelectItem key={u.id} value={u.id}>{u.simbolo}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                {/* VDVR (Apenas VCI) */}
                {isAgentVCI(riskForm.agente_nome || "") && (
                  <div className="space-y-3">
                    <h4 className="font-bold border-b pb-1">Medição: VDVR</h4>
                    <div className="grid grid-cols-4 gap-3 items-end">
                      <div>
                        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Resultado VDVR</Label>
                        <Input type="number" step="0.01" className="mt-1" value={tempVibAmostra.vdvr_resultado || ""} onChange={e => setTempVibAmostra({ ...tempVibAmostra, vdvr_resultado: e.target.value })} />
                      </div>
                      <div>
                        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Unidade</Label>
                        <Select value={tempVibAmostra.vdvr_unidade_id || ""} onValueChange={v => setTempVibAmostra({ ...tempVibAmostra, vdvr_unidade_id: v })}>
                          <SelectTrigger className="mt-1"><SelectValue placeholder="Unid." /></SelectTrigger>
                          <SelectContent className="z-[120]">{unidades.map((u: any) => <SelectItem key={u.id} value={u.id}>{u.simbolo}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Limite (LT)</Label>
                        <Input type="number" step="0.01" className="mt-1" value={tempVibAmostra.vdvr_limite || ""} onChange={e => setTempVibAmostra({ ...tempVibAmostra, vdvr_limite: e.target.value })} />
                      </div>
                      <div>
                        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Unid. LT</Label>
                        <Select value={tempVibAmostra.vdvr_limite_unidade_id || ""} onValueChange={v => setTempVibAmostra({ ...tempVibAmostra, vdvr_limite_unidade_id: v })}>
                          <SelectTrigger className="mt-1"><SelectValue placeholder="Unid." /></SelectTrigger>
                          <SelectContent className="z-[120]">{unidades.map((u: any) => <SelectItem key={u.id} value={u.id}>{u.simbolo}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter className="sticky bottom-0 bg-background pt-4 border-t mt-4">
                <Button variant="outline" onClick={() => setVibracaoAmostraModalOpen(false)}>Cancelar</Button>
                <Button
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                  onClick={() => {
                    if (currentVibracaoIndex >= 0) {
                      const updated = [...tempVibracaoRows];
                      updated[currentVibracaoIndex] = { ...tempVibAmostra };
                      setTempVibracaoRows(updated);
                    }
                    setVibracaoAmostraModalOpen(false);
                  }}
                >
                  OK — Salvar Amostra
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* ============================================================ */}
          {/* MODAL NÍVEL 1: RESULTADO DE CALOR                            */}
          {/* ============================================================ */}
          <Dialog open={calorModalOpen} onOpenChange={setCalorModalOpen}>
            <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-heading text-xl uppercase">Cadastro de Resultados — Calor</DialogTitle>
              </DialogHeader>

              <div className="space-y-4 py-4">
                {tempCalorRows.map((row, ri) => {
                  const expoNum = parseFloat(row.exposicao);
                  const ltNum = parseFloat(row.limite_tolerancia);
                  const hasBoth = !isNaN(expoNum) && !isNaN(ltNum) && ltNum > 0;
                  const situacao = hasBoth ? (expoNum > ltNum ? "Nocivo" : "Seguro") : "";
                  const updateField = (field: string, value: any) => {
                    const updated = [...tempCalorRows];
                    updated[ri] = { ...updated[ri], [field]: value };
                    // recalcula situação automaticamente
                    const e = parseFloat(updated[ri].exposicao);
                    const l = parseFloat(updated[ri].limite_tolerancia);
                    if (!isNaN(e) && !isNaN(l) && l > 0) {
                      updated[ri].situacao = e > l ? "Nocivo" : "Seguro";
                    } else {
                      updated[ri].situacao = "";
                    }
                    setTempCalorRows(updated);
                  };
                  return (
                  <div key={row.id} className="bg-muted/10 p-3 rounded-lg border border-border space-y-3">
                    {/* Linha 1: Data + Colaborador + Função + remover */}
                    <div className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-3">
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Data Avaliação</Label>
                        <Input
                          type="date" lang="pt-BR" className="mt-1 h-8 text-sm"
                          value={normalizeDateOnly(row.data_avaliacao || "")}
                          onChange={(e) => updateField("data_avaliacao", normalizeDateOnly(e.target.value))}
                        />
                      </div>
                      <div className="col-span-4">
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Colaborador</Label>
                        <Input
                          className="mt-1 h-8 text-sm" placeholder="Nome" value={row.colaborador}
                          onChange={e => updateField("colaborador", e.target.value)}
                        />
                      </div>
                      <div className="col-span-4">
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Função Avaliada</Label>
                        <Select
                          value={row.funcao_id}
                          onValueChange={v => {
                            const fn = funcoes.find((f: any) => f.id === v);
                            const updated = [...tempCalorRows];
                            updated[ri] = { ...updated[ri], funcao_id: v, funcao_nome: fn?.nome_funcao || "" };
                            setTempCalorRows(updated);
                          }}
                        >
                          <SelectTrigger className="mt-1 h-8 text-sm"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                          <SelectContent>
                            {funcoesBySetor(currentRiskSetor?.id).map((f: any) => (
                              <SelectItem key={f.id} value={f.id}>{f.nome_funcao}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="col-span-1 flex justify-end">
                        {ri > 0 && (
                          <Button
                            variant="ghost" size="icon" className="text-destructive h-8 w-8"
                            onClick={() => setTempCalorRows(tempCalorRows.filter((_, i) => i !== ri))}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Linha 2: Local da Atividade + Equipamento Utilizado */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Local da Atividade</Label>
                        <Input
                          className="mt-1 h-8 text-sm" placeholder="Ex.: Sala de Caldeira"
                          value={row.local_atividade || ""}
                          onChange={e => updateField("local_atividade", e.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Equipamento Utilizado</Label>
                        <Select
                          value={row.equipamento_id || ""}
                          onValueChange={v => {
                            const eq = equipamentos.find((e: any) => e.id === v);
                            const updated = [...tempCalorRows];
                            updated[ri] = { ...updated[ri], equipamento_id: v, equipamento_nome: getEquipamentoDisplayName(eq) || "" };
                            setTempCalorRows(updated);
                          }}
                        >
                          <SelectTrigger className="mt-1 h-8 text-sm"><SelectValue placeholder="Selecione (cadastro)..." /></SelectTrigger>
                          <SelectContent>
                              {equipamentos.map((eq: any) => (
                                <SelectItem key={eq.id} value={eq.id}>{getEquipamentoDisplayName(eq)}</SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Linha 3: Tipo de atividade + Taxa metabólica */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Tipo de Atividade</Label>
                        <Input
                          className="mt-1 h-8 text-sm" placeholder="Ex.: Trabalho moderado em pé"
                          value={row.tipo_atividade || ""}
                          onChange={e => updateField("tipo_atividade", e.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Taxa Metabólica</Label>
                        <Input
                          className="mt-1 h-8 text-sm" placeholder="Ex.: 220 W"
                          value={row.taxa_metabolica || ""}
                          onChange={e => updateField("taxa_metabolica", e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Linha 4: Cálculo IBUTG (sub-modal) + Tempo de Exposição (obrigatório p/ média) */}
                    <div className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-5">
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Cálculo IBUTG</Label>
                        <div className="mt-1 flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 text-accent border-accent/30 hover:bg-accent/5"
                            onClick={() => {
                              setIbutgRowIndex(ri);
                              setIbutgTipo((row.ibutg_tipo as any) || "com_carga_solar");
                              setIbutgTbnInput(row.tbn_valores || "");
                              setIbutgTgInput(row.tg_valores || "");
                              setIbutgTbsInput(row.tbs_valores || "");
                              setIbutgModalOpen(true);
                            }}
                          >
                            <Calculator className="w-4 h-4" /> Cálculo IBUTG
                          </Button>
                          {row.ibutg_resultado ? (
                            <Badge variant="outline" className="font-mono text-xs px-2 py-1 border-accent/40 text-accent">
                              {row.ibutg_tipo === "sem_carga_solar" ? <CloudOff className="w-3 h-3 mr-1" /> : <Sun className="w-3 h-3 mr-1" />}
                              IBUTG = {Number(row.ibutg_resultado).toFixed(2)} °C
                              <span className="ml-1 text-[10px] opacity-70">({row.ibutg_tipo === "sem_carga_solar" ? "sem carga" : "com carga"})</span>
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground italic">Sem cálculo</span>
                          )}
                        </div>
                      </div>
                      <div className="col-span-4">
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          Tempo de Exposição <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          className={`mt-1 h-8 text-sm ${!row.tempo_exposicao ? "border-destructive/60" : ""}`}
                          placeholder='Ex.: "6h 30min" ou "6:30"'
                          value={row.tempo_exposicao || ""}
                          onChange={e => updateField("tempo_exposicao", e.target.value)}
                        />
                      </div>
                      <div className="col-span-3">
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Cód. GFIP</Label>
                        <Select
                          value={row.cod_gfip || ""}
                          onValueChange={v => updateField("cod_gfip", v)}
                        >
                          <SelectTrigger className="mt-1 h-8 text-sm"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="01">01</SelectItem>
                            <SelectItem value="02">02</SelectItem>
                            <SelectItem value="03">03</SelectItem>
                            <SelectItem value="04">04</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Linha 5: Exposição + Unidade + LT + Unidade (mantida — IBUTG calculado popula automaticamente) */}
                    <div className="grid grid-cols-12 gap-2">
                      <div className="col-span-3">
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Exposição</Label>
                        <Input
                          className="mt-1 h-8 text-sm" placeholder="Ex.: 28.5"
                          value={row.exposicao || ""}
                          onChange={e => updateField("exposicao", e.target.value)}
                        />
                      </div>
                      <div className="col-span-3">
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Un. Exposição</Label>
                        <Select
                          value={row.unidade_exposicao_id || ""}
                          onValueChange={v => updateField("unidade_exposicao_id", v)}
                        >
                          <SelectTrigger className="mt-1 h-8 text-sm"><SelectValue placeholder="Un." /></SelectTrigger>
                          <SelectContent>
                            {unidades.map((u: any) => (
                              <SelectItem key={u.id} value={u.id}>{u.simbolo}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="col-span-3">
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Limite Tolerância</Label>
                        <Input
                          className="mt-1 h-8 text-sm" placeholder="Ex.: 26.7"
                          value={row.limite_tolerancia || ""}
                          onChange={e => updateField("limite_tolerancia", e.target.value)}
                        />
                      </div>
                      <div className="col-span-3">
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Un. Limite</Label>
                        <Select
                          value={row.unidade_limite_id || ""}
                          onValueChange={v => updateField("unidade_limite_id", v)}
                        >
                          <SelectTrigger className="mt-1 h-8 text-sm"><SelectValue placeholder="Un." /></SelectTrigger>
                          <SelectContent>
                            {unidades.map((u: any) => (
                              <SelectItem key={u.id} value={u.id}>{u.simbolo}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Linha 6: Situação (auto) */}
                    <div className="grid grid-cols-2 gap-2 items-end">
                      <div>
                        <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Situação (automática)</Label>
                        <div
                          className={`mt-1 h-8 rounded-md border px-3 text-sm flex items-center font-semibold ${
                            situacao === "Nocivo"
                              ? "bg-destructive/10 border-destructive/30 text-destructive"
                              : situacao === "Seguro"
                              ? "bg-success/10 border-success/30 text-success"
                              : "bg-muted/30 border-border text-muted-foreground"
                          }`}
                        >
                          {situacao || "—"}
                        </div>
                      </div>
                    </div>

                    {/* Botão Amostra (equipamentos) */}
                    <div className="flex justify-end">
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5 text-accent border-accent/20 hover:bg-accent/5 h-8"
                        onClick={() => {
                          setCurrentCalorIndex(ri);
                          setTempCalorAmostra({ ...row });
                          setCalorAmostraModalOpen(true);
                        }}
                      >
                        <FileText className="w-4 h-4" /> Amostra / Equipamentos
                      </Button>
                    </div>
                  </div>
                  );
                })}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    variant="outline" size="sm" className="gap-2 text-accent border-accent/20 hover:bg-accent/5"
                    onClick={() => setTempCalorRows([...tempCalorRows, {
                      id: crypto.randomUUID(), colaborador: "", funcao_id: "", funcao_nome: "",
                      data_avaliacao: "", local_atividade: "", equipamento_id: "", equipamento_nome: "",
                      tipo_atividade: "", taxa_metabolica: "",
                      tempo_exposicao: "",
                      ibutg_resultado: "", ibutg_tipo: "", tbn_valores: "", tg_valores: "", tbs_valores: "",
                      exposicao: "", unidade_exposicao_id: "",
                      limite_tolerancia: "", unidade_limite_id: "",
                      situacao: "", cod_gfip: "",
                    }])}
                  >
                    <Plus className="w-4 h-4" /> Adicionar Avaliação
                  </Button>
                  {tempCalorRows.length > 1 && (
                    <Button
                      variant="outline" size="sm" className="gap-2 text-accent border-accent/30 hover:bg-accent/5"
                      onClick={() => setMediaIbutgModalOpen(true)}
                    >
                      <Thermometer className="w-4 h-4" /> Média IBUTG
                    </Button>
                  )}
                </div>
              </div>

              <DialogFooter className="sticky bottom-0 bg-background pt-4 border-t mt-4">
                <Button variant="outline" onClick={() => setCalorModalOpen(false)}>Cancelar</Button>
                <Button
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                  onClick={() => {
                    // Validação obrigatória: tempo de exposição quando há mais de 1 avaliação
                    if (tempCalorRows.length > 1) {
                      const semTempo = tempCalorRows.some(r => !r.tempo_exposicao || !String(r.tempo_exposicao).trim());
                      if (semTempo) {
                        toast.error("Tempo de Exposição é obrigatório em todas as avaliações para cálculo da média IBUTG.");
                        return;
                      }
                    }
                    setRiskForm(prev => ({ ...prev, resultados_calor: tempCalorRows }));
                    setCalorModalOpen(false);
                    toast.success(`${tempCalorRows.length} resultado(s) salvo(s). Preencha o Parecer Técnico (Seção 7) para finalizar.`);
                    setTimeout(() => {
                      const el = document.getElementById("secao-7-parecer");
                      if (el) {
                        el.scrollIntoView({ behavior: "smooth", block: "center" });
                        el.classList.add("ring-4", "ring-accent/60");
                        setTimeout(() => el.classList.remove("ring-4", "ring-accent/60"), 2000);
                      }
                    }, 200);
                  }}
                >
                  Salvar Resultados
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* ============================================================ */}
          {/* SUB-MODAL: CÁLCULO IBUTG (com/sem carga solar)               */}
          {/* ============================================================ */}
          <Dialog open={ibutgModalOpen} onOpenChange={setIbutgModalOpen}>
            <DialogContent
              className="sm:max-w-2xl max-h-[90vh] overflow-y-auto z-[80]"
              onInteractOutside={(e) => e.preventDefault()}
            >
              <DialogHeader>
                <DialogTitle className="font-heading text-xl uppercase flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-accent" /> Cálculo IBUTG
                </DialogTitle>
              </DialogHeader>

              {(() => {
                const tbnArr = parseMultiNumeros(ibutgTbnInput);
                const tgArr = parseMultiNumeros(ibutgTgInput);
                const tbsArr = parseMultiNumeros(ibutgTbsInput);
                const result = ibutgTipo === "com_carga_solar"
                  ? calcIbutgComCargaSolar(tbnArr, tgArr, tbsArr)
                  : calcIbutgSemCargaSolar(tbnArr, tgArr);
                return (
                  <div className="space-y-4 py-2">
                    {/* Tipo */}
                    <div>
                      <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2 block">
                        Tipo de medição
                      </Label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setIbutgTipo("com_carga_solar")}
                          className={`flex items-center gap-2 p-3 rounded-lg border-2 transition-all text-left ${
                            ibutgTipo === "com_carga_solar"
                              ? "border-accent bg-accent/5 text-accent"
                              : "border-border hover:border-accent/40"
                          }`}
                        >
                          <Sun className="w-5 h-5" />
                          <div>
                            <div className="font-bold text-sm uppercase">Com carga solar</div>
                            <div className="text-[10px] opacity-70 font-mono">0.7·Tbn + 0.2·Tg + 0.1·Tbs</div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIbutgTipo("sem_carga_solar")}
                          className={`flex items-center gap-2 p-3 rounded-lg border-2 transition-all text-left ${
                            ibutgTipo === "sem_carga_solar"
                              ? "border-accent bg-accent/5 text-accent"
                              : "border-border hover:border-accent/40"
                          }`}
                        >
                          <CloudOff className="w-5 h-5" />
                          <div>
                            <div className="font-bold text-sm uppercase">Sem carga solar</div>
                            <div className="text-[10px] opacity-70 font-mono">0.7·Tbn + 0.3·Tg</div>
                          </div>
                        </button>
                      </div>
                    </div>

                    <p className="text-[11px] text-muted-foreground italic">
                      Aceita até 60 valores separados por vírgula, ponto-e-vírgula ou quebra de linha.
                      Use ponto ou vírgula como separador decimal. Ex.: <code className="bg-muted px-1 rounded">28.1; 29,2; 30.0</code>
                    </p>

                    <div>
                      <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Tbn — Bulbo Úmido (°C) <span className="text-muted-foreground/60 font-normal normal-case">— {tbnArr.length} valor(es)</span>
                      </Label>
                      <Textarea
                        className="mt-1 font-mono text-sm"
                        rows={2}
                        placeholder="28.1; 29.2; 30.0"
                        value={ibutgTbnInput}
                        onChange={e => setIbutgTbnInput(e.target.value)}
                      />
                      {tbnArr.length > 0 && (
                        <div className="text-[11px] text-muted-foreground mt-1">
                          Média Tbn = <strong className="text-foreground">{(tbnArr.reduce((a, b) => a + b, 0) / tbnArr.length).toFixed(2)} °C</strong>
                        </div>
                      )}
                    </div>

                    <div>
                      <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Tg — Globo (°C) <span className="text-muted-foreground/60 font-normal normal-case">— {tgArr.length} valor(es)</span>
                      </Label>
                      <Textarea
                        className="mt-1 font-mono text-sm"
                        rows={2}
                        placeholder="32.5; 33.1"
                        value={ibutgTgInput}
                        onChange={e => setIbutgTgInput(e.target.value)}
                      />
                      {tgArr.length > 0 && (
                        <div className="text-[11px] text-muted-foreground mt-1">
                          Média Tg = <strong className="text-foreground">{(tgArr.reduce((a, b) => a + b, 0) / tgArr.length).toFixed(2)} °C</strong>
                        </div>
                      )}
                    </div>

                    {ibutgTipo === "com_carga_solar" && (
                      <div>
                        <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          Tbs — Bulbo Seco (°C) <span className="text-muted-foreground/60 font-normal normal-case">— {tbsArr.length} valor(es)</span>
                        </Label>
                        <Textarea
                          className="mt-1 font-mono text-sm"
                          rows={2}
                          placeholder="35.0; 35.5"
                          value={ibutgTbsInput}
                          onChange={e => setIbutgTbsInput(e.target.value)}
                        />
                        {tbsArr.length > 0 && (
                          <div className="text-[11px] text-muted-foreground mt-1">
                            Média Tbs = <strong className="text-foreground">{(tbsArr.reduce((a, b) => a + b, 0) / tbsArr.length).toFixed(2)} °C</strong>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Resultado */}
                    <div className={`rounded-xl border-2 p-4 ${result ? "border-accent/40 bg-accent/5" : "border-dashed border-muted bg-muted/10"}`}>
                      {result ? (
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">IBUTG calculado</div>
                            <div className="text-2xl font-heading font-black text-accent mt-1">
                              {result.ibutg.toFixed(2)} °C
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              {ibutgTipo === "com_carga_solar" ? "Com carga solar" : "Sem carga solar"}
                            </div>
                          </div>
                          {ibutgTipo === "com_carga_solar" ? <Sun className="w-10 h-10 text-accent/40" /> : <CloudOff className="w-10 h-10 text-accent/40" />}
                        </div>
                      ) : (
                        <div className="text-sm text-muted-foreground italic text-center">
                          Preencha os campos acima para visualizar o IBUTG calculado.
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              <DialogFooter className="sticky bottom-0 bg-background pt-4 border-t mt-4">
                <Button variant="outline" onClick={() => setIbutgModalOpen(false)}>Cancelar</Button>
                <Button
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                  onClick={() => {
                    const tbnArr = parseMultiNumeros(ibutgTbnInput);
                    const tgArr = parseMultiNumeros(ibutgTgInput);
                    const tbsArr = parseMultiNumeros(ibutgTbsInput);
                    const result = ibutgTipo === "com_carga_solar"
                      ? calcIbutgComCargaSolar(tbnArr, tgArr, tbsArr)
                      : calcIbutgSemCargaSolar(tbnArr, tgArr);
                    if (!result) {
                      toast.error("Preencha pelo menos um valor para cada campo obrigatório.");
                      return;
                    }
                    if (ibutgRowIndex < 0 || ibutgRowIndex >= tempCalorRows.length) {
                      toast.error("Linha de avaliação não encontrada.");
                      return;
                    }
                    const ibutgValue = result.ibutg.toFixed(2);
                    const updated = [...tempCalorRows];
                    const ltNum = parseFloat(updated[ibutgRowIndex].limite_tolerancia);
                    const ibNum = parseFloat(ibutgValue);
                    let situacao = updated[ibutgRowIndex].situacao || "";
                    if (!isNaN(ibNum) && !isNaN(ltNum) && ltNum > 0) {
                      situacao = ibNum > ltNum ? "Nocivo" : "Seguro";
                    }
                    updated[ibutgRowIndex] = {
                      ...updated[ibutgRowIndex],
                      ibutg_resultado: ibutgValue,
                      ibutg_tipo: ibutgTipo,
                      tbn_valores: ibutgTbnInput,
                      tg_valores: ibutgTgInput,
                      tbs_valores: ibutgTipo === "com_carga_solar" ? ibutgTbsInput : "",
                      // Espelha em "exposicao" para manter compat com Situação automática e tabelas existentes
                      exposicao: ibutgValue,
                      situacao,
                    };
                    setTempCalorRows(updated);
                    setIbutgModalOpen(false);
                    toast.success(`IBUTG ${ibutgTipo === "com_carga_solar" ? "(com carga)" : "(sem carga)"} = ${ibutgValue} °C aplicado à avaliação.`);
                  }}
                >
                  Aplicar IBUTG
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* ============================================================ */}
          {/* SUB-MODAL: MÉDIA IBUTG (ponderada por tempo de exposição)    */}
          {/* ============================================================ */}
          <Dialog open={mediaIbutgModalOpen} onOpenChange={setMediaIbutgModalOpen}>
            <DialogContent
              className="sm:max-w-2xl max-h-[90vh] overflow-y-auto z-[80]"
              onInteractOutside={(e) => e.preventDefault()}
            >
              <DialogHeader>
                <DialogTitle className="font-heading text-xl uppercase flex items-center gap-2">
                  <Thermometer className="w-5 h-5 text-accent" /> Média IBUTG (ponderada)
                </DialogTitle>
              </DialogHeader>

              {(() => {
                const validas = tempCalorRows.filter(r => {
                  const ib = parseFloat(String(r?.ibutg_resultado ?? "").replace(",", "."));
                  const T = parseTempoExposicaoHoras(r?.tempo_exposicao);
                  return isFinite(ib) && ib > 0 && T > 0;
                });
                const semIbutg = tempCalorRows.filter(r => !r?.ibutg_resultado);
                const semTempo = tempCalorRows.filter(r => !r?.tempo_exposicao);
                const media = calcIbutgMedio(validas);
                return (
                  <div className="space-y-4 py-2">
                    <p className="text-xs text-muted-foreground italic">
                      Fórmula: <code className="bg-muted px-1 rounded">IBUTG_médio = Σ(IBUTGᵢ × Tᵢ) / ΣTᵢ</code>
                    </p>

                    {(semIbutg.length > 0 || semTempo.length > 0) && (
                      <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs space-y-1">
                        {semIbutg.length > 0 && (
                          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            {semIbutg.length} avaliação(ões) sem IBUTG calculado serão ignoradas.
                          </div>
                        )}
                        {semTempo.length > 0 && (
                          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            {semTempo.length} avaliação(ões) sem Tempo de Exposição serão ignoradas.
                          </div>
                        )}
                      </div>
                    )}

                    <div className="border rounded-lg overflow-hidden">
                      <table className="w-full text-sm">
                        <thead className="bg-muted/50">
                          <tr className="text-[10px] uppercase tracking-wider text-muted-foreground">
                            <th className="text-left p-2">Colaborador</th>
                            <th className="text-left p-2">Tipo</th>
                            <th className="text-right p-2">IBUTG (°C)</th>
                            <th className="text-right p-2">Tᵢ (h)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {validas.map((r, i) => (
                            <tr key={r.id || i} className="border-t">
                              <td className="p-2">{r.colaborador || "—"}</td>
                              <td className="p-2 text-xs">{r.ibutg_tipo === "sem_carga_solar" ? "Sem carga" : "Com carga"}</td>
                              <td className="p-2 text-right font-mono">{Number(r.ibutg_resultado).toFixed(2)}</td>
                              <td className="p-2 text-right font-mono">{parseTempoExposicaoHoras(r.tempo_exposicao).toFixed(2)}</td>
                            </tr>
                          ))}
                          {!validas.length && (
                            <tr><td colSpan={4} className="p-4 text-center text-muted-foreground italic">Nenhuma avaliação válida (precisa ter IBUTG e Tempo de Exposição).</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className={`rounded-xl border-2 p-4 ${media != null ? "border-accent/40 bg-accent/5" : "border-dashed border-muted bg-muted/10"}`}>
                      {media != null ? (
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">IBUTG médio (ponderado)</div>
                            <div className="text-2xl font-heading font-black text-accent mt-1">{media.toFixed(2)} °C</div>
                          </div>
                          <Thermometer className="w-10 h-10 text-accent/40" />
                        </div>
                      ) : (
                        <div className="text-sm text-muted-foreground italic text-center">
                          Sem dados suficientes para calcular a média ponderada.
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              <DialogFooter className="sticky bottom-0 bg-background pt-4 border-t mt-4">
                <Button variant="outline" onClick={() => setMediaIbutgModalOpen(false)}>Fechar</Button>
                <Button
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                  onClick={() => {
                    const validas = tempCalorRows.filter(r => {
                      const ib = parseFloat(String(r?.ibutg_resultado ?? "").replace(",", "."));
                      const T = parseTempoExposicaoHoras(r?.tempo_exposicao);
                      return isFinite(ib) && ib > 0 && T > 0;
                    });
                    const media = calcIbutgMedio(validas);
                    if (media == null) {
                      toast.error("Sem dados suficientes (IBUTG + Tempo de Exposição) para calcular a média.");
                      return;
                    }
                    const valor = media.toFixed(2);
                    // Persiste o ibutg_medio em todas as linhas para compor a variável do template
                    const updated = tempCalorRows.map(r => ({ ...r, ibutg_medio: valor }));
                    setTempCalorRows(updated);
                    setMediaIbutgModalOpen(false);
                    toast.success(`Média IBUTG = ${valor} °C aplicada às avaliações.`);
                  }}
                >
                  Aplicar Média
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* ============================================================ */}
          {/* MODAL: EXCLUSÃO SELETIVA DE ITENS (FUNÇÃO/COLAB)             */}
          {/* ============================================================ */}
          <Dialog open={deleteItemsModalOpen} onOpenChange={setDeleteItemsModalOpen}>
            <DialogContent className="sm:max-w-md rounded-2xl p-0 overflow-hidden border-none shadow-2xl">
              <div className="bg-background flex flex-col">
                <div className="p-6 border-b bg-destructive/5">
                  <DialogTitle className="text-xl font-heading font-black uppercase text-destructive tracking-tight">Exclusão Seletiva</DialogTitle>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-widest mt-1">Selecione quais funções/colaboradores remover do risco {riskToDeleteItems?.agente_nome}</p>
                </div>

                <div className="p-6 space-y-3 max-h-[400px] overflow-y-auto">
                  {riskToDeleteItems?.items.map(item => (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between p-4 rounded-xl border transition-all cursor-pointer ${selectedItemsToDelete.includes(item.id) ? "border-destructive bg-destructive/5 shadow-inner" : "border-border hover:border-accent/40"}`}
                      onClick={() => {
                        setSelectedItemsToDelete(prev =>
                          prev.includes(item.id) ? prev.filter(id => id !== item.id) : [...prev, item.id]
                        )
                      }}
                    >
                      <div>
                        <p className="font-bold uppercase text-foreground text-sm">{item.funcao_nome}</p>
                        <p className="text-xs text-muted-foreground">{item.colaborador}</p>
                      </div>
                      <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${selectedItemsToDelete.includes(item.id) ? "border-destructive bg-destructive text-white" : "border-muted"}`}>
                        {selectedItemsToDelete.includes(item.id) && <Check className="w-3 h-3" />}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-6 bg-muted/20 border-t flex gap-3">
                  <Button variant="ghost" onClick={() => setDeleteItemsModalOpen(false)} className="flex-1 font-bold uppercase tracking-widest text-[10px]">Cancelar</Button>
                  <Button
                    onClick={handleConfirmSelectiveDelete}
                    disabled={selectedItemsToDelete.length === 0}
                    className="flex-2 bg-destructive text-destructive-foreground hover:bg-black font-black uppercase tracking-widest text-[10px] px-8"
                  >
                    Confirmar Exclusão ({selectedItemsToDelete.length})
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          {/* ============================================================ */}
          {/* MODAL: ERRO INTELIGENTE DE DOCUMENTO                         */}
          {/* ============================================================ */}
          <Dialog open={smartErrorModalOpen} onOpenChange={setSmartErrorModalOpen}>
            <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-heading text-xl font-bold text-destructive flex items-center gap-2">
                  <AlertCircle className="w-6 h-6" />
                  Erro ao preparar documento
                </DialogTitle>
              </DialogHeader>
              <p className="text-sm text-muted-foreground">
                Foram encontrados problemas que precisam ser corrigidos antes de gerar o documento.
              </p>
              <div className="space-y-3 max-h-[400px] overflow-y-auto py-2">
                {smartErrors.map((err, i) => (
                  <div key={i} className={`rounded-lg p-4 border text-left ${err.severidade === "erro" ? "bg-destructive/5 border-destructive/30" : "bg-amber-50 border-amber-300 dark:bg-amber-950/20 dark:border-amber-700"}`}>
                    <div className="flex items-start gap-2">
                      <span className={`text-xs font-bold rounded px-2 py-0.5 shrink-0 ${err.severidade === "erro" ? "bg-destructive text-destructive-foreground" : "bg-amber-500 text-white"}`}>
                        {err.severidade === "erro" ? "❌ ERRO" : "⚠️ AVISO"}
                      </span>
                      <div className="space-y-1.5 text-sm min-w-0">
                        <p className="font-semibold text-foreground">{err.mensagem}</p>
                        <p className="text-muted-foreground">{err.explicacao}</p>
                        <p className="text-accent font-medium">✏️ <span className="font-semibold">Solução:</span> {err.correcao}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setSmartErrorModalOpen(false)}
                  className="gap-2"
                >
                  Entendi, corrigir template
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* ============================================================ */}
          {/* MODAL: CÁLCULO DA MÉDIA DE VIBRAÇÃO (VCI / VMB)              */}
          {/* ============================================================ */}
          <Dialog open={mediaVibracaoOpen} onOpenChange={setMediaVibracaoOpen}>
            <DialogContent
              className="sm:max-w-3xl max-h-[90vh] overflow-y-auto z-[80]"
              onInteractOutside={(e) => e.preventDefault()}
            >
              <DialogHeader>
                <DialogTitle className="font-heading text-xl uppercase">
                  Cálculo da Média — {mediaVibracaoTipo === "vci" ? "Vibração de Corpo Inteiro (VCI)" : "Vibração de Mãos e Braços (VMB)"}
                </DialogTitle>
              </DialogHeader>

              {(() => {
                const rows = (riskForm.resultados_vibracao || []).filter(
                  (r: any) => parseTempoExposicaoHoras(r?.tempo_exposicao) > 0,
                );
                const ignoradas = (riskForm.resultados_vibracao || []).length - rows.length;
                const mediaAren = computeMediaVibracaoA8(rows, "aren_resultado", mediaVibracaoTipo);
                const mediaVdvr =
                  mediaVibracaoTipo === "vci"
                    ? computeMediaVibracaoA8(rows, "vdvr_resultado", "vci")
                    : null;
                const fmt = (n: number | null) => (n == null ? "—" : n.toFixed(4));
                const formula =
                  mediaVibracaoTipo === "vci"
                    ? "A(8) = √( Σ(aᵢ² · Tᵢ) / 8 )"
                    : "A(8) = √( Σ(aᵢ² · 8/Tᵢ) )";

                const handlePDF = async () => {
                  try {
                    const { default: jsPDF } = await import("jspdf");
                    const doc = new jsPDF({ unit: "mm", format: "a4" });
                    const margin = 15;
                    let y = margin;
                    doc.setFont("helvetica", "bold");
                    doc.setFontSize(14);
                    doc.text(
                      `Cálculo da Média — ${mediaVibracaoTipo === "vci" ? "VCI" : "VMB"}`,
                      margin,
                      y,
                    );
                    y += 8;
                    doc.setFont("helvetica", "normal");
                    doc.setFontSize(10);
                    const empresaSel: any = empresas.find((e: any) => e.id === empresaId);
                    doc.text(`Empresa: ${empresaSel?.razao_social || empresaSel?.nome_fantasia || ""}`, margin, y); y += 5;
                    doc.text(`Agente: ${riskForm.agente_nome || ""}`, margin, y); y += 5;
                    doc.text(`Setor: ${currentRiskSetor?.nome_setor || ""}`, margin, y); y += 5;
                    doc.text(`Fórmula: ${formula}`, margin, y); y += 8;

                    doc.setFont("helvetica", "bold");
                    doc.text("Medições:", margin, y); y += 6;
                    doc.setFont("helvetica", "normal");
                    doc.setFontSize(9);
                    rows.forEach((r: any, i: number) => {
                      const T = parseTempoExposicaoHoras(r.tempo_exposicao);
                      const linha = `${i + 1}. ${r.funcao_nome || ""} — ${r.colaborador || ""} | AREN: ${r.aren_resultado || "—"}${
                        mediaVibracaoTipo === "vci" ? ` | VDVR: ${r.vdvr_resultado || "—"}` : ""
                      } | T: ${r.tempo_exposicao} (${T.toFixed(2)}h)`;
                      doc.text(linha, margin, y, { maxWidth: 180 });
                      y += 5;
                      if (y > 270) { doc.addPage(); y = margin; }
                    });
                    y += 4;
                    doc.setFont("helvetica", "bold");
                    doc.setFontSize(11);
                    doc.text("Resultado Final:", margin, y); y += 6;
                    doc.setFont("helvetica", "normal");
                    doc.setFontSize(10);
                    doc.text(`Média A(8) — AREN: ${fmt(mediaAren)} m/s²`, margin, y); y += 5;
                    if (mediaVibracaoTipo === "vci") {
                      doc.text(`Média A(8) — VDVR: ${fmt(mediaVdvr)} m/s¹·⁷⁵`, margin, y); y += 5;
                    }
                    const fname = `Media_${mediaVibracaoTipo.toUpperCase()}_${(empresaSel?.razao_social || "empresa").replace(/[^a-z0-9]/gi, "_")}.pdf`;
                    doc.save(fname);
                    toast.success("PDF gerado com sucesso!");
                  } catch (e: any) {
                    toast.error("Erro ao gerar PDF: " + (e?.message || String(e)));
                  }
                };

                return (
                  <>
                    <div className="space-y-4 py-4">
                      <div className="bg-muted/30 border border-border rounded-lg p-4">
                        <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Fórmula aplicada</div>
                        <div className="font-mono text-base mt-1">{formula}</div>
                        <p className="text-xs text-muted-foreground mt-2">
                          Onde <code>aᵢ</code> = aceleração medida (AREN ou VDVR) e <code>Tᵢ</code> = tempo de exposição (horas).
                        </p>
                      </div>

                      {ignoradas > 0 && (
                        <div className="bg-warning/10 border border-warning/30 rounded-lg p-3 text-sm text-warning-foreground">
                          ⚠️ {ignoradas} registro(s) ignorado(s) por falta de "Tempo de Exposição".
                        </div>
                      )}

                      <div className="border rounded-lg overflow-hidden">
                        <table className="w-full text-sm">
                          <thead className="bg-muted/50">
                            <tr>
                              <th className="text-left p-2">Função / Colaborador</th>
                              <th className="text-right p-2">AREN</th>
                              {mediaVibracaoTipo === "vci" && <th className="text-right p-2">VDVR</th>}
                              <th className="text-right p-2">Tempo Exp.</th>
                              <th className="text-right p-2">T (h)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((r: any, i: number) => (
                              <tr key={i} className="border-t">
                                <td className="p-2">{r.funcao_nome || ""} — {r.colaborador || ""}</td>
                                <td className="p-2 text-right font-mono">{r.aren_resultado || "—"}</td>
                                {mediaVibracaoTipo === "vci" && (
                                  <td className="p-2 text-right font-mono">{r.vdvr_resultado || "—"}</td>
                                )}
                                <td className="p-2 text-right">{r.tempo_exposicao}</td>
                                <td className="p-2 text-right font-mono">{parseTempoExposicaoHoras(r.tempo_exposicao).toFixed(2)}</td>
                              </tr>
                            ))}
                            {!rows.length && (
                              <tr><td colSpan={5} className="p-4 text-center text-muted-foreground">Nenhum registro com tempo de exposição válido.</td></tr>
                            )}
                          </tbody>
                        </table>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="bg-primary/5 border-2 border-primary/30 rounded-lg p-4">
                          <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Média A(8) — AREN</div>
                          <div className="text-2xl font-bold font-mono mt-1 text-primary">{fmt(mediaAren)} <span className="text-sm font-normal">m/s²</span></div>
                        </div>
                        {mediaVibracaoTipo === "vci" && (
                          <div className="bg-primary/5 border-2 border-primary/30 rounded-lg p-4">
                            <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Média A(8) — VDVR</div>
                            <div className="text-2xl font-bold font-mono mt-1 text-primary">{fmt(mediaVdvr)} <span className="text-sm font-normal">m/s¹·⁷⁵</span></div>
                          </div>
                        )}
                      </div>
                    </div>

                    <DialogFooter className="sticky bottom-0 bg-background pt-4 border-t mt-4">
                      <Button variant="outline" onClick={() => setMediaVibracaoOpen(false)}>Fechar</Button>
                      <Button
                        className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2"
                        onClick={handlePDF}
                        disabled={!rows.length}
                      >
                        <FileDown className="w-4 h-4" /> Baixar PDF
                      </Button>
                    </DialogFooter>
                  </>
                );
              })()}
          </DialogContent>
        </Dialog>

        {/* Modal: Copiar riscos de outro setor para o setor atual */}
        <Dialog open={!!copyRiscosTarget} onOpenChange={(o) => { if (!o) setCopyRiscosTarget(null); }}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                Copiar riscos para: {copyRiscosTarget?.nome_setor}
              </DialogTitle>
            </DialogHeader>
            <div className="py-2 space-y-3">
              <p className="text-sm text-muted-foreground">
                Selecione os setores de origem. Todos os riscos, agentes, avaliações,
                equipamentos, EPI/EPC, medições e pareceres serão copiados como
                registros novos e independentes.
              </p>
              {(() => {
                const setoresComRiscos = (setores as any[]).filter((s) =>
                  s.id !== copyRiscosTarget?.id &&
                  riscos.some((r) => r.setor_id === s.id)
                );
                if (setoresComRiscos.length === 0) {
                  return (
                    <div className="text-sm text-muted-foreground italic p-4 border border-dashed rounded-lg text-center">
                      Nenhum outro setor com riscos cadastrados.
                    </div>
                  );
                }
                return (
                  <div className="max-h-80 overflow-auto border rounded-lg divide-y">
                    {setoresComRiscos.map((s) => {
                      const checked = copyRiscosSources.includes(s.id);
                      const qtd = riscos.filter((r) => r.setor_id === s.id).length;
                      return (
                        <label
                          key={s.id}
                          className="flex items-center gap-3 p-3 cursor-pointer hover:bg-muted/40"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setCopyRiscosSources((prev) =>
                                e.target.checked
                                  ? [...prev, s.id]
                                  : prev.filter((x) => x !== s.id)
                              );
                            }}
                            className="h-4 w-4 accent-primary"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            {s.ghe_ges ? (
                              <>
                                <div className="text-sm font-semibold tracking-tight text-foreground">
                                  <span className="mr-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-foreground/55">
                                    GHE/GES
                                  </span>
                                  {s.ghe_ges}
                                </div>
                                <p className="text-xs font-semibold text-foreground/80">{s.nome_setor}</p>
                              </>
                            ) : (
                              <div className="text-sm font-semibold tracking-tight text-foreground">
                                {s.nome_setor}
                              </div>
                            )}
                          </div>
                          <Badge variant="outline" className="text-[10px]">{qtd} risco(s)</Badge>
                        </label>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCopyRiscosTarget(null)}>
                Cancelar
              </Button>
              <Button
                disabled={copyRiscosSources.length === 0 || !copyRiscosTarget}
                onClick={() => {
                  const target = copyRiscosTarget;
                  if (!target) return;
                  const source = riscos.filter((r) => copyRiscosSources.includes(r.setor_id));
                  if (source.length === 0) {
                    toast.info("Nenhum risco encontrado nos setores selecionados");
                    return;
                  }
                  const clones: RiscoEntry[] = source.map((r) => {
                    // Deep clone independente + novos IDs em toda subestrutura.
                    // Obrigatório: não reutilizar epi_epc_id / ids filhos do setor origem
                    // (evita PK conflict em ltcat_av_epi_epc ao salvar).
                    const cloned = JSON.parse(JSON.stringify(r)) as RiscoEntry;
                    cloned.setor_id = target.id;
                    cloned.setor_nome = target.nome_setor;
                    const reidDeep = (value: any): any => {
                      if (Array.isArray(value)) return value.map(reidDeep);
                      if (!value || typeof value !== "object") return value;
                      const next: Record<string, any> = { ...value };
                      if (typeof next.id === "string" && next.id) {
                        next.id = crypto.randomUUID();
                      }
                      for (const key of Object.keys(next)) {
                        if (key === "id") continue;
                        if (Array.isArray(next[key]) || (next[key] && typeof next[key] === "object")) {
                          next[key] = reidDeep(next[key]);
                        }
                      }
                      return next;
                    };
                    cloned.items = (cloned.items || []).map((itemRow) => reidDeep(itemRow));
                    // Invariante de hidratação: risk.id === items[0].id === ltcat_avaliacoes.id
                    cloned.id = cloned.items[0]?.id || crypto.randomUUID();
                    if (!cloned.items.length) {
                      cloned.items = [{ id: cloned.id } as any];
                    }
                    cloned.resultados_detalhados = reidDeep(cloned.resultados_detalhados || []);
                    cloned.resultados_componentes = reidDeep(cloned.resultados_componentes || []);
                    cloned.resultados_vibracao = reidDeep(cloned.resultados_vibracao || []);
                    cloned.resultados_calor = reidDeep(cloned.resultados_calor || []);
                    cloned.equipamentos_avaliacao = reidDeep(cloned.equipamentos_avaliacao || []);
                    // Novo vínculo EPI/EPC — deixa o RPC gerar o UUID
                    cloned.epi_epc_id = "";
                    return cloned;
                  });
                  setRiscos((prev) => [...prev, ...clones]);
                  toast.success(
                    `${clones.length} risco(s) copiado(s) para ${target.nome_setor}. Salve para persistir.`
                  );
                  setCopyRiscosTarget(null);
                  setCopyRiscosSources([]);
                }}
              >
                Copiar {copyRiscosSources.length > 0 ? `(${copyRiscosSources.length})` : ""}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

