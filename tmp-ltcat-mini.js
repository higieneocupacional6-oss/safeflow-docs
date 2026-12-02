import { Fragment as Ut, jsx as e, jsxs as o } from "react/jsx-runtime";
import { formatDateOnly as Qe, normalizeDateOnly as ro } from "@/lib/dateOnly";
import { descricaoTecnicaGravada as fi, ltcatEvaluationFields as Mt, ltcatRiskFields as vi } from "@/lib/ltcatRiskFields";
import { useEffect as Oa, useMemo as xn, useRef as ke, useState as Q } from "react";
import { useNavigate as Vs, useParams as $s } from "react-router-dom";
import { ArrowLeft as yn, ArrowRight as bi, Check as lo, Plus as ba, Trash2 as Za, FileDown as Nn, Loader2 as mo, FileText as qo, Settings as Sn, Copy as Ps, AlertTriangle as Cn, Search as Us, X as js, Save as hi, ShieldCheck as Gs, AlertCircle as Qs, Calculator as xi, Sun as qn, CloudOff as Ot, Thermometer as In, Pencil as Ks } from "lucide-react";
import { DateOnlyInput as uo } from "@/components/DateOnlyInput";
import { Button as E } from "@/components/ui/button";
import { Input as z } from "@/components/ui/input";
import { Label as x } from "@/components/ui/label";
import { Textarea as zo } from "@/components/ui/textarea";
import { Select as K, SelectContent as H, SelectItem as T, SelectTrigger as W, SelectValue as J } from "@/components/ui/select";
import { Badge as Bo } from "@/components/ui/badge";
import { Dialog as Ze, DialogContent as Xe, DialogHeader as ca, DialogTitle as Ye, DialogFooter as ra } from "@/components/ui/dialog";
import { toast as I } from "sonner";
import { supabase as X } from "@/integrations/supabase/client";
import { useQuery as ea } from "@tanstack/react-query";
import { useRealtimeSync as Hs } from "@/hooks/useRealtimeSync";
import { useSetoresFuncoesSync as Ws } from "@/hooks/useSetoresFuncoesSync";
import { useAuth as Js } from "@/hooks/useAuth";
import Zs from "docxtemplater";
import Xs from "pizzip";
import { saveAs as Ys } from "file-saver";
import { renderHtmlTemplateToDocx as yi } from "@/lib/htmlTemplate";
import { computePresentBlocks as ec, stripConditionalBlocksDocx as ac } from "@/lib/conditionalBlocks";
import { avaliacaoValida as oc, riscoExiste as tc, sanitizeRisco as Ni, sanitizeSetores as nc } from "@/lib/riscoContext";
import { buildCalorFlags as ic, buildMediaIbutg as Si } from "@/lib/calorContext";
import { buildAgentFlags as Ci, buildMetalQuantitativeFlags as qi, aggregateAgentFlags as Ii, isAgenteRuido as Ai } from "@/lib/agentFlags";
import { createAgentScopedParser as sc } from "@/lib/setorLoopScope";
import { LtcatListagemSetores as cc } from "@/components/ltcat/LtcatListagemSetores";
import { NenCalculator as rc } from "@/components/NenCalculator";
import { QuimicoCalculator as dc } from "@/components/QuimicoCalculator";
import { sortByGes as Ei, gesOrder as wi } from "@/lib/sortGes";
import {
  CONTRATO_INDEPENDENTE_SLUG as ha,
  empresaSemContrato as Ti,
  contratoIdPersistivel as zt
} from "@/lib/empresaEscopo";
import { tiposEquipamentoPorAgente as An } from "@/lib/equipamentoTipos";
import { usePersistedState as Se, clearPersistedState as lc } from "@/hooks/usePersistedState";
import {
  createLtcatBaseline as Vo,
  createLtcatDatabaseSnapshot as mc,
  createLtcatPersistedSnapshot as $o,
  createSerialSaveQueue as uc,
  diffLtcatEvaluations as Li,
  LatestRequestGuard as pc,
  podeReidratarLtcat as _c,
  sanitizeLtcatDocumentPatch as ki,
  sanitizeLtcatEvaluationForSave as Di,
  stableFingerprint as $e
} from "@/lib/ltcatPersistence";
import {
  createIndexedDbLtcatQueue as gc,
  createPendingOperation as fc,
  canReusePendingOperation as vc,
  operationNeedsSync as po,
  isTransientSaveError as Ri,
  isVersionConflictMessage as En,
  pendingOperationKey as lt,
  retryDelayMs as bc
} from "@/lib/ltcatOfflineQueue";
const wn = ["Identifica\xE7\xE3o", "Riscos", "Listagem", "Gerar Documento"], hc = (b) => String(b || "").trim().toLowerCase(), za = (b) => {
  const C = b?.funcao_id || "", v = hc(b?.colaborador);
  return `${C}|${v}`;
}, Io = (b, C) => {
  const v = /* @__PURE__ */ new Set();
  return b.filter((N, g) => {
    const q = C(N) || `__idx_${g}`;
    return v.has(q) ? !1 : (v.add(q), !0);
  });
}, xc = (b) => b.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ""), Tn = (b, C = /* @__PURE__ */ new WeakMap()) => {
  if (typeof b == "string") return xc(b);
  if (b == null || typeof b != "object" || b instanceof Date) return b;
  if (C.has(b)) return C.get(b);
  if (Array.isArray(b)) {
    const N = [];
    return C.set(b, N), b.forEach((g) => N.push(Tn(g, C))), N;
  }
  const v = {};
  return C.set(b, v), Object.entries(b).forEach(([N, g]) => {
    v[N] = Tn(g, C);
  }), v;
}, Nr = (b) => {
  const C = /* @__PURE__ */ new Map();
  return b.forEach((v) => {
    const N = [v.setor_id || "", v.agente_id || "", v.tipo_avaliacao || "", v.tipo_agente || "", v.tecnica_id || "", v.tipo_exposicao || "", v.descricao_tecnica || ""].join("|"), g = C.get(N);
    if (!g) {
      C.set(N, {
        ...v,
        items: Io([...v.items || []], (_) => _.id || za(_)),
        resultados_detalhados: [...v.resultados_detalhados || []],
        resultados_componentes: [...v.resultados_componentes || []],
        resultados_vibracao: [...v.resultados_vibracao || []],
        resultados_calor: [...v.resultados_calor || []],
        equipamentos_avaliacao: [...v.equipamentos_avaliacao || []]
      });
      return;
    }
    g.items = Io(
      [...g.items || [], ...v.items || []],
      (_) => za(_) || _.id
    ), g.resultados_detalhados = Io(
      [...g.resultados_detalhados || [], ...v.resultados_detalhados || []],
      (_) => _.id || `${za(_)}|${_?.data_avaliacao || ""}|${_?.resultado || ""}`
    ), g.resultados_componentes = Io(
      [...g.resultados_componentes || [], ...v.resultados_componentes || []],
      (_) => _.id || `${za(_)}|${_?.data_avaliacao || ""}|${_?.componente || _?.componente_avaliado || ""}|${_?.resultado || ""}`
    ), g.resultados_vibracao = Io(
      [...g.resultados_vibracao || [], ...v.resultados_vibracao || []],
      (_) => _.id || `${za(_)}|${_?.data_avaliacao || ""}|${_?.tipo || ""}|${_?.aren_resultado || _?.aren || ""}|${_?.vdvr_resultado || _?.vdvr || ""}`
    ), g.resultados_calor = Io(
      [...g.resultados_calor || [], ...v.resultados_calor || []],
      (_) => _.id || `${za(_)}|${_?.data_avaliacao || ""}|${_?.ibutg_resultado || _?.ibutg_medido || ""}`
    ), g.equipamentos_avaliacao = Io(
      [...g.equipamentos_avaliacao || [], ...v.equipamentos_avaliacao || []],
      (_) => _.id || `${_?.serie_equipamento || ""}|${_?.nome_equipamento || ""}|${_?.data_avaliacao || ""}`
    ), g.codigo_esocial = g.codigo_esocial || v.codigo_esocial, g.descricao_esocial = g.descricao_esocial || v.descricao_esocial, g.propagacao = g.propagacao || v.propagacao, g.tipo_exposicao = g.tipo_exposicao || v.tipo_exposicao, g.fonte_geradora = g.fonte_geradora || v.fonte_geradora, g.danos_saude = g.danos_saude || v.danos_saude, g.medidas_controle = g.medidas_controle || v.medidas_controle, g.descricao_tecnica = g.descricao_tecnica || v.descricao_tecnica, g.tecnica_id = g.tecnica_id || v.tecnica_id, g.equipamento_id = g.equipamento_id || v.equipamento_id, g.resultado = g.resultado || v.resultado, g.unidade_resultado_id = g.unidade_resultado_id || v.unidade_resultado_id, g.limite_tolerancia = g.limite_tolerancia || v.limite_tolerancia, g.unidade_limite_id = g.unidade_limite_id || v.unidade_limite_id, g.tempo_coleta = g.tempo_coleta || v.tempo_coleta, g.unidade_tempo_coleta = g.unidade_tempo_coleta || v.unidade_tempo_coleta, g.funcoes_ges = g.funcoes_ges || v.funcoes_ges, g.data_avaliacao = g.data_avaliacao || v.data_avaliacao, g.parecer_tecnico = g.parecer_tecnico || v.parecer_tecnico, g.aposentadoria_especial = g.aposentadoria_especial || v.aposentadoria_especial, g.epi_id = g.epi_id || v.epi_id, g.epi_ca = g.epi_ca || v.epi_ca, g.epi_atenuacao = g.epi_atenuacao || v.epi_atenuacao, g.epi_eficaz = g.epi_eficaz || v.epi_eficaz, g.epc_id = g.epc_id || v.epc_id, g.epc_eficaz = g.epc_eficaz || v.epc_eficaz;
  }), Array.from(C.values());
}, yc = [
  "poeira respir\xE1vel",
  "poeira respiravel",
  "s\xEDlica",
  "silica",
  "fumos met\xE1licos",
  "fumos metalicos",
  "poeira met\xE1lica",
  "poeira metalica",
  "vapores org\xE2nicos",
  "vapores organicos",
  "varredura de metais",
  "qu\xEDmicos quantitativos",
  "quimicos quantitativos",
  "n\xE9voas e gases",
  "nevoas e gases",
  "poeira total"
], Fi = (b, C, v) => {
  const N = (b || "").toLowerCase();
  if (yc.some((re) => N.includes(re))) return !0;
  const g = (C || "").toLowerCase(), _ = (v || "").toLowerCase(), q = g.includes("qu\xEDmi") || g.includes("quimi"), U = _.includes("quantitativ");
  return !!(q && U);
}, Ba = (b) => {
  const C = b.toLowerCase();
  return C.includes("corpo inteiro") || C.includes("vci");
}, Me = (b) => b ? b.tipo === "Outro" ? b.nome ? `Outro \u2014 ${b.nome}` : "Outro" : b.tipo || b.nome || "" : "", Bt = (b) => {
  const C = b?.numero_serie;
  return typeof C == "string" ? C.trim() : "";
}, Ln = (b, C) => {
  const v = b?.equipamento_registro_id;
  if (typeof v == "string" && v.trim()) return v;
  const N = [b?.serie_equipamento, b?.numero_serie].find((g) => typeof g == "string" && g.trim())?.trim();
  if (!N) return "";
  if (b?.equipamento_id) {
    const _ = C.find((q) => q.id === b.equipamento_id)?.equipamentos_ho_registros?.find(
      (q) => Bt(q) === N
    );
    if (_?.id) return _.id;
  }
  for (const g of C) {
    const _ = g?.equipamentos_ho_registros?.find(
      (q) => Bt(q) === N
    );
    if (_?.id) return _.id;
  }
  return "";
}, Vt = (b, C) => {
  const v = Ln(b, C);
  if (!v) return b;
  for (const N of C) {
    const g = N?.equipamentos_ho_registros?.find((_) => _.id === v);
    if (g)
      return {
        ...b,
        equipamento_registro_id: v,
        equipamento_id: b?.equipamento_id || N.id || "",
        equipamento_nome: b?.equipamento_nome || Me(N),
        serie_equipamento: Bt(g),
        marca_modelo: g?.marca_modelo || b?.marca_modelo || "",
        data_calibracao: g?.data_calibracao || b?.data_calibracao || ""
      };
  }
  return {
    ...b,
    equipamento_registro_id: v
  };
}, Po = (b) => {
  const C = b.toLowerCase();
  return C.includes("vibra") && (C.includes("m\xE3os") || C.includes("bra\xE7os") || C.includes("maos") || C.includes("bracos") || C.includes("vmb"));
}, $t = (b) => Ba(b) || Po(b), Va = (b) => {
  if (b == null) return 0;
  const C = String(b).trim().toLowerCase().replace(",", ".");
  if (!C) return 0;
  if (/^\d+:\d{1,2}$/.test(C)) {
    const [_, q] = C.split(":").map(Number);
    return _ + (q || 0) / 60;
  }
  const v = C.match(/(\d+(?:\.\d+)?)\s*(?:h(?:oras?)?|hr)/), N = C.match(/(\d+(?:\.\d+)?)\s*(?:min(?:utos?)?|m\b)/);
  if (v || N) {
    const _ = v ? parseFloat(v[1]) : 0, q = N ? parseFloat(N[1]) : 0;
    return _ + q / 60;
  }
  const g = parseFloat(C);
  return isNaN(g) ? 0 : g;
}, _o = (b, C, v) => {
  if (!b || !b.length) return null;
  let N = 0, g = 0;
  for (const _ of b) {
    const q = parseFloat(String(_?.[C] ?? "").replace(",", ".")), U = Va(_?.tempo_exposicao);
    isNaN(q) || q <= 0 || U <= 0 || (v === "vci" ? N += q * q * U : N += q * q * (8 / U), g++);
  }
  return g ? Math.sqrt(v === "vci" ? N / 8 : N) : null;
}, Pt = (b) => b.toLowerCase() === "calor" || b.toLowerCase().includes("calor"), Uo = (b, C = 60) => {
  if (!b) return [];
  const v = String(b).split(/[\n\r;\t]+/).flatMap((g) => {
    const _ = (g.match(/,/g) || []).length, q = (g.match(/\./g) || []).length;
    return _ >= 2 && q === 0 ? g.split(",") : [g];
  }), N = [];
  for (const g of v) {
    const _ = String(g).trim();
    if (!_) continue;
    const q = _.replace(",", "."), U = parseFloat(q);
    if (isFinite(U) && N.push(U), N.length >= C) break;
  }
  return N;
}, Mi = (b, C, v) => {
  if (!b.length || !C.length || !v.length) return null;
  const N = (re) => re.reduce((te, Ce) => te + Ce, 0) / re.length, g = N(b), _ = N(C), q = N(v), U = 0.7 * g + 0.2 * _ + 0.1 * q;
  return { tbn: g, tg: _, tbs: q, ibutg: U };
}, Oi = (b, C) => {
  if (!b.length || !C.length) return null;
  const v = (q) => q.reduce((U, re) => U + re, 0) / q.length, N = v(b), g = v(C), _ = 0.7 * N + 0.3 * g;
  return { tbn: N, tg: g, ibutg: _ };
}, zi = (b) => {
  const C = b?.ibutg_resultado ?? b?.ibutg_medido ?? b?.exposicao ?? b?.resultado_calor ?? b?.resultado ?? "";
  return parseFloat(String(C).replace(",", "."));
}, Bi = (b) => {
  if (!b || !b.length) return null;
  let C = 0, v = 0;
  const N = [];
  for (const g of b) {
    const _ = zi(g);
    if (!isFinite(_) || _ <= 0) continue;
    N.push(_);
    const q = Va(g?.tempo_exposicao);
    q <= 0 || (C += _ * q, v += q);
  }
  return v > 0 ? C / v : N.length ? N.reduce((g, _) => g + _, 0) / N.length : null;
}, $a = (b) => {
  if (b == null) return null;
  const C = String(b).replace("%", "").replace(",", ".").trim();
  if (!C) return null;
  const v = Number(C);
  return isFinite(v) ? v : null;
}, Nc = (b) => {
  const C = $a(b);
  return C == null || C <= 0 ? null : C > 10 ? C / 100 : C;
};
function kn(b) {
  const C = (b || []).map((_) => Nc(_?.dose_percentual ?? _?.dose)).filter((_) => _ != null);
  if (C.length < 2) return "";
  const N = C.map((_) => 85 + 10 * Math.log10(_)).map((_) => Math.pow(10, _ / 10)), g = N.reduce((_, q) => _ + q, 0) / N.length;
  return (Math.round(10 * Math.log10(g) * 10) / 10).toFixed(1);
}
function Vi(b) {
  const C = (b || []).map((N) => $a(N?.dose_percentual ?? N?.dose)).filter((N) => N != null && N > 0);
  return C.length ? (C.reduce((N, g) => N + g, 0) / C.length).toFixed(2) : "";
}
function Dn(b) {
  const C = [];
  (b || []).forEach((q) => {
    const U = q?.componentes;
    Array.isArray(U) && U.length ? U.forEach((re) => C.push({ res: $a(re?.resultado), lt: $a(re?.limite_tolerancia) })) : C.push({ res: $a(q?.resultado), lt: $a(q?.limite_tolerancia) });
  });
  const v = C.map((q) => q.res).filter((q) => q != null), N = C.map((q) => q.lt).filter((q) => q != null), g = v.length ? v.reduce((q, U) => q + U, 0) / v.length : null, _ = N.length ? N.reduce((q, U) => q + U, 0) / N.length : null;
  return {
    media_concentracao: g == null ? "" : (Math.round(g * 1e3) / 1e3).toString(),
    media_limite_tolerancia: _ == null ? "" : (Math.round(_ * 1e3) / 1e3).toString()
  };
}
function Rn(b, C = []) {
  const v = {}, N = (_, q) => {
    const U = q?.unidade || q?.unidade_resultado || _?.unidade || _?.unidade_resultado || "";
    if (U) return String(U);
    const re = q?.unidade_resultado_id || _?.unidade_resultado_id;
    if (re && Array.isArray(C)) {
      const te = C.find((Ce) => Ce?.id === re);
      if (te?.simbolo) return String(te.simbolo);
    }
    return "";
  };
  (b || []).forEach((_) => {
    const q = Array.isArray(_?.componentes) && _.componentes.length ? _.componentes : null;
    if (q)
      q.forEach((U) => {
        const re = String(U?.componente_avaliado || U?.componente || "").trim();
        if (!re) return;
        v[re] || (v[re] = { reses: [], lts: [], unidade: N(_, U) }), v[re].unidade || (v[re].unidade = N(_, U));
        const te = $a(U?.resultado), Ce = $a(U?.limite_tolerancia);
        te != null && v[re].reses.push(te), Ce != null && v[re].lts.push(Ce);
      });
    else {
      const U = String(_?.componente_avaliado || _?.componente || "").trim();
      if (!U) return;
      v[U] || (v[U] = { reses: [], lts: [], unidade: N(_) }), v[U].unidade || (v[U].unidade = N(_));
      const re = $a(_?.resultado), te = $a(_?.limite_tolerancia);
      re != null && v[U].reses.push(re), te != null && v[U].lts.push(te);
    }
  });
  const g = (_) => (Math.round(_ * 1e3) / 1e3).toString();
  return Object.entries(v).map(([_, q]) => {
    const U = q.reses.length ? q.reses.reduce((te, Ce) => te + Ce, 0) / q.reses.length : null, re = q.lts.length ? q.lts.reduce((te, Ce) => te + Ce, 0) / q.lts.length : null;
    return {
      componente_nome: _ || "",
      media_concentracao: U == null ? "" : g(U),
      media_limite_tolerancia: re == null ? "" : g(re),
      unidade: q.unidade || ""
    };
  });
}
function $i(b, C = []) {
  return Rn(b, C).map((N) => {
    const g = parseFloat(N.media_concentracao), _ = parseFloat(N.media_limite_tolerancia);
    let q = "Sem LT";
    return !isNaN(g) && !isNaN(_) && (q = g >= _ ? "Acima do limite" : "Abaixo do limite"), {
      componente: N.componente_nome,
      media_concentracao: N.media_concentracao,
      media_limite: N.media_limite_tolerancia,
      unidade: N.unidade,
      situacao: q
    };
  });
}
function Sc({ modo: b = "ltcat" } = {}) {
  const C = Vs(), { user: v } = Js(), { documentoId: N } = $s(), g = !!N, _ = b, q = b === "periculosidade", U = b === "insalubridade" ? "INSALUBRIDADE" : b === "periculosidade" ? "PERICULOSIDADE" : "LTCAT", re = b === "insalubridade" ? "Laudo de Insalubridade" : b === "periculosidade" ? "Laudo de Periculosidade" : "LTCAT", [te, Ce] = Q(0), [xa, mt] = Q(!1), [jt, Fn] = Q(0), Pi = `ltcat-wizard:${b}:${N || "new"}`, ye = (a) => `${Pi}:${a}`, Ui = [
    "riskDialogOpen",
    "resultsModalOpen",
    "tempResultados",
    "componentesModalOpen",
    "tempFuncaoRows",
    "amostraModalOpen",
    "currentAmostraIndex",
    "tempComponentes",
    "vibracaoModalOpen",
    "tempVibracaoRows",
    "vibracaoAmostraModalOpen",
    "currentVibracaoIndex",
    "tempVibAmostra",
    "calorModalOpen",
    "tempCalorRows",
    "calorAmostraModalOpen",
    "currentCalorIndex",
    "tempCalorAmostra",
    "riskForm",
    "currentRiskSetor"
  ], Mn = () => {
    Ui.forEach((a) => lc(ye(a)));
  }, [ji, ut] = Se(ye("riskDialogOpen"), !1), [Gt, jo] = Se(ye("resultsModalOpen"), !1), [De, Oe] = Se(ye("tempResultados"), []), [Gi, Go] = Se(ye("componentesModalOpen"), !1), [da, ya] = Se(ye("tempFuncaoRows"), []), [Qi, pt] = Se(ye("amostraModalOpen"), !1), [Xa, Ki] = Se(ye("currentAmostraIndex"), -1), [Na, Pa] = Se(ye("tempComponentes"), []), [Hi, Qo] = Se(ye("vibracaoModalOpen"), !1), [Pe, Ke] = Se(ye("tempVibracaoRows"), []), [Wi, _t] = Se(ye("vibracaoAmostraModalOpen"), !1), [On, Ji] = Se(ye("currentVibracaoIndex"), -1), [Re, Ua] = Se(ye("tempVibAmostra"), {}), [Zi, gt] = Q(!1), [Sa, zn] = Q("vci"), [Xi, Ko] = Se(ye("calorModalOpen"), !1), [Ae, La] = Se(ye("tempCalorRows"), []), [Cc, Yi] = Se(ye("calorAmostraModalOpen"), !1), [qc, es] = Se(ye("currentCalorIndex"), -1), [Ic, as] = Se(ye("tempCalorAmostra"), {}), [os, ft] = Q(!1), [Ao, ts] = Q(-1), [ka, Qt] = Q("com_carga_solar"), [vt, Bn] = Q(""), [bt, Vn] = Q(""), [ht, $n] = Q(""), [ns, xt] = Q(!1), [Pn, Un] = Q(!1), [Ee, Ya] = Q({
    epi_id: "",
    epi_ca: "",
    epi_atenuacao: "",
    epi_eficaz: "",
    epc_id: "",
    epc_eficaz: ""
  }), [aa, Kt] = Q(null), [is, yt] = Q(!1), [Nt, ss] = Q(null), [ja, jn] = Q([]), [Ho, St] = Q(null), [Wo, Ht] = Q([]), [w, Wt] = Q(""), eo = _ === "insalubridade" ? "ltcat" : _, { data: Jt = [] } = ea({
    queryKey: ["ltcat_pareceres", w, eo],
    queryFn: async () => {
      if (!w) return [];
      const { data: a, error: t } = await X.from("ltcat_pareceres").select("*").eq("empresa_id", w).eq("tipo_documento", eo).order("created_at", { ascending: !1 });
      if (t) throw t;
      return a;
    },
    enabled: !!w
  });
  Hs(
    [
      { table: "ltcat_avaliacoes", queryKey: ["ltcat_avaliacoes", w, eo] },
      { table: "ltcat_pareceres", queryKey: ["ltcat_pareceres", w, eo] },
      { table: "ltcat_av_componentes", queryKey: ["ltcat_avaliacoes", w, eo] },
      { table: "ltcat_av_calor", queryKey: ["ltcat_avaliacoes", w, eo] },
      { table: "ltcat_av_vibracao", queryKey: ["ltcat_avaliacoes", w, eo] },
      { table: "ltcat_av_resultados", queryKey: ["ltcat_avaliacoes", w, eo] },
      { table: "pareceres_tecnicos", queryKey: ["pareceres_tecnicos"] },
      { table: "equipamentos_ho", queryKey: ["equipamentos_ho", "wizard-detalhado"] },
      { table: "equipamentos_ho_registros", queryKey: ["equipamentos_ho", "wizard-detalhado"] }
    ],
    `ltcat-insal-sync-${w || "none"}`
  );
  const [Jo, Zt] = Q(""), [Zo, Xt] = Q(""), [Xo, Yt] = Q(""), [Eo, en] = Q(""), [Ct, an] = Q(""), [la, ao] = Q([]), [me, wo] = Q(""), [cs, qt] = Q(!1), [on, Gn] = Q(!1), Qn = ke(/* @__PURE__ */ new Set()), [tn, nn] = Q(N || null), Ga = ke(N || null), To = ke(null), Yo = ke(Vo([])), ze = ke(/* @__PURE__ */ new Set()), sn = ke(new pc()), cn = ke(0), et = ke(null), { data: ma = [] } = ea({
    queryKey: ["empresas"],
    queryFn: async () => {
      const { data: a, error: t } = await X.from("empresas").select("id, razao_social, nome_fantasia, cnpj, cnae_principal, grau_risco, endereco, numero_funcionarios_fem, numero_funcionarios_masc, total_funcionarios, jornada_trabalho, sem_contrato").order("razao_social");
      if (t) throw t;
      return a;
    }
  }), rs = ma.find((a) => a.id === w), Qa = Ti(rs), Kn = !!w && (Qa || !!me);
  Oa(() => {
    !w || !Qa || me && me !== ha || me !== ha && wo(ha);
  }, [w, Qa, me]);
  const { data: It = [] } = ea({
    queryKey: ["contratos-empresa", w],
    queryFn: async () => {
      if (!w) return [];
      const { data: a, error: t } = await X.from("contratos").select("id, numero_contrato, nome_contratante, vigencia_inicio, vigencia_fim").eq("empresa_id", w).order("created_at", { ascending: !1 });
      if (t) throw t;
      return a;
    },
    enabled: !!w && !Qa
  }), { data: ds = null } = ea({
    queryKey: ["contrato-detalhe", me],
    queryFn: async () => {
      if (!me) return null;
      const { data: a, error: t } = await X.from("contratos").select("*").eq("id", me).maybeSingle();
      if (t) throw t;
      return a;
    },
    enabled: !!me && !Qa
  }), { data: Hn = 0 } = ea({
    queryKey: ["ficha-tecnica-disponivel", w, me],
    queryFn: async () => {
      if (!w || q) return 0;
      let a = X.from("ficha_tecnica_resultados").select("id", { count: "exact", head: !0 }).eq("empresa_id", w);
      if (Qa || me === ha) a = a.is("contrato_id", null);
      else {
        if (!me) return 0;
        a = a.eq("contrato_id", me);
      }
      const { count: t, error: i } = await a;
      if (i) throw i;
      return t || 0;
    },
    enabled: Kn && !q
  });
  Oa(() => {
    if (!Kn || !Hn || q) return;
    const a = `${_}:${tn || N || "novo"}:${w}:${me}`;
    Qn.current.has(a) || (Qn.current.add(a), qt(!0));
  }, [w, me, Hn, q, _, tn, N]);
  const [Ne, rn] = Se(ye("currentRiskSetor"), null), [ie, oa] = Q([]), [m, $] = Se(ye("riskForm"), {
    items: [{ id: crypto.randomUUID(), colaborador: "", funcao_id: "", funcao_nome: "" }],
    tipo_avaliacao: "qualitativa",
    tipo_agente: q ? "Acidente" : "",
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
    funcoes_ges: "",
    data_avaliacao: "",
    equipamentos_avaliacao: [],
    tempo_coleta: "",
    unidade_tempo_coleta: "",
    parecer_tecnico: "",
    aposentadoria_especial: ""
  }), { data: Lo = [] } = ea({
    queryKey: ["epi_epc"],
    queryFn: async () => {
      const { data: a, error: t } = await X.from("epi_epc").select("*, epi_epc_riscos(risco_id)").order("nome");
      if (t) throw t;
      return a;
    }
  }), Wn = Lo.filter(
    (a) => a.tipo === "EPI" && (a.epi_epc_riscos?.some((t) => t.risco_id === m.agente_id) || a.epi_epc_riscos?.length === 0)
  ), Jn = Lo.filter(
    (a) => a.tipo === "EPC" && (a.epi_epc_riscos?.some((t) => t.risco_id === m.agente_id) || a.epi_epc_riscos?.length === 0)
  ), [ua, dn] = Q(""), [ln, At] = Q([]), [Ac, Ec] = Q(!1), [Zn, Xn] = Q(!1), [Yn, ei] = Q(!1), [Ka, at] = Q(!1), [ls, Ha] = Q(!1), [ms, go] = Q([]), { data: ai = [] } = ea({
    queryKey: ["templates"],
    queryFn: async () => {
      const { data: a, error: t } = await X.from("templates").select("id, title, file_path, created_at, is_system").order("created_at", { ascending: !1 });
      if (t) throw t;
      return a;
    }
  }), { data: Be = [], isLoading: us } = ea({
    queryKey: ["setores", w, me],
    queryFn: async () => {
      if (!w) return [];
      let a = X.from("setores").select("id, empresa_id, contrato_id, nome_setor, ghe_ges, descricao_ambiente");
      Qa || me === ha ? a = a.is("contrato_id", null).eq("empresa_id", w) : me ? a = a.eq("contrato_id", me) : a = a.eq("empresa_id", w);
      const { data: t, error: i } = await a;
      if (i) throw i;
      return Ei(t || []);
    },
    enabled: !!w
  }), { data: ta = [], isLoading: ps } = ea({
    queryKey: ["funcoes", w],
    queryFn: async () => {
      if (!w || Be.length === 0) return [];
      const a = Be.map((r) => r.id), { data: t, error: i } = await X.from("funcoes").select("id, setor_id, nome_funcao, cbo_codigo, cbo_descricao, descricao_atividades, expostos").in("setor_id", a).order("nome_funcao");
      if (i) throw i;
      return t;
    },
    enabled: Be.length > 0
  });
  Ws();
  const { data: Et = [] } = ea({
    queryKey: ["riscos-catalog"],
    queryFn: async () => {
      const { data: a, error: t } = await X.from("riscos").select("id, nome, tipo, codigo_esocial, descricao_esocial, propagacao, tipo_exposicao, fonte_geradora, danos_saude, medidas_controle, tipo_epi, epi_eficaz").order("nome");
      if (t) throw t;
      return a;
    }
  }), { data: Ca = [] } = ea({
    queryKey: ["tecnicas_amostragem"],
    queryFn: async () => {
      const { data: a, error: t } = await X.from("tecnicas_amostragem").select("id, nome, referencia").order("nome");
      if (t) throw t;
      return a;
    }
  }), { data: de = [] } = ea({
    queryKey: ["equipamentos_ho", "wizard-detalhado"],
    queryFn: async () => {
      const { data: a, error: t } = await X.from("equipamentos_ho").select("id, nome, marca, tipo, equipamentos_ho_registros(id, numero_serie, marca_modelo, data_calibracao, situacao_operacional)").order("nome");
      if (t) throw t;
      return a;
    },
    staleTime: 5 * 60 * 1e3,
    refetchOnWindowFocus: !1
  }), { data: _s = [] } = ea({
    queryKey: ["pareceres_tecnicos"],
    queryFn: async () => {
      const { data: a, error: t } = await X.from("pareceres_tecnicos").select("id, documento, situacao, parecer_tecnico, risco_id");
      if (t) throw t;
      return a || [];
    }
  }), { data: V = [] } = ea({
    queryKey: ["unidades"],
    queryFn: async () => {
      const { data: a, error: t } = await X.from("unidades").select("id, simbolo, nome").order("simbolo");
      if (t) throw t;
      return a;
    }
  }), [qa, oi] = Q(!1), ot = ke(!1), mn = ke(uc()), Ve = ke(gc()), tt = ke(null), pa = ke(!1), ti = ke(!1), gs = ke(!1);
  gs.current = qa;
  const fo = ke(0), [ni, fs] = Q(""), [vs, bs] = Q(null), [ko, be] = Q("idle"), [wt, na] = Q(""), Do = ke(""), un = ke(""), Tt = (a = {}) => ({
    empresaId: a.empresaId ?? a.empresa_id ?? w,
    contratoId: a.contratoId ?? a.contrato_id ?? me,
    selectedTemplate: a.selectedTemplate ?? a.template_id ?? ua,
    responsavel: a.responsavel ?? a.responsavel_tecnico ?? Jo,
    crea: a.crea ?? Zo,
    cargo: a.cargo ?? Xo,
    dataElab: a.dataElab ?? a.data_elaboracao ?? Eo,
    alteracoesDoc: a.alteracoesDoc ?? a.alteracoes_documento ?? Ct,
    revisoes: a.revisoes ?? la,
    step: a.step ?? a.current_step ?? te,
    riscos: a.riscos ?? ie,
    riskForm: a.riskForm ?? m,
    currentRiskSetor: a.currentRiskSetor ?? Ne,
    editingRiskId: a.editingRiskId ?? aa,
    tipoDocumento: _,
    // Campos do documento (não entram no draft_snapshot; alimentam o patch)
    status: a.status,
    file_path: a.file_path
  }), nt = xn(
    () => Tt(),
    [
      w,
      me,
      ua,
      Jo,
      Zo,
      Xo,
      Eo,
      Ct,
      la,
      te,
      ie,
      m,
      Ne,
      aa,
      _
    ]
  ), Lt = xn(
    () => JSON.stringify(nt),
    [nt]
  ), hs = xn(
    () => $e($o(nt)),
    [nt]
  ), it = !!w && hs !== Do.current;
  ti.current = it;
  const ii = !!w && Lt !== un.current;
  Oa(() => {
    !xa || !it || (cn.current += 1, sn.current.invalidate());
  }, [Lt, xa, it]);
  const kt = (a, t = "manual") => {
    Do.current = $e($o(a)), un.current = JSON.stringify(a), t !== "load" && (bs(t === "auto" ? "auto" : "manual"), fs(
      (/* @__PURE__ */ new Date()).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit"
      })
    ));
  }, pn = (a) => {
    a.empresaId && Wt(a.empresaId), wo(a.contratoId || ""), dn(a.selectedTemplate || ""), Zt(a.responsavel || ""), Xt(a.crea || ""), Yt(a.cargo || ""), en(a.dataElab || ""), an(a.alteracoesDoc || ""), ao(Array.isArray(a.revisoes) ? a.revisoes : []), typeof a.step == "number" && Ce(a.step), Array.isArray(a.riscos) && oa(a.riscos), a.riskForm && $(a.riskForm), a.currentRiskSetor && rn(a.currentRiskSetor), Kt(a.editingRiskId || null);
  };
  Oa(() => {
    const a = (t) => {
      w && (t.preventDefault(), t.returnValue = "");
    };
    return window.addEventListener("beforeunload", a), () => window.removeEventListener("beforeunload", a);
  }, [w]), Oa(() => {
    if (!g || xa && jt === 0 || ot.current || Date.now() < fo.current) return;
    const a = xa && jt > 0;
    (async () => {
      const i = sn.current.begin(), r = cn.current, s = () => sn.current.isCurrent(i) && cn.current === r && !ot.current;
      try {
        const c = v?.id && N ? lt(v.id, _, N) : "", l = c ? await Ve.current.get(c) : null, { data: n, error: p } = await X.from("documentos").select("id, empresa_id, contrato_id, template_id, responsavel_tecnico, crea, cargo, data_elaboracao, alteracoes_documento, revisoes, current_step, draft_snapshot, row_version").eq("id", N).single();
        if (p || !n) {
          if (l && s()) {
            nn(l.documentId), Ga.current = l.documentId, To.current = l.expectedVersion, Yo.current = Vo([]), ze.current = new Set(l.changes.deleteEvaluationIds), pn(l.snapshot), pa.current = !0, be(navigator.onLine ? "pending" : "offline"), na("Altera\xE7\xF5es locais protegidas aguardando sincroniza\xE7\xE3o."), mt(!0);
            return;
          }
          console.error("\u{1F4CB} [LTCAT EDIT] Documento n\xE3o encontrado:", p), I.error("Documento n\xE3o encontrado");
          return;
        }
        if (!s()) return;
        const u = v?.id && N ? lt(v.id, _, N) : "", h = u ? await Ve.current.get(u) : null;
        if (!s()) return;
        h && $e(n.draft_snapshot) === $e(h.databaseSnapshot ?? h.snapshot) && (await Ve.current.removeIfRevision(h.key, h.revision), pa.current = !1), To.current = Number(n.row_version || 1);
        let D = null;
        a || (nn(n.id), n.empresa_id && Wt(n.empresa_id), n.template_id && dn(n.template_id), n.contrato_id ? wo(n.contrato_id) : n.draft_snapshot?.contratoId === ha && wo(ha), n.responsavel_tecnico && Zt(n.responsavel_tecnico), n.crea && Xt(n.crea), n.cargo && Yt(n.cargo), n.data_elaboracao && en(n.data_elaboracao), n.alteracoes_documento && an(n.alteracoes_documento), Array.isArray(n.revisoes) && n.revisoes.length && ao(n.revisoes), typeof n.current_step == "number" && Ce(n.current_step), D = n.draft_snapshot);
        const { data: B = [], error: F } = await X.from("ltcat_avaliacoes").select("*").eq("documento_id", N).order("created_at", { ascending: !0 });
        if (F) throw F;
        if (B.length === 0) {
          if (!s()) return;
          Yo.current = Vo([]), console.log("\u{1F4CB} [LTCAT EDIT] Documento sem avalia\xE7\xF5es:", n);
          const S = D && typeof D == "object" ? D : Tt({
            empresaId: n.empresa_id || "",
            contratoId: n.contrato_id || (n.draft_snapshot?.contratoId === ha ? ha : ""),
            selectedTemplate: n.template_id || "",
            responsavel: n.responsavel_tecnico || "",
            crea: n.crea || "",
            cargo: n.cargo || "",
            dataElab: n.data_elaboracao || "",
            alteracoesDoc: n.alteracoes_documento || "",
            revisoes: n.revisoes || [],
            step: typeof n.current_step == "number" ? n.current_step : 0,
            riscos: []
          }), oe = h && $e(n.draft_snapshot) !== $e(h.databaseSnapshot ?? h.snapshot) ? h : null;
          oe ? (pn(oe.snapshot), ze.current = new Set(oe.changes.deleteEvaluationIds), pa.current = po(oe), be(po(oe) ? Number(n.row_version || 1) === oe.expectedVersion ? "pending" : "conflict" : "saved"), na(po(oe) ? Number(n.row_version || 1) === oe.expectedVersion ? "Altera\xE7\xF5es locais protegidas aguardando sincroniza\xE7\xE3o." : "Existe uma vers\xE3o mais recente no banco. Suas altera\xE7\xF5es locais foram preservadas." : ""), Do.current = $e($o(S))) : (ze.current.clear(), Array.isArray(S.riscos) && oa(S.riscos), S.riskForm && $(S.riskForm), S.currentRiskSetor && rn(S.currentRiskSetor), kt(S, "load")), mt(!0);
          return;
        }
        const A = B.map((S) => S.id), [
          { data: M = [] },
          { data: pe = [] },
          { data: fe = [] },
          { data: k = [] },
          { data: Y = [] },
          { data: _a = [] }
        ] = await Promise.all([
          X.from("ltcat_av_componentes").select("*").in("avaliacao_id", A),
          X.from("ltcat_av_calor").select("*").in("avaliacao_id", A),
          X.from("ltcat_av_vibracao").select("*").in("avaliacao_id", A),
          X.from("ltcat_av_resultados").select("*").in("avaliacao_id", A),
          X.from("ltcat_av_equipamentos").select("*").in("avaliacao_id", A),
          X.from("ltcat_av_epi_epc").select("*").in("avaliacao_id", A)
        ]), Aa = (S) => {
          const oe = {};
          return (S || []).forEach((G) => {
            var ue;
            (oe[ue = G.avaliacao_id] || (oe[ue] = [])).push(G);
          }), oe;
        }, ia = Aa(M), d = Aa(pe), R = Aa(fe), Z = Aa(k), se = Aa(Y), he = {};
        (_a || []).forEach((S) => {
          he[S.avaliacao_id] = S;
        });
        const He = Array.from(new Set(B.map((S) => S.setor_id).filter(Boolean))), We = Array.from(new Set(B.map((S) => S.funcao_id).filter(Boolean))), Je = Array.from(new Set(B.map((S) => S.agente_id).filter(Boolean))), [xe, ne, j] = await Promise.all([
          He.length ? X.from("setores").select("id, nome_setor, ghe_ges").in("id", He) : Promise.resolve({ data: [] }),
          We.length ? X.from("funcoes").select("id, nome_funcao").in("id", We) : Promise.resolve({ data: [] }),
          Je.length ? X.from("riscos").select("id, nome, tipo").in("id", Je) : Promise.resolve({ data: [] })
        ]), oo = new Map((xe.data || []).map((S) => [S.id, S])), Da = new Map((ne.data || []).map((S) => [S.id, S])), bo = new Map((j.data || []).map((S) => [S.id, S])), ho = /* @__PURE__ */ new Set();
        [...k, ...M, ...pe, ...fe].forEach((S) => {
          S.funcao_id && ho.add(S.funcao_id);
        });
        const to = Array.from(ho).filter((S) => !Da.has(S));
        if (to.length) {
          const { data: S } = await X.from("funcoes").select("id, nome_funcao").in("id", to);
          (S || []).forEach((oe) => Da.set(oe.id, oe));
        }
        const ve = (S) => {
          const oe = Vt(S, de);
          return {
            ...oe,
            funcao_nome: oe.funcao_nome || Da.get(oe.funcao_id)?.nome_funcao || ""
          };
        }, ga = B.map((S) => {
          const oe = he[S.id] || {}, G = oo.get(S.setor_id), ue = Da.get(S.funcao_id), Te = bo.get(S.agente_id);
          return {
            id: S.id,
            ficha_tecnica_resultado_id: S.ficha_tecnica_resultado_id || "",
            setor_id: S.setor_id || "",
            setor_nome: G?.nome_setor || "Setor n\xE3o informado",
            funcoes_ges: S.funcoes_ges || "",
            data_avaliacao: S.data_avaliacao || "",
            items: [{
              // O item representa exatamente a linha-pai no banco.
              id: S.id,
              colaborador: S.colaborador || "",
              funcao_id: S.funcao_id || "",
              funcao_nome: ue?.nome_funcao || ""
            }],
            tipo_avaliacao: S.tipo_avaliacao || "qualitativa",
            tipo_agente: S.tipo_agente || Te?.tipo || "",
            agente_id: S.agente_id || "",
            agente_nome: Te?.nome || "",
            codigo_esocial: S.codigo_esocial || "",
            descricao_esocial: S.descricao_esocial || "",
            propagacao: S.propagacao || "",
            tipo_exposicao: S.tipo_exposicao || "",
            fonte_geradora: S.fonte_geradora || "",
            danos_saude: S.danos_saude || "",
            medidas_controle: S.medidas_controle || "",
            descricao_tecnica: fi(S, [...Z[S.id] || [], ...ia[S.id] || []]),
            tecnica_id: S.tecnica_id || "",
            equipamento_id: S.equipamento_id || "",
            resultado: S.resultado?.toString() || "",
            unidade_resultado_id: S.unidade_resultado_id || "",
            limite_tolerancia: S.limite_tolerancia?.toString() || "",
            unidade_limite_id: S.unidade_limite_id || "",
            tempo_coleta: S.tempo_coleta || "",
            unidade_tempo_coleta: S.unidade_tempo_coleta || "",
            parecer_tecnico: S.parecer_tecnico || "",
            aposentadoria_especial: S.aposentadoria_especial || "",
            resultados_detalhados: (Z[S.id] || []).map((O) => ve({ ...O, id: O.id })),
            resultados_componentes: (() => {
              const O = (ia[S.id] || []).map((P) => ve({ ...P, id: P.id })), Le = /* @__PURE__ */ new Map();
              return O.forEach((P) => {
                const qe = `${P.funcao_id || ""}|${(P.colaborador || "").trim().toLowerCase()}`;
                let le = Le.get(qe);
                le ? (!le.numero_serie_bomba && P.numero_serie_bomba && (le.numero_serie_bomba = P.numero_serie_bomba), !le.amostrador && P.amostrador && (le.amostrador = P.amostrador)) : (le = {
                  id: crypto.randomUUID(),
                  colaborador: P.colaborador || "",
                  funcao_id: P.funcao_id || "",
                  funcao_nome: P.funcao_nome || "",
                  data_avaliacao: P.data_avaliacao || "",
                  cod_gfip: P.cod_gfip || "",
                  numero_serie_bomba: P.numero_serie_bomba || "",
                  amostrador: P.amostrador || "",
                  descricao_avaliacao: P.descricao_avaliacao || "",
                  componentes: []
                }, Le.set(qe, le));
                const Ra = (P.componente || "").toString(), Ea = P.resultado, wa = P.limite_tolerancia;
                if (!Ra && (Ea == null || Ea === "") && (wa == null || wa === "")) return;
                const no = `${Ra}|${Ea ?? ""}|${wa ?? ""}|${P.cas || ""}|${P.tempo_coleta || ""}`;
                le.__keys || (le.__keys = /* @__PURE__ */ new Set()), !le.__keys.has(no) && (le.__keys.add(no), le.componentes.push({
                  id: P.id || crypto.randomUUID(),
                  componente: Ra,
                  cas: P.cas || "",
                  resultado: Ea ?? "",
                  unidade_resultado_id: P.unidade_resultado_id || "",
                  limite_tolerancia: wa ?? "",
                  unidade_limite_id: P.unidade_limite_id || "",
                  tempo_coleta: P.tempo_coleta || "",
                  unidade_tempo_coleta: P.unidade_tempo_coleta || "",
                  dose_percentual: P.dose_percentual ?? "",
                  situacao: P.situacao || "",
                  cod_gfip: P.cod_gfip || "",
                  amostrador: P.amostrador || ""
                }));
              }), Array.from(Le.values()).map(({ __keys: P, ...qe }) => qe);
            })(),
            resultados_vibracao: (R[S.id] || []).map((O) => ve({ ...O, id: O.id })),
            resultados_calor: (d[S.id] || []).map((O) => {
              const Le = de.find((le) => le.id === O.equipamento_id), P = O.ibutg_resultado ?? (O.ibutg_medido != null ? String(O.ibutg_medido) : ""), qe = O.ibutg_limite != null ? String(O.ibutg_limite) : "";
              return ve({
                ...O,
                id: O.id,
                ibutg_resultado: P,
                // Repopula os campos do formulário (Exposição / Limite) a partir do banco
                exposicao: O.exposicao ?? P,
                limite_tolerancia: O.limite_tolerancia ?? qe,
                equipamento_nome: Me(Le) || "",
                numero_serie_equipamento: O.numero_serie_equipamento || Le?.equipamentos_ho_registros?.[0]?.numero_serie || ""
              });
            }),
            equipamentos_avaliacao: (se[S.id] || []).map((O) => {
              let Le = de.find((qe) => {
                const le = Me(qe);
                return le && O.nome_equipamento && le === O.nome_equipamento;
              });
              !Le && O.serie_equipamento && (Le = de.find(
                (qe) => (qe.equipamentos_ho_registros || []).some((le) => le.numero_serie === O.serie_equipamento)
              ));
              const P = Le?.equipamentos_ho_registros?.find(
                (qe) => qe.numero_serie && qe.numero_serie === O.serie_equipamento
              );
              return {
                ...O,
                id: O.id,
                equipamento_id: Le?.id || "",
                registro_id: P?.id || "",
                nome_equipamento: O.nome_equipamento || Me(Le) || "",
                modelo_equipamento: O.modelo_equipamento || P?.marca_modelo || "",
                serie_equipamento: O.serie_equipamento || P?.numero_serie || "",
                data_calibracao: O.data_calibracao || P?.data_calibracao || "",
                data_avaliacao: O.data_avaliacao || ""
              };
            }),
            epi_id: oe.epi_id || "",
            epi_epc_id: oe.id || "",
            epi_ca: oe.epi_ca || "",
            epi_atenuacao: oe.epi_atenuacao || "",
            epi_eficaz: oe.epi_eficaz || "",
            epc_id: oe.epc_id || "",
            epc_eficaz: oe.epc_eficaz || ""
          };
        });
        if (!s()) return;
        Yo.current = Vo(ri(ga)), ze.current.clear(), console.log("\u{1F4CB} [LTCAT EDIT DATA]", { doc: n, avaliacoes: B.length, loadedRiscos: ga }), console.log("\u{1F4E6} [RASCUNHO CARREGADO]", {
          setores: ga.map((S) => ({
            setor_id: S.setor_id,
            setor_nome: S.setor_nome,
            agente_nome: S.agente_nome,
            funcoes: S.items.map((oe) => ({ funcao_id: oe.funcao_id, funcao_nome: oe.funcao_nome }))
          }))
        });
        const fa = Tt({
          empresaId: n.empresa_id || "",
          contratoId: n.contrato_id || (n.draft_snapshot?.contratoId === ha ? ha : ""),
          selectedTemplate: n.template_id || "",
          responsavel: n.responsavel_tecnico || "",
          crea: n.crea || "",
          cargo: n.cargo || "",
          dataElab: n.data_elaboracao || "",
          alteracoesDoc: n.alteracoes_documento || "",
          revisoes: n.revisoes || [],
          step: typeof n.current_step == "number" ? n.current_step : 0,
          riscos: ga
        }), we = h && $e(n.draft_snapshot) !== $e(h.databaseSnapshot ?? h.snapshot) ? h : null;
        we ? (pn(we.snapshot), ze.current = new Set(we.changes.deleteEvaluationIds), pa.current = po(we), be(po(we) ? Number(n.row_version || 1) === we.expectedVersion ? "pending" : "conflict" : "saved"), na(po(we) ? Number(n.row_version || 1) === we.expectedVersion ? "Altera\xE7\xF5es locais protegidas aguardando sincroniza\xE7\xE3o." : "Existe uma vers\xE3o mais recente no banco. Suas altera\xE7\xF5es locais foram preservadas." : ""), Do.current = $e($o(fa))) : (oa(ga), kt(fa, "load")), mt(!0), a ? console.log(`\u{1F504} [LISTAGEM] Re-hidratada com ${ga.length} avalia\xE7\xE3o(\xF5es) do banco`) : I.success(`${ga.length} avalia\xE7\xE3o(\xF5es) carregada(s) para edi\xE7\xE3o`);
      } catch (c) {
        console.error("\u{1F4CB} [LTCAT EDIT] Erro ao carregar:", c), a || I.error("Erro ao carregar documento para edi\xE7\xE3o");
      }
    })();
  }, [g, N, xa, jt, v?.id]), Oa(() => {
    if (!g || !N || !w) return;
    const a = () => {
      _c({
        persisting: ot.current,
        unsaved: ti.current,
        pendingProtected: pa.current
      }) && (Date.now() < fo.current || (et.current && clearTimeout(et.current), et.current = setTimeout(() => Fn((s) => s + 1), 500)));
    }, t = () => a(), i = () => {
      document.visibilityState === "visible" && a();
    };
    window.addEventListener("focus", t), document.addEventListener("visibilitychange", i);
    const r = X.channel(`ltcat-listagem-sync-${N}`);
    return [
      "ltcat_avaliacoes",
      "ltcat_av_componentes",
      "ltcat_av_calor",
      "ltcat_av_vibracao",
      "ltcat_av_resultados",
      "ltcat_av_equipamentos",
      "ltcat_av_epi_epc",
      "setores",
      "funcoes"
    ].forEach((s) => {
      r.on(
        "postgres_changes",
        { event: "*", schema: "public", table: s },
        () => a()
      );
    }), r.subscribe(), () => {
      window.removeEventListener("focus", t), document.removeEventListener("visibilitychange", i), et.current && clearTimeout(et.current), X.removeChannel(r);
    };
  }, [g, N, w, te]);
  const vo = (a) => ta.filter((t) => t.setor_id === a), Dt = (a, t) => {
    if (rn(a), t)
      Kt(t.id), $({
        items: t.items.map((i) => ({ id: i.id, colaborador: i.colaborador, funcao_id: i.funcao_id, funcao_nome: i.funcao_nome })),
        tipo_avaliacao: t.tipo_avaliacao,
        tipo_agente: t.tipo_agente,
        agente_id: t.agente_id,
        agente_nome: t.agente_nome,
        codigo_esocial: t.codigo_esocial,
        descricao_esocial: t.descricao_esocial,
        propagacao: t.propagacao,
        tipo_exposicao: t.tipo_exposicao,
        fonte_geradora: t.fonte_geradora,
        danos_saude: t.danos_saude,
        medidas_controle: t.medidas_controle,
        descricao_tecnica: t.descricao_tecnica,
        tecnica_id: t.tecnica_id,
        equipamento_id: t.equipamento_id,
        resultado: t.resultado,
        unidade_resultado_id: t.unidade_resultado_id,
        limite_tolerancia: t.limite_tolerancia,
        unidade_limite_id: t.unidade_limite_id,
        resultados_detalhados: t.resultados_detalhados || [],
        resultados_componentes: t.resultados_componentes || [],
        resultados_vibracao: t.resultados_vibracao || [],
        resultados_calor: t.resultados_calor || [],
        funcoes_ges: t.funcoes_ges || "",
        data_avaliacao: t.data_avaliacao || "",
        equipamentos_avaliacao: t.equipamentos_avaliacao || [],
        tempo_coleta: t.tempo_coleta || "",
        unidade_tempo_coleta: t.unidade_tempo_coleta || "",
        parecer_tecnico: t.parecer_tecnico || "",
        aposentadoria_especial: t.aposentadoria_especial || "",
        epi_epc_id: t.epi_epc_id || "",
        nen_calc: t.nen_calc,
        quimico_calc: t.quimico_calc
      }), Ya({
        epi_id: t.epi_id || "",
        epi_ca: t.epi_ca || "",
        epi_atenuacao: t.epi_atenuacao || "",
        epi_eficaz: t.epi_eficaz || "",
        epc_id: t.epc_id || "",
        epc_eficaz: t.epc_eficaz || ""
      }), La(t.resultados_calor || []), Ke(t.resultados_vibracao || []), ya(t.resultados_componentes || []);
    else {
      Kt(null);
      const i = a?.id, r = ie.find((s) => s.setor_id === i && s.funcoes_ges)?.funcoes_ges || "";
      $({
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
        funcoes_ges: r,
        data_avaliacao: "",
        equipamentos_avaliacao: [],
        tempo_coleta: "",
        unidade_tempo_coleta: "",
        parecer_tecnico: "",
        aposentadoria_especial: "",
        epi_epc_id: ""
      }), Ya({
        epi_id: "",
        epi_ca: "",
        epi_atenuacao: "",
        epi_eficaz: "",
        epc_id: "",
        epc_eficaz: ""
      }), La([]), Ke([]), ya([]);
    }
    ut(!0);
  }, xs = (a) => {
    const t = Et.find((i) => i.id === a);
    t && $({
      ...m,
      agente_id: a,
      // Periculosidade: tipo_agente é sempre "Acidente"
      tipo_agente: q ? "Acidente" : t.tipo || "",
      agente_nome: t.nome || "",
      codigo_esocial: t.codigo_esocial || "",
      descricao_esocial: t.descricao_esocial || "",
      propagacao: t.propagacao?.join(", ") || "",
      tipo_exposicao: t.tipo_exposicao || "",
      fonte_geradora: t.fonte_geradora || "",
      danos_saude: t.danos_saude || "",
      medidas_controle: t.medidas_controle || ""
    });
  }, ys = () => {
    $({
      ...m,
      items: [...m.items, { id: crypto.randomUUID(), colaborador: "", funcao_id: "", funcao_nome: "" }]
    });
  }, si = (a, t, i) => {
    const r = [...m.items];
    if (t === "funcao_id") {
      const s = ta.find((c) => c.id === i);
      r[a] = { ...r[a], [t]: i, funcao_nome: s?.nome_funcao || "" };
    } else
      r[a] = { ...r[a], [t]: i };
    $({ ...m, items: r });
  }, Ns = async (a, t, i, r) => {
    if (!m.agente_id) {
      I.error("Selecione um agente");
      return;
    }
    const s = Et.find((k) => k.id === m.agente_id), c = (m.tipo_agente || "").toLowerCase(), l = c.includes("f\xEDsi") || c.includes("fisi"), n = Fi(m.agente_nome || "", m.tipo_agente || "", m.tipo_avaliacao || ""), p = !n && (m.tipo_avaliacao === "qualitativa" || c.includes("biol\xF3gic") || c.includes("biologic") || c.includes("qu\xEDmicos - qualitat") || c.includes("quimicos - qualitat") || c.includes("radia\xE7\xE3o n\xE3o ionizante") || c.includes("radiacao nao ionizante") || c.includes("frio"));
    let u = m.items, h = m.resultados_detalhados, D = m.resultados_componentes || [], B = m.resultados_vibracao || [], F = m.resultados_calor || [];
    const A = $t(m.agente_nome || "");
    if (Pt(m.agente_nome || "")) {
      if (r && (F = r), !F || F.length === 0) {
        I.error("Adicione ao menos um resultado de calor");
        return;
      }
      if (F.some((k) => !k.colaborador || !k.funcao_id)) {
        I.error("Preencha colaborador e fun\xE7\xE3o em todos os registros");
        return;
      }
      u = F.map((k, Y) => ({
        id: aa && Y === 0 ? aa : crypto.randomUUID(),
        colaborador: k.colaborador,
        funcao_id: k.funcao_id,
        funcao_nome: k.funcao_nome
      }));
    } else if (A) {
      if (i && (B = i), !B || B.length === 0) {
        I.error("Adicione ao menos um resultado de vibra\xE7\xE3o");
        return;
      }
      if (B.some((k) => !k.colaborador || !k.funcao_id)) {
        I.error("Preencha colaborador e fun\xE7\xE3o em todos os registros");
        return;
      }
      u = B.map((k, Y) => ({
        id: aa && Y === 0 ? aa : crypto.randomUUID(),
        colaborador: k.colaborador,
        funcao_id: k.funcao_id,
        funcao_nome: k.funcao_nome
      }));
    } else if (n) {
      if (t && (D = t), !D || D.length === 0) {
        I.error("Adicione ao menos uma fun\xE7\xE3o com componentes avaliados");
        return;
      }
      if (D.some((k) => !k.colaborador || !k.funcao_id || !k.componentes?.length)) {
        I.error("Preencha colaborador, fun\xE7\xE3o e ao menos um componente em cada linha");
        return;
      }
      u = D.map((k, Y) => ({
        id: aa && Y === 0 ? aa : crypto.randomUUID(),
        colaborador: k.colaborador,
        funcao_id: k.funcao_id,
        funcao_nome: k.funcao_nome
      }));
    } else if (p) {
      if (!m.descricao_tecnica?.trim()) {
        I.error("Preencha a Descri\xE7\xE3o da Avalia\xE7\xE3o T\xE9cnica");
        return;
      }
      if (m.items.some((k) => !k.colaborador || !k.funcao_id)) {
        I.error("Preencha todos os colaboradores e fun\xE7\xF5es na Se\xE7\xE3o 1");
        return;
      }
      h = [];
    } else if (l) {
      if (a && (h = a), !h || h.length === 0) {
        I.error("Adicione ao menos um resultado");
        return;
      }
      if (h.some((k) => !k.colaborador || !k.funcao_id || !k.resultado || !k.unidade_resultado_id)) {
        I.error("Preencha todos os campos obrigat\xF3rios nos resultados");
        return;
      }
      u = h.map((k, Y) => ({
        id: aa && Y === 0 ? aa : crypto.randomUUID(),
        colaborador: k.colaborador,
        funcao_id: k.funcao_id,
        funcao_nome: k.funcao_nome
      }));
    } else if (m.items.some((k) => !k.colaborador || !k.funcao_id)) {
      I.error("Preencha todos os colaboradores e fun\xE7\xF5es na Se\xE7\xE3o 1");
      return;
    }
    if (!m.parecer_tecnico?.trim()) {
      I.error("Preencha o parecer t\xE9cnico antes de finalizar este risco."), document.getElementById("secao-7-parecer")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!m.aposentadoria_especial) {
      I.error("Selecione a conclus\xE3o sobre aposentadoria especial."), document.getElementById("secao-7-parecer")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const pe = {
      setor_id: Ne.id,
      setor_nome: Ne.nome_setor,
      tipo_avaliacao: m.tipo_avaliacao,
      tipo_agente: m.tipo_agente,
      agente_id: m.agente_id,
      agente_nome: s?.nome || "",
      codigo_esocial: m.codigo_esocial,
      descricao_esocial: m.descricao_esocial,
      propagacao: m.propagacao,
      tipo_exposicao: m.tipo_exposicao,
      fonte_geradora: m.fonte_geradora,
      danos_saude: m.danos_saude,
      medidas_controle: m.medidas_controle,
      descricao_tecnica: m.descricao_tecnica,
      tecnica_id: m.tecnica_id,
      equipamento_id: m.equipamento_id,
      resultado: m.resultado,
      unidade_resultado_id: m.unidade_resultado_id,
      limite_tolerancia: m.limite_tolerancia,
      unidade_limite_id: m.unidade_limite_id,
      resultados_detalhados: h,
      resultados_componentes: D,
      resultados_vibracao: B,
      resultados_calor: F,
      epi_id: Ee.epi_id,
      epi_epc_id: m.epi_epc_id || "",
      epi_ca: Ee.epi_ca,
      epi_atenuacao: Ee.epi_atenuacao,
      epi_eficaz: Ee.epi_eficaz,
      epc_id: Ee.epc_id,
      epc_eficaz: Ee.epc_eficaz,
      funcoes_ges: m.funcoes_ges,
      data_avaliacao: m.data_avaliacao,
      equipamentos_avaliacao: m.equipamentos_avaliacao,
      tempo_coleta: m.tempo_coleta,
      unidade_tempo_coleta: m.unidade_tempo_coleta,
      parecer_tecnico: m.parecer_tecnico,
      aposentadoria_especial: m.aposentadoria_especial,
      nen_calc: m.nen_calc,
      quimico_calc: m.quimico_calc
    }, fe = u.map((k) => {
      const Y = (_a) => _a?.id === k.id ? !0 : za(_a) === za(k);
      return {
        ...pe,
        id: k.id,
        items: [k],
        resultados_detalhados: (h || []).filter(Y),
        resultados_componentes: (D || []).filter(Y),
        resultados_vibracao: (B || []).filter(Y),
        resultados_calor: (F || []).filter(Y)
      };
    });
    try {
      if (w && u.length > 0) {
        const ia = u.map((Z) => ({
          empresa_id: w,
          setor_id: Ne.id,
          funcao_id: Z.funcao_id,
          agente_id: m.agente_id,
          colaborador_nome: Z.colaborador || "",
          parecer_tecnico: m.parecer_tecnico,
          aposentadoria_especial: m.aposentadoria_especial
        })), d = _ === "insalubridade" ? "ltcat" : _, { error: R } = await X.from("ltcat_pareceres").upsert(
          ia.map((Z) => ({ ...Z, tipo_documento: d })),
          { onConflict: "empresa_id,setor_id,funcao_id,agente_id,colaborador_nome" }
        );
        if (R) throw new Error(R.message);
      }
      const k = ie, Y = (m.funcoes_ges || "").trim();
      let _a = [];
      aa ? (_a = ie.flatMap((ia) => ia.id === aa ? fe : Y && ia.setor_id === Ne.id ? { ...ia, funcoes_ges: Y } : [ia]), oa(_a)) : (_a = [...Y ? ie.map((d) => d.setor_id === Ne.id ? { ...d, funcoes_ges: Y } : d) : ie, ...fe], oa(_a));
      const Aa = await Ia(!0, { riscos: _a, step: 2 }, !0);
      if (Aa === "failed") {
        oa(k);
        return;
      }
      Aa === "confirmed" ? I.success("Risco finalizado com sucesso!") : I.info("Avalia\xE7\xE3o protegida neste dispositivo. A confirma\xE7\xE3o no banco continua automaticamente."), ut(!1), jo(!1), Go(!1), Qo(!1), Ko(!1), Mn(), Ce(2);
    } catch (k) {
      I.error(k instanceof Error ? k.message : "Erro ao salvar avalia\xE7\xE3o");
    }
  }, wc = (a) => {
    ss(a), jn([]), yt(!0);
  }, Ss = async () => {
    if (!Nt || ja.length === 0) return;
    const a = ie, t = new Set(ze.current);
    ja.forEach((r) => ze.current.add(r));
    const i = ie.map((r) => {
      if (r.id === Nt.id) {
        const s = r.items.filter((l) => !ja.includes(l.id)), c = (l) => l?.filter((n) => !ja.includes(n.id)) || [];
        return {
          ...r,
          items: s,
          resultados_calor: c(r.resultados_calor),
          resultados_vibracao: c(r.resultados_vibracao),
          resultados_componentes: c(r.resultados_componentes),
          resultados_detalhados: c(r.resultados_detalhados)
        };
      }
      return r;
    }).filter((r) => r.items.length > 0);
    oa(i);
    try {
      const r = await Ia(!0, { riscos: i }, !0);
      if (r === "failed") throw new Error("O banco n\xE3o confirmou a exclus\xE3o.");
      yt(!1), r === "confirmed" ? I.success("Itens removidos com sucesso") : I.info("Exclus\xE3o protegida neste dispositivo e aguardando confirma\xE7\xE3o do banco.");
    } catch (r) {
      ze.current = t, oa(a), I.error(r instanceof Error ? r.message : "Erro ao excluir avalia\xE7\xE3o");
    }
  }, Cs = () => te === 0 ? !!w : !0, qs = () => {
    const a = m.resultados_componentes?.length ? m.resultados_componentes : [{ id: crypto.randomUUID(), colaborador: "", funcao_id: "", funcao_nome: "", componentes: [] }];
    ya(a), Go(!0);
  }, Is = async () => {
    let a = m.resultados_detalhados || [];
    if (aa && N && Ne?.id)
      try {
        const { data: i } = await X.from("ltcat_avaliacoes").select("id").eq("documento_id", N).eq("setor_id", Ne.id).eq("agente_id", m.agente_id || "").eq("tipo_avaliacao", m.tipo_avaliacao || "").eq("tipo_agente", m.tipo_agente || ""), r = (i || []).map((s) => s.id);
        if (r.length) {
          const { data: s } = await X.from("ltcat_av_resultados").select("*").in("avaliacao_id", r).order("ordem", { ascending: !0 });
          if (s && s.length) {
            const c = Array.from(new Set(s.map((n) => n.funcao_id).filter(Boolean))), l = /* @__PURE__ */ new Map();
            if (c.length) {
              const { data: n } = await X.from("funcoes").select("id, nome_funcao").in("id", c);
              (n || []).forEach((p) => l.set(p.id, p.nome_funcao));
            }
            a = s.map((n) => Vt({
              ...n,
              resultado: n.resultado != null ? String(n.resultado) : "",
              limite_tolerancia: n.limite_tolerancia != null ? String(n.limite_tolerancia) : "",
              dose_percentual: n.dose_percentual != null ? String(n.dose_percentual) : "",
              funcao_nome: l.get(n.funcao_id) || ""
            }, de)), $((n) => ({ ...n, resultados_detalhados: a }));
          }
        }
      } catch (i) {
        console.warn("[openResultadosModal] re-fetch falhou:", i);
      }
    const t = a.length ? a.map((i) => Vt(i, de)) : [{ id: crypto.randomUUID(), data_avaliacao: "", colaborador: "", funcao_id: "", funcao_nome: "", componente_avaliado: "", dose_percentual: "", resultado: "", unidade_resultado_id: "", limite_tolerancia: "", unidade_limite_id: "", cod_gfip: "" }];
    Oe(t), jo(!0);
  };
  Oa(() => {
    !Gt || De.length === 0 || de.length === 0 || Oe((a) => {
      const t = a.map((r) => Vt(r, de));
      return t.some((r, s) => JSON.stringify(r) !== JSON.stringify(a[s])) ? t : a;
    });
  }, [Gt, de, Oe]);
  const As = () => {
    const a = m.resultados_vibracao?.length ? m.resultados_vibracao : [{ id: crypto.randomUUID(), data_avaliacao: "", colaborador: "", funcao_id: "", funcao_nome: "", equipamento_avaliado: "", tempo_coleta: "", tempo_exposicao: "", metodologia_utilizada: "", cod_gfip: "", aren_resultado: "", aren_unidade_id: "", aren_limite: "", aren_limite_unidade_id: "", vdvr_resultado: "", vdvr_unidade_id: "", vdvr_limite: "", vdvr_limite_unidade_id: "" }];
    Ke(a), Qo(!0);
  }, Es = () => {
    const a = {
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
      cod_gfip: ""
    }, t = m.resultados_calor?.length ? m.resultados_calor : [a];
    La(t), Ko(!0);
  }, _n = () => {
    const a = new Set(ie.map((d) => d.setor_id)), t = Ei(Be.filter((d) => a.has(d.id))).map((d) => d.id), i = ma.find((d) => d.id === w), r = ds || {}, s = (d) => r?.[d] ?? i?.[d] ?? "", c = (d) => d ? Qe(d) : "", l = (d, R, Z, se) => Jt.find(
      (he) => he.setor_id === Z && he.agente_id === se && he.funcao_id === R && (he.colaborador_nome === d || !d)
    ), n = (d, R) => {
      const Z = Lo.find((he) => he.id === d)?.nome || "", se = Lo.find((he) => he.id === R)?.nome || "";
      return { epi_nome: Z, epc_nome: se };
    }, p = t.map((d) => {
      const R = ie.filter((xe) => xe.setor_id === d), Z = Be.find((xe) => xe.id === d), se = (xe) => `${xe.agente_id}|${xe.tipo_avaliacao}`, He = Array.from(new Set(R.map(se))).map((xe) => {
        const ne = R.filter((y) => se(y) === xe), j = ne[0], oo = j.agente_id, Da = Jt.find(
          (y) => y.agente_id === oo && y.setor_id === d
        ), bo = ne.flatMap((y) => [
          ...y.resultados_detalhados || [],
          ...y.resultados_componentes || [],
          ...y.resultados_vibracao || [],
          ...y.resultados_calor || []
        ]), ho = j.parecer_tecnico || bo.find((y) => y?.parecer_tecnico)?.parecer_tecnico || Da?.parecer_tecnico || "", to = j.aposentadoria_especial || bo.find((y) => y?.aposentadoria_especial)?.aposentadoria_especial || Da?.aposentadoria_especial || "", ve = (() => {
          const y = /* @__PURE__ */ new Set(), ge = [];
          return ne.forEach((_e) => {
            (_e.equipamentos_avaliacao || []).forEach((ee) => {
              const Fa = ee.nome_equipamento || "", Ma = ee.serie_equipamento || "", Wa = `${Fa}|${Ma}`;
              !Fa && !Ma || y.has(Wa) || (y.add(Wa), ge.push({
                agente_nome: ee.agente_nome || _e.agente_nome || "",
                nome: Fa,
                nome_equipamento: Fa,
                numero_serie: Ma,
                serie_equipamento: Ma,
                marca_modelo: ee.modelo_equipamento || "",
                modelo_equipamento: ee.modelo_equipamento || "",
                data_avaliacao: ee.data_avaliacao ? Qe(ee.data_avaliacao) : "",
                data_calibracao: ee.data_calibracao ? Qe(ee.data_calibracao) : ""
              }));
            });
          }), ge;
        })();
        ve.length > 0 && console.log(`\u{1F527} [LTCAT] EQUIPAMENTOS (${j.agente_nome}):`, ve);
        const ga = (y, ge) => {
          const _e = ta.find((ee) => ee.id === ge);
          return {
            ...y,
            cbo_codigo: _e?.cbo_codigo || "",
            cbo_descricao: _e?.cbo_descricao || "",
            descricao_atividades: _e?.descricao_atividades || "",
            descricao_atividade: _e?.descricao_atividades || "",
            // alias
            equipamentos_avaliacao: ve,
            equipamentos: ve
          };
        }, fa = ne.flatMap((y) => {
          const ge = de.find((f) => f.id === y.equipamento_id), _e = Me(ge), ee = {
            ...Mt(y, y, Ca),
            setor: Z?.nome_setor || "",
            agente_nome: y.agente_nome || "",
            tipo: y.tipo_agente || "",
            tipo_agente: y.tipo_agente || "",
            // Equipamento vinculado ao risco (modal "Avaliação de Risco por Setor")
            equipamento: _e,
            // Nome do equipamento — disponível em qualquer bloco de agente ({{#is_ruido}}, {{#is_calor}}, ...)
            nome_equipamento: _e || ve[0]?.nome_equipamento || ""
          }, { epi_nome: Fa, epc_nome: Ma } = n(y.epi_id, y.epc_id), Wa = (f) => {
            const ae = l(f.colaborador, f.funcao_id, d, oo), Ue = parseFloat(f.resultado || f.exposicao), je = parseFloat(f.limite_tolerancia || f.aren_limite), sa = !isNaN(Ue) && !isNaN(je) && je > 0, io = parseFloat(f.aren_resultado), yo = parseFloat(f.aren_limite), Ja = parseFloat(f.vdvr_resultado), No = parseFloat(f.vdvr_limite), Fo = !isNaN(io) && !isNaN(yo) && yo > 0 && io > yo, Ie = !isNaN(Ja) && !isNaN(No) && No > 0 && Ja > No, Mo = !isNaN(io) || !isNaN(Ja) ? Fo || Ie ? "Nocivo" : "Seguro" : "", Ge = zi(f), va = parseFloat(
              String(f.ibutg_limite ?? f.limite_tolerancia_calor ?? f.limite_tolerancia ?? "").replace(",", ".")
            ), so = isFinite(Ge) && Ge > 0 && isFinite(va) && va > 0 ? Ge <= va ? "Seguro" : "Nocivo" : "", ce = f.situacao || Mo || so || (sa ? Ue <= je ? "Segura" : "Nocivo" : ""), Ta = ta.find((L) => L.id === f.funcao_id), Oo = f.equipamento_id ? de.find((L) => L.id === f.equipamento_id) : null, co = (Oo ? Me(Oo) : "") || f.equipamento_nome || f.nome_equipamento || ee.nome_equipamento || "";
            return {
              ...ee,
              nome_equipamento: co,
              equipamento: co || ee.equipamento || "",
              colaborador: f.colaborador || "",
              funcao: f.funcao_nome || Ta?.nome_funcao || "",
              nome_funcao: f.funcao_nome || Ta?.nome_funcao || "",
              cbo_codigo: Ta?.cbo_codigo || "",
              cbo_descricao: Ta?.cbo_descricao || "",
              descricao_atividades: Ta?.descricao_atividades || "",
              descricao_atividade: Ta?.descricao_atividades || "",
              // alias para template
              equipamentos_avaliacao: ve,
              equipamentos: ve,
              data_avaliacao: f.data_avaliacao ? Qe(f.data_avaliacao) : "",
              componente_avaliado: f.componente_avaliado || f.componente || f.nome_componente || "",
              componente: f.componente_avaliado || f.componente || f.nome_componente || "",
              dose_percentual: f.dose_percentual || "",
              resultado: f.resultado || f.aren_resultado || (isFinite(Ge) && Ge > 0 ? String(f.ibutg_resultado ?? f.ibutg_medido ?? f.exposicao ?? "") : "") || "",
              unidade_resultado: V.find((L) => L.id === (f.unidade_resultado_id || f.aren_unidade_id))?.simbolo || (isFinite(Ge) && Ge > 0 ? "\xB0C" : ""),
              unidade: V.find((L) => L.id === (f.unidade_resultado_id || f.aren_unidade_id))?.simbolo || (isFinite(Ge) && Ge > 0 ? "\xB0C" : ""),
              limite_tolerancia: f.limite_tolerancia || f.aren_limite || (f.ibutg_limite != null ? String(f.ibutg_limite) : "") || "",
              unidade_limite: V.find((L) => L.id === (f.unidade_limite_id || f.aren_limite_unidade_id))?.simbolo || (isFinite(va) && va > 0 ? "\xB0C" : ""),
              situacao: ce,
              cod_gfip: f.cod_gfip || "",
              codigo_gfip: f.cod_gfip || "",
              tempo_coleta: f.tempo_coleta || y.tempo_coleta || "",
              unidade_tempo_coleta: f.unidade_tempo_coleta || y.unidade_tempo_coleta || "",
              metodologia_utilizada: f.metodologia_utilizada || Ca.find((L) => L.id === y.tecnica_id)?.nome || "",
              metodologia: f.metodologia_utilizada || Ca.find((L) => L.id === y.tecnica_id)?.nome || "",
              // alias curto
              descricao_avaliacao: f.descricao_avaliacao || f.descricao_tecnica || y.descricao_tecnica || "",
              parecer_tecnico: f.parecer_tecnico || ae?.parecer_tecnico || "",
              aposentadoria_especial: f.aposentadoria_especial || ae?.aposentadoria_especial || "",
              epi_nome: Fa,
              epc_nome: Ma,
              // Nº Série do Equipamento (Cadastro de Resultados / Calor)
              ...(() => {
                const L = de.find((Co) => Co.id === f.equipamento_id), Fe = f.serie_equipamento || f.numero_serie || f.numero_serie_equipamento || L?.equipamentos_ho_registros?.[0]?.numero_serie || L?.certificado || "";
                return {
                  numero_serie_equipamento: Fe,
                  serie_equipamento: Fe,
                  numero_serie: Fe,
                  n_serie_equipamento: Fe
                };
              })(),
              // Vibração fields
              equipamento_avaliado: f.equipamento_avaliado || "",
              aren_resultado: f.aren_resultado || "",
              aren_unidade: V.find((L) => L.id === f.aren_unidade_id)?.simbolo || "",
              aren_limite: f.aren_limite || "",
              aren_limite_unidade: V.find((L) => L.id === f.aren_limite_unidade_id)?.simbolo || "",
              vdvr_resultado: f.vdvr_resultado || "",
              vdvr_unidade: V.find((L) => L.id === f.vdvr_unidade_id)?.simbolo || "",
              vdvr_limite: f.vdvr_limite || "",
              vdvr_limite_unidade: V.find((L) => L.id === f.vdvr_limite_unidade_id)?.simbolo || "",
              // Vibração — aliases conforme spec do template
              resultado_aren: f.aren_resultado || "",
              unidade_aren: V.find((L) => L.id === f.aren_unidade_id)?.simbolo || "",
              limite_aren: f.aren_limite || "",
              unidade_limite_aren: V.find((L) => L.id === f.aren_limite_unidade_id)?.simbolo || "",
              resultado_vdvr: f.vdvr_resultado || "",
              unidade_vdvr: V.find((L) => L.id === f.vdvr_unidade_id)?.simbolo || "",
              limite_vdvr: f.vdvr_limite || "",
              unidade_limite_vdvr: V.find((L) => L.id === f.vdvr_limite_unidade_id)?.simbolo || "",
              // Calor fields (modal específico)
              tipo_atividade: f.tipo_atividade || f.atividade_avaliada || "",
              local_avaliado: f.local_avaliado || f.local_atividade || "",
              local_atividade: f.local_atividade || f.local_avaliado || "",
              atividade_avaliada: f.atividade_avaliada || f.tipo_atividade || "",
              taxa_metabolica: f.taxa_metabolica || "",
              tempo_exposicao: f.tempo_exposicao || "",
              equipamento_utilizado: (() => {
                const L = de.find((Fe) => Fe.id === f.equipamento_id);
                return Me(L) || f.equipamento_nome || "";
              })(),
              // IBUTG por avaliação
              // IBUTG por avaliação — aceita valor do cálculo IBUTG OU do campo
              // "Exposição" do formulário (fallbacks encadeados).
              ...(() => {
                const L = ic(f), Fe = L.ibutg_resultado, Co = L.ibutg_limite, Ft = V.find((hn) => hn.id === (f.unidade_exposicao_id || f.unidade_resultado_id))?.simbolo || (Fe ? "\xB0C" : ""), dt = V.find((hn) => hn.id === (f.unidade_limite_calor_id || f.unidade_limite_id))?.simbolo || (Co ? "\xB0C" : "");
                return {
                  ibutg_resultado: Fe,
                  ibutg_medido: Fe,
                  ibutg_limite: Co,
                  ibutg_tipo: L.ibutg_tipo,
                  ibutg_com_carga_solar: L.ibutg_com_carga_solar,
                  ibutg_sem_carga_solar: L.ibutg_sem_carga_solar,
                  ...Fe && L.situacao ? { situacao: L.situacao } : {},
                  tbn_valores: f.tbn_valores || "",
                  tg_valores: f.tg_valores || "",
                  tbs_valores: f.tbs_valores || "",
                  exposicao: Fe || f.exposicao || f.resultado || "",
                  unidade_exposicao: Ft,
                  resultado_calor: Fe || f.resultado_calor || f.exposicao || f.resultado || "",
                  unidade_resultado_calor: Ft,
                  limite_tolerancia_calor: Co || f.limite_tolerancia_calor || f.limite_tolerancia || "",
                  unidade_limite_calor: dt
                };
              })(),
              m_kcal_h: f.m_kcal_h != null ? String(f.m_kcal_h) : "",
              descricao_atividade_calor: f.descricao_atividade || ""
            };
          };
          if (y.resultados_calor?.length) return y.resultados_calor.map(Wa);
          if (y.resultados_vibracao?.length) return y.resultados_vibracao.map(Wa);
          if (y.resultados_componentes?.length) {
            const f = [];
            return y.resultados_componentes.forEach((ae) => {
              const Ue = (ae.componentes || []).map((ce) => {
                const Ta = V.find((dt) => dt.id === ce.unidade_resultado_id)?.simbolo || "", Oo = V.find((dt) => dt.id === ce.unidade_limite_id)?.simbolo || "", co = parseFloat(String(ce.resultado).replace(",", ".")), L = parseFloat(String(ce.limite_tolerancia).replace(",", "."));
                let Fe = ce.situacao || "";
                !Fe && !isNaN(co) && !isNaN(L) && L > 0 && (Fe = co > L ? "Nocivo" : "Seguro");
                const Co = ce.resultado != null ? String(ce.resultado) : "", Ft = ce.limite_tolerancia != null ? String(ce.limite_tolerancia) : "";
                return {
                  componente_avaliado: ce.componente || ce.nome_componente || "",
                  resultado: Co,
                  limite_tolerancia: Ft,
                  unidade: Ta,
                  unidade_resultado: Ta,
                  unidade_limite: Oo,
                  situacao: Fe,
                  codigo_gfip: ce.cod_gfip || ae.cod_gfip || "",
                  cod_gfip: ce.cod_gfip || ae.cod_gfip || "",
                  amostrador: ce.amostrador || ae.amostrador || ""
                };
              }), je = l(ae.colaborador, ae.funcao_id, d, oo), sa = ta.find((ce) => ce.id === ae.funcao_id), io = ae.data_avaliacao ? Qe(ae.data_avaliacao) : "", yo = de.find((ce) => ce.id === y.equipamento_id), Ja = Me(yo), No = {
                ...ee,
                colaborador: ae.colaborador || "",
                funcao: ae.funcao_nome || sa?.nome_funcao || "",
                nome_funcao: ae.funcao_nome || sa?.nome_funcao || "",
                cbo_codigo: sa?.cbo_codigo || "",
                cbo_descricao: sa?.cbo_descricao || "",
                descricao_atividades: sa?.descricao_atividades || "",
                descricao_atividade: sa?.descricao_atividades || "",
                equipamentos_avaliacao: ve,
                equipamentos: ve,
                // Loop dos componentes pertencentes a esta avaliação (rc atual)
                componentes_amostra: Ue,
                // Equipamento do risco (modal "Avaliação de Risco por Setor")
                equipamento: Ja,
                data_avaliacao: io,
                descricao_avaliacao: ae.descricao_avaliacao || ae.descricao_tecnica || y.descricao_tecnica || "",
                dose_percentual: "",
                parecer_tecnico: ae.parecer_tecnico || je?.parecer_tecnico || "",
                aposentadoria_especial: ae.aposentadoria_especial || je?.aposentadoria_especial || "",
                numero_serie_bomba_amostragem: ae.numero_serie_bomba || "",
                numero_serie_bomba: ae.numero_serie_bomba || "",
                amostrador: ae.amostrador || (ae.componentes || []).find((ce) => ce?.amostrador)?.amostrador || "",
                epi_nome: Fa,
                epc_nome: Ma,
                equipamento_avaliado: "",
                aren_resultado: "",
                aren_unidade: "",
                aren_limite: "",
                aren_limite_unidade: "",
                vdvr_resultado: "",
                vdvr_unidade: "",
                vdvr_limite: "",
                vdvr_limite_unidade: "",
                local_avaliado: "",
                atividade_avaliada: "",
                taxa_metabolica: "",
                resultado_calor: "",
                unidade_resultado_calor: "",
                limite_tolerancia_calor: "",
                unidade_limite_calor: ""
              }, Fo = ae.componentes || [], Ie = Fo[0] || {}, So = V.find((ce) => ce.id === Ie.unidade_resultado_id)?.simbolo || "", Mo = V.find((ce) => ce.id === Ie.unidade_limite_id)?.simbolo || "", Ge = parseFloat(String(Ie.resultado).replace(",", ".")), va = parseFloat(String(Ie.limite_tolerancia).replace(",", "."));
              let so = Ie.situacao || ae.situacao || "";
              !so && !isNaN(Ge) && !isNaN(va) && va > 0 && (so = Ge > va ? "Nocivo" : "Seguro"), Fo.some((ce) => String(ce.situacao || "").toLowerCase() === "nocivo") && (so = "Nocivo"), f.push({
                ...No,
                componente_avaliado: Ie.componente || Ie.nome_componente || ae.componente || "",
                componente: Ie.componente || Ie.nome_componente || ae.componente || "",
                resultado: Ie.resultado != null ? String(Ie.resultado) : "",
                unidade_resultado: So,
                unidade: So,
                limite_tolerancia: Ie.limite_tolerancia != null ? String(Ie.limite_tolerancia) : "",
                unidade_limite: Mo,
                situacao: so,
                cod_gfip: Ie.cod_gfip || ae.cod_gfip || "",
                codigo_gfip: Ie.cod_gfip || ae.cod_gfip || ""
              });
            }), f;
          }
          return y.resultados_detalhados?.length ? y.resultados_detalhados.map(Wa) : y.items.map((f) => {
            const ae = l(f.colaborador, f.funcao_id, d, oo), Ue = ta.find((je) => je.id === f.funcao_id);
            return {
              ...ee,
              colaborador: f.colaborador || "",
              funcao: f.funcao_nome || Ue?.nome_funcao || "",
              nome_funcao: f.funcao_nome || Ue?.nome_funcao || "",
              cbo_codigo: Ue?.cbo_codigo || "",
              cbo_descricao: Ue?.cbo_descricao || "",
              descricao_atividades: Ue?.descricao_atividades || "",
              descricao_atividade: Ue?.descricao_atividades || "",
              equipamentos_avaliacao: ve,
              equipamentos: ve,
              data_avaliacao: Qe(y.data_avaliacao),
              componente_avaliado: f.componente_avaliado || "",
              descricao_avaliacao: f.descricao_avaliacao || y.descricao_tecnica || y.descricao_avaliacao || ee.descricao_avaliacao || "",
              dose_percentual: "",
              resultado: y.resultado || "",
              unidade_resultado: V.find((je) => je.id === y.unidade_resultado_id)?.simbolo || "",
              unidade: V.find((je) => je.id === y.unidade_resultado_id)?.simbolo || "",
              limite_tolerancia: y.limite_tolerancia || "",
              unidade_limite: V.find((je) => je.id === y.unidade_limite_id)?.simbolo || "",
              situacao: f.situacao || "",
              cod_gfip: "",
              parecer_tecnico: f.parecer_tecnico || y.parecer_tecnico || ae?.parecer_tecnico || "",
              aposentadoria_especial: f.aposentadoria_especial || y.aposentadoria_especial || ae?.aposentadoria_especial || "",
              epi_nome: Fa,
              epc_nome: Ma,
              equipamento_avaliado: "",
              aren_resultado: "",
              aren_unidade: "",
              aren_limite: "",
              aren_limite_unidade: "",
              vdvr_resultado: "",
              vdvr_unidade: "",
              vdvr_limite: "",
              vdvr_limite_unidade: "",
              local_avaliado: "",
              atividade_avaliada: "",
              taxa_metabolica: "",
              resultado_calor: "",
              unidade_resultado_calor: "",
              limite_tolerancia_calor: "",
              unidade_limite_calor: ""
            };
          });
        }), S = Array.from(new Set(ne.map((y) => y.epi_id).filter(Boolean))).map((y) => {
          const ge = Lo.find((ee) => ee.id === y), _e = ne.find((ee) => ee.epi_id === y);
          return {
            nome: ge?.nome || "EPI",
            epi_nome: ge?.nome || "EPI",
            ca: _e?.epi_ca || "",
            epi_ca: _e?.epi_ca || "",
            atenuacao: _e?.epi_atenuacao || "",
            epi_atenuacao: _e?.epi_atenuacao || "",
            eficaz: _e?.epi_eficaz || "",
            epi_eficaz: _e?.epi_eficaz || ""
          };
        }), G = Array.from(new Set(ne.map((y) => y.epc_id).filter(Boolean))).map((y) => {
          const ge = Lo.find((ee) => ee.id === y), _e = ne.find((ee) => ee.epc_id === y);
          return {
            nome: ge?.nome || "EPC",
            epc_nome: ge?.nome || "EPC",
            eficaz: _e?.epc_eficaz || "",
            epc_eficaz: _e?.epc_eficaz || ""
          };
        }), ue = (j.tipo_agente || "").toUpperCase(), Te = (j.agente_nome || "").toLowerCase().trim(), O = (j.agente_nome || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(), Le = ["ruido", "calor", "vibracao", "radiacao nao ionizante", "frio", "umidade", "pressao"], P = ["poeira", "vapor", "fumo", "nevoa", "neblina", "gas", "gases", "solvente", "silica", "benzeno", "cimento", "hidrocarboneto"], qe = ue.includes("QUIMI") || ue.includes("QU\xCDMI"), le = ue.includes("FISI") || ue.includes("F\xCDSI"), Ra = ue.includes("BIOLOG") || ue.includes("BIOL\xD3G"), Ea = le || Le.some((y) => O.includes(y)), wa = qe || P.some((y) => O.includes(y)), no = Ra || O.includes("biolog") || O.includes("virus") || O.includes("bacter") || O.includes("fung"), bn = Ai(j.agente_nome), Ro = ne.some((y) => (y.resultados_calor || []).length > 0), Fs = O.includes("calor") || Te.includes("calor") || Ro, Ms = Te.includes("vibra"), Os = Ba(j.agente_nome || ""), zs = Po(j.agente_nome || ""), Bs = O.includes("hidroxido de sodio") || O.includes("hidroxido sodio") || O.includes("soda caustica") || O.replace(/\s/g, "").includes("naoh"), mi = String(j.tipo_avaliacao || "").toLowerCase(), xo = String(j.tipo_agente || "").toLowerCase(), rt = mi.includes("qualitativ") || xo.includes("biol\xF3gic") || xo.includes("biologic") || xo.includes("qu\xEDmicos - qualitat") || xo.includes("quimicos - qualitat") || xo.includes("radia\xE7\xE3o n\xE3o ionizante") || xo.includes("radiacao nao ionizante") || xo.includes("frio") || O.includes("frio") || O.includes("umidade"), ui = !rt && mi.includes("quantitativ"), pi = rt && (qe || wa), _i = rt && (Ra || no), gi = rt && (le || Ea);
        console.log("\u{1F3A8} [LTCAT] AGENTE NORMALIZADO:", O, { is_agente_fisico: Ea, is_agente_quimico: wa, is_agente_biologico: no });
        const Rt = (fa || []).map((y) => {
          const ge = String(y.situacao || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
          return {
            ...y,
            situacao: y.situacao || "",
            is_nocivo: ge === "nocivo",
            is_seguro: ge === "seguro" || ge === "segura"
          };
        });
        return console.log("\u{1F7E5}\u{1F7E9} [LTCAT] SITUA\xC7\xD5ES:", Rt.map((y) => ({ colab: y.colaborador, situacao: y.situacao, is_nocivo: y.is_nocivo, is_seguro: y.is_seguro }))), {
          agente_nome: j.agente_nome || "",
          tipo_agente: j.tipo_agente || "",
          is_periculosidade: _ === "periculosidade",
          is_insalubridade: _ === "insalubridade",
          is_ltcat: _ === "ltcat",
          is_quimico: qe,
          is_fisico: le,
          is_biologico: Ra,
          is_agente_fisico: Ea,
          is_agente_quimico: wa,
          is_agente_biologico: no,
          normalized_agente_nome: O,
          is_ruido: bn,
          is_calor: Fs,
          is_vibracao: Ms,
          is_vibracao_corpo_inteiro: Os,
          is_vibracao_maos_bracos: zs,
          is_hidroxido_sodio: Bs,
          // Flags automáticas por agente (escalável — ver src/lib/agentFlags.ts)
          ...Ci(j.agente_nome),
          // Fumos/poeiras metálicas exigem avaliação quantitativa com resultado.
          ...qi({
            ...j,
            is_quantitativo: ui,
            avaliacoes: Rt,
            resultados_componentes: ne.flatMap((y) => y.resultados_componentes || [])
          }),
          is_qualitativo: rt,
          is_quantitativo: ui,
          // Blocos condicionais Qualitativa + tipo de agente (mesmo contexto de is_qualitativo)
          is_qualitativo_quimico: pi,
          is_qualitativo_biologico: _i,
          is_qualitativo_fisico: gi,
          // aliases
          is_quimico_qualitativo: pi,
          is_biologico_qualitativo: _i,
          is_fisico_qualitativo: gi,
          tipo_avaliacao: j.tipo_avaliacao || "qualitativa",
          descricao_tecnica: j.descricao_tecnica || "",
          propagacao: j.propagacao || "",
          tipo_exposicao: j.tipo_exposicao || "",
          fonte_geradora: j.fonte_geradora || "",
          danos_saude: j.danos_saude || "",
          medidas_controle: j.medidas_controle || "",
          tecnica: Ca.find((y) => y.id === j.tecnica_id)?.nome || "",
          tecnica_amostragem: Ca.find((y) => y.id === j.tecnica_id)?.nome || "",
          equipamento: (() => {
            const y = de.find((ge) => ge.id === j.equipamento_id);
            return Me(y);
          })(),
          nome_equipamento: (() => {
            const y = de.find((ge) => ge.id === j.equipamento_id);
            return Me(y);
          })(),
          serie_equipamento: de.find((y) => y.id === j.equipamento_id)?.serie_equipamento || "",
          data_calibracao: de.find((y) => y.id === j.equipamento_id)?.data_calibracao ? Qe(de.find((y) => y.id === j.equipamento_id)?.data_calibracao) : "",
          codigo_esocial: j.codigo_esocial || "",
          descricao_esocial: j.descricao_esocial || "",
          // Keep old names as aliases for backwards compat
          esocial_codigo: j.codigo_esocial || "",
          esocial_desc: j.descricao_esocial || "",
          data_avaliacao: j.data_avaliacao ? Qe(j.data_avaliacao) : "",
          funcoes_ges: j.funcoes_ges || "",
          tempo_coleta: j.tempo_coleta || "",
          unidade_tempo_coleta: j.unidade_tempo_coleta || "",
          parecer_tecnico: ho,
          aposentadoria_especial: to,
          ...vi(ne, Rt, Ca),
          avaliacoes: Rt,
          epis: S,
          epcs: G,
          // Loop completo com TODOS os aliases para o template (nome/numero_serie/marca_modelo)
          equipamentos_avaliacao: ve,
          equipamentos: ve,
          tem_equipamentos: ve.length > 0,
          // ---- Variáveis de cálculo (NEN / Dose média / Químicos) ----
          ...(() => {
            const y = ne.flatMap((L) => L.resultados_detalhados || []), ge = ne.flatMap((L) => L.resultados_componentes || []), _e = ne.find((L) => L.nen_calc?.nen_medio != null), ee = ne.find((L) => L.quimico_calc), Fa = _e?.nen_calc?.nen_medio != null ? Number(_e.nen_calc.nen_medio).toFixed(1) : kn(y), Ma = _e?.nen_calc?.dose_media != null ? Number(_e.nen_calc.dose_media).toFixed(2) : Vi(y), Wa = Dn(ge), f = ee?.quimico_calc?.media_concentracao_manual != null && String(ee.quimico_calc.media_concentracao_manual).trim() !== "" ? String(ee.quimico_calc.media_concentracao_manual) : ee?.quimico_calc?.media_concentracao != null ? String(ee.quimico_calc.media_concentracao) : Wa.media_concentracao, ae = ee?.quimico_calc?.media_limite_tolerancia_manual != null && String(ee.quimico_calc.media_limite_tolerancia_manual).trim() !== "" ? String(ee.quimico_calc.media_limite_tolerancia_manual) : ee?.quimico_calc?.media_limite_tolerancia != null ? String(ee.quimico_calc.media_limite_tolerancia) : Wa.media_limite_tolerancia, Ue = Fa || "", sa = ne.flatMap((L) => L.resultados_vibracao || []).filter((L) => Va(L?.tempo_exposicao) > 0), io = Ba(j.agente_nome || ""), yo = Po(j.agente_nome || ""), Ja = sa.length > 1, No = io && Ja ? _o(sa, "aren_resultado", "vci") : null, Fo = io && Ja ? _o(sa, "vdvr_resultado", "vci") : null, Ie = yo && Ja ? _o(sa, "aren_resultado", "vmb") : null, So = (L) => L == null ? "" : L.toFixed(4), Mo = So(No), Ge = So(Fo), va = So(Ie), so = !!(Mo || Ge), ce = !!va, Ta = ne.flatMap((L) => L.resultados_calor || []), { ibutg_medio: Oo, exibir_media_ibutg: co } = Si(Ta);
            return {
              nen_medio: Ue,
              dose_media: Ma || "",
              media_concentracao: f || "",
              media_limite_tolerancia: ae || "",
              componentes_resumo: Rn(ge, V),
              componentes_calculo: $i(ge, V),
              // Controle de exibição da tabela "MÉDIA DOS RESULTADOS"
              // true somente quando houver valor real em nen_medio OU ibutg_medio
              exibir_media_resultados: !!(Ue && String(Ue).trim() !== "") || co || !!(f && String(f).trim() !== "") || !!(ae && String(ae).trim() !== ""),
              // Médias de Vibração (A(8))
              media_vci_aren: Mo,
              media_vci_vdvr: Ge,
              media_vmb_aren: va,
              exibir_media_vibracao_vci: so,
              exibir_media_vibracao_vmb: ce,
              // IBUTG (Calor)
              ibutg_medio: Oo,
              exibir_media_ibutg: co
            };
          })()
        };
      }), We = ta.filter((xe) => xe.setor_id === d).map((xe) => ({
        funcao: xe.nome_funcao || "",
        nome_funcao: xe.nome_funcao || "",
        cbo_codigo: xe.cbo_codigo || "",
        cbo_descricao: xe.cbo_descricao || "",
        descricao_atividades: xe.descricao_atividades || ""
      })), Je = Array.from(
        new Set(R.map((xe) => xe.funcoes_ges).filter(Boolean))
      ).join(", ") || "";
      return {
        setor: Z?.nome_setor || "Setor",
        nome_setor: Z?.nome_setor || "Setor",
        ghe_ges: Z?.ghe_ges || "",
        descricao_ambiente: Z?.descricao_ambiente || "",
        local_trabalho: s("local_trabalho"),
        jornada_trabalho: s("jornada_trabalho"),
        funcoes_ges: Je,
        funcoes: We,
        riscos: He
      };
    }), u = oc, h = tc, D = p.map((d) => {
      const R = (d.riscos || []).filter(h).map((Z) => {
        const se = Array.isArray(Z.avaliacoes) ? Z.avaliacoes.filter(u) : Z.avaliacoes, he = {
          setor: d.setor,
          nome_setor: d.nome_setor,
          ghe_ges: d.ghe_ges,
          descricao_ambiente: d.descricao_ambiente,
          local_trabalho: d.local_trabalho,
          jornada_trabalho: d.jornada_trabalho,
          funcoes_ges: d.funcoes_ges,
          funcoes: d.funcoes,
          // Delimitadores visuais do template: não devem imprimir texto.
          inicio_setor: "",
          fim_setor: ""
        };
        return {
          ...Z,
          avaliacoes: se,
          ...he,
          // Permite {{#riscos}}{{#is_calor}}{{#setores}} … apenas com
          // o setor que realmente possui a avaliação do agente.
          // As flags is_* são copiadas para o setor aninhado para que o
          // escopo automático por agente reconheça o bloco.
          setores: [{
            ...he,
            ...Object.fromEntries(
              Object.entries(Z).filter(([He, We]) => He.startsWith("is_") && We === !0)
            ),
            avaliacoes: se,
            riscos: []
          }]
        };
      });
      return {
        ...d,
        inicio_setor: "",
        fim_setor: "",
        // Flags de agentes existentes no GHE/Setor (true/false)
        ...Ii(R),
        riscos: R
      };
    }).filter((d) => (d.riscos || []).length > 0), B = nc(D), F = (() => {
      const d = /* @__PURE__ */ new Map();
      return D.forEach((R) => {
        (R.riscos || []).forEach((Z) => {
          const se = `${String(Z.agente_nome || "").toLowerCase().trim()}|${Z.tipo_avaliacao}`;
          d.has(se) || d.set(se, { ...Z, setores: [] }), d.get(se).setores.push(Z.setores[0]);
        });
      }), Array.from(d.values());
    })(), A = ie.map((d) => {
      const R = [
        ...d.resultados_detalhados || [],
        ...d.resultados_componentes || [],
        ...d.resultados_vibracao || [],
        ...d.resultados_calor || []
      ], Z = R.find((G) => G?.parecer_tecnico), se = R.find((G) => G?.aposentadoria_especial), he = Jt.find((G) => G.agente_id === d.agente_id), He = d.parecer_tecnico || Z?.parecer_tecnico || he?.parecer_tecnico || "", We = d.aposentadoria_especial || se?.aposentadoria_especial || he?.aposentadoria_especial || "", Je = (d.tipo_agente || "").toUpperCase(), xe = (d.agente_nome || "").toLowerCase().trim(), ne = (d.agente_nome || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(), j = ["ruido", "calor", "vibracao", "radiacao nao ionizante", "frio", "umidade", "pressao"], oo = ["poeira", "vapor", "fumo", "nevoa", "neblina", "gas", "gases", "solvente", "silica", "benzeno", "cimento", "hidrocarboneto"], Da = Je.includes("QUIMI") || Je.includes("QU\xCDMI"), bo = Je.includes("FISI") || Je.includes("F\xCDSI"), ho = Je.includes("BIOLOG") || Je.includes("BIOL\xD3G"), to = Da || oo.some((G) => ne.includes(G)), ve = bo || j.some((G) => ne.includes(G)), ga = ho || ne.includes("biolog") || ne.includes("virus") || ne.includes("bacter") || ne.includes("fung"), fa = (d.tipo_agente || "").toLowerCase(), we = String(d.tipo_avaliacao || "").toLowerCase().includes("qualitativ") || fa.includes("biol\xF3gic") || fa.includes("biologic") || fa.includes("qu\xEDmicos - qualitat") || fa.includes("quimicos - qualitat") || fa.includes("radia\xE7\xE3o n\xE3o ionizante") || fa.includes("radiacao nao ionizante") || fa.includes("frio") || ne.includes("frio") || ne.includes("umidade"), S = !we && String(d.tipo_avaliacao || "").toLowerCase().includes("quantitativ"), oe = (d.items || []).length ? (d.items || []).map((G) => {
        const ue = ta.find((O) => O.id === G.funcao_id), Te = Mt(d, G, Ca);
        return {
          ...Te,
          colaborador: G.colaborador || Te.colaborador || "",
          funcao: G.funcao_nome || ue?.nome_funcao || "",
          nome_funcao: G.funcao_nome || ue?.nome_funcao || "",
          cbo_codigo: ue?.cbo_codigo || "",
          cbo_descricao: ue?.cbo_descricao || "",
          descricao_atividades: ue?.descricao_atividades || "",
          descricao_atividade: ue?.descricao_atividades || "",
          data_avaliacao: Qe(G.data_avaliacao || d.data_avaliacao),
          descricao_avaliacao: Te.descricao_avaliacao || G.descricao_avaliacao || d.descricao_tecnica || d.descricao_avaliacao || "",
          parecer_tecnico: G.parecer_tecnico || He || "",
          aposentadoria_especial: G.aposentadoria_especial || We || "",
          situacao: G.situacao || "",
          resultado: G.resultado || d.resultado || "",
          componente_avaliado: G.componente_avaliado || ""
        };
      }) : R.map((G) => {
        const ue = ta.find((O) => O.id === G.funcao_id), Te = Mt(d, G, Ca);
        return {
          ...Te,
          ...G,
          colaborador: G.colaborador || Te.colaborador || "",
          funcao: G.funcao_nome || ue?.nome_funcao || "",
          nome_funcao: G.funcao_nome || ue?.nome_funcao || "",
          data_avaliacao: Qe(G.data_avaliacao || d.data_avaliacao),
          descricao_avaliacao: Te.descricao_avaliacao || G.descricao_avaliacao || d.descricao_tecnica || d.descricao_avaliacao || "",
          parecer_tecnico: G.parecer_tecnico || He || "",
          aposentadoria_especial: G.aposentadoria_especial || We || ""
        };
      });
      return {
        agente_nome: d.agente_nome || "",
        tipo_agente: d.tipo_agente || "",
        is_periculosidade: _ === "periculosidade",
        is_insalubridade: _ === "insalubridade",
        is_ltcat: _ === "ltcat",
        normalized_agente_nome: ne,
        is_quimico: Da,
        is_fisico: bo,
        is_biologico: ho,
        is_agente_fisico: ve,
        is_agente_quimico: to,
        is_agente_biologico: ga,
        is_ruido: Ai(d.agente_nome),
        is_calor: ne.includes("calor") || (d.resultados_calor || []).length > 0,
        is_vibracao: xe.includes("vibra"),
        is_vibracao_corpo_inteiro: Ba(d.agente_nome || ""),
        is_vibracao_maos_bracos: Po(d.agente_nome || ""),
        is_hidroxido_sodio: ne.includes("hidroxido de sodio") || ne.includes("hidroxido sodio") || ne.includes("soda caustica") || ne.replace(/\s/g, "").includes("naoh"),
        ...Ci(d.agente_nome),
        ...qi({
          ...d,
          is_quantitativo: S,
          avaliacoes: [
            ...d.resultados_detalhados || [],
            ...d.resultados_componentes || []
          ]
        }),
        is_qualitativo: we,
        is_quantitativo: S,
        is_qualitativo_quimico: we && to,
        is_qualitativo_biologico: we && ga,
        is_qualitativo_fisico: we && ve,
        is_quimico_qualitativo: we && to,
        is_biologico_qualitativo: we && ga,
        is_fisico_qualitativo: we && ve,
        tipo_avaliacao: d.tipo_avaliacao || "",
        setor: Be.find((G) => G.id === d.setor_id)?.nome_setor || "",
        ...vi([d], [...oe, ...R.map((G) => Mt(d, G, Ca))], Ca),
        avaliacoes: oe,
        parecer_tecnico: He,
        aposentadoria_especial: We,
        // ---- Variáveis de cálculo (NEN / Dose média / Químicos) ----
        nen_medio: (d.nen_calc?.nen_medio != null ? Number(d.nen_calc.nen_medio).toFixed(1) : kn(d.resultados_detalhados)) || "",
        dose_media: (d.nen_calc?.dose_media != null ? Number(d.nen_calc.dose_media).toFixed(2) : Vi(d.resultados_detalhados)) || "",
        media_concentracao: (d.quimico_calc?.media_concentracao_manual != null && String(d.quimico_calc.media_concentracao_manual).trim() !== "" ? String(d.quimico_calc.media_concentracao_manual) : d.quimico_calc?.media_concentracao != null ? String(d.quimico_calc.media_concentracao) : Dn(d.resultados_componentes).media_concentracao) || "",
        media_limite_tolerancia: (d.quimico_calc?.media_limite_tolerancia_manual != null && String(d.quimico_calc.media_limite_tolerancia_manual).trim() !== "" ? String(d.quimico_calc.media_limite_tolerancia_manual) : d.quimico_calc?.media_limite_tolerancia != null ? String(d.quimico_calc.media_limite_tolerancia) : Dn(d.resultados_componentes).media_limite_tolerancia) || "",
        componentes_resumo: Rn(d.resultados_componentes, V),
        componentes_calculo: $i(d.resultados_componentes, V),
        // Controle de exibição da tabela "MÉDIA DOS RESULTADOS"
        // true quando houver valor real em nen_medio OU médias químicas manuais
        exibir_media_resultados: !!(d.nen_calc?.nen_medio != null ? Number(d.nen_calc.nen_medio).toFixed(1) : kn(d.resultados_detalhados)) || !!(d.quimico_calc?.media_concentracao_manual && String(d.quimico_calc.media_concentracao_manual).trim() !== "") || !!(d.quimico_calc?.media_limite_tolerancia_manual && String(d.quimico_calc.media_limite_tolerancia_manual).trim() !== ""),
        // ---- Médias A(8) — Vibração (consolidado por risco) ----
        ...(() => {
          const ue = (d.resultados_vibracao || []).filter((Ro) => Va(Ro?.tempo_exposicao) > 0), Te = Ba(d.agente_nome || ""), O = Po(d.agente_nome || ""), Le = ue.length > 1, P = Te && Le ? _o(ue, "aren_resultado", "vci") : O && Le ? _o(ue, "aren_resultado", "vmb") : null, qe = Te && Le ? _o(ue, "vdvr_resultado", "vci") : null, le = (Ro) => Ro == null ? "" : Ro.toFixed(4), Ra = Te ? le(P) : "", Ea = Te ? le(qe) : "", wa = O ? le(P) : "", { ibutg_medio: no, exibir_media_ibutg: bn } = Si(d.resultados_calor || []);
          return {
            media_vci_aren: Ra,
            media_vci_vdvr: Ea,
            media_vmb_aren: wa,
            exibir_media_vibracao_vci: !!(Ra || Ea),
            exibir_media_vibracao_vmb: !!wa,
            ibutg_medio: no,
            exibir_media_ibutg: bn
          };
        })()
      };
    }), M = {
      // Empresa
      empresa: i?.razao_social || i?.nome_fantasia || "",
      razao_social: i?.razao_social || "",
      nome_fantasia: i?.nome_fantasia || "",
      cnpj: i?.cnpj || "",
      cnae_principal: i?.cnae_principal || "",
      cnae: i?.cnae_principal || "",
      grau_risco: i?.grau_risco || "",
      endereco: i?.endereco || "",
      numero_funcionarios_fem: (r?.numero_funcionarios_fem ?? i?.numero_funcionarios_fem ?? 0).toString(),
      numero_funcionarios_masc: (r?.numero_funcionarios_masc ?? i?.numero_funcionarios_masc ?? 0).toString(),
      total_funcionarios: (r?.total_funcionarios ?? i?.total_funcionarios ?? 0).toString(),
      jornada_trabalho: s("jornada_trabalho"),
      local_trabalho: s("local_trabalho"),
      // Contrato (lidos da tabela `contratos`; fallback para `empresas` por compatibilidade)
      numero_contrato: s("numero_contrato"),
      cnpj_contratante: s("cnpj_contratante"),
      nome_contratante: s("nome_contratante"),
      vigencia_inicio: c(r?.vigencia_inicio),
      vigencia_fim: c(r?.vigencia_fim),
      escopo_contrato: s("escopo_contrato"),
      // Responsáveis
      gestor_nome: s("gestor_nome"),
      gestor_email: s("gestor_email"),
      gestor_telefone: s("gestor_telefone"),
      fiscal_nome: s("fiscal_nome"),
      fiscal_email: s("fiscal_email"),
      fiscal_telefone: s("fiscal_telefone"),
      preposto_nome: s("preposto_nome"),
      preposto_email: s("preposto_email"),
      preposto_telefone: s("preposto_telefone"),
      // Documento
      responsavel: Jo,
      crea: Zo,
      cargo: Xo,
      data: Eo ? Qe(Eo) : "",
      // Revisões
      revisoes: la.map((d) => ({
        revisao: d.revisao || "",
        data_revisao: d.data_revisao ? Qe(d.data_revisao) : "",
        motivo: d.motivo || "",
        responsavel: d.responsavel || ""
      })),
      // Flags globais de agentes presentes no documento
      ...Ii(D.flatMap((d) => d.riscos || [])),
      // Setores com funções e riscos
      setores: B,
      // Agentes agrupados, cada um já com apenas os setores que possuem avaliação válida
      riscos_agrupados: F.map((d) => Ni(d)).filter((d) => Array.isArray(d.setores) && d.setores.length > 0),
      // Loop de riscos consolidado (parecer por risco)
      riscos: A.filter(h).map((d) => Ni(d)),
      // Loop GLOBAL de equipamentos (agregado de todas as avaliações de risco).
      // Permite uso de {{#equipamentos}}...{{/equipamentos}} no nível raiz do template.
      // IMPORTANTE: lê direto de `riscos` (store), pois `riscosConsolidados` não inclui equipamentos_avaliacao.
      equipamentos: (() => {
        const d = [], R = /* @__PURE__ */ new Set();
        return (ie || []).forEach((Z) => {
          (Z.equipamentos_avaliacao || []).forEach((se) => {
            const he = se.nome_equipamento || se.nome || "", He = se.serie_equipamento || se.numero_serie || "", We = se.data_avaliacao || "", Je = `${he}|${He}|${We}`;
            R.has(Je) || (R.add(Je), d.push({
              agente_nome: se.agente_nome || Z.agente_nome || "",
              nome: he,
              nome_equipamento: he,
              numero_serie: He,
              serie_equipamento: He,
              marca_modelo: se.modelo_equipamento || se.marca_modelo || "",
              modelo_equipamento: se.modelo_equipamento || se.marca_modelo || "",
              data_avaliacao: We ? Qe(We) : "",
              data_calibracao: se.data_calibracao ? Qe(se.data_calibracao) : ""
            }));
          });
        }), d;
      })()
    };
    console.log("\u{1F4CB} [LTCAT] JSON enviado ao template:", JSON.stringify(M, null, 2)), console.log("\u{1F9EA} [LTCAT] RISCOS COM PARECER:", M.setores.flatMap((d) => d.riscos).map((d) => ({
      agente: d.agente_nome,
      parecer_tecnico: d.parecer_tecnico,
      aposentadoria_especial: d.aposentadoria_especial
    }))), b === "insalubridade" && console.log("INSALUBRIDADE - DADOS:", M), console.log("\u{1F3F7}\uFE0F [LTCAT] RISCOS COM FLAGS:", M.setores.flatMap((d) => d.riscos).map((d) => ({
      agente: d.agente_nome,
      tipo: d.tipo_agente,
      is_ruido: d.is_ruido,
      is_calor: d.is_calor,
      is_vibracao: d.is_vibracao,
      is_vibracao_corpo_inteiro: d.is_vibracao_corpo_inteiro,
      is_vibracao_maos_bracos: d.is_vibracao_maos_bracos,
      is_quimico: d.is_quimico,
      is_biologico: d.is_biologico,
      is_fisico: d.is_fisico
    })));
    const pe = M.setores.flatMap((d) => d.riscos).filter((d) => d.is_qualitativo);
    console.log("\u{1F4DD} [LTCAT] QUALITATIVOS JSON:", pe), console.log("\u{1F4DD} [LTCAT] QUALITATIVOS AVALIACOES:", pe.flatMap((d) => (d.avaliacoes || []).map((R) => ({
      agente: d.agente_nome,
      data_avaliacao: R.data_avaliacao,
      colaborador: R.colaborador,
      funcao: R.funcao,
      descricao_avaliacao: R.descricao_avaliacao
    }))));
    const fe = M.setores.flatMap((d) => d.riscos).filter((d) => d.is_quimico);
    console.log("\u{1F9EA} [LTCAT] QUIMICOS JSON:", fe), console.log("\u{1F9EA} [LTCAT] QUIMICOS AVALIACOES:", fe.flatMap((d) => (d.avaliacoes || []).map((R) => ({
      agente: d.agente_nome,
      data_avaliacao: R.data_avaliacao,
      colaborador: R.colaborador,
      funcao: R.funcao,
      componente_avaliado: R.componente_avaliado,
      resultado: R.resultado,
      unidade_resultado: R.unidade_resultado,
      limite_tolerancia: R.limite_tolerancia,
      unidade_limite: R.unidade_limite,
      situacao: R.situacao,
      cod_gfip: R.cod_gfip
    }))));
    const k = fe.flatMap(
      (d) => (d.avaliacoes || []).filter((R) => !R.componente_avaliado || !R.resultado || !R.limite_tolerancia).map((R) => ({ agente: d.agente_nome, colaborador: R.colaborador, faltando: ["componente_avaliado", "resultado", "limite_tolerancia"].filter((Z) => !R[Z]) }))
    );
    k.length && (console.warn("\u26A0\uFE0F [LTCAT] QUIMICOS incompletos:", k), I.warning(`Dados de componentes qu\xEDmicos incompletos em ${k.length} avalia\xE7\xE3o(\xF5es). Verifique o console.`)), console.log("\u{1F525} [LTCAT] AVALIACOES CALOR:", M.setores.flatMap((d) => d.riscos).filter((d) => d.is_calor).flatMap((d) => d.avaliacoes || [])), console.log("\u{1F4F3} [LTCAT] VIBRACAO VCI:", M.setores.flatMap((d) => d.riscos).filter((d) => d.is_vibracao_corpo_inteiro)), console.log("\u{1F91A} [LTCAT] VIBRACAO VMB:", M.setores.flatMap((d) => d.riscos).filter((d) => d.is_vibracao_maos_bracos));
    const Y = M.setores.flatMap(
      (d) => d.riscos.flatMap((R) => (R.avaliacoes || []).map((Z) => ({ agente: R.agente_nome, ...Z })))
    ), _a = ["data_avaliacao", "colaborador", "funcao", "resultado", "limite_tolerancia", "situacao", "cod_gfip"], Aa = Y.map((d) => {
      const R = _a.filter((Z) => !d[Z] || d[Z] === "");
      return R.length ? { agente: d.agente, colaborador: d.colaborador, missing: R } : null;
    }).filter(Boolean);
    Aa.length && console.warn("\u26A0\uFE0F [LTCAT] AVALIACOES com campos vazios:", Aa);
    const ia = M.setores.flatMap((d) => d.riscos).filter((d) => !d.parecer_tecnico || !d.aposentadoria_especial);
    if (ia.length > 0) {
      const d = ia.map((R) => R.agente_nome || "\u2014").join(", ");
      console.warn("\u26A0\uFE0F [LTCAT] Riscos sem parecer:", d), M.__pareceres_incompletos = d;
    }
    return M;
  }, st = (a) => a?.properties?.errors ? a.properties.errors.map((t) => {
    const i = t.properties?.id || "unknown", r = t.properties?.explanation || t.message || "Erro desconhecido", s = t.properties?.xtag || "", c = t.properties?.file || "document.xml";
    let l = "Desconhecido", n = "";
    if (i === "unopened_tag" || i === "unopened_loop")
      l = "Loop fechado sem abertura", n = `Adicione {{#${s}}} antes de {{/${s}}} no template`;
    else if (i === "unclosed_tag" || i === "unclosed_loop")
      l = "Loop aberto sem fechamento", n = `Adicione {{/${s}}} ap\xF3s {{#${s}}} no template`;
    else if (i === "closing_tag_does_not_match_opening_tag")
      l = "Tag de fechamento n\xE3o corresponde \xE0 abertura", n = "Verifique se {{#tag}} e {{/tag}} usam o mesmo nome";
    else if (i === "undefined_tag" || i === "scopeparser_execution_failed") {
      l = "Vari\xE1vel inexistente nos dados";
      const u = [
        "descricao_atividades",
        "cbo_codigo",
        "cbo_descricao",
        "nome_funcao",
        "funcao",
        "agente_nome",
        "parecer_tecnico",
        "aposentadoria_especial",
        "nome_equipamento",
        "amostrador",
        "modelo_equipamento",
        "serie_equipamento",
        "data_avaliacao",
        "data_calibracao",
        "razao_social",
        "cnpj",
        "cnae_principal",
        "grau_risco",
        "endereco",
        "setor",
        "ghe_ges",
        "descricao_ambiente",
        "local_trabalho",
        "jornada_trabalho",
        "codigo_esocial",
        "descricao_esocial",
        "fonte_geradora",
        "danos_saude",
        "medidas_controle",
        "tipo_exposicao",
        "propagacao",
        "tipo_avaliacao",
        "tipo_agente",
        "resultado",
        "unidade_resultado",
        "limite_tolerancia",
        "unidade_limite",
        "epi_nome",
        "epi_ca",
        "epi_atenuacao",
        "epi_eficaz",
        "epc_nome",
        "epc_eficaz"
      ].find((h) => h.toLowerCase().startsWith(s.toLowerCase().slice(0, 5)) || h.includes(s.replace(/s$/, "")));
      n = u ? `A vari\xE1vel {{${s}}} n\xE3o existe. Voc\xEA quis dizer {{${u}}}?` : `A vari\xE1vel {{${s}}} n\xE3o existe nos dados enviados. Verifique o nome ou remova do template`;
    } else i === "multi_error" ? l = "M\xFAltiplos erros" : i === "raw_xml_tag_not_in_paragraph" ? (l = "Tag XML fora de par\xE1grafo", n = "Mova a tag para dentro de um par\xE1grafo no .docx") : n = r;
    return { id: i, tipo: l, variavel: s, explicacao: r, arquivo: c, correcao: n };
  }) : [{ id: "generic", tipo: "Erro gen\xE9rico", variavel: "", explicacao: a.message || String(a), arquivo: "", correcao: "Verifique o template .docx" }], ci = (a) => {
    const t = [];
    return a.empresa || t.push({ tipo: "Dados", mensagem: "Empresa n\xE3o selecionada", explicacao: "O campo empresa est\xE1 vazio nos dados do documento.", correcao: "Volte ao passo 1 e selecione uma empresa.", severidade: "erro" }), a.cnpj || t.push({ tipo: "Dados", mensagem: "CNPJ n\xE3o preenchido", explicacao: "O CNPJ da empresa n\xE3o foi encontrado no cadastro.", correcao: "Edite a empresa e preencha o CNPJ.", severidade: "aviso" }), (!a.setores || a.setores.length === 0) && t.push({ tipo: "Dados", mensagem: "Nenhum setor com risco cadastrado", explicacao: "N\xE3o h\xE1 setores com avalia\xE7\xF5es de risco.", correcao: "Volte ao passo 2 e adicione riscos por setor.", severidade: "erro" }), a.setores && a.setores.forEach((i, r) => {
      (!i.riscos || i.riscos.length === 0) && t.push({ tipo: "Dados", mensagem: `Setor "${i.setor}" sem riscos`, explicacao: "O setor n\xE3o possui agentes de risco cadastrados.", correcao: `Adicione riscos ao setor ${i.setor}.`, severidade: "aviso" }), i.riscos?.forEach((s) => {
        (!s.avaliacoes || s.avaliacoes.length === 0) && t.push({ tipo: "Dados", mensagem: `Agente "${s.agente_nome}" em "${i.setor}" sem avalia\xE7\xF5es`, explicacao: "Nenhuma avalia\xE7\xE3o registrada para este agente.", correcao: "Adicione resultados de avalia\xE7\xE3o para o agente.", severidade: "aviso" }), s.avaliacoes?.forEach((c) => {
          c.colaborador || t.push({ tipo: "Dados", mensagem: `Avalia\xE7\xE3o sem colaborador em "${s.agente_nome}"`, explicacao: "O campo colaborador est\xE1 vazio.", correcao: "Preencha o nome do colaborador na avalia\xE7\xE3o.", severidade: "aviso" }), c.parecer_tecnico || t.push({ tipo: "Dados", mensagem: `Sem parecer t\xE9cnico para "${s.agente_nome}" - "${c.colaborador || "N/A"}"`, explicacao: "O parecer t\xE9cnico n\xE3o foi preenchido.", correcao: "Edite o risco e preencha a Se\xE7\xE3o 7 \u2014 Parecer T\xE9cnico.", severidade: "aviso" });
        });
      });
    }), t;
  }, gn = async () => {
    const a = ai.find((p) => p.id === ua);
    if (!a) throw new Error("Template n\xE3o encontrado");
    const { data: t, error: i } = await X.storage.from("templates").download(a.file_path);
    if (i) throw i;
    const r = String(a.file_path || "").toLowerCase();
    if (r.endsWith(".html") || r.endsWith(".htm")) {
      const p = await t.text();
      let u = null;
      return {
        kind: "html",
        render(D) {
          u = D;
        },
        async toBlob() {
          return await yi(p, u ?? {});
        },
        // Compat: expose getZip().generate() shape used by current callers
        getZip() {
          return {
            generate: async () => await yi(p, u ?? {})
          };
        }
      };
    }
    const c = await t.arrayBuffer(), l = new Xs(c);
    return new Zs(l, {
      paragraphLoop: !0,
      linebreaks: !0,
      delimiters: { start: "{{", end: "}}" },
      // Regra global: o que não existe no cadastro é removido do contexto
      // (ver src/lib/riscoContext.ts). Sem nullGetter, o Docxtemplater
      // imprimiria "undefined" nessas tags e quebraria a limpeza.
      nullGetter: () => "",
      // Escopo automático dos loops por agente: cada bloco {{#setores}} do
      // template recebe apenas os setores/riscos do agente usado dentro dele
      // (ver src/lib/setorLoopScope.ts). Evita cabeçalhos de GHE repetidos e
      // tabelas vazias em templates com uma seção por agente.
      parser: sc()
    });
  }, ri = (a = ie, t = me) => {
    const i = (c) => {
      if (c == null || c === "") return null;
      const l = Number(String(c).replace(",", "."));
      return Number.isFinite(l) ? l : null;
    }, r = (c, l, n) => {
      if (c?.id && c.id === l.id) return !0;
      const p = za(c), u = za(l);
      return p !== "|" && p === u ? !0 : n && p === "|";
    }, s = (c) => c.flatMap((l) => (Array.isArray(l.componentes) && l.componentes.length ? l.componentes : l.componente || l.componente_avaliado || l.resultado != null ? [l] : []).map((p, u) => ({
      id: p.id || crypto.randomUUID(),
      ordem: u,
      componente: p.componente_avaliado || p.componente || l.componente || "",
      cas: p.cas || "",
      resultado: i(p.resultado ?? l.resultado),
      unidade_resultado_id: p.unidade_resultado_id || l.unidade_resultado_id || "",
      limite_tolerancia: i(p.limite_tolerancia ?? l.limite_tolerancia),
      unidade_limite_id: p.unidade_limite_id || l.unidade_limite_id || "",
      tempo_coleta: p.tempo_coleta || l.tempo_coleta || "",
      unidade_tempo_coleta: p.unidade_tempo_coleta || l.unidade_tempo_coleta || "",
      dose_percentual: i(p.dose_percentual ?? l.dose_percentual),
      situacao: p.situacao || l.situacao || "",
      cod_gfip: p.cod_gfip || l.cod_gfip || "",
      colaborador: l.colaborador || "",
      funcao_id: l.funcao_id || "",
      data_avaliacao: ro(l.data_avaliacao || ""),
      descricao_avaliacao: l.descricao_avaliacao || l.descricao_tecnica || "",
      parecer_tecnico: l.parecer_tecnico || "",
      aposentadoria_especial: l.aposentadoria_especial || "",
      numero_serie_bomba: p.numero_serie_bomba || l.numero_serie_bomba || "",
      amostrador: p.amostrador || l.amostrador || ""
    })));
    return a.flatMap((c) => (c.items || []).map((l, n) => {
      const p = (u) => (u || []).filter((h) => r(h, l, n === 0));
      return Di({
        id: l.id,
        ficha_tecnica_resultado_id: c.ficha_tecnica_resultado_id || "",
        contrato_id: zt(t) ?? "",
        setor_id: c.setor_id || "",
        funcao_id: l.funcao_id || "",
        colaborador: l.colaborador || "",
        tipo_avaliacao: c.tipo_avaliacao || "",
        tipo_agente: c.tipo_agente || "",
        agente_id: c.agente_id || "",
        tecnica_id: c.tecnica_id || "",
        equipamento_id: c.equipamento_id || "",
        resultado: i(c.resultado),
        unidade_resultado_id: c.unidade_resultado_id || "",
        limite_tolerancia: i(c.limite_tolerancia),
        unidade_limite_id: c.unidade_limite_id || "",
        codigo_esocial: c.codigo_esocial || "",
        descricao_esocial: c.descricao_esocial || "",
        propagacao: Array.isArray(c.propagacao) ? c.propagacao : String(c.propagacao || "").split(",").map((u) => u.trim()).filter(Boolean),
        tipo_exposicao: c.tipo_exposicao || "",
        fonte_geradora: c.fonte_geradora || "",
        danos_saude: c.danos_saude || "",
        medidas_controle: c.medidas_controle || "",
        descricao_avaliacao: fi(c, [l]),
        parecer_tecnico: c.parecer_tecnico || "",
        aposentadoria_especial: c.aposentadoria_especial || "",
        data_avaliacao: ro(c.data_avaliacao || ""),
        funcoes_ges: c.funcoes_ges || "",
        tempo_coleta: c.tempo_coleta || "",
        unidade_tempo_coleta: c.unidade_tempo_coleta || "",
        componentes: s(p(c.resultados_componentes)),
        calor: p(c.resultados_calor).map((u, h) => ({
          ...u,
          id: u.id || crypto.randomUUID(),
          ordem: h,
          data_avaliacao: ro(u.data_avaliacao || ""),
          ibutg_medido: i(u.ibutg_resultado ?? u.ibutg_medido ?? u.exposicao ?? u.resultado_calor),
          ibutg_limite: i(u.ibutg_limite ?? u.limite_tolerancia ?? u.limite_tolerancia_calor),
          m_kcal_h: i(u.m_kcal_h)
        })),
        vibracao: p(c.resultados_vibracao).map((u, h) => ({
          ...u,
          id: u.id || crypto.randomUUID(),
          ordem: h,
          data_avaliacao: ro(u.data_avaliacao || ""),
          aren: i(u.aren_resultado ?? u.aren),
          vdvr: i(u.vdvr_resultado ?? u.vdvr),
          aren_limite: i(u.aren_limite),
          vdvr_limite: i(u.vdvr_limite),
          tempo_exposicao: u.tempo_exposicao || u.tempo_coleta || ""
        })),
        resultados: p(c.resultados_detalhados).map((u, h) => ({
          ...u,
          id: u.id || crypto.randomUUID(),
          ordem: h,
          data_avaliacao: ro(u.data_avaliacao || ""),
          resultado: i(u.resultado),
          limite_tolerancia: i(u.limite_tolerancia),
          dose_percentual: i(u.dose_percentual)
        })),
        equipamentos: n === 0 ? (c.equipamentos_avaliacao || []).map((u, h) => ({
          ...u,
          id: u.id || crypto.randomUUID(),
          ordem: h,
          data_avaliacao: ro(u.data_avaliacao || ""),
          data_calibracao: ro(u.data_calibracao || "")
        })) : [],
        epi_epc: c.epi_id || c.epc_id || c.epi_eficaz || c.epc_eficaz ? {
          // id vazio → RPC gera UUID; nunca reutilizar PK de outro GHE/setor.
          id: c.epi_epc_id || "",
          epi_id: c.epi_id || "",
          epi_ca: c.epi_ca || "",
          epi_atenuacao: c.epi_atenuacao || "",
          epi_eficaz: c.epi_eficaz || "",
          epc_id: c.epc_id || "",
          epc_eficaz: c.epc_eficaz || ""
        } : {}
      }, t);
    }));
  }, fn = async (a) => {
    if (!navigator.onLine) throw new Error("offline");
    fo.current = Math.max(fo.current, Date.now() + 6e4);
    const t = ki(a.documentPatch || {}), i = typeof a.snapshot?.contratoId == "string" ? a.snapshot.contratoId : typeof t.contrato_id == "string" ? t.contrato_id : null, r = a.changes.upserts.map(
      (l) => Di(l, i)
    );
    if (a.createDocument) {
      const { error: l } = await X.from("documentos").insert({
        id: a.documentId,
        tipo: a.tipoDocLabel,
        file_path: null,
        ...t
      });
      if (l && !/duplicate|unique/i.test(l.message)) throw l;
    }
    const { data: s, error: c } = await X.rpc("save_ltcat_documento_v2", {
      _documento_id: a.documentId,
      _empresa_id: a.empresaId,
      _tipo_documento: a.tipoDocumento,
      _expected_row_version: a.expectedVersion,
      _document_patch: t,
      _avaliacoes: r,
      _delete_avaliacao_ids: a.changes.deleteEvaluationIds,
      _delete_child_ids: a.changes.deleteChildIds
    });
    if (c) throw new Error(`Falha ao gravar avalia\xE7\xF5es: ${c.message}`);
    if (s?.conflict) {
      const { data: l } = await X.from("documentos").select("row_version, draft_snapshot").eq("id", a.documentId).maybeSingle();
      if ($e(l?.draft_snapshot) === $e(a.databaseSnapshot ?? a.snapshot))
        return { rowVersion: Number(l?.row_version || s.current_row_version), alreadyConfirmed: !0 };
      throw new Error("Existem altera\xE7\xF5es mais recentes neste documento. Seus dados locais foram preservados; revise antes de sincronizar novamente.");
    }
    if (!s?.ok || s.count !== r.length)
      throw new Error("O banco n\xE3o confirmou todas as altera\xE7\xF5es enviadas.");
    return { rowVersion: Number(s.row_version), alreadyConfirmed: !1 };
  }, vn = async (a, t) => await Ve.current.removeIfRevision(a.key, a.revision) ? (To.current = t, Yo.current = Vo(a.evaluations), ze.current.clear(), pa.current = !1, kt(a.snapshot, "auto"), be("saved"), na(""), !0) : !1, ct = (a) => {
    tt.current && clearTimeout(tt.current);
    const t = a.attempts + 1, i = bc(t - 1), r = { ...a, attempts: t, nextAttemptAt: Date.now() + i };
    Ve.current.put(r).catch(console.error), tt.current = setTimeout(() => {
      navigator.onLine && (be("syncing"), mn.current(async () => {
        const s = await Ve.current.get(a.key);
        if (!s || s.conflict) return !1;
        try {
          const c = await fn(s);
          return vn(s, c.rowVersion);
        } catch (c) {
          return En(c instanceof Error ? c.message : String(c)) ? (await Ve.current.put({ ...s, conflict: !0 }), be("conflict"), na("Existe uma vers\xE3o mais recente no banco. Suas altera\xE7\xF5es locais continuam protegidas.")) : Ri(c) ? (be(navigator.onLine ? "pending" : "offline"), ct(s)) : (be("pending"), na(c instanceof Error ? c.message : "Falha tempor\xE1ria ao sincronizar.")), !1;
        }
      }));
    }, i);
  }, di = async (a) => {
    if (!v?.id || !a.empresaId) throw new Error("Sess\xE3o e empresa s\xE3o obrigat\xF3rias.");
    if (g && To.current == null)
      throw new Error("Vers\xE3o do documento indispon\xEDvel. Recarregue o documento antes de salvar.");
    const t = ma.find((A) => A.id === a.empresaId), i = t?.razao_social || t?.nome_fantasia || "Empresa", r = mc(a), s = $e(a), c = ki({
      empresa_id: a.empresaId,
      empresa_nome: i,
      // UI usa o slug "independente"; a coluna documentos.contrato_id é uuid|null.
      contrato_id: zt(a.contratoId),
      template_id: a.selectedTemplate || null,
      responsavel_tecnico: a.responsavel || null,
      crea: a.crea || null,
      cargo: a.cargo || null,
      data_elaboracao: ro(a.dataElab || "") || null,
      alteracoes_documento: a.alteracoesDoc || null,
      revisoes: a.revisoes || [],
      current_step: a.step ?? 0,
      draft_snapshot: r,
      status: typeof a.status == "string" && a.status ? a.status : "rascunho",
      ...typeof a.file_path == "string" && a.file_path ? { file_path: a.file_path } : {}
    }), l = Ga.current || crypto.randomUUID(), n = To.current ?? 1, p = ri(a.riscos || [], a.contratoId || me) || [], u = p.map((A) => A.id);
    if (new Set(u).size !== u.length) throw new Error("Foram encontrados identificadores repetidos nas avalia\xE7\xF5es.");
    const h = lt(v.id, _, l), D = await Ve.current.get(h), B = $e($o(a)) !== Do.current || !!D?.needsSync, F = fc({
      userId: v.id,
      documentId: l,
      empresaId: a.empresaId,
      tipoDocumento: _,
      tipoDocLabel: U,
      expectedVersion: n,
      createDocument: D?.createDocument ?? !Ga.current,
      documentPatch: c,
      changes: Li(p, Yo.current, ze.current),
      evaluations: p,
      snapshot: a,
      snapshotFingerprint: s,
      databaseSnapshot: r,
      needsSync: B
    }, D);
    return await Ve.current.put(F), un.current = JSON.stringify(a), pa.current = B, Ga.current || (nn(l), Ga.current = l, To.current = n, C(`/documentos/${_}/editar/${l}`, { replace: !0 })), F;
  }, ws = async (a = !1, t = {}, i = !1) => {
    const r = Tt(t), s = $e($o(r));
    if (!r.empresaId)
      return a || I.error("Selecione uma empresa antes de salvar"), "failed";
    if (!i && s === Do.current && !pa.current)
      return a || I.info("Nenhuma altera\xE7\xE3o para salvar"), "confirmed";
    ot.current = !0, fo.current = Date.now() + 6e4, oi(!0), be(navigator.onLine ? "saving" : "offline"), na("");
    try {
      const c = v?.id && Ga.current ? lt(v.id, _, Ga.current) : "", l = c ? await Ve.current.get(c) : null, n = vc(l, $e(r)) ? l : await di(r), p = n.documentId, u = n.createDocument;
      if (be(navigator.onLine ? "saving" : "offline"), !navigator.onLine)
        return ct(n), a || I.info("Sem conex\xE3o \u2014 suas altera\xE7\xF5es est\xE3o protegidas e ser\xE3o sincronizadas automaticamente."), "queued";
      try {
        const h = await fn(n);
        if (!await vn(n, h.rowVersion)) {
          const B = await Ve.current.get(n.key);
          if (B) {
            const F = {
              ...B,
              expectedVersion: h.rowVersion,
              createDocument: !1,
              changes: Li(
                B.evaluations,
                Vo(n.evaluations),
                B.changes.deleteEvaluationIds
              )
            };
            await Ve.current.put(F), be("pending"), ct(F);
          }
          return "queued";
        }
        return kt(r, a ? "auto" : "manual"), a || I.success("Salvo com sucesso"), "confirmed";
      } catch (h) {
        if (En(h instanceof Error ? h.message : String(h)))
          return await Ve.current.put({ ...n, conflict: !0 }), be("conflict"), na("Existe uma vers\xE3o mais recente no banco. Suas altera\xE7\xF5es locais continuam protegidas."), I.error("Existe uma altera\xE7\xE3o mais recente. Seus dados locais foram preservados para revis\xE3o."), "conflict";
        if (Ri(h) || !navigator.onLine)
          return be(navigator.onLine ? "pending" : "offline"), na("Altera\xE7\xF5es protegidas e pendentes de sincroniza\xE7\xE3o."), ct(n), a || I.info("Altera\xE7\xF5es protegidas. A sincroniza\xE7\xE3o continuar\xE1 automaticamente."), "queued";
        throw h;
      }
    } catch (c) {
      return console.error("[handleSaveDraft]", c), pa.current || be("error"), na(c?.message || "Erro desconhecido"), a || I.error(
        "N\xE3o foi poss\xEDvel salvar as altera\xE7\xF5es. Seus dados foram mantidos nesta tela. Tente novamente." + (c?.message ? ` (${c.message})` : "")
      ), "failed";
    } finally {
      oi(!1), ot.current = !1, fo.current = Date.now() + 5e3;
    }
  }, Ia = (a = !1, t = {}, i = !1) => mn.current(() => ws(a, t, i));
  Oa(() => {
    if (!v?.id) return;
    let a = !1;
    const t = async () => {
      if (a || !navigator.onLine) {
        !navigator.onLine && pa.current && be("offline");
        return;
      }
      const s = Ga.current || N;
      if (!s) return;
      const c = lt(v.id, _, s), l = await Ve.current.get(c);
      !l || !po(l) || l.conflict || a || (pa.current = !0, be("syncing"), await mn.current(async () => {
        const n = await Ve.current.get(c);
        if (!n || !po(n) || n.conflict || a) return !1;
        try {
          const p = await fn(n), u = await vn(n, p.rowVersion);
          return u && n.createDocument && C(`/documentos/${_}/editar/${n.documentId}`, { replace: !0 }), u && be("saved"), u;
        } catch (p) {
          return En(p instanceof Error ? p.message : String(p)) ? (await Ve.current.put({ ...n, conflict: !0 }), be("conflict"), na("Existe uma vers\xE3o mais recente no banco. Suas altera\xE7\xF5es locais continuam protegidas.")) : (be(navigator.onLine ? "pending" : "offline"), ct(n)), !1;
        }
      }));
    }, i = () => {
      t();
    }, r = () => {
      pa.current && be("offline");
    };
    return window.addEventListener("online", i), window.addEventListener("offline", r), t(), () => {
      a = !0, window.removeEventListener("online", i), window.removeEventListener("offline", r), tt.current && clearTimeout(tt.current);
    };
  }, [v?.id, N, _, xa]);
  const Ts = async (a, t) => {
    const i = a.flatMap((n) => n.items.map((p) => p.id)), r = ie, s = new Set(ze.current);
    i.forEach((n) => ze.current.add(n));
    const c = ie.filter((n) => !i.includes(n.id));
    oa(c);
    const l = await Ia(!0, { riscos: c }, !0);
    if (l === "failed") {
      ze.current = s, oa(r);
      return;
    }
    l === "confirmed" ? I.success(t) : I.info("Exclus\xE3o protegida neste dispositivo e aguardando confirma\xE7\xE3o do banco.");
  }, li = async (a, t, i) => {
    const r = ie, s = new Set(ze.current);
    ze.current.add(i);
    const c = ie.map((n) => n.agente_id !== a || n.setor_id !== t ? n : {
      ...n,
      items: n.items.filter((p) => p.id !== i),
      resultados_calor: n.resultados_calor?.filter((p) => p.id !== i),
      resultados_vibracao: n.resultados_vibracao?.filter((p) => p.id !== i),
      resultados_componentes: n.resultados_componentes?.filter((p) => p.id !== i),
      resultados_detalhados: n.resultados_detalhados?.filter((p) => p.id !== i)
    }).filter((n) => n.items.length > 0);
    oa(c);
    const l = await Ia(!0, { riscos: c }, !0);
    if (l === "failed") {
      ze.current = s, oa(r);
      return;
    }
    l === "confirmed" ? I.success("Avalia\xE7\xE3o removida com sucesso") : I.info("Exclus\xE3o protegida neste dispositivo e aguardando confirma\xE7\xE3o do banco.");
  }, Ls = async () => {
    if (!(!w || !me)) {
      Gn(!0);
      try {
        if (await Ia(!0, {}, !0) !== "confirmed") throw new Error("N\xE3o foi poss\xEDvel confirmar o documento no banco antes da importa\xE7\xE3o.");
        const t = Ga.current || tn || N;
        if (!t) throw new Error("Documento sem identificador permanente.");
        const { data: i, error: r } = await X.rpc("import_ficha_tecnica_resultados", {
          _documento_id: t,
          _empresa_id: w,
          _contrato_id: zt(me),
          _tipo_documento: _
        });
        if (r) throw r;
        qt(!1), fo.current = 0, mt(!1), Fn((s) => s + 1), I.success(`${i?.imported || 0} resultado(s) importado(s). ${i?.existing || 0} j\xE1 estavam neste documento.`);
      } catch (a) {
        I.error(a?.message || "N\xE3o foi poss\xEDvel importar os resultados da Ficha T\xE9cnica.");
      } finally {
        Gn(!1);
      }
    }
  };
  Oa(() => {
    if (!w || !ii || qa || !v?.id || g && !xa) return;
    const a = nt, t = setTimeout(() => {
      di(a).then(() => {
        be(navigator.onLine ? "pending" : "offline"), na("Altera\xE7\xF5es protegidas e pendentes de sincroniza\xE7\xE3o.");
      }).catch((i) => {
        console.error("[LTCAT checkpoint local]", i), be("error"), na("N\xE3o foi poss\xEDvel proteger as altera\xE7\xF5es neste dispositivo.");
      });
    }, 400);
    return () => clearTimeout(t);
  }, [Lt, w, ii, qa, xa, v?.id]), Oa(() => {
    if (!w || !it || qa || g && !xa) return;
    const a = setTimeout(() => {
      Ia(!0);
    }, 5e3);
    return () => clearTimeout(a);
  }, [Lt, w, it, qa, xa]);
  const ks = async () => {
    if (!ua) {
      I.error("Selecione um template");
      return;
    }
    ei(!0), at(!1);
    const a = [];
    try {
      let t;
      try {
        t = await gn();
      } catch (u) {
        st(u).forEach((D) => {
          a.push({
            tipo: "Template",
            mensagem: `${D.tipo}: ${D.variavel || ""}`,
            explicacao: D.explicacao,
            correcao: D.correcao,
            severidade: "erro"
          });
        }), go(a), Ha(!0);
        return;
      }
      const i = Tn(_n()), r = ci(i);
      a.push(...r);
      try {
        t.render(i);
      } catch (u) {
        st(u).forEach((D) => {
          a.push({
            tipo: "Template",
            mensagem: `${D.tipo}: ${D.variavel || ""}`,
            explicacao: D.explicacao,
            correcao: D.correcao,
            severidade: "erro"
          });
        });
      }
      const s = a.filter((u) => u.severidade === "erro");
      if (s.length > 0) {
        go(a), Ha(!0), I.error(`${s.length} erro(s) impedem a gera\xE7\xE3o do documento`);
        return;
      }
      const c = ma.find((u) => u.id === w), l = c?.razao_social || c?.nome_fantasia || "Empresa", n = {
        empresa_id: w || null,
        empresa_nome: l,
        contrato_id: zt(me),
        template_id: ua,
        responsavel_tecnico: Jo || null,
        crea: Zo || null,
        cargo: Xo || null,
        data_elaboracao: Eo || null,
        alteracoes_documento: Ct || null,
        revisoes: la || [],
        current_step: te,
        status: "rascunho"
      };
      if (await Ia(!1, n, !0) !== "confirmed") throw new Error("O banco n\xE3o confirmou o salvamento do documento.");
      a.length > 0 ? (go(a), Ha(!0), I.info("Documento salvo com avisos. Revise antes de validar.")) : I.success("\u2705 Documento salvo! Pronto para valida\xE7\xE3o.");
    } catch (t) {
      I.error("Erro ao salvar documento: " + (t.message || ""));
    } finally {
      ei(!1);
    }
  }, Ds = async () => {
    if (!ua) {
      I.error("Selecione um template");
      return;
    }
    Xn(!0), at(!1);
    try {
      let a;
      try {
        a = await gn();
      } catch (s) {
        const c = st(s);
        At(c), go(c.map((l) => ({ tipo: "Template", mensagem: `${l.tipo}: ${l.variavel || ""}`, explicacao: l.explicacao, correcao: l.correcao, severidade: "erro" }))), Ha(!0), I.error(`${c.length} erro(s) de estrutura no template`);
        return;
      }
      const t = _n(), i = ci(t);
      if (i.filter((s) => s.severidade === "erro").length > 0) {
        go(i), Ha(!0), I.error("Dados incompletos impedem a valida\xE7\xE3o");
        return;
      }
      try {
        if (a.render(t), At([]), at(!0), await Ia(!1, { status: "concluido" }, !0) !== "confirmed") throw new Error("O banco n\xE3o confirmou a valida\xE7\xE3o do documento.");
        I.success("Documento validado com sucesso!", {
          description: "Voc\xEA j\xE1 pode clicar em 'Gerar Documento' para baixar o arquivo final.",
          duration: 6e3
        });
      } catch (s) {
        const c = st(s);
        At(c), go(c.map((l) => ({ tipo: "Template", mensagem: `${l.tipo}: ${l.variavel || ""}`, explicacao: l.explicacao, correcao: l.correcao, severidade: "erro" }))), Ha(!0), I.error(`${c.length} erro(s) encontrado(s) no template`);
      }
    } catch (a) {
      I.error("Erro ao carregar template: " + (a.message || ""));
    } finally {
      Xn(!1);
    }
  }, Rs = async () => {
    if (!Ka) {
      I.error("\u{1F6AB} Valide o documento antes de gerar!");
      return;
    }
    if (!ua) {
      I.error("Selecione um template");
      return;
    }
    Un(!0);
    try {
      const a = await gn(), t = _n();
      if (t.__pareceres_incompletos) {
        I.error(`\u{1F6AB} Parecer t\xE9cnico n\xE3o encontrado para: ${t.__pareceres_incompletos}`);
        return;
      }
      try {
        a.render(t);
      } catch (B) {
        const F = st(B);
        go(F.map((A) => ({ tipo: "Template", mensagem: `${A.tipo}: ${A.variavel || ""}`, explicacao: A.explicacao, correcao: A.correcao, severidade: "erro" }))), Ha(!0), I.error("Erro ao gerar. Valide novamente."), at(!1);
        return;
      }
      const i = a.kind === "html" ? await a.toBlob() : a.getZip().generate({
        type: "blob",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      }), r = ec(t);
      console.log("\u{1F9E9} [LTCAT] Blocos condicionais presentes:", Array.from(r));
      const s = await ac(i, r), c = ma.find((B) => B.id === w), l = c?.razao_social || c?.nome_fantasia || "Empresa", n = (/* @__PURE__ */ new Date()).getFullYear(), p = `${U}_${l.replace(/[^a-zA-Z0-9]/g, "_")}_${n}.docx`, u = `documentos/${Date.now()}_${p}`, { error: h } = await X.storage.from("templates").upload(u, s);
      if (await Ia(!1, {
        file_path: u,
        status: h ? "erro" : "concluido"
      }, !0) !== "confirmed") throw new Error("O banco n\xE3o confirmou a gera\xE7\xE3o do documento.");
      Ys(s, p), I.success("\u{1F4C4} Documento gerado e salvo com sucesso!");
    } catch (a) {
      console.error(a), I.error("Erro ao gerar documento: " + (a.message || "Tente novamente"));
    } finally {
      Un(!1);
    }
  };
  return /* @__PURE__ */ o("div", { children: [
    /* @__PURE__ */ o("div", { className: "flex items-center gap-3 mb-6", children: [
      /* @__PURE__ */ e(E, { variant: "ghost", size: "icon", onClick: () => C("/documentos"), children: /* @__PURE__ */ e(yn, { className: "w-4 h-4" }) }),
      /* @__PURE__ */ e("h1", { className: "text-2xl font-heading font-bold", children: "Novo LTCAT" })
    ] }),
    /* @__PURE__ */ e("div", { className: "flex items-center gap-1 mb-8 overflow-x-auto pb-2", children: wn.map((a, t) => /* @__PURE__ */ o("div", { className: "flex items-center gap-1 shrink-0", children: [
      /* @__PURE__ */ e("div", { className: `w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition-colors ${t < te ? "bg-success text-success-foreground" : t === te ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"}`, children: t < te ? /* @__PURE__ */ e(lo, { className: "w-4 h-4" }) : t + 1 }),
      /* @__PURE__ */ e("span", { className: `text-xs font-medium hidden sm:inline ${t === te ? "text-foreground" : "text-muted-foreground"}`, children: a }),
      t < wn.length - 1 && /* @__PURE__ */ e("div", { className: "w-8 h-px bg-border mx-1" })
    ] }, t)) }),
    te === 0 && /* @__PURE__ */ o("div", { className: "glass-card rounded-xl p-6 max-w-2xl space-y-4", children: [
      /* @__PURE__ */ o("div", { children: [
        /* @__PURE__ */ o(x, { children: [
          "Empresa ",
          /* @__PURE__ */ e("span", { className: "text-destructive", children: "*" })
        ] }),
        /* @__PURE__ */ o(K, { value: w, onValueChange: (a) => {
          Wt(a);
          const t = ma.find((i) => i.id === a);
          wo(Ti(t) ? ha : "");
        }, children: [
          /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Selecione a empresa" }) }),
          /* @__PURE__ */ e(H, { children: ma.map((a) => /* @__PURE__ */ o(T, { value: a.id, children: [
            a.razao_social || a.nome_fantasia,
            " ",
            a.cnpj ? `(${a.cnpj})` : ""
          ] }, a.id)) })
        ] })
      ] }),
      w && Qa && /* @__PURE__ */ e("p", { className: "text-sm text-muted-foreground", children: "Empresa independente \u2014 sem sele\xE7\xE3o de contrato." }),
      w && !Qa && /* @__PURE__ */ o("div", { children: [
        /* @__PURE__ */ o(x, { children: [
          "Contrato ",
          It.length === 0 && /* @__PURE__ */ e("span", { className: "text-xs text-muted-foreground font-normal", children: "(nenhum cadastrado)" })
        ] }),
        /* @__PURE__ */ o(K, { value: me, onValueChange: wo, disabled: It.length === 0, children: [
          /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: It.length ? "Selecione o contrato" : "Cadastre um contrato em Empresas & Contratos" }) }),
          /* @__PURE__ */ e(H, { children: It.map((a) => /* @__PURE__ */ o(T, { value: a.id, children: [
            a.numero_contrato || "Sem n\xFAmero",
            a.nome_contratante ? ` \u2014 ${a.nome_contratante}` : ""
          ] }, a.id)) })
        ] })
      ] }),
      /* @__PURE__ */ o("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-4", children: [
        /* @__PURE__ */ o("div", { children: [
          /* @__PURE__ */ e(x, { children: "Respons\xE1vel T\xE9cnico" }),
          /* @__PURE__ */ e(z, { className: "mt-1", value: Jo, onChange: (a) => Zt(a.target.value), placeholder: "Nome completo" })
        ] }),
        /* @__PURE__ */ o("div", { children: [
          /* @__PURE__ */ e(x, { children: "CREA" }),
          /* @__PURE__ */ e(z, { className: "mt-1", value: Zo, onChange: (a) => Xt(a.target.value), placeholder: "00000/D-SP" })
        ] })
      ] }),
      /* @__PURE__ */ o("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-4", children: [
        /* @__PURE__ */ o("div", { children: [
          /* @__PURE__ */ e(x, { children: "Cargo" }),
          /* @__PURE__ */ e(z, { className: "mt-1", value: Xo, onChange: (a) => Yt(a.target.value), placeholder: "Engenheiro de Seguran\xE7a" })
        ] }),
        /* @__PURE__ */ o("div", { children: [
          /* @__PURE__ */ e(x, { children: "Data de Elabora\xE7\xE3o" }),
          /* @__PURE__ */ e(uo, { className: "mt-1", value: Eo, onChange: en })
        ] })
      ] }),
      /* @__PURE__ */ o("div", { children: [
        /* @__PURE__ */ e(x, { children: "Altera\xE7\xF5es do Documento" }),
        /* @__PURE__ */ e(zo, { className: "mt-1", value: Ct, onChange: (a) => an(a.target.value), placeholder: "Descreva as altera\xE7\xF5es realizadas neste documento" })
      ] }),
      /* @__PURE__ */ e(Ze, { open: cs, onOpenChange: qt, children: /* @__PURE__ */ o(Xe, { className: "max-w-lg", children: [
        /* @__PURE__ */ e(ca, { children: /* @__PURE__ */ e(Ye, { children: "Resultados dispon\xEDveis na Ficha T\xE9cnica" }) }),
        /* @__PURE__ */ e("p", { className: "text-sm text-muted-foreground", children: "Esta empresa possui riscos cadastrados com resultados no m\xF3dulo Ficha T\xE9cnica. Deseja trazer os resultados para este documento?" }),
        /* @__PURE__ */ o(ra, { children: [
          /* @__PURE__ */ e(E, { variant: "outline", onClick: () => qt(!1), disabled: on, children: "N\xE3o" }),
          /* @__PURE__ */ o(E, { onClick: Ls, disabled: on, children: [
            on && /* @__PURE__ */ e(mo, { className: "mr-2 h-4 w-4 animate-spin" }),
            "Sim"
          ] })
        ] })
      ] }) }),
      /* @__PURE__ */ o("div", { className: "pt-4 border-t border-border/50", children: [
        /* @__PURE__ */ o("div", { className: "flex items-center justify-between mb-4", children: [
          /* @__PURE__ */ e("h3", { className: "text-lg font-heading font-bold uppercase tracking-tight", children: "Altera\xE7\xF5es do Documento" }),
          /* @__PURE__ */ o(
            E,
            {
              type: "button",
              variant: "outline",
              size: "sm",
              className: "gap-2 text-accent border-accent/20",
              onClick: () => ao([...la, { revisao: "", data_revisao: "", motivo: "", responsavel: "" }]),
              children: [
                /* @__PURE__ */ e(ba, { className: "w-4 h-4" }),
                " Adicionar Revis\xE3o"
              ]
            }
          )
        ] }),
        la.length === 0 ? /* @__PURE__ */ e("p", { className: "text-xs text-muted-foreground italic", children: "Nenhuma revis\xE3o registrada." }) : /* @__PURE__ */ e("div", { className: "space-y-4", children: la.map((a, t) => /* @__PURE__ */ o("div", { className: "grid grid-cols-1 sm:grid-cols-4 gap-3 bg-muted/20 p-4 rounded-xl relative group", children: [
          /* @__PURE__ */ e(
            E,
            {
              variant: "ghost",
              size: "icon",
              className: "absolute -top-2 -right-2 h-6 w-6 rounded-full bg-background border border-border opacity-0 group-hover:opacity-100 transition-opacity text-destructive",
              onClick: () => ao(la.filter((i, r) => r !== t)),
              children: /* @__PURE__ */ e(js, { className: "w-3 h-3" })
            }
          ),
          /* @__PURE__ */ o("div", { children: [
            /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase", children: "Revis\xE3o" }),
            /* @__PURE__ */ e(
              z,
              {
                className: "mt-1 h-8 text-xs",
                value: a.revisao,
                onChange: (i) => {
                  const r = [...la];
                  r[t].revisao = i.target.value, ao(r);
                },
                placeholder: "00"
              }
            )
          ] }),
          /* @__PURE__ */ o("div", { children: [
            /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase", children: "Data" }),
            /* @__PURE__ */ e(
              uo,
              {
                className: "mt-1 h-8 text-xs",
                value: a.data_revisao,
                onChange: (i) => {
                  const r = [...la];
                  r[t].data_revisao = i, ao(r);
                }
              }
            )
          ] }),
          /* @__PURE__ */ o("div", { children: [
            /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase", children: "Motivo" }),
            /* @__PURE__ */ e(
              z,
              {
                className: "mt-1 h-8 text-xs",
                value: a.motivo,
                onChange: (i) => {
                  const r = [...la];
                  r[t].motivo = i.target.value, ao(r);
                },
                placeholder: "Emiss\xE3o Inicial"
              }
            )
          ] }),
          /* @__PURE__ */ o("div", { children: [
            /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase", children: "Respons\xE1vel" }),
            /* @__PURE__ */ e(
              z,
              {
                className: "mt-1 h-8 text-xs",
                value: a.responsavel,
                onChange: (i) => {
                  const r = [...la];
                  r[t].responsavel = i.target.value, ao(r);
                },
                placeholder: "Nome"
              }
            )
          ] })
        ] }, t)) })
      ] })
    ] }),
    te === 1 && w && /* @__PURE__ */ o("div", { className: "space-y-4 max-w-4xl", children: [
      /* @__PURE__ */ o("div", { className: "glass-card rounded-xl p-6", children: [
        /* @__PURE__ */ e("h2", { className: "text-xl font-heading font-bold mb-2", children: "Avalia\xE7\xE3o de Riscos" }),
        /* @__PURE__ */ e("p", { className: "text-muted-foreground mb-6", children: "Mapeie os setores da empresa e informe os riscos. Clique em um setor para avaliar." }),
        us || ps ? /* @__PURE__ */ e("div", { className: "flex justify-center py-12", children: /* @__PURE__ */ e(mo, { className: "w-8 h-8 animate-spin text-muted-foreground" }) }) : Be.length === 0 ? /* @__PURE__ */ e("div", { className: "text-center py-12 text-muted-foreground", children: "Nenhum setor cadastrado para esta empresa." }) : /* @__PURE__ */ e("div", { className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4", children: Be.map((a) => {
          const t = ie.filter((i) => i.setor_id === a.id).length;
          return /* @__PURE__ */ o(
            "div",
            {
              className: "glass-card rounded-xl p-5 border border-border hover:border-accent hover:shadow-md transition-all cursor-pointer group relative",
              onClick: () => Dt(a),
              children: [
                /* @__PURE__ */ e(
                  "button",
                  {
                    type: "button",
                    onClick: (i) => {
                      i.stopPropagation(), Ht([]), St(a);
                    },
                    title: "Copiar riscos de outro setor",
                    className: "absolute top-3 right-3 h-8 w-8 rounded-md flex items-center justify-center text-muted-foreground hover:text-accent hover:bg-accent/10 transition-colors",
                    children: /* @__PURE__ */ e(Ps, { className: "w-4 h-4" })
                  }
                ),
                /* @__PURE__ */ e("div", { className: "flex items-start justify-between mb-3 pr-9", children: /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e("h3", { className: "font-heading text-lg font-bold text-foreground group-hover:text-accent transition-colors uppercase leading-tight", children: a.nome_setor }),
                  a.ghe_ges && /* @__PURE__ */ o(Bo, { variant: "secondary", className: "text-xs mt-1 bg-accent/10 text-accent-foreground border-accent/20", children: [
                    "GHE/GES: ",
                    a.ghe_ges
                  ] })
                ] }) }),
                /* @__PURE__ */ o("div", { className: "mt-4", children: [
                  /* @__PURE__ */ e(x, { className: "text-xs font-semibold text-muted-foreground mb-2 block uppercase tracking-wider", children: "FUN\xC7\xD5ES:" }),
                  vo(a.id).length === 0 ? /* @__PURE__ */ e("p", { className: "text-xs text-muted-foreground/60 italic", children: "Nenhuma fun\xE7\xE3o vinculada" }) : /* @__PURE__ */ e("div", { className: "flex flex-wrap gap-1.5", children: vo(a.id).map((i) => /* @__PURE__ */ e(Bo, { variant: "outline", className: "text-[10px] font-normal leading-tight px-1.5 py-0 min-h-0 bg-background/50", children: i.nome_funcao }, i.id)) })
                ] }),
                /* @__PURE__ */ o("div", { className: "mt-5 pt-3 border-t border-border/50 flex justify-between items-center text-xs text-muted-foreground", children: [
                  /* @__PURE__ */ o("span", { className: "opacity-70", children: [
                    t,
                    " risco(s)"
                  ] }),
                  /* @__PURE__ */ o("span", { className: "flex items-center gap-1 text-accent opacity-0 group-hover:opacity-100 transition-opacity", children: [
                    "Avaliar ",
                    /* @__PURE__ */ e(bi, { className: "w-3 h-3" })
                  ] })
                ] })
              ]
            },
            a.id
          );
        }) })
      ] }),
      ie.length > 0 && /* @__PURE__ */ o("div", { className: "glass-card rounded-xl p-4 flex items-center justify-between", children: [
        /* @__PURE__ */ o("span", { className: "text-sm font-medium", children: [
          ie.length,
          " risco(s) cadastrado(s)"
        ] }),
        /* @__PURE__ */ e(E, { variant: "ghost", size: "sm", onClick: () => Ce(2), children: "Ver Listagem" })
      ] })
    ] }),
    te === 2 && b === "ltcat" && /* @__PURE__ */ e(
      cc,
      {
        riscos: ie,
        setores: Be,
        unidades: V || [],
        saving: qa,
        onBack: () => Ce(1),
        onEdit: (a) => {
          const t = ie.find((i) => i.id === a);
          t && Dt(Be.find((i) => i.id === t.setor_id) || { id: t.setor_id, nome_setor: t.setor_nome }, t);
        },
        onDelete: (a, t, i) => {
          li(a, t, i);
        }
      }
    ),
    te === 2 && b !== "ltcat" && /* @__PURE__ */ e("div", { className: "space-y-8 animate-in fade-in duration-500", children: (() => {
      const a = Array.from(new Set(ie.map((t) => t.setor_id))).sort((t, i) => {
        const r = Be.find((u) => u.id === t), s = Be.find((u) => u.id === i), c = wi(r?.ghe_ges), l = wi(s?.ghe_ges);
        if (c !== l) return c - l;
        const n = r?.nome_setor || ie.find((u) => u.setor_id === t)?.setor_nome || "", p = s?.nome_setor || ie.find((u) => u.setor_id === i)?.setor_nome || "";
        return String(n).localeCompare(String(p), "pt-BR");
      });
      return ie.length === 0 ? /* @__PURE__ */ o("div", { className: "glass-card rounded-xl p-16 text-center text-muted-foreground border-dashed border-2 flex flex-col items-center", children: [
        /* @__PURE__ */ e(qo, { className: "w-16 h-16 mb-4 opacity-10" }),
        /* @__PURE__ */ e("p", { className: "text-xl font-heading font-medium", children: "Nenhum risco com avalia\xE7\xE3o finalizada." }),
        /* @__PURE__ */ e("p", { className: "text-sm max-w-xs mx-auto mb-6", children: "Mapeie os riscos nos setores da empresa na etapa anterior para visualiz\xE1-los aqui." }),
        /* @__PURE__ */ o(E, { variant: "outline", size: "sm", onClick: () => Ce(1), className: "gap-2", children: [
          /* @__PURE__ */ e(yn, { className: "w-4 h-4" }),
          " Voltar para Avalia\xE7\xE3o"
        ] })
      ] }) : a.map((t) => {
        const i = ie.filter((s) => s.setor_id === t), r = i[0]?.setor_nome || "Setor N\xE3o Identificado";
        return /* @__PURE__ */ o("div", { className: "space-y-6", children: [
          /* @__PURE__ */ o("div", { className: "flex items-end gap-4 border-b-2 border-accent/20 pb-2 mb-2", children: [
            /* @__PURE__ */ e("h2", { className: "text-4xl font-heading font-black text-foreground uppercase tracking-tighter leading-none", children: r }),
            /* @__PURE__ */ o(Bo, { className: "mb-1 bg-accent/10 text-accent hover:bg-accent/10 border-accent/20", children: [
              i.length,
              " RISCO(S)"
            ] })
          ] }),
          /* @__PURE__ */ e("div", { className: "grid grid-cols-1 gap-6", children: Array.from(new Set(i.map((c) => c.agente_id))).map((c) => {
            const l = i.filter((u) => u.agente_id === c), n = l[0], p = l.flatMap((u) => u.items);
            return /* @__PURE__ */ o("div", { className: "glass-card rounded-2xl overflow-hidden border border-border/50 bg-background/60 shadow-sm hover:shadow-md transition-all", children: [
              /* @__PURE__ */ o("div", { className: "p-6 border-b border-border/50 flex justify-between items-center bg-accent/[0.02]", children: [
                /* @__PURE__ */ o("div", { className: "space-y-1", children: [
                  /* @__PURE__ */ e("h3", { className: "text-2xl font-heading font-black text-foreground uppercase tracking-tight", children: n.agente_nome }),
                  /* @__PURE__ */ o("div", { className: "flex items-center gap-2", children: [
                    /* @__PURE__ */ e(Bo, { variant: "outline", className: "text-[10px] uppercase font-bold tracking-widest px-2 py-0 border-accent/30 text-accent/70", children: n.tipo_agente }),
                    /* @__PURE__ */ o("span", { className: "text-[10px] uppercase font-bold text-muted-foreground opacity-60 tracking-tighter italic", children: [
                      "Avalia\xE7\xE3o Global: ",
                      n.tipo_avaliacao
                    ] })
                  ] })
                ] }),
                /* @__PURE__ */ o("div", { className: "flex items-center gap-2", children: [
                  /* @__PURE__ */ o(
                    E,
                    {
                      variant: "ghost",
                      size: "sm",
                      className: "h-8 gap-2 text-[10px] font-bold uppercase transition-all hover:bg-accent/10",
                      onClick: () => Dt(Be.find((u) => u.id === n.setor_id), n),
                      children: [
                        /* @__PURE__ */ e(Sn, { className: "w-3.5 h-3.5" }),
                        " Editar Risco"
                      ]
                    }
                  ),
                  /* @__PURE__ */ o(
                    E,
                    {
                      variant: "ghost",
                      size: "sm",
                      className: "h-8 gap-2 text-[10px] font-bold uppercase text-destructive hover:bg-destructive/10",
                      onClick: () => void Ts(l, "Agente removido do setor"),
                      disabled: qa,
                      children: [
                        /* @__PURE__ */ e(Za, { className: "w-3.5 h-3.5" }),
                        " Excluir Card"
                      ]
                    }
                  )
                ] })
              ] }),
              /* @__PURE__ */ e("div", { className: "divide-y divide-border/30 bg-background/40", children: p.map((u) => {
                const h = l.find(
                  (A) => A.id === u.id || A.items.some((M) => M.id === u.id)
                ) || n, B = (() => {
                  for (const A of l) {
                    const M = A.resultados_calor?.find((Y) => Y.id === u.id || Y.funcao_id === u.funcao_id && Y.colaborador === u.colaborador);
                    if (M) return { type: "calor", data: M, entry: A };
                    const pe = A.resultados_vibracao?.find((Y) => Y.id === u.id || Y.funcao_id === u.funcao_id && Y.colaborador === u.colaborador);
                    if (pe) return { type: "vibracao", data: pe, entry: A };
                    const fe = A.resultados_componentes?.find((Y) => Y.id === u.id || Y.funcao_id === u.funcao_id && Y.colaborador === u.colaborador);
                    if (fe) return { type: "componentes", data: fe, entry: A };
                    const k = A.resultados_detalhados?.find((Y) => Y.id === u.id || Y.funcao_id === u.funcao_id && Y.colaborador === u.colaborador);
                    if (k) return { type: "detalhado", data: k, entry: A };
                  }
                  return null;
                })(), F = B?.data?.parecer_tecnico || n.parecer_tecnico;
                return /* @__PURE__ */ o("div", { className: "group/line flex items-center justify-between p-4 hover:bg-accent/[0.02] transition-colors", children: [
                  /* @__PURE__ */ o("div", { className: "flex items-center gap-4", children: [
                    /* @__PURE__ */ e("div", { className: `w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs ${F ? "bg-success/10 text-success border border-success/20" : "bg-muted text-muted-foreground border border-border/50"}`, children: F ? /* @__PURE__ */ e(lo, { className: "w-4 h-4" }) : "!" }),
                    /* @__PURE__ */ o("div", { className: "space-y-0.5", children: [
                      /* @__PURE__ */ e("p", { className: "text-sm font-black uppercase text-foreground leading-none", children: u.funcao_nome }),
                      /* @__PURE__ */ o("p", { className: "text-[10px] text-muted-foreground font-semibold uppercase tracking-tight", children: [
                        "COLABORADOR: ",
                        u.colaborador
                      ] }),
                      B && /* @__PURE__ */ o("div", { className: "flex gap-3 text-[9px] font-mono font-bold text-accent uppercase tracking-widest mt-1", children: [
                        B.type === "calor" && /* @__PURE__ */ o("span", { children: [
                          "CALOR: ",
                          B.data.resultado
                        ] }),
                        B.type === "vibracao" && /* @__PURE__ */ o("span", { children: [
                          "AREN: ",
                          B.data.aren_resultado
                        ] }),
                        B.type === "detalhado" && /* @__PURE__ */ o("span", { children: [
                          "RES: ",
                          B.data.resultado
                        ] })
                      ] })
                    ] })
                  ] }),
                  /* @__PURE__ */ o("div", { className: "flex items-center gap-2", children: [
                    /* @__PURE__ */ e(
                      E,
                      {
                        size: "sm",
                        variant: "ghost",
                        className: "h-8 w-8 p-0 text-accent hover:bg-accent/10 rounded-lg",
                        title: "Editar este risco",
                        onClick: () => Dt(Be.find((A) => A.id === h.setor_id), h),
                        children: /* @__PURE__ */ e(Ks, { className: "w-3.5 h-3.5" })
                      }
                    ),
                    /* @__PURE__ */ e(
                      E,
                      {
                        size: "sm",
                        variant: "ghost",
                        className: "h-8 w-8 p-0 text-destructive opacity-0 group-hover/line:opacity-100 transition-all hover:bg-destructive/10 rounded-lg",
                        onClick: () => void li(c, t, u.id),
                        disabled: qa,
                        children: /* @__PURE__ */ e(Za, { className: "w-3.5 h-3.5" })
                      }
                    )
                  ] })
                ] }, u.id);
              }) })
            ] }, c);
          }) })
        ] }, t);
      });
    })() }),
    te === 3 && /* @__PURE__ */ o("div", { className: "space-y-6 max-w-2xl", children: [
      /* @__PURE__ */ o("div", { className: "glass-card rounded-xl p-8 text-center", children: [
        /* @__PURE__ */ e(Nn, { className: "w-12 h-12 mx-auto text-accent mb-4" }),
        /* @__PURE__ */ o("h2", { className: "font-heading text-xl font-bold mb-2", children: [
          "Gerar Documento ",
          re
        ] }),
        /* @__PURE__ */ e("p", { className: "text-muted-foreground mb-6", children: "Selecione o template, salve, valide e gere o documento final" }),
        /* @__PURE__ */ o(K, { value: ua, onValueChange: (a) => {
          dn(a), At([]), at(!1);
        }, children: [
          /* @__PURE__ */ e(W, { className: "max-w-xs mx-auto mb-4", children: /* @__PURE__ */ e(J, { placeholder: "Selecione um template" }) }),
          /* @__PURE__ */ e(H, { children: ai.map((a) => /* @__PURE__ */ e(T, { value: a.id, children: a.title }, a.id)) })
        ] }),
        /* @__PURE__ */ o("div", { className: "flex items-center justify-center gap-2 mb-6 text-xs font-medium text-muted-foreground", children: [
          /* @__PURE__ */ o("div", { className: "flex items-center gap-1.5", children: [
            /* @__PURE__ */ e("span", { className: "w-5 h-5 rounded-full bg-accent text-accent-foreground flex items-center justify-center text-[10px] font-bold", children: "1" }),
            "Salvar"
          ] }),
          /* @__PURE__ */ e("div", { className: "w-6 h-px bg-border" }),
          /* @__PURE__ */ o("div", { className: "flex items-center gap-1.5", children: [
            /* @__PURE__ */ e("span", { className: `w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${Ka ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground"}`, children: "2" }),
            "Validar"
          ] }),
          /* @__PURE__ */ e("div", { className: "w-6 h-px bg-border" }),
          /* @__PURE__ */ o("div", { className: "flex items-center gap-1.5", children: [
            /* @__PURE__ */ e("span", { className: `w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${Ka ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"}`, children: "3" }),
            "Gerar"
          ] })
        ] }),
        /* @__PURE__ */ o("div", { className: "flex gap-3 justify-center flex-wrap", children: [
          /* @__PURE__ */ o(
            E,
            {
              variant: "outline",
              onClick: ks,
              disabled: Yn || !ua,
              className: "gap-2",
              children: [
                Yn ? /* @__PURE__ */ e(mo, { className: "w-4 h-4 animate-spin" }) : /* @__PURE__ */ e(hi, { className: "w-4 h-4" }),
                "Salvar Documento"
              ]
            }
          ),
          /* @__PURE__ */ o(
            E,
            {
              variant: "outline",
              onClick: Ds,
              disabled: Zn || !ua,
              className: `gap-2 ${Ka ? "border-emerald-500 text-emerald-600" : ""}`,
              children: [
                Zn ? /* @__PURE__ */ e(mo, { className: "w-4 h-4 animate-spin" }) : Ka ? /* @__PURE__ */ e(Gs, { className: "w-4 h-4" }) : /* @__PURE__ */ e(Us, { className: "w-4 h-4" }),
                Ka ? "Validado \u2713" : "Validar Documento"
              ]
            }
          ),
          /* @__PURE__ */ o(
            E,
            {
              className: `gap-2 ${Ka ? "bg-accent text-accent-foreground hover:bg-accent/90" : "bg-muted text-muted-foreground cursor-not-allowed"}`,
              onClick: Rs,
              disabled: Pn || !ua || !Ka,
              children: [
                Pn ? /* @__PURE__ */ e(mo, { className: "w-4 h-4 animate-spin" }) : /* @__PURE__ */ e(Nn, { className: "w-4 h-4" }),
                "Gerar Documento"
              ]
            }
          )
        ] }),
        !Ka && ua && /* @__PURE__ */ e("p", { className: "text-xs text-muted-foreground mt-3 italic", children: "\u{1F512} Salve e valide o documento antes de gerar o arquivo final" })
      ] }),
      ln.length > 0 && /* @__PURE__ */ o("div", { className: "glass-card rounded-xl p-6 border-destructive/30 border", children: [
        /* @__PURE__ */ o("div", { className: "flex items-center gap-2 mb-4", children: [
          /* @__PURE__ */ e(Cn, { className: "w-5 h-5 text-destructive" }),
          /* @__PURE__ */ o("h3", { className: "font-heading font-bold text-destructive", children: [
            ln.length,
            " erro(s) encontrado(s) no template"
          ] })
        ] }),
        /* @__PURE__ */ e("p", { className: "text-sm text-muted-foreground mb-4", children: "Corrija esses erros no arquivo .docx e fa\xE7a upload novamente em Templates." }),
        /* @__PURE__ */ e("div", { className: "space-y-3 max-h-[400px] overflow-y-auto", children: ln.map((a, t) => /* @__PURE__ */ e("div", { className: "bg-muted/50 rounded-lg p-4 border border-border text-left", children: /* @__PURE__ */ o("div", { className: "flex items-start gap-2", children: [
          /* @__PURE__ */ o("span", { className: "bg-destructive text-destructive-foreground text-xs font-bold rounded px-2 py-0.5 shrink-0", children: [
            "ERRO ",
            t + 1
          ] }),
          /* @__PURE__ */ o("div", { className: "space-y-1 text-sm min-w-0", children: [
            /* @__PURE__ */ o("p", { children: [
              /* @__PURE__ */ e("span", { className: "font-semibold", children: "Tipo:" }),
              " ",
              a.tipo
            ] }),
            a.variavel && /* @__PURE__ */ o("p", { children: [
              /* @__PURE__ */ e("span", { className: "font-semibold", children: "Vari\xE1vel/Tag:" }),
              " ",
              /* @__PURE__ */ e("code", { className: "bg-muted px-1 rounded", children: a.variavel })
            ] }),
            /* @__PURE__ */ o("p", { children: [
              /* @__PURE__ */ e("span", { className: "font-semibold", children: "Detalhe:" }),
              " ",
              a.explicacao
            ] }),
            a.correcao && /* @__PURE__ */ o("p", { className: "text-accent font-medium", children: [
              /* @__PURE__ */ e("span", { className: "font-semibold", children: "\u270F\uFE0F Corre\xE7\xE3o:" }),
              " ",
              a.correcao
            ] })
          ] })
        ] }) }, t)) })
      ] })
    ] }),
    /* @__PURE__ */ o("div", { className: "flex justify-between items-center gap-3 mt-6 max-w-2xl flex-wrap", children: [
      /* @__PURE__ */ o(E, { variant: "outline", onClick: () => te > 0 ? Ce(te - 1) : C("/documentos"), className: "gap-2", children: [
        /* @__PURE__ */ e(yn, { className: "w-4 h-4" }),
        te === 0 ? "Voltar" : "Anterior"
      ] }),
      /* @__PURE__ */ o("div", { className: "flex gap-2 items-center", children: [
        /* @__PURE__ */ o(
          E,
          {
            type: "button",
            variant: "outline",
            onClick: () => Ia(!1),
            disabled: qa || !w,
            className: "gap-2",
            title: "Salva o progresso atual sem validar",
            children: [
              qa ? /* @__PURE__ */ e(mo, { className: "w-4 h-4 animate-spin" }) : /* @__PURE__ */ e(hi, { className: "w-4 h-4" }),
              "Salvar"
            ]
          }
        ),
        ko === "saving" ? /* @__PURE__ */ o("span", { className: "text-xs text-muted-foreground flex items-center gap-1", children: [
          /* @__PURE__ */ e(mo, { className: "w-3 h-3 animate-spin" }),
          " \u{1F7E1} Salvando..."
        ] }) : ko === "syncing" ? /* @__PURE__ */ o("span", { className: "text-xs text-muted-foreground flex items-center gap-1", children: [
          /* @__PURE__ */ e(mo, { className: "w-3 h-3 animate-spin" }),
          " \u{1F504} Sincronizando..."
        ] }) : ko === "offline" ? /* @__PURE__ */ o("span", { className: "text-xs text-destructive flex items-center gap-1", title: wt, children: [
          /* @__PURE__ */ e(Ot, { className: "w-3 h-3" }),
          " \u{1F534} Sem conex\xE3o \u2014 altera\xE7\xF5es protegidas"
        ] }) : ko === "pending" ? /* @__PURE__ */ e("span", { className: "text-xs text-accent-foreground", title: wt, children: "\u{1F7E0} Altera\xE7\xF5es pendentes" }) : ko === "conflict" ? /* @__PURE__ */ e("span", { className: "text-xs text-destructive", title: wt, children: "\u{1F7E0} Altera\xE7\xE3o mais recente \u2014 revis\xE3o necess\xE1ria" }) : ko === "error" ? /* @__PURE__ */ e("span", { className: "text-xs text-destructive", title: wt, children: "Erro ao salvar" }) : ni ? /* @__PURE__ */ o("span", { className: "text-xs text-muted-foreground", children: [
          "\u{1F7E2} ",
          vs === "auto" ? "Sincronizado" : "Salvo",
          " \u2022 \xDAltima atualiza\xE7\xE3o: ",
          ni
        ] }) : null,
        te < wn.length - 1 && /* @__PURE__ */ o(
          E,
          {
            onClick: async () => {
              if (w) {
                if (g && !xa) {
                  I.error("Aguarde o documento terminar de carregar antes de avan\xE7ar.");
                  return;
                }
                const a = await Ia(!0);
                if (a !== "confirmed") {
                  (a === "queued" || a === "conflict") && I.info("Aguardando confirma\xE7\xE3o do banco. Seus dados foram mantidos nesta tela.");
                  return;
                }
              }
              Ce(te + 1);
            },
            disabled: !Cs() || qa,
            className: "bg-accent text-accent-foreground hover:bg-accent/90 gap-2",
            children: [
              "Avan\xE7ar",
              /* @__PURE__ */ e(bi, { className: "w-4 h-4" })
            ]
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ e(Ze, { open: ji, onOpenChange: ut, children: /* @__PURE__ */ o(Xe, { className: "sm:max-w-5xl max-h-[90vh] overflow-y-auto p-0", children: [
      /* @__PURE__ */ e(ca, { className: "p-6 pb-0", children: /* @__PURE__ */ o(Ye, { className: "font-heading text-2xl font-bold text-accent uppercase tracking-tight", children: [
        "Avalia\xE7\xE3o de Risco por Setor (",
        U,
        ")"
      ] }) }),
      /* @__PURE__ */ o("div", { className: "p-8 pt-4 space-y-10", children: [
        /* @__PURE__ */ o("section", { className: "space-y-6", children: [
          /* @__PURE__ */ o("div", { className: "flex items-center gap-3 border-b border-accent/10 pb-3", children: [
            /* @__PURE__ */ e("div", { className: "bg-accent/10 p-2 rounded-lg text-accent", children: /* @__PURE__ */ e(Sn, { className: "w-5 h-5" }) }),
            /* @__PURE__ */ e("h3", { className: "font-heading font-bold text-base uppercase tracking-wider text-foreground", children: "SE\xC7\xC3O 1: CLASSIFICA\xC7\xC3O DA AVALIA\xC7\xC3O" })
          ] }),
          /* @__PURE__ */ o("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-8 bg-muted/5 p-6 rounded-xl border border-muted-foreground/10", children: [
            /* @__PURE__ */ o("div", { className: "space-y-2", children: [
              /* @__PURE__ */ e(x, { className: "text-xs font-bold uppercase text-muted-foreground", children: "Tipo de Avalia\xE7\xE3o *" }),
              /* @__PURE__ */ o(
                K,
                {
                  value: m.tipo_avaliacao,
                  onValueChange: (a) => $({ ...m, tipo_avaliacao: a }),
                  disabled: q,
                  children: [
                    /* @__PURE__ */ e(W, { className: "mt-1 h-12 text-base border-muted-foreground/20 hover:border-accent/50 transition-colors", children: /* @__PURE__ */ e(J, { placeholder: "Selecione o tipo" }) }),
                    /* @__PURE__ */ o(H, { children: [
                      /* @__PURE__ */ e(T, { value: "qualitativa", children: "Qualitativa" }),
                      !q && /* @__PURE__ */ e(T, { value: "quantitativa", children: "Quantitativa" })
                    ] })
                  ]
                }
              ),
              q && /* @__PURE__ */ e("p", { className: "text-[10px] text-muted-foreground", children: "Periculosidade \xE9 sempre qualitativa." })
            ] }),
            /* @__PURE__ */ o("div", { className: "space-y-2", children: [
              /* @__PURE__ */ e(x, { className: "text-xs font-bold uppercase text-muted-foreground", children: "Tipo de Agente" }),
              /* @__PURE__ */ o(
                K,
                {
                  value: m.tipo_agente,
                  onValueChange: (a) => $({
                    ...m,
                    tipo_agente: a,
                    agente_id: "",
                    agente_nome: "",
                    codigo_esocial: "",
                    descricao_esocial: "",
                    propagacao: "",
                    tipo_exposicao: "",
                    fonte_geradora: "",
                    danos_saude: "",
                    medidas_controle: ""
                  }),
                  disabled: q,
                  children: [
                    /* @__PURE__ */ e(W, { className: "mt-1 h-12 border-muted-foreground/20 hover:border-accent/50 transition-colors", children: /* @__PURE__ */ e(J, { placeholder: q ? "Acidente" : "Selecione o tipo de agente" }) }),
                    /* @__PURE__ */ e(H, { children: Array.from(new Set((Et || []).map((a) => a.tipo).filter(Boolean))).sort((a, t) => String(a).localeCompare(String(t))).map((a) => /* @__PURE__ */ e(T, { value: a, children: a }, a)) })
                  ]
                }
              ),
              q && /* @__PURE__ */ e("p", { className: "text-[10px] text-muted-foreground", children: 'Periculosidade \xE9 sempre "Acidente".' })
            ] })
          ] })
        ] }),
        /* @__PURE__ */ o("section", { className: "space-y-6", children: [
          /* @__PURE__ */ o("div", { className: "flex items-center gap-3 border-b border-accent/10 pb-3", children: [
            /* @__PURE__ */ e("div", { className: "bg-accent/10 p-2 rounded-lg text-accent", children: /* @__PURE__ */ e(lo, { className: "w-5 h-5" }) }),
            /* @__PURE__ */ e("h3", { className: "font-heading font-bold text-base uppercase tracking-wider text-foreground", children: "SE\xC7\xC3O 2: IDENTIFICA\xC7\xC3O" })
          ] }),
          /* @__PURE__ */ e("div", { className: "space-y-6 bg-muted/5 p-6 rounded-xl border border-muted-foreground/10", children: /* @__PURE__ */ o("div", { className: "grid grid-cols-1 gap-6", children: [
            /* @__PURE__ */ o("div", { className: "space-y-2", children: [
              /* @__PURE__ */ e(x, { className: "text-xs font-bold uppercase text-muted-foreground", children: "Setor Avaliado" }),
              /* @__PURE__ */ e(z, { value: Ne?.nome_setor || "", readOnly: !0, className: "mt-1 h-12 bg-muted/30 border-muted-foreground/20 font-medium" })
            ] }),
            /* @__PURE__ */ o("div", { className: "space-y-2", children: [
              /* @__PURE__ */ e(x, { className: "text-xs font-bold uppercase text-muted-foreground", children: "Fun\xE7\xF5es do GES" }),
              /* @__PURE__ */ e(
                z,
                {
                  className: "mt-1 h-12 border-muted-foreground/20 focus-visible:ring-accent",
                  placeholder: "Descreva as fun\xE7\xF5es do GES",
                  value: m.funcoes_ges,
                  onChange: (a) => $({ ...m, funcoes_ges: a.target.value })
                }
              )
            ] }),
            m.tipo_avaliacao === "qualitativa" && /* @__PURE__ */ o("div", { className: "space-y-4 animate-in fade-in slide-in-from-top-2 duration-300", children: [
              /* @__PURE__ */ e(x, { className: "text-xs font-bold uppercase text-muted-foreground", children: "Colaboradores e Fun\xE7\xF5es Avaliadas" }),
              /* @__PURE__ */ e("div", { className: "space-y-4", children: m.items.map((a, t) => /* @__PURE__ */ o("div", { className: "flex gap-4 items-end group animate-in fade-in slide-in-from-top-1", children: [
                /* @__PURE__ */ e("div", { className: "flex-[1.5] space-y-1.5", children: /* @__PURE__ */ e(
                  z,
                  {
                    className: "h-11 border-muted-foreground/20 focus-visible:ring-accent",
                    placeholder: "Nome do Colaborador",
                    value: a.colaborador,
                    onChange: (i) => si(t, "colaborador", i.target.value)
                  }
                ) }),
                /* @__PURE__ */ e("div", { className: "flex-1 space-y-1.5", children: /* @__PURE__ */ o(K, { value: a.funcao_id, onValueChange: (i) => si(t, "funcao_id", i), children: [
                  /* @__PURE__ */ e(W, { className: "h-11 border-muted-foreground/20 focus-visible:ring-accent", children: /* @__PURE__ */ e(J, { placeholder: "Selecione a Fun\xE7\xE3o" }) }),
                  /* @__PURE__ */ e(H, { children: vo(Ne?.id).map((i) => /* @__PURE__ */ e(T, { value: i.id, children: i.nome_funcao }, i.id)) })
                ] }) }),
                /* @__PURE__ */ e("div", { className: "flex-[0.8] space-y-1.5", children: /* @__PURE__ */ e(
                  uo,
                  {
                    className: "h-11 border-muted-foreground/20 focus-visible:ring-accent",
                    value: m.data_avaliacao,
                    onChange: (i) => $({ ...m, data_avaliacao: i })
                  }
                ) }),
                t > 0 && /* @__PURE__ */ e(
                  E,
                  {
                    variant: "ghost",
                    size: "icon",
                    className: "text-destructive h-11 w-11 shrink-0 hover:bg-destructive/10 hover:text-destructive transition-colors",
                    onClick: () => {
                      const i = m.items.filter((r, s) => s !== t);
                      $({ ...m, items: i });
                    },
                    children: /* @__PURE__ */ e(Za, { className: "w-5 h-5" })
                  }
                )
              ] }, t)) }),
              /* @__PURE__ */ o(
                E,
                {
                  variant: "outline",
                  size: "lg",
                  onClick: ys,
                  className: "mt-2 text-accent border-accent/20 hover:bg-accent/5 gap-2 font-semibold h-11",
                  children: [
                    /* @__PURE__ */ e(ba, { className: "w-5 h-5" }),
                    "Adicionar Colaborador/Fun\xE7\xE3o"
                  ]
                }
              )
            ] })
          ] }) })
        ] }),
        /* @__PURE__ */ o("section", { className: "space-y-4", children: [
          /* @__PURE__ */ o("div", { className: "flex items-center gap-2 border-b pb-2", children: [
            /* @__PURE__ */ e("div", { className: "bg-accent/10 p-1.5 rounded text-accent", children: /* @__PURE__ */ e(lo, { className: "w-4 h-4" }) }),
            /* @__PURE__ */ e("h3", { className: "font-heading font-bold text-sm uppercase tracking-wider", children: "SE\xC7\xC3O 3: AGENTE" })
          ] }),
          /* @__PURE__ */ o("div", { className: "space-y-4", children: [
            /* @__PURE__ */ o("div", { children: [
              /* @__PURE__ */ o(x, { children: [
                "Agente ",
                m.tipo_agente && /* @__PURE__ */ o("span", { className: "text-muted-foreground font-normal", children: [
                  "(",
                  m.tipo_agente,
                  ")"
                ] })
              ] }),
              /* @__PURE__ */ o(K, { value: m.agente_id, onValueChange: xs, disabled: !m.tipo_agente && !q, children: [
                /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: !m.tipo_agente && !q ? "Selecione primeiro o Tipo de Agente" : "Selecione o Agente" }) }),
                /* @__PURE__ */ e(H, { children: Et.filter((a) => !m.tipo_agente || a.tipo === m.tipo_agente).map((a) => /* @__PURE__ */ e(T, { value: a.id, children: a.nome }, a.id)) })
              ] })
            ] }),
            /* @__PURE__ */ o("div", { className: "grid grid-cols-2 gap-4", children: [
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { children: "C\xF3digo eSocial" }),
                /* @__PURE__ */ e(z, { value: m.codigo_esocial, onChange: (a) => $({ ...m, codigo_esocial: a.target.value }), className: "mt-1" })
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { children: "Descri\xE7\xE3o eSocial" }),
                /* @__PURE__ */ e(z, { value: m.descricao_esocial, onChange: (a) => $({ ...m, descricao_esocial: a.target.value }), className: "mt-1" })
              ] })
            ] }),
            /* @__PURE__ */ o("div", { className: "grid grid-cols-2 gap-4", children: [
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { children: "Propaga\xE7\xE3o" }),
                /* @__PURE__ */ e(z, { value: m.propagacao, onChange: (a) => $({ ...m, propagacao: a.target.value }), className: "mt-1" })
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { children: "Tipo de Exposi\xE7\xE3o" }),
                /* @__PURE__ */ e(z, { value: m.tipo_exposicao, onChange: (a) => $({ ...m, tipo_exposicao: a.target.value }), className: "mt-1" })
              ] })
            ] }),
            /* @__PURE__ */ o("div", { children: [
              /* @__PURE__ */ e(x, { children: "Fonte Geradora" }),
              /* @__PURE__ */ e(z, { value: m.fonte_geradora, onChange: (a) => $({ ...m, fonte_geradora: a.target.value }), className: "mt-1" })
            ] }),
            /* @__PURE__ */ o("div", { children: [
              /* @__PURE__ */ e(x, { children: "Danos \xE0 Sa\xFAde" }),
              /* @__PURE__ */ e(z, { value: m.danos_saude, onChange: (a) => $({ ...m, danos_saude: a.target.value }), className: "mt-1" })
            ] }),
            /* @__PURE__ */ o("div", { children: [
              /* @__PURE__ */ e(x, { children: "Medidas de Controle Existentes" }),
              /* @__PURE__ */ e(z, { value: m.medidas_controle, onChange: (a) => $({ ...m, medidas_controle: a.target.value }), className: "mt-1" })
            ] })
          ] })
        ] }),
        (() => {
          const a = (m.tipo_agente || "").toLowerCase(), t = m.tipo_avaliacao === "qualitativa" || a.includes("biol\xF3gic") || a.includes("biologic") || a.includes("qu\xEDmicos - qualitat") || a.includes("quimicos - qualitat") || a.includes("radia\xE7\xE3o n\xE3o ionizante") || a.includes("radiacao nao ionizante") || a.includes("frio");
          return /* @__PURE__ */ o("section", { className: "space-y-4", children: [
            /* @__PURE__ */ o("div", { className: "flex items-center gap-2 border-b pb-2", children: [
              /* @__PURE__ */ e("div", { className: "bg-accent/10 p-1.5 rounded text-accent", children: /* @__PURE__ */ e(lo, { className: "w-4 h-4" }) }),
              /* @__PURE__ */ e("h3", { className: "font-heading font-bold text-sm uppercase tracking-wider", children: "SE\xC7\xC3O 4: AVALIA\xC7\xC3O T\xC9CNICA" })
            ] }),
            t ? /* @__PURE__ */ o("div", { children: [
              /* @__PURE__ */ o(x, { children: [
                "Descri\xE7\xE3o da Avalia\xE7\xE3o T\xE9cnica ",
                /* @__PURE__ */ e("span", { className: "text-destructive", children: "*" })
              ] }),
              /* @__PURE__ */ e(
                zo,
                {
                  className: "mt-1",
                  placeholder: "Descreva tecnicamente a avalia\xE7\xE3o qualitativa do agente...",
                  value: m.descricao_tecnica,
                  onChange: (i) => $({ ...m, descricao_tecnica: i.target.value })
                }
              )
            ] }) : /* @__PURE__ */ o(Ut, { children: [
              /* @__PURE__ */ o("div", { className: "grid grid-cols-2 gap-4", children: [
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { children: "T\xE9cnica de Amostragem" }),
                  /* @__PURE__ */ o(K, { value: m.tecnica_id, onValueChange: (i) => $({ ...m, tecnica_id: i }), children: [
                    /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Selecione" }) }),
                    /* @__PURE__ */ e(H, { children: Ca.map((i) => /* @__PURE__ */ e(T, { value: i.id, children: i.nome }, i.id)) })
                  ] })
                ] }),
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { children: "Equipamento" }),
                  (() => {
                    const i = An(m.agente_nome, m.tipo_avaliacao), r = /* @__PURE__ */ new Set(), s = de.filter((n) => !n?.id || r.has(n.id) ? !1 : (r.add(n.id), !0)), c = i.length > 0 ? s.filter((n) => i.includes(n.tipo)) : s, l = c.length > 0 ? c : s;
                    return /* @__PURE__ */ o(K, { value: m.equipamento_id || "", onValueChange: (n) => $({ ...m, equipamento_id: n }), children: [
                      /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Selecione" }) }),
                      /* @__PURE__ */ e(H, { children: l.length === 0 ? /* @__PURE__ */ e(T, { value: "__none", disabled: !0, children: "Nenhum equipamento cadastrado" }) : l.map((n) => /* @__PURE__ */ e(T, { value: n.id, children: Me(n) }, n.id)) })
                    ] });
                  })()
                ] })
              ] }),
              (() => {
                const i = (m.tipo_agente || "").toLowerCase();
                return i.includes("f\xEDsi") || i.includes("fisi") || i.includes("qu\xEDmi") || i.includes("quimi") ? /* @__PURE__ */ o("div", { className: "grid grid-cols-2 gap-4 mt-4 animate-in fade-in slide-in-from-top-1", children: [
                  /* @__PURE__ */ o("div", { children: [
                    /* @__PURE__ */ e(x, { children: "Tempo de Coleta" }),
                    /* @__PURE__ */ e(
                      z,
                      {
                        className: "mt-1",
                        placeholder: "Ex: 480",
                        value: m.tempo_coleta,
                        onChange: (s) => $({ ...m, tempo_coleta: s.target.value })
                      }
                    )
                  ] }),
                  /* @__PURE__ */ o("div", { children: [
                    /* @__PURE__ */ e(x, { children: "Unidade do Tempo" }),
                    /* @__PURE__ */ o(K, { value: m.unidade_tempo_coleta, onValueChange: (s) => $({ ...m, unidade_tempo_coleta: s }), children: [
                      /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Selecione" }) }),
                      /* @__PURE__ */ o(H, { children: [
                        /* @__PURE__ */ e(T, { value: "Min", children: "Min" }),
                        /* @__PURE__ */ e(T, { value: "Horas", children: "Horas" })
                      ] })
                    ] })
                  ] })
                ] }) : null;
              })()
            ] })
          ] });
        })(),
        (() => {
          const a = (m.agente_nome || "").toLowerCase().includes("ru\xEDdo") || (m.agente_nome || "").toLowerCase().includes("ruido");
          return /* @__PURE__ */ o("section", { className: "space-y-4 animate-in fade-in slide-in-from-top-2", children: [
            /* @__PURE__ */ o("div", { className: "flex items-center gap-2 border-b pb-2", children: [
              /* @__PURE__ */ e("div", { className: "bg-accent/10 p-1.5 rounded text-accent", children: /* @__PURE__ */ e(lo, { className: "w-4 h-4" }) }),
              /* @__PURE__ */ e("h3", { className: "font-heading font-bold text-sm uppercase tracking-wider", children: "SE\xC7\xC3O 5: EPI / EPC" })
            ] }),
            /* @__PURE__ */ o("div", { className: "space-y-3", children: [
              /* @__PURE__ */ e("p", { className: "text-xs font-semibold text-muted-foreground uppercase tracking-wider", children: "EPI \u2014 Equipamento de Prote\xE7\xE3o Individual" }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { children: "EPI" }),
                /* @__PURE__ */ o(K, { value: Ee.epi_id, onValueChange: (t) => Ya({ ...Ee, epi_id: t }), children: [
                  /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Selecione o EPI" }) }),
                  /* @__PURE__ */ e(H, { children: Wn.length === 0 ? /* @__PURE__ */ e(T, { value: "__none", disabled: !0, children: "Nenhum EPI vinculado a este agente" }) : Wn.map((t) => /* @__PURE__ */ e(T, { value: t.id, children: t.nome }, t.id)) })
                ] })
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { children: "CA (Certificado de Aprova\xE7\xE3o)" }),
                /* @__PURE__ */ e(z, { className: "mt-1", placeholder: "Ex: CA 12345", value: Ee.epi_ca, onChange: (t) => Ya({ ...Ee, epi_ca: t.target.value }) })
              ] }),
              a && /* @__PURE__ */ o("div", { className: "animate-in fade-in slide-in-from-top-1", children: [
                /* @__PURE__ */ e(x, { children: "Atenua\xE7\xE3o" }),
                /* @__PURE__ */ e(z, { className: "mt-1", placeholder: "Ex: 20 dB(A)", value: Ee.epi_atenuacao, onChange: (t) => Ya({ ...Ee, epi_atenuacao: t.target.value }) })
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { children: "\xC9 eficaz?" }),
                /* @__PURE__ */ o(K, { value: Ee.epi_eficaz, onValueChange: (t) => Ya({ ...Ee, epi_eficaz: t }), children: [
                  /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Selecione" }) }),
                  /* @__PURE__ */ o(H, { children: [
                    /* @__PURE__ */ e(T, { value: "Sim", children: "Sim" }),
                    /* @__PURE__ */ e(T, { value: "N\xE3o", children: "N\xE3o" })
                  ] })
                ] })
              ] })
            ] }),
            /* @__PURE__ */ o("div", { className: "space-y-3 pt-2 border-t", children: [
              /* @__PURE__ */ e("p", { className: "text-xs font-semibold text-muted-foreground uppercase tracking-wider", children: "EPC \u2014 Equipamento de Prote\xE7\xE3o Coletiva" }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { children: "EPC" }),
                /* @__PURE__ */ o(K, { value: Ee.epc_id, onValueChange: (t) => Ya({ ...Ee, epc_id: t }), children: [
                  /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Selecione o EPC" }) }),
                  /* @__PURE__ */ e(H, { children: Jn.length === 0 ? /* @__PURE__ */ e(T, { value: "__none", disabled: !0, children: "Nenhum EPC vinculado a este agente" }) : Jn.map((t) => /* @__PURE__ */ e(T, { value: t.id, children: t.nome }, t.id)) })
                ] })
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { children: "\xC9 eficaz?" }),
                /* @__PURE__ */ o(K, { value: Ee.epc_eficaz, onValueChange: (t) => Ya({ ...Ee, epc_eficaz: t }), children: [
                  /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Selecione" }) }),
                  /* @__PURE__ */ o(H, { children: [
                    /* @__PURE__ */ e(T, { value: "Sim", children: "Sim" }),
                    /* @__PURE__ */ e(T, { value: "N\xE3o", children: "N\xE3o" })
                  ] })
                ] })
              ] })
            ] })
          ] });
        })(),
        (() => {
          if (q) return null;
          const a = (m.tipo_agente || "").toLowerCase(), t = a.includes("f\xEDsi") || a.includes("fisi"), i = Fi(m.agente_nome || "", m.tipo_agente || "", m.tipo_avaliacao || "");
          return !i && (m.tipo_avaliacao === "qualitativa" || a.includes("biol\xF3gic") || a.includes("biologic") || a.includes("qu\xEDmicos - qualitat") || a.includes("quimicos - qualitat") || a.includes("radia\xE7\xE3o n\xE3o ionizante") || a.includes("radiacao nao ionizante") || a.includes("frio")) ? null : /* @__PURE__ */ o("section", { className: "space-y-4 animate-in fade-in slide-in-from-top-2", children: [
            /* @__PURE__ */ o("div", { className: "flex items-center gap-2 border-b pb-2", children: [
              /* @__PURE__ */ e("div", { className: "bg-accent/10 p-1.5 rounded text-accent", children: /* @__PURE__ */ e(lo, { className: "w-4 h-4" }) }),
              /* @__PURE__ */ e("h3", { className: "font-heading font-bold text-sm uppercase tracking-wider", children: "SE\xC7\xC3O 6: RESULTADOS" })
            ] }),
            (t || a.includes("qu\xEDmi") || a.includes("quimi")) && /* @__PURE__ */ o("div", { className: "space-y-3 animate-in fade-in slide-in-from-top-1", children: [
              /* @__PURE__ */ o("div", { className: "flex items-center justify-between", children: [
                /* @__PURE__ */ e(x, { className: "text-xs font-bold uppercase text-muted-foreground", children: "Equipamentos Utilizados na Avalia\xE7\xE3o" }),
                /* @__PURE__ */ o(
                  E,
                  {
                    variant: "outline",
                    size: "sm",
                    className: "gap-1.5 text-accent border-accent/20 hover:bg-accent/5",
                    onClick: () => {
                      $((s) => ({
                        ...s,
                        equipamentos_avaliacao: [
                          ...s.equipamentos_avaliacao,
                          { id: crypto.randomUUID(), agente_nome: s.agente_nome, nome_equipamento: "", modelo_equipamento: "", serie_equipamento: "", data_avaliacao: s.data_avaliacao, data_calibracao: "" }
                        ]
                      }));
                    },
                    children: [
                      /* @__PURE__ */ e(ba, { className: "w-3 h-3" }),
                      " Equipamento"
                    ]
                  }
                )
              ] }),
              m.equipamentos_avaliacao.map((s, c) => {
                const n = de.find((p) => p.id === s.equipamento_id)?.equipamentos_ho_registros || [];
                return /* @__PURE__ */ o("div", { className: "grid grid-cols-6 gap-2 items-end bg-muted/10 p-3 rounded-lg border", children: [
                  /* @__PURE__ */ o("div", { className: "col-span-2", children: [
                    /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase", children: "Equipamento" }),
                    /* @__PURE__ */ o(
                      K,
                      {
                        value: s.equipamento_id || "",
                        onValueChange: (p) => {
                          const u = de.find((D) => D.id === p), h = [...m.equipamentos_avaliacao];
                          h[c] = {
                            ...h[c],
                            equipamento_id: p,
                            nome_equipamento: Me(u),
                            registro_id: "",
                            serie_equipamento: "",
                            modelo_equipamento: "",
                            data_calibracao: ""
                          }, $((D) => ({ ...D, equipamentos_avaliacao: h }));
                        },
                        children: [
                          /* @__PURE__ */ e(W, { className: "mt-1 h-8 text-xs", children: /* @__PURE__ */ e(J, { placeholder: "Selecione" }) }),
                          /* @__PURE__ */ e(H, { children: (() => {
                            const p = An(m.agente_nome, m.tipo_avaliacao), u = /* @__PURE__ */ new Set(), h = de.filter((F) => !F?.id || u.has(F.id) ? !1 : (u.add(F.id), !0)), D = p.length > 0 ? h.filter((F) => p.includes(F.tipo)) : h, B = D.length > 0 ? D : h;
                            return B.length === 0 ? /* @__PURE__ */ e(T, { value: "__none", disabled: !0, children: "Nenhum equipamento" }) : B.map((F) => /* @__PURE__ */ e(T, { value: F.id, children: Me(F) }, F.id));
                          })() })
                        ]
                      }
                    )
                  ] }),
                  /* @__PURE__ */ o("div", { children: [
                    /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase", children: "N\xBA S\xE9rie" }),
                    /* @__PURE__ */ o(
                      K,
                      {
                        value: s.registro_id || "",
                        onValueChange: async (p) => {
                          const u = n.find((B) => B.id === p), h = u?.numero_serie || "";
                          if (h && w && Ne?.id) {
                            const B = ie.find(
                              (F) => F.setor_id && F.setor_id !== Ne.id && (F.equipamentos_avaliacao || []).some((A) => (A?.serie_equipamento || "") === h)
                            );
                            if (B) {
                              I.error(`N\xBA de S\xE9rie "${h}" j\xE1 est\xE1 vinculado ao setor "${B.setor_nome || "outro setor"}" desta empresa.`);
                              return;
                            }
                            try {
                              const { data: F } = await X.from("ltcat_avaliacoes").select("id, setor_id").eq("empresa_id", w).eq("tipo_documento", "ltcat").neq("setor_id", Ne.id), A = (F || []).map((M) => M.id);
                              if (A.length > 0) {
                                const { data: M } = await X.from("ltcat_av_equipamentos").select("serie_equipamento, avaliacao_id").in("avaliacao_id", A).eq("serie_equipamento", h).limit(1);
                                if (M && M.length > 0) {
                                  const pe = (F || []).find((k) => k.id === M[0].avaliacao_id)?.setor_id, fe = Be.find((k) => k.id === pe)?.nome_setor || "outro setor";
                                  I.error(`N\xBA de S\xE9rie "${h}" j\xE1 est\xE1 vinculado ao setor "${fe}" desta empresa.`);
                                  return;
                                }
                              }
                            } catch (F) {
                              console.warn("Falha ao validar duplicidade de s\xE9rie:", F);
                            }
                          }
                          const D = [...m.equipamentos_avaliacao];
                          D[c] = {
                            ...D[c],
                            registro_id: p,
                            serie_equipamento: h,
                            modelo_equipamento: u?.marca_modelo || "",
                            data_calibracao: u?.data_calibracao || ""
                          }, $((B) => ({ ...B, equipamentos_avaliacao: D }));
                        },
                        disabled: !s.equipamento_id || n.length === 0,
                        children: [
                          /* @__PURE__ */ e(W, { className: "mt-1 h-8 text-xs", children: /* @__PURE__ */ e(J, { placeholder: s.equipamento_id ? n.length === 0 ? "Sem registros" : "Selecione" : "Selecione equip." }) }),
                          /* @__PURE__ */ e(H, { children: n.map((p) => /* @__PURE__ */ e(T, { value: p.id, children: p.numero_serie }, p.id)) })
                        ]
                      }
                    )
                  ] }),
                  /* @__PURE__ */ o("div", { children: [
                    /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase", children: "Marca/Modelo" }),
                    /* @__PURE__ */ e(z, { className: "mt-1 h-8 text-xs bg-muted/40", readOnly: !0, value: s.modelo_equipamento || "", placeholder: "\u2014" })
                  ] }),
                  /* @__PURE__ */ o("div", { children: [
                    /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase", children: "Data Calib." }),
                    /* @__PURE__ */ e(z, { className: "mt-1 h-8 text-xs bg-muted/40", readOnly: !0, value: s.data_calibracao ? Qe(s.data_calibracao + "T00:00:00") : "", placeholder: "\u2014" })
                  ] }),
                  /* @__PURE__ */ o("div", { children: [
                    /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase", children: "Data Aval." }),
                    /* @__PURE__ */ o("div", { className: "flex gap-1 items-end", children: [
                      /* @__PURE__ */ e(uo, { className: "mt-1 h-8 text-xs flex-1", value: s.data_avaliacao || "", onChange: (p) => {
                        const u = [...m.equipamentos_avaliacao];
                        u[c] = { ...u[c], data_avaliacao: p }, $((h) => ({ ...h, equipamentos_avaliacao: u }));
                      } }),
                      /* @__PURE__ */ e(E, { variant: "ghost", size: "icon", className: "text-destructive h-8 w-8 shrink-0", onClick: () => {
                        $((p) => ({ ...p, equipamentos_avaliacao: p.equipamentos_avaliacao.filter((u, h) => h !== c) }));
                      }, children: /* @__PURE__ */ e(Za, { className: "w-3 h-3" }) })
                    ] })
                  ] })
                ] }, s.id);
              })
            ] }),
            $t(m.agente_nome || "") && /* @__PURE__ */ o("div", { className: "space-y-4", children: [
              /* @__PURE__ */ o("div", { className: "flex flex-wrap gap-2 items-center", children: [
                /* @__PURE__ */ o(E, { variant: "outline", className: "text-accent border-accent/20 hover:bg-accent/5 gap-2", onClick: As, children: [
                  /* @__PURE__ */ e(ba, { className: "w-4 h-4" }),
                  " + Resultado"
                ] }),
                (m.resultados_vibracao?.length ?? 0) > 1 && Ba(m.agente_nome || "") && /* @__PURE__ */ o(
                  E,
                  {
                    variant: "outline",
                    className: "gap-2 border-primary/30 text-primary hover:bg-primary/5",
                    onClick: () => {
                      zn("vci"), gt(!0);
                    },
                    children: [
                      /* @__PURE__ */ e(qo, { className: "w-4 h-4" }),
                      " C\xE1lculo da M\xE9dia VCI"
                    ]
                  }
                ),
                (m.resultados_vibracao?.length ?? 0) > 1 && Po(m.agente_nome || "") && /* @__PURE__ */ o(
                  E,
                  {
                    variant: "outline",
                    className: "gap-2 border-primary/30 text-primary hover:bg-primary/5",
                    onClick: () => {
                      zn("vmb"), gt(!0);
                    },
                    children: [
                      /* @__PURE__ */ e(qo, { className: "w-4 h-4" }),
                      " C\xE1lculo da M\xE9dia VMB"
                    ]
                  }
                )
              ] }),
              m.resultados_vibracao && m.resultados_vibracao.length > 0 && /* @__PURE__ */ e("div", { className: "space-y-2", children: m.resultados_vibracao.map((s, c) => /* @__PURE__ */ o("div", { className: "p-3 border rounded-lg bg-muted/20", children: [
                /* @__PURE__ */ o("div", { className: "font-bold text-sm", children: [
                  s.funcao_nome,
                  " \u2014 ",
                  s.colaborador
                ] }),
                s.aren_resultado && /* @__PURE__ */ o("div", { className: "text-xs ml-2", children: [
                  "AREN: ",
                  s.aren_resultado,
                  " ",
                  V.find((l) => l.id === s.aren_unidade_id)?.simbolo
                ] }),
                s.tempo_exposicao && /* @__PURE__ */ o("div", { className: "text-xs ml-2 text-muted-foreground", children: [
                  "Tempo Exp.: ",
                  s.tempo_exposicao
                ] })
              ] }, c)) })
            ] }),
            Pt(m.agente_nome || "") && /* @__PURE__ */ o("div", { className: "space-y-4", children: [
              /* @__PURE__ */ o(E, { variant: "outline", className: "text-accent border-accent/20 hover:bg-accent/5 gap-2", onClick: Es, children: [
                /* @__PURE__ */ e(ba, { className: "w-4 h-4" }),
                " + Resultado"
              ] }),
              m.resultados_calor && m.resultados_calor.length > 0 && /* @__PURE__ */ e("div", { className: "space-y-2", children: m.resultados_calor.map((s, c) => /* @__PURE__ */ o("div", { className: "p-3 border rounded-lg bg-muted/20", children: [
                /* @__PURE__ */ o("div", { className: "font-bold text-sm", children: [
                  s.funcao_nome,
                  " \u2014 ",
                  s.colaborador
                ] }),
                s.resultado && /* @__PURE__ */ o("div", { className: "text-xs ml-2", children: [
                  "Res: ",
                  s.resultado,
                  " ",
                  V.find((l) => l.id === s.unidade_resultado_id)?.simbolo
                ] })
              ] }, c)) })
            ] }),
            i && /* @__PURE__ */ o("div", { className: "space-y-4", children: [
              /* @__PURE__ */ o("div", { className: "flex flex-wrap gap-2 items-center", children: [
                /* @__PURE__ */ o(E, { variant: "outline", className: "text-accent border-accent/20 hover:bg-accent/5 gap-2", onClick: qs, children: [
                  /* @__PURE__ */ e(ba, { className: "w-4 h-4" }),
                  " + Resultado"
                ] }),
                (() => {
                  const s = (m.tipo_agente || "").toUpperCase();
                  if (!(s.includes("QUIMI") || s.includes("QU\xCDMI"))) return null;
                  const l = [];
                  return (m.resultados_componentes || []).forEach((n) => {
                    const p = V.find((u) => u.id === n.unidade_resultado_id)?.simbolo || "";
                    Array.isArray(n.componentes) && n.componentes.length > 0 ? n.componentes.forEach((u) => {
                      l.push({
                        componente_avaliado: u.componente || u.nome_componente || u.componente_avaliado || "",
                        resultado: u.resultado,
                        limite_tolerancia: u.limite_tolerancia ?? u.lt,
                        unidade: u.unidade || p || ""
                      });
                    }) : (n.componente || n.componente_avaliado) && l.push({
                      componente_avaliado: n.componente || n.componente_avaliado || "",
                      resultado: n.resultado,
                      limite_tolerancia: n.limite_tolerancia,
                      unidade: p || ""
                    });
                  }), l.length < 2 ? null : /* @__PURE__ */ e(
                    dc,
                    {
                      enabled: !0,
                      resultados: l,
                      value: m.quimico_calc,
                      onChange: (n) => $((p) => ({ ...p, quimico_calc: n })),
                      contexto: {
                        empresa: ma.find((n) => n.id === w)?.razao_social || ma.find((n) => n.id === w)?.nome_fantasia || "",
                        setor: Ne?.nome_setor || "",
                        colaboradores: Array.from(new Set((m.resultados_componentes || []).map((n) => n.colaborador).filter(Boolean))).join(", "),
                        funcoes: Array.from(new Set((m.resultados_componentes || []).map((n) => n.funcao_nome).filter(Boolean))).join(", "),
                        agente: m.agente_nome || ""
                      }
                    }
                  );
                })()
              ] }),
              /* @__PURE__ */ o("div", { className: "grid grid-cols-2 gap-4", children: [
                /* @__PURE__ */ o("div", { className: "space-y-2", children: [
                  /* @__PURE__ */ e(x, { children: "M\xE9dia concentra\xE7\xE3o" }),
                  /* @__PURE__ */ e(
                    z,
                    {
                      value: m.quimico_calc?.media_concentracao_manual ?? "",
                      onChange: (s) => $((c) => ({
                        ...c,
                        quimico_calc: { ...c.quimico_calc || {}, media_concentracao_manual: s.target.value }
                      })),
                      placeholder: "Ex.: 0,5 mg/m\xB3"
                    }
                  )
                ] }),
                /* @__PURE__ */ o("div", { className: "space-y-2", children: [
                  /* @__PURE__ */ e(x, { children: "M\xE9dia LT" }),
                  /* @__PURE__ */ e(
                    z,
                    {
                      value: m.quimico_calc?.media_limite_tolerancia_manual ?? "",
                      onChange: (s) => $((c) => ({
                        ...c,
                        quimico_calc: { ...c.quimico_calc || {}, media_limite_tolerancia_manual: s.target.value }
                      })),
                      placeholder: "Ex.: 1,0 mg/m\xB3"
                    }
                  )
                ] })
              ] }),
              m.resultados_componentes && m.resultados_componentes.length > 0 && (() => {
                const s = /* @__PURE__ */ new Map();
                return (m.resultados_componentes || []).forEach((c) => {
                  const l = `${c.funcao_id || c.funcao_nome || ""}|${c.colaborador || ""}`;
                  s.has(l) || s.set(l, { funcao_nome: c.funcao_nome || "", colaborador: c.colaborador || "", comps: [] });
                  const n = s.get(l);
                  if (Array.isArray(c.componentes) && c.componentes.length > 0)
                    c.componentes.forEach((p) => {
                      const u = p.componente || p.nome_componente || p.componente_avaliado || "";
                      !u && p.resultado == null || n.comps.some((h) => h.componente === u && String(h.resultado) === String(p.resultado)) || n.comps.push({ componente: u, resultado: p.resultado });
                    });
                  else if (c.componente || c.componente_avaliado) {
                    const p = c.componente || c.componente_avaliado;
                    n.comps.some((u) => u.componente === p && String(u.resultado) === String(c.resultado)) || n.comps.push({ componente: p, resultado: c.resultado });
                  }
                }), /* @__PURE__ */ e("div", { className: "space-y-2", children: Array.from(s.values()).map((c, l) => /* @__PURE__ */ o("div", { className: "p-3 border rounded-lg bg-muted/20", children: [
                  /* @__PURE__ */ o("div", { className: "font-bold text-sm", children: [
                    c.funcao_nome,
                    " \u2014 ",
                    c.colaborador
                  ] }),
                  c.comps.map((n, p) => /* @__PURE__ */ o("div", { className: "text-xs text-muted-foreground ml-2", children: [
                    "\u2022 ",
                    n.componente,
                    ": ",
                    n.resultado
                  ] }, p))
                ] }, l)) });
              })()
            ] }),
            !i && !t && !$t(m.agente_nome || "") && !Pt(m.agente_nome || "") && /* @__PURE__ */ o("div", { className: "grid grid-cols-2 gap-4", children: [
              /* @__PURE__ */ o("div", { className: "space-y-2", children: [
                /* @__PURE__ */ e(x, { children: "Resultado" }),
                /* @__PURE__ */ o("div", { className: "flex gap-2", children: [
                  /* @__PURE__ */ e(z, { type: "number", step: "0.01", value: m.resultado, onChange: (s) => $({ ...m, resultado: s.target.value }) }),
                  /* @__PURE__ */ o(K, { value: m.unidade_resultado_id, onValueChange: (s) => $({ ...m, unidade_resultado_id: s }), children: [
                    /* @__PURE__ */ e(W, { className: "w-[120px]", children: /* @__PURE__ */ e(J, { placeholder: "Unid." }) }),
                    /* @__PURE__ */ e(H, { children: V.map((s) => /* @__PURE__ */ e(T, { value: s.id, children: s.simbolo }, s.id)) })
                  ] })
                ] })
              ] }),
              /* @__PURE__ */ o("div", { className: "space-y-2", children: [
                /* @__PURE__ */ e(x, { children: "Limite (LT)" }),
                /* @__PURE__ */ o("div", { className: "flex gap-2", children: [
                  /* @__PURE__ */ e(z, { type: "number", step: "0.01", value: m.limite_tolerancia, onChange: (s) => $({ ...m, limite_tolerancia: s.target.value }) }),
                  /* @__PURE__ */ o(K, { value: m.unidade_limite_id, onValueChange: (s) => $({ ...m, unidade_limite_id: s }), children: [
                    /* @__PURE__ */ e(W, { className: "w-[120px]", children: /* @__PURE__ */ e(J, { placeholder: "Unid." }) }),
                    /* @__PURE__ */ e(H, { children: V.map((s) => /* @__PURE__ */ e(T, { value: s.id, children: s.simbolo }, s.id)) })
                  ] })
                ] })
              ] })
            ] }),
            !i && t && !$t(m.agente_nome || "") && !Pt(m.agente_nome || "") && /* @__PURE__ */ o("div", { className: "space-y-4", children: [
              /* @__PURE__ */ o("div", { className: "flex flex-wrap gap-2 items-center", children: [
                /* @__PURE__ */ o(E, { variant: "outline", className: "text-accent border-accent/20 hover:bg-accent/5 gap-2", onClick: Is, children: [
                  /* @__PURE__ */ e(ba, { className: "w-4 h-4" }),
                  " + Resultados"
                ] }),
                (() => {
                  const s = (m.agente_nome || "").toLowerCase(), c = s.includes("ru\xEDdo cont\xEDnuo") || s.includes("ruido continuo") || s.includes("ru\xEDdo intermitente") || s.includes("ruido intermitente") || s.includes("ru\xEDdo") && s.includes("intermitente") || s.includes("ruido") && s.includes("intermitente"), l = m.resultados_detalhados?.length || 0;
                  return !c || l <= 1 ? null : /* @__PURE__ */ e(
                    rc,
                    {
                      enabled: !0,
                      modo: b,
                      resultados: m.resultados_detalhados || [],
                      value: m.nen_calc,
                      onChange: (n) => $((p) => ({ ...p, nen_calc: n })),
                      contexto: {
                        empresa: ma.find((n) => n.id === w)?.razao_social || ma.find((n) => n.id === w)?.nome_fantasia || "",
                        setor: Ne?.nome_setor || "",
                        colaboradores: (m.items || []).map((n) => n.colaborador).filter(Boolean).join(", "),
                        funcoes: (m.items || []).map((n) => n.funcao_nome).filter(Boolean).join(", "),
                        agente: m.agente_nome || ""
                      }
                    }
                  );
                })()
              ] }),
              m.resultados_detalhados && m.resultados_detalhados.length > 0 && /* @__PURE__ */ o("div", { className: "text-sm text-foreground p-3 border rounded-lg bg-muted/20", children: [
                /* @__PURE__ */ e("strong", { children: m.resultados_detalhados.length }),
                " resultado(s) cadastrado(s).",
                m.nen_calc?.nen_medio != null && b === "insalubridade" && /* @__PURE__ */ o("span", { className: "ml-2", children: [
                  "\u2022 ",
                  /* @__PURE__ */ e("strong", { children: "NEN M\xE9dio:" }),
                  " ",
                  Number(m.nen_calc.nen_medio).toFixed(1),
                  " dB"
                ] }),
                m.nen_calc?.dose_media != null && /* @__PURE__ */ o("span", { className: "ml-2", children: [
                  "\u2022 ",
                  /* @__PURE__ */ e("strong", { children: "Dose M\xE9dia:" }),
                  " ",
                  Number(m.nen_calc.dose_media).toFixed(2),
                  "% (informativo)"
                ] })
              ] })
            ] })
          ] });
        })()
      ] }),
      /* @__PURE__ */ o(
        "section",
        {
          id: "secao-7-parecer",
          className: "space-y-4 mx-8 mb-6 p-6 rounded-xl border-2 border-accent/30 bg-accent/5 animate-in fade-in slide-in-from-top-2",
          children: [
            /* @__PURE__ */ o("div", { className: "flex items-center gap-2 border-b border-accent/20 pb-2", children: [
              /* @__PURE__ */ e("div", { className: "bg-accent/20 p-1.5 rounded text-accent", children: /* @__PURE__ */ e(qo, { className: "w-4 h-4" }) }),
              /* @__PURE__ */ e("h3", { className: "font-heading font-bold text-sm uppercase tracking-wider text-accent", children: "SE\xC7\xC3O 7: PARECER T\xC9CNICO *" })
            ] }),
            /* @__PURE__ */ o("div", { className: "space-y-4", children: [
              (() => {
                const a = _ === "insalubridade" ? "Insalubridade" : _ === "periculosidade" ? "Periculosidade" : "LTCAT", t = _s.filter((r) => {
                  const s = (r.documento || "").toLowerCase() === a.toLowerCase(), c = !r.risco_id || r.risco_id === m.agente_id;
                  return s && c;
                }), i = m.agente_nome || "\u2014";
                return /* @__PURE__ */ o("div", { className: "grid grid-cols-2 gap-3 p-3 rounded-lg bg-background/60 border border-accent/20", children: [
                  /* @__PURE__ */ o("div", { children: [
                    /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase text-muted-foreground", children: "Risco / Agente" }),
                    /* @__PURE__ */ e(z, { className: "mt-1 h-9 text-sm bg-muted/40", readOnly: !0, value: i })
                  ] }),
                  /* @__PURE__ */ o("div", { children: [
                    /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase text-muted-foreground", children: "Situa\xE7\xE3o (do cadastro Parecer T\xE9cnico)" }),
                    /* @__PURE__ */ o(
                      K,
                      {
                        value: "",
                        onValueChange: (r) => {
                          const s = t.find((c) => c.id === r);
                          s?.parecer_tecnico && ($({ ...m, parecer_tecnico: s.parecer_tecnico }), I.success("Parecer preenchido automaticamente. Voc\xEA pode editar abaixo."));
                        },
                        children: [
                          /* @__PURE__ */ e(W, { className: "mt-1 h-9 text-sm", children: /* @__PURE__ */ e(J, { placeholder: t.length === 0 ? "Nenhum parecer cadastrado" : "Selecione situa\xE7\xE3o" }) }),
                          /* @__PURE__ */ e(H, { children: t.map((r) => /* @__PURE__ */ e(T, { value: r.id, children: r.situacao }, r.id)) })
                        ]
                      }
                    )
                  ] }),
                  /* @__PURE__ */ o("p", { className: "text-[11px] text-muted-foreground col-span-2", children: [
                    "Cadastre pareceres reutiliz\xE1veis em ",
                    /* @__PURE__ */ e("strong", { children: "Cadastros > Parecer T\xE9cnico" }),
                    ". Ap\xF3s preencher, o texto pode ser editado livremente."
                  ] })
                ] });
              })(),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { className: "text-xs font-bold uppercase text-muted-foreground", children: "Conclus\xE3o T\xE9cnica / Parecer do Engenheiro *" }),
                /* @__PURE__ */ e(
                  zo,
                  {
                    className: "mt-1 min-h-[120px]",
                    placeholder: "Descreva a conclus\xE3o t\xE9cnica do engenheiro/respons\xE1vel sobre a exposi\xE7\xE3o avaliada...",
                    value: m.parecer_tecnico || "",
                    onChange: (a) => $({ ...m, parecer_tecnico: a.target.value })
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { className: "text-xs font-bold uppercase text-muted-foreground", children: "Ensejador de aposentadoria especial? *" }),
                /* @__PURE__ */ o(
                  K,
                  {
                    value: m.aposentadoria_especial || "",
                    onValueChange: (a) => $({ ...m, aposentadoria_especial: a }),
                    children: [
                      /* @__PURE__ */ e(W, { className: "mt-1 h-11", children: /* @__PURE__ */ e(J, { placeholder: "Selecione a conclus\xE3o previdenci\xE1ria" }) }),
                      /* @__PURE__ */ o(H, { children: [
                        /* @__PURE__ */ e(T, { value: "SIM, CARACTERIZADO", children: "SIM, CARACTERIZADO" }),
                        /* @__PURE__ */ e(T, { value: "N\xC3O CARACTERIZADO", children: "N\xC3O CARACTERIZADO" })
                      ] })
                    ]
                  }
                )
              ] })
            ] })
          ]
        }
      ),
      /* @__PURE__ */ o(ra, { className: "sticky bottom-0 bg-background pt-4 border-t mt-4 px-8 pb-6", children: [
        /* @__PURE__ */ e(E, { variant: "outline", onClick: () => {
          ut(!1), Mn();
        }, children: "Cancelar" }),
        /* @__PURE__ */ e(E, { className: "bg-accent text-accent-foreground hover:bg-accent/90 font-bold uppercase tracking-wide", onClick: () => Ns(), children: "FINALIZAR" })
      ] })
    ] }) }),
    /* @__PURE__ */ e(Ze, { open: Gi, onOpenChange: Go, children: /* @__PURE__ */ o(Xe, { className: "sm:max-w-3xl max-h-[90vh] overflow-y-auto", children: [
      /* @__PURE__ */ e(ca, { children: /* @__PURE__ */ o(Ye, { className: "font-heading text-xl uppercase", children: [
        "RESULTADOS \u2014 ",
        m.agente_nome
      ] }) }),
      /* @__PURE__ */ o("div", { className: "space-y-4 py-4", children: [
        da.map((a, t) => /* @__PURE__ */ o("div", { className: "border rounded-xl p-4 bg-muted/10 space-y-3", children: [
          /* @__PURE__ */ o("div", { className: "flex gap-3 items-end flex-wrap", children: [
            /* @__PURE__ */ o("div", { className: "w-40", children: [
              /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Data Avalia\xE7\xE3o" }),
              /* @__PURE__ */ e(
                uo,
                {
                  className: "mt-1",
                  value: a.data_avaliacao || "",
                  onChange: (i) => {
                    const r = [...da];
                    r[t] = { ...r[t], data_avaliacao: i }, ya(r);
                  }
                }
              )
            ] }),
            (() => {
              const i = (m.tipo_agente || "").toLowerCase(), r = (m.tipo_avaliacao || "").toLowerCase();
              if (!((i.includes("qu\xEDmi") || i.includes("quimi")) && r.includes("quanti"))) return null;
              const l = de.filter(
                (n) => (n?.tipo || "").toLowerCase().includes("bomba")
              ).flatMap(
                (n) => (n.equipamentos_ho_registros || []).map((p) => ({
                  id: p.id,
                  numero_serie: p.numero_serie,
                  equipamento_nome: Me(n)
                }))
              );
              return /* @__PURE__ */ o("div", { className: "w-56", children: [
                /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "N\xBA de S\xE9rie (Bomba)" }),
                /* @__PURE__ */ o(
                  K,
                  {
                    value: a.numero_serie_bomba || "",
                    onValueChange: (n) => {
                      const p = [...da];
                      p[t] = { ...p[t], numero_serie_bomba: n }, ya(p);
                    },
                    children: [
                      /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: l.length === 0 ? "Cadastre uma bomba" : "Selecione" }) }),
                      /* @__PURE__ */ e(H, { children: l.length === 0 ? /* @__PURE__ */ e(T, { value: "__none", disabled: !0, children: "Nenhuma bomba cadastrada" }) : l.map((n) => /* @__PURE__ */ o(T, { value: n.numero_serie, children: [
                        n.numero_serie,
                        " \u2014 ",
                        n.equipamento_nome
                      ] }, n.id + n.numero_serie)) })
                    ]
                  }
                )
              ] });
            })(),
            /* @__PURE__ */ o("div", { className: "flex-1 min-w-[180px]", children: [
              /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Colaborador" }),
              /* @__PURE__ */ e(
                z,
                {
                  className: "mt-1",
                  placeholder: "Nome do colaborador",
                  value: a.colaborador,
                  onChange: (i) => {
                    const r = [...da];
                    r[t] = { ...r[t], colaborador: i.target.value }, ya(r);
                  }
                }
              )
            ] }),
            /* @__PURE__ */ o("div", { className: "flex-1 min-w-[180px]", children: [
              /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Fun\xE7\xE3o Avaliada" }),
              /* @__PURE__ */ o(
                K,
                {
                  value: a.funcao_id,
                  onValueChange: (i) => {
                    const r = ta.find((c) => c.id === i), s = [...da];
                    s[t] = { ...s[t], funcao_id: i, funcao_nome: r?.nome_funcao || "" }, ya(s);
                  },
                  children: [
                    /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Selecione a fun\xE7\xE3o" }) }),
                    /* @__PURE__ */ e(H, { children: vo(Ne?.id).map((i) => /* @__PURE__ */ e(T, { value: i.id, children: i.nome_funcao }, i.id)) })
                  ]
                }
              )
            ] }),
            /* @__PURE__ */ o(
              E,
              {
                variant: "outline",
                size: "sm",
                className: "gap-1.5 text-accent border-accent/20 hover:bg-accent/5 shrink-0",
                onClick: () => {
                  Ki(t), Pa(a.componentes?.length ? a.componentes : [{ id: crypto.randomUUID(), componente: "", resultado: "", unidade_resultado_id: "", limite_tolerancia: "", unidade_limite_id: "", situacao: "", cod_gfip: "" }]), pt(!0);
                },
                children: [
                  /* @__PURE__ */ e(qo, { className: "w-4 h-4" }),
                  " Amostra"
                ]
              }
            ),
            t > 0 && /* @__PURE__ */ e(
              E,
              {
                variant: "ghost",
                size: "icon",
                className: "text-destructive shrink-0",
                onClick: () => ya(da.filter((i, r) => r !== t)),
                children: /* @__PURE__ */ e(Za, { className: "w-4 h-4" })
              }
            )
          ] }),
          a.componentes && a.componentes.length > 0 && /* @__PURE__ */ o("div", { className: "pl-3 border-l-2 border-accent/30 space-y-0.5", children: [
            /* @__PURE__ */ e("p", { className: "text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1", children: a.funcao_nome || "Fun\xE7\xE3o" }),
            a.componentes.map((i, r) => /* @__PURE__ */ o("div", { className: "text-sm", children: [
              /* @__PURE__ */ e("span", { className: "font-medium", children: i.componente }),
              ":",
              " ",
              /* @__PURE__ */ o("span", { className: "font-mono", children: [
                i.resultado,
                " ",
                V.find((s) => s.id === i.unidade_resultado_id)?.simbolo
              ] }),
              i.limite_tolerancia && /* @__PURE__ */ o("span", { className: "text-muted-foreground text-xs ml-2", children: [
                "(LT: ",
                i.limite_tolerancia,
                " ",
                V.find((s) => s.id === i.unidade_limite_id)?.simbolo,
                ")"
              ] })
            ] }, r))
          ] })
        ] }, a.id)),
        /* @__PURE__ */ o(
          E,
          {
            variant: "outline",
            size: "sm",
            className: "gap-2 text-accent border-accent/20 hover:bg-accent/5",
            onClick: () => ya([...da, { id: crypto.randomUUID(), data_avaliacao: "", colaborador: "", funcao_id: "", funcao_nome: "", componentes: [] }]),
            children: [
              /* @__PURE__ */ e(ba, { className: "w-4 h-4" }),
              " Adicionar Fun\xE7\xE3o"
            ]
          }
        )
      ] }),
      /* @__PURE__ */ o(ra, { className: "sticky bottom-0 bg-background pt-4 border-t mt-4", children: [
        /* @__PURE__ */ e(E, { variant: "outline", onClick: () => Go(!1), children: "Cancelar" }),
        /* @__PURE__ */ e(
          E,
          {
            className: "bg-accent text-accent-foreground hover:bg-accent/90",
            onClick: () => {
              $((a) => ({ ...a, resultados_componentes: da })), Go(!1), I.success(`${da.length} resultado(s) salvo(s). Preencha o Parecer T\xE9cnico (Se\xE7\xE3o 7) para finalizar.`), setTimeout(() => {
                const a = document.getElementById("secao-7-parecer");
                a && (a.scrollIntoView({ behavior: "smooth", block: "center" }), a.classList.add("ring-4", "ring-accent/60"), setTimeout(() => a.classList.remove("ring-4", "ring-accent/60"), 2e3));
              }, 200);
            },
            children: "Salvar Resultados"
          }
        )
      ] })
    ] }) }),
    /* @__PURE__ */ e(Ze, { open: Qi, onOpenChange: pt, children: /* @__PURE__ */ o(
      Xe,
      {
        className: "sm:max-w-2xl max-h-[85vh] overflow-y-auto z-[80]",
        onInteractOutside: (a) => a.preventDefault(),
        children: [
          /* @__PURE__ */ e(ca, { children: /* @__PURE__ */ e(Ye, { className: "font-heading text-lg uppercase", children: "Cadastro de Componentes \u2014 Amostra" }) }),
          /* @__PURE__ */ o("div", { className: "space-y-3 py-4", children: [
            /* @__PURE__ */ o("div", { className: "bg-muted/10 p-3 rounded-lg border", children: [
              /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Amostrador" }),
              /* @__PURE__ */ e(
                z,
                {
                  className: "mt-1",
                  placeholder: "Ex: SKC AirChek XR5000, GilAir Plus, Quest EVM-7",
                  value: (Xa >= 0 ? da[Xa]?.amostrador : "") || "",
                  onChange: (a) => {
                    if (Xa < 0) return;
                    const t = a.target.value, i = [...da];
                    i[Xa] = { ...i[Xa], amostrador: t }, ya(i), $((r) => ({ ...r, resultados_componentes: i }));
                  }
                }
              ),
              /* @__PURE__ */ o("p", { className: "text-[11px] text-muted-foreground mt-1", children: [
                "Dispon\xEDvel nos templates pela vari\xE1vel ",
                /* @__PURE__ */ e("code", { children: "{{amostrador}}" }),
                "."
              ] })
            ] }),
            Na.map((a, t) => /* @__PURE__ */ o("div", { className: "grid grid-cols-12 gap-2 items-end bg-muted/10 p-3 rounded-lg border", children: [
              /* @__PURE__ */ o("div", { className: "col-span-12 sm:col-span-4", children: [
                /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Componente Avaliado" }),
                /* @__PURE__ */ e(
                  z,
                  {
                    className: "mt-1",
                    placeholder: "Ex: S\xEDlica Livre, Poeira Respir\xE1vel",
                    value: a.componente ?? "",
                    onChange: (i) => {
                      const r = [...Na];
                      r[t] = { ...r[t], componente: i.target.value }, Pa(r);
                    }
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { className: "col-span-6 sm:col-span-2", children: [
                /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Resultado" }),
                /* @__PURE__ */ e(
                  z,
                  {
                    className: "mt-1",
                    type: "number",
                    step: "0.001",
                    placeholder: "0.00",
                    value: a.resultado ?? "",
                    onChange: (i) => {
                      const r = [...Na];
                      r[t] = { ...r[t], resultado: i.target.value }, Pa(r);
                    }
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { className: "col-span-6 sm:col-span-2", children: [
                /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Unidade" }),
                /* @__PURE__ */ o(
                  K,
                  {
                    value: a.unidade_resultado_id ?? "",
                    onValueChange: (i) => {
                      const r = [...Na];
                      r[t] = { ...r[t], unidade_resultado_id: i }, Pa(r);
                    },
                    children: [
                      /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Unid." }) }),
                      /* @__PURE__ */ e(H, { className: "z-[100] bg-popover", children: V.length === 0 ? /* @__PURE__ */ e("div", { className: "px-3 py-2 text-sm text-muted-foreground", children: "Nenhuma unidade cadastrada" }) : V.map((i) => /* @__PURE__ */ e(T, { value: i.id, children: i.simbolo }, i.id)) })
                    ]
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { className: "col-span-6 sm:col-span-2", children: [
                /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Limite (LT)" }),
                /* @__PURE__ */ e(
                  z,
                  {
                    className: "mt-1",
                    type: "number",
                    step: "0.001",
                    placeholder: "0.00",
                    value: a.limite_tolerancia ?? "",
                    onChange: (i) => {
                      const r = [...Na];
                      r[t] = { ...r[t], limite_tolerancia: i.target.value }, Pa(r);
                    }
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { className: "col-span-6 sm:col-span-2", children: [
                /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Unid. LT" }),
                /* @__PURE__ */ o(
                  K,
                  {
                    value: a.unidade_limite_id ?? "",
                    onValueChange: (i) => {
                      const r = [...Na];
                      r[t] = { ...r[t], unidade_limite_id: i }, Pa(r);
                    },
                    children: [
                      /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Unid." }) }),
                      /* @__PURE__ */ e(H, { className: "z-[100] bg-popover", children: V.length === 0 ? /* @__PURE__ */ e("div", { className: "px-3 py-2 text-sm text-muted-foreground", children: "Nenhuma unidade cadastrada" }) : V.map((i) => /* @__PURE__ */ e(T, { value: i.id, children: i.simbolo }, i.id)) })
                    ]
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { className: "col-span-12 sm:col-span-5", children: [
                /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Situa\xE7\xE3o (autom\xE1tica)" }),
                (() => {
                  const i = parseFloat(String(a.resultado).replace(",", ".")), r = parseFloat(String(a.limite_tolerancia).replace(",", ".")), s = !isNaN(i) && !isNaN(r) && r > 0 ? i > r ? "Nocivo" : "Seguro" : "\u2014";
                  return /* @__PURE__ */ e("div", { className: `mt-1 h-10 px-3 py-2 text-sm rounded-md border bg-muted/20 font-semibold ${s === "Nocivo" ? "text-destructive" : s === "Seguro" ? "text-success" : "text-muted-foreground"}`, children: s });
                })()
              ] }),
              /* @__PURE__ */ o("div", { className: "col-span-10 sm:col-span-6", children: [
                /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "C\xF3d. GFIP" }),
                /* @__PURE__ */ o(
                  K,
                  {
                    value: a.cod_gfip ?? "",
                    onValueChange: (i) => {
                      const r = [...Na];
                      r[t] = { ...r[t], cod_gfip: i }, Pa(r);
                    },
                    children: [
                      /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Selecione o c\xF3digo GFIP" }) }),
                      /* @__PURE__ */ o(H, { className: "z-[100] bg-popover", children: [
                        /* @__PURE__ */ e(T, { value: "01", children: "01 \u2014 Sem exposi\xE7\xE3o" }),
                        /* @__PURE__ */ e(T, { value: "02", children: "02 \u2014 Exposi\xE7\xE3o n\xE3o enseja aposentadoria especial" }),
                        /* @__PURE__ */ e(T, { value: "03", children: "03 \u2014 Aposentadoria especial 25 anos" }),
                        /* @__PURE__ */ e(T, { value: "04", children: "04 \u2014 Aposentadoria especial 20 anos" }),
                        /* @__PURE__ */ e(T, { value: "05", children: "05 \u2014 Aposentadoria especial 15 anos" })
                      ] })
                    ]
                  }
                )
              ] }),
              /* @__PURE__ */ e("div", { className: "col-span-2 sm:col-span-1 flex justify-end", children: /* @__PURE__ */ e(
                E,
                {
                  variant: "ghost",
                  size: "icon",
                  className: "text-destructive mt-5",
                  onClick: () => Pa(Na.filter((i, r) => r !== t)),
                  children: /* @__PURE__ */ e(Za, { className: "w-4 h-4" })
                }
              ) })
            ] }, a.id)),
            /* @__PURE__ */ o(
              E,
              {
                variant: "outline",
                size: "sm",
                className: "gap-2 text-accent border-accent/20 hover:bg-accent/5 mt-2",
                onClick: () => Pa([...Na, { id: crypto.randomUUID(), componente: "", resultado: "", unidade_resultado_id: "", limite_tolerancia: "", unidade_limite_id: "", situacao: "", cod_gfip: "" }]),
                children: [
                  /* @__PURE__ */ e(ba, { className: "w-4 h-4" }),
                  " Adicionar Componente"
                ]
              }
            )
          ] }),
          /* @__PURE__ */ o(ra, { className: "sticky bottom-0 bg-background pt-4 border-t mt-4", children: [
            /* @__PURE__ */ e(E, { variant: "outline", onClick: () => pt(!1), children: "Cancelar" }),
            /* @__PURE__ */ e(
              E,
              {
                className: "bg-accent text-accent-foreground hover:bg-accent/90",
                onClick: () => {
                  if (Xa >= 0) {
                    const a = [...da];
                    a[Xa] = { ...a[Xa], componentes: Na }, ya(a), $((t) => ({ ...t, resultados_componentes: a }));
                  }
                  pt(!1), I.success(`${Na.length} componente(s) salvo(s).`);
                },
                children: "OK \u2014 Salvar Componentes"
              }
            )
          ] })
        ]
      }
    ) }),
    /* @__PURE__ */ e(Ze, { open: Gt, onOpenChange: jo, children: /* @__PURE__ */ o(Xe, { className: "sm:max-w-5xl max-h-[90vh] overflow-y-auto", children: [
      /* @__PURE__ */ e(ca, { children: /* @__PURE__ */ e(Ye, { className: "font-heading text-xl uppercase", children: "CADASTRO DE RESULTADOS" }) }),
      /* @__PURE__ */ o("div", { className: "space-y-4 py-4 overflow-x-auto", children: [
        /* @__PURE__ */ e("div", { className: "min-w-[900px] space-y-4", children: De.map((a, t) => {
          const i = parseFloat(a.resultado), r = parseFloat(a.limite_tolerancia), c = !isNaN(i) && !isNaN(r) && r > 0 ? i <= r ? "Segura" : "Nocivo" : "";
          return /* @__PURE__ */ o("div", { className: "group animate-in fade-in slide-in-from-top-1 bg-muted/10 p-4 rounded-lg border space-y-3", children: [
            (() => {
              const l = An(m.agente_nome, m.tipo_avaliacao), n = (m.tipo_avaliacao || "").toLowerCase().includes("quanti"), p = de, u = l.length > 0 ? p.filter((A) => l.includes(A.tipo)) : p, h = u.length > 0 ? u : p, D = Ln(a, p), F = (D ? Array.from(new Map(
                [...h, ...p.filter(
                  (A) => (A.equipamentos_ho_registros || []).some((M) => M.id === D)
                )].map((A) => [A.id, A])
              ).values()) : h).flatMap((A) => {
                const M = Me(A);
                return (A.equipamentos_ho_registros || []).map((pe) => {
                  const fe = Bt(pe);
                  return fe ? {
                    id: pe.id,
                    label: M ? `${fe} \u2014 ${M}` : fe,
                    equipamento_id: A.id,
                    equipamento_nome: M,
                    numero_serie: fe,
                    marca_modelo: pe.marca_modelo,
                    data_calibracao: pe.data_calibracao
                  } : null;
                }).filter(Boolean);
              });
              return /* @__PURE__ */ o("div", { className: `grid ${n ? "grid-cols-5" : "grid-cols-4"} gap-3 items-end`, children: [
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { className: "text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold", children: "Data da Avalia\xE7\xE3o" }),
                  /* @__PURE__ */ e(uo, { value: a.data_avaliacao || "", onChange: (A) => {
                    const M = [...De];
                    M[t].data_avaliacao = A, Oe(M);
                  } })
                ] }),
                n && /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ o(x, { className: "text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold", children: [
                    "N\xBA S\xE9rie Equip. ",
                    /* @__PURE__ */ e("span", { className: "text-destructive", children: "*" })
                  ] }),
                  /* @__PURE__ */ o(
                    K,
                    {
                      value: a.equipamento_registro_id || Ln(a, de) || "",
                      onValueChange: (A) => {
                        const M = F.find((fe) => fe.id === A), pe = [...De];
                        pe[t] = {
                          ...pe[t],
                          equipamento_registro_id: A,
                          equipamento_id: M?.equipamento_id || "",
                          equipamento_nome: M?.equipamento_nome || "",
                          serie_equipamento: M?.numero_serie || "",
                          marca_modelo: M?.marca_modelo || "",
                          data_calibracao: M?.data_calibracao || ""
                        }, Oe(pe);
                      },
                      children: [
                        /* @__PURE__ */ e(W, { children: /* @__PURE__ */ e(J, { placeholder: F.length === 0 ? "Sem equip. cadastrado" : "Selecione" }) }),
                        /* @__PURE__ */ e(H, { children: F.map((A) => /* @__PURE__ */ e(T, { value: A.id, children: A.label }, A.id)) })
                      ]
                    }
                  )
                ] }),
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { className: "text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold", children: "Colaborador" }),
                  /* @__PURE__ */ e(z, { placeholder: "Nome", value: a.colaborador || "", onChange: (A) => {
                    const M = [...De];
                    M[t].colaborador = A.target.value, Oe(M);
                  } })
                ] }),
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { className: "text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold", children: "Fun\xE7\xE3o Avaliada" }),
                  /* @__PURE__ */ o(K, { value: a.funcao_id || "", onValueChange: (A) => {
                    const M = [...De];
                    M[t].funcao_id = A;
                    const pe = ta.find((fe) => fe.id === A);
                    M[t].funcao_nome = pe?.nome_funcao || "", Oe(M);
                  }, children: [
                    /* @__PURE__ */ e(W, { children: /* @__PURE__ */ e(J, { placeholder: "Selecione" }) }),
                    /* @__PURE__ */ e(H, { children: vo(Ne?.id).map((A) => /* @__PURE__ */ e(T, { value: A.id, children: A.nome_funcao }, A.id)) })
                  ] })
                ] }),
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { className: "text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold", children: "Dose %" }),
                  /* @__PURE__ */ e(z, { type: "number", step: "0.01", placeholder: "Ex: 50", value: a.dose_percentual || "", onChange: (A) => {
                    const M = [...De];
                    M[t].dose_percentual = A.target.value, Oe(M);
                  } })
                ] })
              ] });
            })(),
            (m.tipo_agente || "").toUpperCase().includes("QUIMI") && /* @__PURE__ */ e("div", { className: "grid grid-cols-1 gap-3 items-end", children: /* @__PURE__ */ o("div", { children: [
              /* @__PURE__ */ o(x, { className: "text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold", children: [
                "Componente Avaliado ",
                /* @__PURE__ */ e("span", { className: "text-accent", children: "(Qu\xEDmico)" })
              ] }),
              /* @__PURE__ */ e(
                z,
                {
                  placeholder: "Ex: Benzeno, S\xEDlica Livre, Poeira Respir\xE1vel",
                  value: a.componente_avaliado || "",
                  onChange: (l) => {
                    const n = [...De];
                    n[t].componente_avaliado = l.target.value, Oe(n);
                  }
                }
              )
            ] }) }),
            /* @__PURE__ */ o("div", { className: "grid grid-cols-4 gap-3 items-end", children: [
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { className: "text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold", children: "Resultado" }),
                /* @__PURE__ */ e(z, { type: "number", placeholder: "0.00", step: "0.01", value: a.resultado ?? "", onChange: (l) => {
                  const n = [...De];
                  n[t].resultado = l.target.value, Oe(n);
                } })
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { className: "text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold", children: "Unidade" }),
                /* @__PURE__ */ o(K, { value: a.unidade_resultado_id || "", onValueChange: (l) => {
                  const n = [...De];
                  n[t].unidade_resultado_id = l, Oe(n);
                }, children: [
                  /* @__PURE__ */ e(W, { children: /* @__PURE__ */ e(J, { placeholder: "Unid." }) }),
                  /* @__PURE__ */ e(H, { children: V.map((l) => /* @__PURE__ */ e(T, { value: l.id, children: l.simbolo }, l.id)) })
                ] })
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { className: "text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold", children: "Limite (LT)" }),
                /* @__PURE__ */ e(z, { type: "number", placeholder: "0.00", step: "0.01", value: a.limite_tolerancia ?? "", onChange: (l) => {
                  const n = [...De];
                  n[t].limite_tolerancia = l.target.value, Oe(n);
                } })
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { className: "text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold", children: "Unid. Limite" }),
                /* @__PURE__ */ o(K, { value: a.unidade_limite_id || "", onValueChange: (l) => {
                  const n = [...De];
                  n[t].unidade_limite_id = l, Oe(n);
                }, children: [
                  /* @__PURE__ */ e(W, { children: /* @__PURE__ */ e(J, { placeholder: "Unid." }) }),
                  /* @__PURE__ */ e(H, { children: V.map((l) => /* @__PURE__ */ e(T, { value: l.id, children: l.simbolo }, l.id)) })
                ] })
              ] })
            ] }),
            /* @__PURE__ */ o("div", { className: "grid grid-cols-4 gap-3 items-end", children: [
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { className: "text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold", children: "Situa\xE7\xE3o" }),
                /* @__PURE__ */ e("div", { className: `h-10 flex items-center px-3 rounded-md border text-sm font-bold ${c === "Segura" ? "bg-[#00ff5f]/10 text-[#00ff5f] border-[#00ff5f]/30" : c === "Nocivo" ? "bg-[#ff3b1f]/10 text-[#ff3b1f] border-[#ff3b1f]/30" : "bg-muted/30 text-muted-foreground border-muted-foreground/20"}`, children: c || "\u2014" })
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { className: "text-xs mb-1.5 block text-muted-foreground uppercase tracking-wider font-semibold", children: "Cod. GFIP" }),
                /* @__PURE__ */ o(K, { value: a.cod_gfip || "", onValueChange: (l) => {
                  const n = [...De];
                  n[t].cod_gfip = l, Oe(n);
                }, children: [
                  /* @__PURE__ */ e(W, { children: /* @__PURE__ */ e(J, { placeholder: "Selecione" }) }),
                  /* @__PURE__ */ o(H, { children: [
                    /* @__PURE__ */ e(T, { value: "01", children: "01" }),
                    /* @__PURE__ */ e(T, { value: "02", children: "02" }),
                    /* @__PURE__ */ e(T, { value: "03", children: "03" }),
                    /* @__PURE__ */ e(T, { value: "04", children: "04" })
                  ] })
                ] })
              ] }),
              /* @__PURE__ */ e("div", { className: "col-span-2 flex justify-end", children: /* @__PURE__ */ e(E, { variant: "ghost", size: "icon", className: "text-destructive hover:bg-destructive/10", onClick: () => {
                Oe(De.filter((l, n) => n !== t));
              }, children: /* @__PURE__ */ e(Za, { className: "w-4 h-4" }) }) })
            ] })
          ] }, a.id);
        }) }),
        /* @__PURE__ */ o(E, { variant: "outline", size: "sm", onClick: () => {
          Oe([...De, { id: crypto.randomUUID(), data_avaliacao: "", colaborador: "", funcao_id: "", funcao_nome: "", componente_avaliado: "", dose_percentual: "", resultado: "", unidade_resultado_id: "", limite_tolerancia: "", unidade_limite_id: "", cod_gfip: "", equipamento_registro_id: "" }]);
        }, className: "mt-2 text-accent border-accent/20 hover:bg-accent/5", children: [
          /* @__PURE__ */ e(ba, { className: "w-4 h-4 mr-2" }),
          " Adicionar Linha"
        ] })
      ] }),
      /* @__PURE__ */ o(ra, { className: "sticky bottom-0 bg-background pt-4 border-t mt-4", children: [
        /* @__PURE__ */ e(E, { variant: "outline", onClick: () => jo(!1), children: "Cancelar" }),
        /* @__PURE__ */ e(E, { className: "bg-accent text-accent-foreground hover:bg-accent/90", onClick: () => {
          $((a) => ({ ...a, resultados_detalhados: De })), jo(!1), I.success(`${De.length} resultado(s) salvo(s). Preencha o Parecer T\xE9cnico (Se\xE7\xE3o 7) para finalizar.`), setTimeout(() => {
            const a = document.getElementById("secao-7-parecer");
            a && (a.scrollIntoView({ behavior: "smooth", block: "center" }), a.classList.add("ring-4", "ring-accent/60"), setTimeout(() => a.classList.remove("ring-4", "ring-accent/60"), 2e3));
          }, 200);
        }, children: "Salvar Resultados" })
      ] })
    ] }) }),
    /* @__PURE__ */ e(Ze, { open: Hi, onOpenChange: Qo, children: /* @__PURE__ */ o(Xe, { className: "sm:max-w-4xl max-h-[90vh] overflow-y-auto", children: [
      /* @__PURE__ */ e(ca, { children: /* @__PURE__ */ o(Ye, { className: "font-heading text-xl uppercase", children: [
        "Cadastro de Resultados \u2014 ",
        Ba(m.agente_nome || "") ? "Vibra\xE7\xE3o de Corpo Inteiro (VCI)" : "Vibra\xE7\xE3o de M\xE3os e Bra\xE7os (VMB)"
      ] }) }),
      /* @__PURE__ */ o("div", { className: "space-y-4 py-4", children: [
        Pe.map((a, t) => /* @__PURE__ */ o("div", { className: "bg-muted/10 p-3 rounded-lg border border-border space-y-3", children: [
          /* @__PURE__ */ o("div", { className: "grid grid-cols-5 gap-3 items-end", children: [
            /* @__PURE__ */ o("div", { children: [
              /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Data da Avalia\xE7\xE3o" }),
              /* @__PURE__ */ e(
                uo,
                {
                  className: "mt-1 h-8 text-sm",
                  value: a.data_avaliacao || "",
                  onChange: (i) => {
                    const r = [...Pe];
                    r[t].data_avaliacao = i, Ke(r);
                  }
                }
              )
            ] }),
            /* @__PURE__ */ o("div", { children: [
              /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Tempo Coleta" }),
              /* @__PURE__ */ e(
                z,
                {
                  className: "mt-1 h-8 text-sm",
                  placeholder: "Ex: 480 min",
                  value: a.tempo_coleta || "",
                  onChange: (i) => {
                    const r = [...Pe];
                    r[t].tempo_coleta = i.target.value, Ke(r);
                  }
                }
              )
            ] }),
            /* @__PURE__ */ o("div", { children: [
              /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-destructive", children: "Tempo de Exposi\xE7\xE3o *" }),
              /* @__PURE__ */ e(
                z,
                {
                  className: `mt-1 h-8 text-sm ${a.tempo_exposicao ? "" : "border-destructive/60"}`,
                  placeholder: "Ex: 6h 30min ou 6:30",
                  value: a.tempo_exposicao || "",
                  onChange: (i) => {
                    const r = [...Pe];
                    r[t].tempo_exposicao = i.target.value, Ke(r);
                  }
                }
              )
            ] }),
            /* @__PURE__ */ o("div", { children: [
              /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Metodologia" }),
              /* @__PURE__ */ e(
                z,
                {
                  className: "mt-1 h-8 text-sm",
                  placeholder: "Ex: NHO-09 / NHO-10",
                  value: a.metodologia_utilizada || "",
                  onChange: (i) => {
                    const r = [...Pe];
                    r[t].metodologia_utilizada = i.target.value, Ke(r);
                  }
                }
              )
            ] }),
            /* @__PURE__ */ o("div", { children: [
              /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Cod. GFIP" }),
              /* @__PURE__ */ o(K, { value: a.cod_gfip || "", onValueChange: (i) => {
                const r = [...Pe];
                r[t].cod_gfip = i, Ke(r);
              }, children: [
                /* @__PURE__ */ e(W, { className: "mt-1 h-8 text-sm", children: /* @__PURE__ */ e(J, { placeholder: "Sel." }) }),
                /* @__PURE__ */ o(H, { children: [
                  /* @__PURE__ */ e(T, { value: "01", children: "01" }),
                  /* @__PURE__ */ e(T, { value: "02", children: "02" }),
                  /* @__PURE__ */ e(T, { value: "03", children: "03" }),
                  /* @__PURE__ */ e(T, { value: "04", children: "04" })
                ] })
              ] })
            ] })
          ] }),
          /* @__PURE__ */ o("div", { className: "flex gap-3 items-end", children: [
            /* @__PURE__ */ o("div", { className: "flex-[2]", children: [
              /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Colaborador" }),
              /* @__PURE__ */ e(
                z,
                {
                  className: "mt-1 h-8 text-sm",
                  placeholder: "Nome",
                  value: a.colaborador,
                  onChange: (i) => {
                    const r = [...Pe];
                    r[t].colaborador = i.target.value, Ke(r);
                  }
                }
              )
            ] }),
            /* @__PURE__ */ o("div", { className: "flex-[2]", children: [
              /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Fun\xE7\xE3o Avaliada" }),
              /* @__PURE__ */ o(
                K,
                {
                  value: a.funcao_id,
                  onValueChange: (i) => {
                    const r = [...Pe];
                    r[t].funcao_id = i;
                    const s = ta.find((c) => c.id === i);
                    r[t].funcao_nome = s?.nome_funcao || "", Ke(r);
                  },
                  children: [
                    /* @__PURE__ */ e(W, { className: "mt-1 h-8 text-sm", children: /* @__PURE__ */ e(J, { placeholder: "Selecione..." }) }),
                    /* @__PURE__ */ e(H, { children: vo(Ne?.id).map((i) => /* @__PURE__ */ e(T, { value: i.id, children: i.nome_funcao }, i.id)) })
                  ]
                }
              )
            ] }),
            /* @__PURE__ */ o("div", { className: "flex-[2]", children: [
              /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Equipamento Avaliado" }),
              /* @__PURE__ */ e(
                z,
                {
                  className: "mt-1 h-8 text-sm",
                  placeholder: "Ex: Empilhadeira",
                  value: a.equipamento_avaliado,
                  onChange: (i) => {
                    const r = [...Pe];
                    r[t].equipamento_avaliado = i.target.value, Ke(r);
                  }
                }
              )
            ] }),
            /* @__PURE__ */ e(
              E,
              {
                variant: "outline",
                size: "sm",
                className: "gap-1.5 text-accent border-accent/20 hover:bg-accent/5 shrink-0 h-8",
                onClick: () => {
                  Ji(t), Ua({ ...a }), _t(!0);
                },
                children: Ba(m.agente_nome || "") ? /* @__PURE__ */ o(Ut, { children: [
                  /* @__PURE__ */ e(qo, { className: "w-4 h-4" }),
                  " Amostra VCI"
                ] }) : /* @__PURE__ */ o(Ut, { children: [
                  /* @__PURE__ */ e(Sn, { className: "w-4 h-4" }),
                  " Amostra VMB"
                ] })
              }
            ),
            t > 0 && /* @__PURE__ */ e(
              E,
              {
                variant: "ghost",
                size: "icon",
                className: "text-destructive shrink-0 h-8 w-8",
                onClick: () => Ke(Pe.filter((i, r) => r !== t)),
                children: /* @__PURE__ */ e(Za, { className: "w-4 h-4" })
              }
            )
          ] }),
          (a.aren_resultado || a.vdvr_resultado) && /* @__PURE__ */ o("div", { className: "pl-3 border-l-2 border-accent/30 space-y-0.5", children: [
            /* @__PURE__ */ e("p", { className: "text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1", children: a.funcao_nome || "Fun\xE7\xE3o" }),
            a.aren_resultado && /* @__PURE__ */ o("div", { className: "text-sm", children: [
              /* @__PURE__ */ e("span", { className: "font-medium", children: "AREN" }),
              ":",
              " ",
              /* @__PURE__ */ o("span", { className: "font-mono", children: [
                a.aren_resultado,
                " ",
                V.find((i) => i.id === a.aren_unidade_id)?.simbolo
              ] }),
              a.aren_limite && /* @__PURE__ */ o("span", { className: "text-muted-foreground text-xs ml-2", children: [
                "(LT: ",
                a.aren_limite,
                " ",
                V.find((i) => i.id === a.aren_limite_unidade_id)?.simbolo,
                ")"
              ] })
            ] }),
            a.vdvr_resultado && /* @__PURE__ */ o("div", { className: "text-sm", children: [
              /* @__PURE__ */ e("span", { className: "font-medium", children: "VDVR" }),
              ":",
              " ",
              /* @__PURE__ */ o("span", { className: "font-mono", children: [
                a.vdvr_resultado,
                " ",
                V.find((i) => i.id === a.vdvr_unidade_id)?.simbolo
              ] }),
              a.vdvr_limite && /* @__PURE__ */ o("span", { className: "text-muted-foreground text-xs ml-2", children: [
                "(LT: ",
                a.vdvr_limite,
                " ",
                V.find((i) => i.id === a.vdvr_limite_unidade_id)?.simbolo,
                ")"
              ] })
            ] })
          ] })
        ] }, a.id)),
        /* @__PURE__ */ o(
          E,
          {
            variant: "outline",
            size: "sm",
            className: "gap-2 text-accent border-accent/20 hover:bg-accent/5",
            onClick: () => Ke([...Pe, { id: crypto.randomUUID(), data_avaliacao: "", colaborador: "", funcao_id: "", funcao_nome: "", equipamento_avaliado: "", tempo_coleta: "", tempo_exposicao: "", metodologia_utilizada: "", cod_gfip: "", aren_resultado: "", aren_unidade_id: "", aren_limite: "", aren_limite_unidade_id: "", vdvr_resultado: "", vdvr_unidade_id: "", vdvr_limite: "", vdvr_limite_unidade_id: "" }]),
            children: [
              /* @__PURE__ */ e(ba, { className: "w-4 h-4" }),
              " Adicionar Fun\xE7\xE3o"
            ]
          }
        )
      ] }),
      /* @__PURE__ */ o(ra, { className: "sticky bottom-0 bg-background pt-4 border-t mt-4", children: [
        /* @__PURE__ */ e(E, { variant: "outline", onClick: () => Qo(!1), children: "Cancelar" }),
        /* @__PURE__ */ e(
          E,
          {
            className: "bg-accent text-accent-foreground hover:bg-accent/90",
            onClick: () => {
              const a = Pe.findIndex(
                (t) => !t.tempo_exposicao || !String(t.tempo_exposicao).trim()
              );
              if (a >= 0) {
                I.error(
                  `Linha ${a + 1}: o campo "Tempo de Exposi\xE7\xE3o" \xE9 obrigat\xF3rio para o c\xE1lculo da m\xE9dia.`
                );
                return;
              }
              $((t) => ({ ...t, resultados_vibracao: Pe })), Qo(!1), I.success(`${Pe.length} resultado(s) salvo(s). Preencha o Parecer T\xE9cnico (Se\xE7\xE3o 7) para finalizar.`), setTimeout(() => {
                const t = document.getElementById("secao-7-parecer");
                t && (t.scrollIntoView({ behavior: "smooth", block: "center" }), t.classList.add("ring-4", "ring-accent/60"), setTimeout(() => t.classList.remove("ring-4", "ring-accent/60"), 2e3));
              }, 200);
            },
            children: "Salvar Resultados"
          }
        )
      ] })
    ] }) }),
    /* @__PURE__ */ e(Ze, { open: Wi, onOpenChange: _t, children: /* @__PURE__ */ o(
      Xe,
      {
        className: "sm:max-w-3xl max-h-[85vh] overflow-y-auto z-[80]",
        onInteractOutside: (a) => a.preventDefault(),
        children: [
          /* @__PURE__ */ e(ca, { children: /* @__PURE__ */ o(Ye, { className: "font-heading text-lg uppercase", children: [
            "Dados da Amostra \u2014 ",
            Ba(m.agente_nome || "") ? "VCI" : "VMB"
          ] }) }),
          /* @__PURE__ */ o("div", { className: "space-y-6 py-4", children: [
            /* @__PURE__ */ o("div", { className: "space-y-3", children: [
              /* @__PURE__ */ e("h4", { className: "font-bold border-b pb-1", children: "Medi\xE7\xE3o: AREN" }),
              /* @__PURE__ */ o("div", { className: "grid grid-cols-4 gap-3 items-end", children: [
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Resultado AREN" }),
                  /* @__PURE__ */ e(z, { type: "number", step: "0.01", className: "mt-1", value: Re.aren_resultado || "", onChange: (a) => Ua({ ...Re, aren_resultado: a.target.value }) })
                ] }),
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Unidade" }),
                  /* @__PURE__ */ o(K, { value: Re.aren_unidade_id || "", onValueChange: (a) => Ua({ ...Re, aren_unidade_id: a }), children: [
                    /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Unid." }) }),
                    /* @__PURE__ */ e(H, { className: "z-[120]", children: V.map((a) => /* @__PURE__ */ e(T, { value: a.id, children: a.simbolo }, a.id)) })
                  ] })
                ] }),
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Limite (LT)" }),
                  /* @__PURE__ */ e(z, { type: "number", step: "0.01", className: "mt-1", value: Re.aren_limite || "", onChange: (a) => Ua({ ...Re, aren_limite: a.target.value }) })
                ] }),
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Unid. LT" }),
                  /* @__PURE__ */ o(K, { value: Re.aren_limite_unidade_id || "", onValueChange: (a) => Ua({ ...Re, aren_limite_unidade_id: a }), children: [
                    /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Unid." }) }),
                    /* @__PURE__ */ e(H, { className: "z-[120]", children: V.map((a) => /* @__PURE__ */ e(T, { value: a.id, children: a.simbolo }, a.id)) })
                  ] })
                ] })
              ] })
            ] }),
            Ba(m.agente_nome || "") && /* @__PURE__ */ o("div", { className: "space-y-3", children: [
              /* @__PURE__ */ e("h4", { className: "font-bold border-b pb-1", children: "Medi\xE7\xE3o: VDVR" }),
              /* @__PURE__ */ o("div", { className: "grid grid-cols-4 gap-3 items-end", children: [
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Resultado VDVR" }),
                  /* @__PURE__ */ e(z, { type: "number", step: "0.01", className: "mt-1", value: Re.vdvr_resultado || "", onChange: (a) => Ua({ ...Re, vdvr_resultado: a.target.value }) })
                ] }),
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Unidade" }),
                  /* @__PURE__ */ o(K, { value: Re.vdvr_unidade_id || "", onValueChange: (a) => Ua({ ...Re, vdvr_unidade_id: a }), children: [
                    /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Unid." }) }),
                    /* @__PURE__ */ e(H, { className: "z-[120]", children: V.map((a) => /* @__PURE__ */ e(T, { value: a.id, children: a.simbolo }, a.id)) })
                  ] })
                ] }),
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Limite (LT)" }),
                  /* @__PURE__ */ e(z, { type: "number", step: "0.01", className: "mt-1", value: Re.vdvr_limite || "", onChange: (a) => Ua({ ...Re, vdvr_limite: a.target.value }) })
                ] }),
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e(x, { className: "text-xs font-semibold uppercase tracking-wider text-muted-foreground", children: "Unid. LT" }),
                  /* @__PURE__ */ o(K, { value: Re.vdvr_limite_unidade_id || "", onValueChange: (a) => Ua({ ...Re, vdvr_limite_unidade_id: a }), children: [
                    /* @__PURE__ */ e(W, { className: "mt-1", children: /* @__PURE__ */ e(J, { placeholder: "Unid." }) }),
                    /* @__PURE__ */ e(H, { className: "z-[120]", children: V.map((a) => /* @__PURE__ */ e(T, { value: a.id, children: a.simbolo }, a.id)) })
                  ] })
                ] })
              ] })
            ] })
          ] }),
          /* @__PURE__ */ o(ra, { className: "sticky bottom-0 bg-background pt-4 border-t mt-4", children: [
            /* @__PURE__ */ e(E, { variant: "outline", onClick: () => _t(!1), children: "Cancelar" }),
            /* @__PURE__ */ e(
              E,
              {
                className: "bg-accent text-accent-foreground hover:bg-accent/90",
                onClick: () => {
                  if (On >= 0) {
                    const a = [...Pe];
                    a[On] = { ...Re }, Ke(a);
                  }
                  _t(!1);
                },
                children: "OK \u2014 Salvar Amostra"
              }
            )
          ] })
        ]
      }
    ) }),
    /* @__PURE__ */ e(Ze, { open: Xi, onOpenChange: Ko, children: /* @__PURE__ */ o(Xe, { className: "sm:max-w-4xl max-h-[90vh] overflow-y-auto", children: [
      /* @__PURE__ */ e(ca, { children: /* @__PURE__ */ e(Ye, { className: "font-heading text-xl uppercase", children: "Cadastro de Resultados \u2014 Calor" }) }),
      /* @__PURE__ */ o("div", { className: "space-y-4 py-4", children: [
        Ae.map((a, t) => {
          const i = parseFloat(a.exposicao), r = parseFloat(a.limite_tolerancia), c = !isNaN(i) && !isNaN(r) && r > 0 ? i > r ? "Nocivo" : "Seguro" : "", l = (n, p) => {
            const u = [...Ae];
            u[t] = { ...u[t], [n]: p };
            const h = parseFloat(u[t].exposicao), D = parseFloat(u[t].limite_tolerancia);
            !isNaN(h) && !isNaN(D) && D > 0 ? u[t].situacao = h > D ? "Nocivo" : "Seguro" : u[t].situacao = "", La(u);
          };
          return /* @__PURE__ */ o("div", { className: "bg-muted/10 p-3 rounded-lg border border-border space-y-3", children: [
            /* @__PURE__ */ o("div", { className: "grid grid-cols-12 gap-2 items-end", children: [
              /* @__PURE__ */ o("div", { className: "col-span-3", children: [
                /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Data Avalia\xE7\xE3o" }),
                /* @__PURE__ */ e(
                  uo,
                  {
                    className: "mt-1 h-8 text-sm",
                    value: a.data_avaliacao || "",
                    onChange: (n) => l("data_avaliacao", n)
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { className: "col-span-4", children: [
                /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Colaborador" }),
                /* @__PURE__ */ e(
                  z,
                  {
                    className: "mt-1 h-8 text-sm",
                    placeholder: "Nome",
                    value: a.colaborador,
                    onChange: (n) => l("colaborador", n.target.value)
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { className: "col-span-4", children: [
                /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Fun\xE7\xE3o Avaliada" }),
                /* @__PURE__ */ o(
                  K,
                  {
                    value: a.funcao_id,
                    onValueChange: (n) => {
                      const p = ta.find((h) => h.id === n), u = [...Ae];
                      u[t] = { ...u[t], funcao_id: n, funcao_nome: p?.nome_funcao || "" }, La(u);
                    },
                    children: [
                      /* @__PURE__ */ e(W, { className: "mt-1 h-8 text-sm", children: /* @__PURE__ */ e(J, { placeholder: "Selecione..." }) }),
                      /* @__PURE__ */ e(H, { children: vo(Ne?.id).map((n) => /* @__PURE__ */ e(T, { value: n.id, children: n.nome_funcao }, n.id)) })
                    ]
                  }
                )
              ] }),
              /* @__PURE__ */ e("div", { className: "col-span-1 flex justify-end", children: t > 0 && /* @__PURE__ */ e(
                E,
                {
                  variant: "ghost",
                  size: "icon",
                  className: "text-destructive h-8 w-8",
                  onClick: () => La(Ae.filter((n, p) => p !== t)),
                  children: /* @__PURE__ */ e(Za, { className: "w-4 h-4" })
                }
              ) })
            ] }),
            /* @__PURE__ */ o("div", { className: "grid grid-cols-2 gap-2", children: [
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Local da Atividade" }),
                /* @__PURE__ */ e(
                  z,
                  {
                    className: "mt-1 h-8 text-sm",
                    placeholder: "Ex.: Sala de Caldeira",
                    value: a.local_atividade || "",
                    onChange: (n) => l("local_atividade", n.target.value)
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Equipamento Utilizado" }),
                /* @__PURE__ */ o(
                  K,
                  {
                    value: a.equipamento_id || "",
                    onValueChange: (n) => {
                      const p = de.find((h) => h.id === n), u = [...Ae];
                      u[t] = { ...u[t], equipamento_id: n, equipamento_nome: Me(p) || "" }, La(u);
                    },
                    children: [
                      /* @__PURE__ */ e(W, { className: "mt-1 h-8 text-sm", children: /* @__PURE__ */ e(J, { placeholder: "Selecione (cadastro)..." }) }),
                      /* @__PURE__ */ e(H, { children: de.map((n) => /* @__PURE__ */ e(T, { value: n.id, children: Me(n) }, n.id)) })
                    ]
                  }
                )
              ] })
            ] }),
            /* @__PURE__ */ o("div", { className: "grid grid-cols-2 gap-2", children: [
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Tipo de Atividade" }),
                /* @__PURE__ */ e(
                  z,
                  {
                    className: "mt-1 h-8 text-sm",
                    placeholder: "Ex.: Trabalho moderado em p\xE9",
                    value: a.tipo_atividade || "",
                    onChange: (n) => l("tipo_atividade", n.target.value)
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Taxa Metab\xF3lica" }),
                /* @__PURE__ */ e(
                  z,
                  {
                    className: "mt-1 h-8 text-sm",
                    placeholder: "Ex.: 220 W",
                    value: a.taxa_metabolica || "",
                    onChange: (n) => l("taxa_metabolica", n.target.value)
                  }
                )
              ] })
            ] }),
            /* @__PURE__ */ o("div", { className: "grid grid-cols-12 gap-2 items-end", children: [
              /* @__PURE__ */ o("div", { className: "col-span-5", children: [
                /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "C\xE1lculo IBUTG" }),
                /* @__PURE__ */ o("div", { className: "mt-1 flex items-center gap-2", children: [
                  /* @__PURE__ */ o(
                    E,
                    {
                      type: "button",
                      variant: "outline",
                      size: "sm",
                      className: "h-8 gap-1.5 text-accent border-accent/30 hover:bg-accent/5",
                      onClick: () => {
                        ts(t), Qt(a.ibutg_tipo || "com_carga_solar"), Bn(a.tbn_valores || ""), Vn(a.tg_valores || ""), $n(a.tbs_valores || ""), ft(!0);
                      },
                      children: [
                        /* @__PURE__ */ e(xi, { className: "w-4 h-4" }),
                        " C\xE1lculo IBUTG"
                      ]
                    }
                  ),
                  a.ibutg_resultado ? /* @__PURE__ */ o(Bo, { variant: "outline", className: "font-mono text-xs px-2 py-1 border-accent/40 text-accent", children: [
                    a.ibutg_tipo === "sem_carga_solar" ? /* @__PURE__ */ e(Ot, { className: "w-3 h-3 mr-1" }) : /* @__PURE__ */ e(qn, { className: "w-3 h-3 mr-1" }),
                    "IBUTG = ",
                    Number(a.ibutg_resultado).toFixed(2),
                    " \xB0C",
                    /* @__PURE__ */ o("span", { className: "ml-1 text-[10px] opacity-70", children: [
                      "(",
                      a.ibutg_tipo === "sem_carga_solar" ? "sem carga" : "com carga",
                      ")"
                    ] })
                  ] }) : /* @__PURE__ */ e("span", { className: "text-xs text-muted-foreground italic", children: "Sem c\xE1lculo" })
                ] })
              ] }),
              /* @__PURE__ */ o("div", { className: "col-span-4", children: [
                /* @__PURE__ */ o(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: [
                  "Tempo de Exposi\xE7\xE3o ",
                  /* @__PURE__ */ e("span", { className: "text-destructive", children: "*" })
                ] }),
                /* @__PURE__ */ e(
                  z,
                  {
                    className: `mt-1 h-8 text-sm ${a.tempo_exposicao ? "" : "border-destructive/60"}`,
                    placeholder: 'Ex.: "6h 30min" ou "6:30"',
                    value: a.tempo_exposicao || "",
                    onChange: (n) => l("tempo_exposicao", n.target.value)
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { className: "col-span-3", children: [
                /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "C\xF3d. GFIP" }),
                /* @__PURE__ */ o(
                  K,
                  {
                    value: a.cod_gfip || "",
                    onValueChange: (n) => l("cod_gfip", n),
                    children: [
                      /* @__PURE__ */ e(W, { className: "mt-1 h-8 text-sm", children: /* @__PURE__ */ e(J, { placeholder: "Selecione..." }) }),
                      /* @__PURE__ */ o(H, { children: [
                        /* @__PURE__ */ e(T, { value: "01", children: "01" }),
                        /* @__PURE__ */ e(T, { value: "02", children: "02" }),
                        /* @__PURE__ */ e(T, { value: "03", children: "03" }),
                        /* @__PURE__ */ e(T, { value: "04", children: "04" })
                      ] })
                    ]
                  }
                )
              ] })
            ] }),
            /* @__PURE__ */ o("div", { className: "grid grid-cols-12 gap-2", children: [
              /* @__PURE__ */ o("div", { className: "col-span-3", children: [
                /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Exposi\xE7\xE3o" }),
                /* @__PURE__ */ e(
                  z,
                  {
                    className: "mt-1 h-8 text-sm",
                    placeholder: "Ex.: 28.5",
                    value: a.exposicao || "",
                    onChange: (n) => l("exposicao", n.target.value)
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { className: "col-span-3", children: [
                /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Un. Exposi\xE7\xE3o" }),
                /* @__PURE__ */ o(
                  K,
                  {
                    value: a.unidade_exposicao_id || "",
                    onValueChange: (n) => l("unidade_exposicao_id", n),
                    children: [
                      /* @__PURE__ */ e(W, { className: "mt-1 h-8 text-sm", children: /* @__PURE__ */ e(J, { placeholder: "Un." }) }),
                      /* @__PURE__ */ e(H, { children: V.map((n) => /* @__PURE__ */ e(T, { value: n.id, children: n.simbolo }, n.id)) })
                    ]
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { className: "col-span-3", children: [
                /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Limite Toler\xE2ncia" }),
                /* @__PURE__ */ e(
                  z,
                  {
                    className: "mt-1 h-8 text-sm",
                    placeholder: "Ex.: 26.7",
                    value: a.limite_tolerancia || "",
                    onChange: (n) => l("limite_tolerancia", n.target.value)
                  }
                )
              ] }),
              /* @__PURE__ */ o("div", { className: "col-span-3", children: [
                /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Un. Limite" }),
                /* @__PURE__ */ o(
                  K,
                  {
                    value: a.unidade_limite_id || "",
                    onValueChange: (n) => l("unidade_limite_id", n),
                    children: [
                      /* @__PURE__ */ e(W, { className: "mt-1 h-8 text-sm", children: /* @__PURE__ */ e(J, { placeholder: "Un." }) }),
                      /* @__PURE__ */ e(H, { children: V.map((n) => /* @__PURE__ */ e(T, { value: n.id, children: n.simbolo }, n.id)) })
                    ]
                  }
                )
              ] })
            ] }),
            /* @__PURE__ */ e("div", { className: "grid grid-cols-2 gap-2 items-end", children: /* @__PURE__ */ o("div", { children: [
              /* @__PURE__ */ e(x, { className: "text-[10px] font-bold uppercase tracking-wider text-muted-foreground", children: "Situa\xE7\xE3o (autom\xE1tica)" }),
              /* @__PURE__ */ e(
                "div",
                {
                  className: `mt-1 h-8 rounded-md border px-3 text-sm flex items-center font-semibold ${c === "Nocivo" ? "bg-destructive/10 border-destructive/30 text-destructive" : c === "Seguro" ? "bg-success/10 border-success/30 text-success" : "bg-muted/30 border-border text-muted-foreground"}`,
                  children: c || "\u2014"
                }
              )
            ] }) }),
            /* @__PURE__ */ e("div", { className: "flex justify-end", children: /* @__PURE__ */ o(
              E,
              {
                variant: "outline",
                size: "sm",
                className: "gap-1.5 text-accent border-accent/20 hover:bg-accent/5 h-8",
                onClick: () => {
                  es(t), as({ ...a }), Yi(!0);
                },
                children: [
                  /* @__PURE__ */ e(qo, { className: "w-4 h-4" }),
                  " Amostra / Equipamentos"
                ]
              }
            ) })
          ] }, a.id);
        }),
        /* @__PURE__ */ o("div", { className: "flex flex-wrap items-center justify-between gap-2", children: [
          /* @__PURE__ */ o(
            E,
            {
              variant: "outline",
              size: "sm",
              className: "gap-2 text-accent border-accent/20 hover:bg-accent/5",
              onClick: () => La([...Ae, {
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
                situacao: "",
                cod_gfip: ""
              }]),
              children: [
                /* @__PURE__ */ e(ba, { className: "w-4 h-4" }),
                " Adicionar Avalia\xE7\xE3o"
              ]
            }
          ),
          Ae.length > 1 && /* @__PURE__ */ o(
            E,
            {
              variant: "outline",
              size: "sm",
              className: "gap-2 text-accent border-accent/30 hover:bg-accent/5",
              onClick: () => xt(!0),
              children: [
                /* @__PURE__ */ e(In, { className: "w-4 h-4" }),
                " M\xE9dia IBUTG"
              ]
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ o(ra, { className: "sticky bottom-0 bg-background pt-4 border-t mt-4", children: [
        /* @__PURE__ */ e(E, { variant: "outline", onClick: () => Ko(!1), children: "Cancelar" }),
        /* @__PURE__ */ e(
          E,
          {
            className: "bg-accent text-accent-foreground hover:bg-accent/90",
            onClick: () => {
              if (Ae.length > 1 && Ae.some((t) => !t.tempo_exposicao || !String(t.tempo_exposicao).trim())) {
                I.error("Tempo de Exposi\xE7\xE3o \xE9 obrigat\xF3rio em todas as avalia\xE7\xF5es para c\xE1lculo da m\xE9dia IBUTG.");
                return;
              }
              $((a) => ({ ...a, resultados_calor: Ae })), Ko(!1), I.success(`${Ae.length} resultado(s) salvo(s). Preencha o Parecer T\xE9cnico (Se\xE7\xE3o 7) para finalizar.`), setTimeout(() => {
                const a = document.getElementById("secao-7-parecer");
                a && (a.scrollIntoView({ behavior: "smooth", block: "center" }), a.classList.add("ring-4", "ring-accent/60"), setTimeout(() => a.classList.remove("ring-4", "ring-accent/60"), 2e3));
              }, 200);
            },
            children: "Salvar Resultados"
          }
        )
      ] })
    ] }) }),
    /* @__PURE__ */ e(Ze, { open: os, onOpenChange: ft, children: /* @__PURE__ */ o(
      Xe,
      {
        className: "sm:max-w-2xl max-h-[90vh] overflow-y-auto z-[80]",
        onInteractOutside: (a) => a.preventDefault(),
        children: [
          /* @__PURE__ */ e(ca, { children: /* @__PURE__ */ o(Ye, { className: "font-heading text-xl uppercase flex items-center gap-2", children: [
            /* @__PURE__ */ e(xi, { className: "w-5 h-5 text-accent" }),
            " C\xE1lculo IBUTG"
          ] }) }),
          (() => {
            const a = Uo(vt), t = Uo(bt), i = Uo(ht), r = ka === "com_carga_solar" ? Mi(a, t, i) : Oi(a, t);
            return /* @__PURE__ */ o("div", { className: "space-y-4 py-2", children: [
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ e(x, { className: "text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2 block", children: "Tipo de medi\xE7\xE3o" }),
                /* @__PURE__ */ o("div", { className: "grid grid-cols-2 gap-2", children: [
                  /* @__PURE__ */ o(
                    "button",
                    {
                      type: "button",
                      onClick: () => Qt("com_carga_solar"),
                      className: `flex items-center gap-2 p-3 rounded-lg border-2 transition-all text-left ${ka === "com_carga_solar" ? "border-accent bg-accent/5 text-accent" : "border-border hover:border-accent/40"}`,
                      children: [
                        /* @__PURE__ */ e(qn, { className: "w-5 h-5" }),
                        /* @__PURE__ */ o("div", { children: [
                          /* @__PURE__ */ e("div", { className: "font-bold text-sm uppercase", children: "Com carga solar" }),
                          /* @__PURE__ */ e("div", { className: "text-[10px] opacity-70 font-mono", children: "0.7\xB7Tbn + 0.2\xB7Tg + 0.1\xB7Tbs" })
                        ] })
                      ]
                    }
                  ),
                  /* @__PURE__ */ o(
                    "button",
                    {
                      type: "button",
                      onClick: () => Qt("sem_carga_solar"),
                      className: `flex items-center gap-2 p-3 rounded-lg border-2 transition-all text-left ${ka === "sem_carga_solar" ? "border-accent bg-accent/5 text-accent" : "border-border hover:border-accent/40"}`,
                      children: [
                        /* @__PURE__ */ e(Ot, { className: "w-5 h-5" }),
                        /* @__PURE__ */ o("div", { children: [
                          /* @__PURE__ */ e("div", { className: "font-bold text-sm uppercase", children: "Sem carga solar" }),
                          /* @__PURE__ */ e("div", { className: "text-[10px] opacity-70 font-mono", children: "0.7\xB7Tbn + 0.3\xB7Tg" })
                        ] })
                      ]
                    }
                  )
                ] })
              ] }),
              /* @__PURE__ */ o("p", { className: "text-[11px] text-muted-foreground italic", children: [
                "Aceita at\xE9 60 valores separados por v\xEDrgula, ponto-e-v\xEDrgula ou quebra de linha. Use ponto ou v\xEDrgula como separador decimal. Ex.: ",
                /* @__PURE__ */ e("code", { className: "bg-muted px-1 rounded", children: "28.1; 29,2; 30.0" })
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ o(x, { className: "text-xs font-bold uppercase tracking-wider text-muted-foreground", children: [
                  "Tbn \u2014 Bulbo \xDAmido (\xB0C) ",
                  /* @__PURE__ */ o("span", { className: "text-muted-foreground/60 font-normal normal-case", children: [
                    "\u2014 ",
                    a.length,
                    " valor(es)"
                  ] })
                ] }),
                /* @__PURE__ */ e(
                  zo,
                  {
                    className: "mt-1 font-mono text-sm",
                    rows: 2,
                    placeholder: "28.1; 29.2; 30.0",
                    value: vt,
                    onChange: (s) => Bn(s.target.value)
                  }
                ),
                a.length > 0 && /* @__PURE__ */ o("div", { className: "text-[11px] text-muted-foreground mt-1", children: [
                  "M\xE9dia Tbn = ",
                  /* @__PURE__ */ o("strong", { className: "text-foreground", children: [
                    (a.reduce((s, c) => s + c, 0) / a.length).toFixed(2),
                    " \xB0C"
                  ] })
                ] })
              ] }),
              /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ o(x, { className: "text-xs font-bold uppercase tracking-wider text-muted-foreground", children: [
                  "Tg \u2014 Globo (\xB0C) ",
                  /* @__PURE__ */ o("span", { className: "text-muted-foreground/60 font-normal normal-case", children: [
                    "\u2014 ",
                    t.length,
                    " valor(es)"
                  ] })
                ] }),
                /* @__PURE__ */ e(
                  zo,
                  {
                    className: "mt-1 font-mono text-sm",
                    rows: 2,
                    placeholder: "32.5; 33.1",
                    value: bt,
                    onChange: (s) => Vn(s.target.value)
                  }
                ),
                t.length > 0 && /* @__PURE__ */ o("div", { className: "text-[11px] text-muted-foreground mt-1", children: [
                  "M\xE9dia Tg = ",
                  /* @__PURE__ */ o("strong", { className: "text-foreground", children: [
                    (t.reduce((s, c) => s + c, 0) / t.length).toFixed(2),
                    " \xB0C"
                  ] })
                ] })
              ] }),
              ka === "com_carga_solar" && /* @__PURE__ */ o("div", { children: [
                /* @__PURE__ */ o(x, { className: "text-xs font-bold uppercase tracking-wider text-muted-foreground", children: [
                  "Tbs \u2014 Bulbo Seco (\xB0C) ",
                  /* @__PURE__ */ o("span", { className: "text-muted-foreground/60 font-normal normal-case", children: [
                    "\u2014 ",
                    i.length,
                    " valor(es)"
                  ] })
                ] }),
                /* @__PURE__ */ e(
                  zo,
                  {
                    className: "mt-1 font-mono text-sm",
                    rows: 2,
                    placeholder: "35.0; 35.5",
                    value: ht,
                    onChange: (s) => $n(s.target.value)
                  }
                ),
                i.length > 0 && /* @__PURE__ */ o("div", { className: "text-[11px] text-muted-foreground mt-1", children: [
                  "M\xE9dia Tbs = ",
                  /* @__PURE__ */ o("strong", { className: "text-foreground", children: [
                    (i.reduce((s, c) => s + c, 0) / i.length).toFixed(2),
                    " \xB0C"
                  ] })
                ] })
              ] }),
              /* @__PURE__ */ e("div", { className: `rounded-xl border-2 p-4 ${r ? "border-accent/40 bg-accent/5" : "border-dashed border-muted bg-muted/10"}`, children: r ? /* @__PURE__ */ o("div", { className: "flex items-center justify-between", children: [
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e("div", { className: "text-[10px] font-bold uppercase tracking-widest text-muted-foreground", children: "IBUTG calculado" }),
                  /* @__PURE__ */ o("div", { className: "text-2xl font-heading font-black text-accent mt-1", children: [
                    r.ibutg.toFixed(2),
                    " \xB0C"
                  ] }),
                  /* @__PURE__ */ e("div", { className: "text-[11px] text-muted-foreground mt-0.5", children: ka === "com_carga_solar" ? "Com carga solar" : "Sem carga solar" })
                ] }),
                ka === "com_carga_solar" ? /* @__PURE__ */ e(qn, { className: "w-10 h-10 text-accent/40" }) : /* @__PURE__ */ e(Ot, { className: "w-10 h-10 text-accent/40" })
              ] }) : /* @__PURE__ */ e("div", { className: "text-sm text-muted-foreground italic text-center", children: "Preencha os campos acima para visualizar o IBUTG calculado." }) })
            ] });
          })(),
          /* @__PURE__ */ o(ra, { className: "sticky bottom-0 bg-background pt-4 border-t mt-4", children: [
            /* @__PURE__ */ e(E, { variant: "outline", onClick: () => ft(!1), children: "Cancelar" }),
            /* @__PURE__ */ e(
              E,
              {
                className: "bg-accent text-accent-foreground hover:bg-accent/90",
                onClick: () => {
                  const a = Uo(vt), t = Uo(bt), i = Uo(ht), r = ka === "com_carga_solar" ? Mi(a, t, i) : Oi(a, t);
                  if (!r) {
                    I.error("Preencha pelo menos um valor para cada campo obrigat\xF3rio.");
                    return;
                  }
                  if (Ao < 0 || Ao >= Ae.length) {
                    I.error("Linha de avalia\xE7\xE3o n\xE3o encontrada.");
                    return;
                  }
                  const s = r.ibutg.toFixed(2), c = [...Ae], l = parseFloat(c[Ao].limite_tolerancia), n = parseFloat(s);
                  let p = c[Ao].situacao || "";
                  !isNaN(n) && !isNaN(l) && l > 0 && (p = n > l ? "Nocivo" : "Seguro"), c[Ao] = {
                    ...c[Ao],
                    ibutg_resultado: s,
                    ibutg_tipo: ka,
                    tbn_valores: vt,
                    tg_valores: bt,
                    tbs_valores: ka === "com_carga_solar" ? ht : "",
                    // Espelha em "exposicao" para manter compat com Situação automática e tabelas existentes
                    exposicao: s,
                    situacao: p
                  }, La(c), ft(!1), I.success(`IBUTG ${ka === "com_carga_solar" ? "(com carga)" : "(sem carga)"} = ${s} \xB0C aplicado \xE0 avalia\xE7\xE3o.`);
                },
                children: "Aplicar IBUTG"
              }
            )
          ] })
        ]
      }
    ) }),
    /* @__PURE__ */ e(Ze, { open: ns, onOpenChange: xt, children: /* @__PURE__ */ o(
      Xe,
      {
        className: "sm:max-w-2xl max-h-[90vh] overflow-y-auto z-[80]",
        onInteractOutside: (a) => a.preventDefault(),
        children: [
          /* @__PURE__ */ e(ca, { children: /* @__PURE__ */ o(Ye, { className: "font-heading text-xl uppercase flex items-center gap-2", children: [
            /* @__PURE__ */ e(In, { className: "w-5 h-5 text-accent" }),
            " M\xE9dia IBUTG (ponderada)"
          ] }) }),
          (() => {
            const a = Ae.filter((s) => {
              const c = parseFloat(String(s?.ibutg_resultado ?? "").replace(",", ".")), l = Va(s?.tempo_exposicao);
              return isFinite(c) && c > 0 && l > 0;
            }), t = Ae.filter((s) => !s?.ibutg_resultado), i = Ae.filter((s) => !s?.tempo_exposicao), r = Bi(a);
            return /* @__PURE__ */ o("div", { className: "space-y-4 py-2", children: [
              /* @__PURE__ */ o("p", { className: "text-xs text-muted-foreground italic", children: [
                "F\xF3rmula: ",
                /* @__PURE__ */ e("code", { className: "bg-muted px-1 rounded", children: "IBUTG_m\xE9dio = \u03A3(IBUTG\u1D62 \xD7 T\u1D62) / \u03A3T\u1D62" })
              ] }),
              (t.length > 0 || i.length > 0) && /* @__PURE__ */ o("div", { className: "rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs space-y-1", children: [
                t.length > 0 && /* @__PURE__ */ o("div", { className: "flex items-center gap-2 text-amber-700 dark:text-amber-300", children: [
                  /* @__PURE__ */ e(Cn, { className: "w-4 h-4 shrink-0" }),
                  t.length,
                  " avalia\xE7\xE3o(\xF5es) sem IBUTG calculado ser\xE3o ignoradas."
                ] }),
                i.length > 0 && /* @__PURE__ */ o("div", { className: "flex items-center gap-2 text-amber-700 dark:text-amber-300", children: [
                  /* @__PURE__ */ e(Cn, { className: "w-4 h-4 shrink-0" }),
                  i.length,
                  " avalia\xE7\xE3o(\xF5es) sem Tempo de Exposi\xE7\xE3o ser\xE3o ignoradas."
                ] })
              ] }),
              /* @__PURE__ */ e("div", { className: "border rounded-lg overflow-hidden", children: /* @__PURE__ */ o("table", { className: "w-full text-sm", children: [
                /* @__PURE__ */ e("thead", { className: "bg-muted/50", children: /* @__PURE__ */ o("tr", { className: "text-[10px] uppercase tracking-wider text-muted-foreground", children: [
                  /* @__PURE__ */ e("th", { className: "text-left p-2", children: "Colaborador" }),
                  /* @__PURE__ */ e("th", { className: "text-left p-2", children: "Tipo" }),
                  /* @__PURE__ */ e("th", { className: "text-right p-2", children: "IBUTG (\xB0C)" }),
                  /* @__PURE__ */ e("th", { className: "text-right p-2", children: "T\u1D62 (h)" })
                ] }) }),
                /* @__PURE__ */ o("tbody", { children: [
                  a.map((s, c) => /* @__PURE__ */ o("tr", { className: "border-t", children: [
                    /* @__PURE__ */ e("td", { className: "p-2", children: s.colaborador || "\u2014" }),
                    /* @__PURE__ */ e("td", { className: "p-2 text-xs", children: s.ibutg_tipo === "sem_carga_solar" ? "Sem carga" : "Com carga" }),
                    /* @__PURE__ */ e("td", { className: "p-2 text-right font-mono", children: Number(s.ibutg_resultado).toFixed(2) }),
                    /* @__PURE__ */ e("td", { className: "p-2 text-right font-mono", children: Va(s.tempo_exposicao).toFixed(2) })
                  ] }, s.id || c)),
                  !a.length && /* @__PURE__ */ e("tr", { children: /* @__PURE__ */ e("td", { colSpan: 4, className: "p-4 text-center text-muted-foreground italic", children: "Nenhuma avalia\xE7\xE3o v\xE1lida (precisa ter IBUTG e Tempo de Exposi\xE7\xE3o)." }) })
                ] })
              ] }) }),
              /* @__PURE__ */ e("div", { className: `rounded-xl border-2 p-4 ${r != null ? "border-accent/40 bg-accent/5" : "border-dashed border-muted bg-muted/10"}`, children: r != null ? /* @__PURE__ */ o("div", { className: "flex items-center justify-between", children: [
                /* @__PURE__ */ o("div", { children: [
                  /* @__PURE__ */ e("div", { className: "text-[10px] font-bold uppercase tracking-widest text-muted-foreground", children: "IBUTG m\xE9dio (ponderado)" }),
                  /* @__PURE__ */ o("div", { className: "text-2xl font-heading font-black text-accent mt-1", children: [
                    r.toFixed(2),
                    " \xB0C"
                  ] })
                ] }),
                /* @__PURE__ */ e(In, { className: "w-10 h-10 text-accent/40" })
              ] }) : /* @__PURE__ */ e("div", { className: "text-sm text-muted-foreground italic text-center", children: "Sem dados suficientes para calcular a m\xE9dia ponderada." }) })
            ] });
          })(),
          /* @__PURE__ */ o(ra, { className: "sticky bottom-0 bg-background pt-4 border-t mt-4", children: [
            /* @__PURE__ */ e(E, { variant: "outline", onClick: () => xt(!1), children: "Fechar" }),
            /* @__PURE__ */ e(
              E,
              {
                className: "bg-accent text-accent-foreground hover:bg-accent/90",
                onClick: () => {
                  const a = Ae.filter((s) => {
                    const c = parseFloat(String(s?.ibutg_resultado ?? "").replace(",", ".")), l = Va(s?.tempo_exposicao);
                    return isFinite(c) && c > 0 && l > 0;
                  }), t = Bi(a);
                  if (t == null) {
                    I.error("Sem dados suficientes (IBUTG + Tempo de Exposi\xE7\xE3o) para calcular a m\xE9dia.");
                    return;
                  }
                  const i = t.toFixed(2), r = Ae.map((s) => ({ ...s, ibutg_medio: i }));
                  La(r), xt(!1), I.success(`M\xE9dia IBUTG = ${i} \xB0C aplicada \xE0s avalia\xE7\xF5es.`);
                },
                children: "Aplicar M\xE9dia"
              }
            )
          ] })
        ]
      }
    ) }),
    /* @__PURE__ */ e(Ze, { open: is, onOpenChange: yt, children: /* @__PURE__ */ e(Xe, { className: "sm:max-w-md rounded-2xl p-0 overflow-hidden border-none shadow-2xl", children: /* @__PURE__ */ o("div", { className: "bg-background flex flex-col", children: [
      /* @__PURE__ */ o("div", { className: "p-6 border-b bg-destructive/5", children: [
        /* @__PURE__ */ e(Ye, { className: "text-xl font-heading font-black uppercase text-destructive tracking-tight", children: "Exclus\xE3o Seletiva" }),
        /* @__PURE__ */ o("p", { className: "text-xs font-medium text-muted-foreground uppercase tracking-widest mt-1", children: [
          "Selecione quais fun\xE7\xF5es/colaboradores remover do risco ",
          Nt?.agente_nome
        ] })
      ] }),
      /* @__PURE__ */ e("div", { className: "p-6 space-y-3 max-h-[400px] overflow-y-auto", children: Nt?.items.map((a) => /* @__PURE__ */ o(
        "div",
        {
          className: `flex items-center justify-between p-4 rounded-xl border transition-all cursor-pointer ${ja.includes(a.id) ? "border-destructive bg-destructive/5 shadow-inner" : "border-border hover:border-accent/40"}`,
          onClick: () => {
            jn(
              (t) => t.includes(a.id) ? t.filter((i) => i !== a.id) : [...t, a.id]
            );
          },
          children: [
            /* @__PURE__ */ o("div", { children: [
              /* @__PURE__ */ e("p", { className: "font-bold uppercase text-foreground text-sm", children: a.funcao_nome }),
              /* @__PURE__ */ e("p", { className: "text-xs text-muted-foreground", children: a.colaborador })
            ] }),
            /* @__PURE__ */ e("div", { className: `w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${ja.includes(a.id) ? "border-destructive bg-destructive text-white" : "border-muted"}`, children: ja.includes(a.id) && /* @__PURE__ */ e(lo, { className: "w-3 h-3" }) })
          ]
        },
        a.id
      )) }),
      /* @__PURE__ */ o("div", { className: "p-6 bg-muted/20 border-t flex gap-3", children: [
        /* @__PURE__ */ e(E, { variant: "ghost", onClick: () => yt(!1), className: "flex-1 font-bold uppercase tracking-widest text-[10px]", children: "Cancelar" }),
        /* @__PURE__ */ o(
          E,
          {
            onClick: Ss,
            disabled: ja.length === 0,
            className: "flex-2 bg-destructive text-destructive-foreground hover:bg-black font-black uppercase tracking-widest text-[10px] px-8",
            children: [
              "Confirmar Exclus\xE3o (",
              ja.length,
              ")"
            ]
          }
        )
      ] })
    ] }) }) }),
    /* @__PURE__ */ e(Ze, { open: ls, onOpenChange: Ha, children: /* @__PURE__ */ o(Xe, { className: "sm:max-w-2xl max-h-[90vh] overflow-y-auto", children: [
      /* @__PURE__ */ e(ca, { children: /* @__PURE__ */ o(Ye, { className: "font-heading text-xl font-bold text-destructive flex items-center gap-2", children: [
        /* @__PURE__ */ e(Qs, { className: "w-6 h-6" }),
        "Erro ao preparar documento"
      ] }) }),
      /* @__PURE__ */ e("p", { className: "text-sm text-muted-foreground", children: "Foram encontrados problemas que precisam ser corrigidos antes de gerar o documento." }),
      /* @__PURE__ */ e("div", { className: "space-y-3 max-h-[400px] overflow-y-auto py-2", children: ms.map((a, t) => /* @__PURE__ */ e("div", { className: `rounded-lg p-4 border text-left ${a.severidade === "erro" ? "bg-destructive/5 border-destructive/30" : "bg-amber-50 border-amber-300 dark:bg-amber-950/20 dark:border-amber-700"}`, children: /* @__PURE__ */ o("div", { className: "flex items-start gap-2", children: [
        /* @__PURE__ */ e("span", { className: `text-xs font-bold rounded px-2 py-0.5 shrink-0 ${a.severidade === "erro" ? "bg-destructive text-destructive-foreground" : "bg-amber-500 text-white"}`, children: a.severidade === "erro" ? "\u274C ERRO" : "\u26A0\uFE0F AVISO" }),
        /* @__PURE__ */ o("div", { className: "space-y-1.5 text-sm min-w-0", children: [
          /* @__PURE__ */ e("p", { className: "font-semibold text-foreground", children: a.mensagem }),
          /* @__PURE__ */ e("p", { className: "text-muted-foreground", children: a.explicacao }),
          /* @__PURE__ */ o("p", { className: "text-accent font-medium", children: [
            "\u270F\uFE0F ",
            /* @__PURE__ */ e("span", { className: "font-semibold", children: "Solu\xE7\xE3o:" }),
            " ",
            a.correcao
          ] })
        ] })
      ] }) }, t)) }),
      /* @__PURE__ */ e(ra, { children: /* @__PURE__ */ e(
        E,
        {
          variant: "outline",
          onClick: () => Ha(!1),
          className: "gap-2",
          children: "Entendi, corrigir template"
        }
      ) })
    ] }) }),
    /* @__PURE__ */ e(Ze, { open: Zi, onOpenChange: gt, children: /* @__PURE__ */ o(
      Xe,
      {
        className: "sm:max-w-3xl max-h-[90vh] overflow-y-auto z-[80]",
        onInteractOutside: (a) => a.preventDefault(),
        children: [
          /* @__PURE__ */ e(ca, { children: /* @__PURE__ */ o(Ye, { className: "font-heading text-xl uppercase", children: [
            "C\xE1lculo da M\xE9dia \u2014 ",
            Sa === "vci" ? "Vibra\xE7\xE3o de Corpo Inteiro (VCI)" : "Vibra\xE7\xE3o de M\xE3os e Bra\xE7os (VMB)"
          ] }) }),
          (() => {
            const a = (m.resultados_vibracao || []).filter(
              (n) => Va(n?.tempo_exposicao) > 0
            ), t = (m.resultados_vibracao || []).length - a.length, i = _o(a, "aren_resultado", Sa), r = Sa === "vci" ? _o(a, "vdvr_resultado", "vci") : null, s = (n) => n == null ? "\u2014" : n.toFixed(4), c = Sa === "vci" ? "A(8) = \u221A( \u03A3(a\u1D62\xB2 \xB7 T\u1D62) / 8 )" : "A(8) = \u221A( \u03A3(a\u1D62\xB2 \xB7 8/T\u1D62) )", l = async () => {
              try {
                const { default: n } = await import("jspdf"), p = new n({ unit: "mm", format: "a4" }), u = 15;
                let h = u;
                p.setFont("helvetica", "bold"), p.setFontSize(14), p.text(
                  `C\xE1lculo da M\xE9dia \u2014 ${Sa === "vci" ? "VCI" : "VMB"}`,
                  u,
                  h
                ), h += 8, p.setFont("helvetica", "normal"), p.setFontSize(10);
                const D = ma.find((F) => F.id === w);
                p.text(`Empresa: ${D?.razao_social || D?.nome_fantasia || ""}`, u, h), h += 5, p.text(`Agente: ${m.agente_nome || ""}`, u, h), h += 5, p.text(`Setor: ${Ne?.nome_setor || ""}`, u, h), h += 5, p.text(`F\xF3rmula: ${c}`, u, h), h += 8, p.setFont("helvetica", "bold"), p.text("Medi\xE7\xF5es:", u, h), h += 6, p.setFont("helvetica", "normal"), p.setFontSize(9), a.forEach((F, A) => {
                  const M = Va(F.tempo_exposicao), pe = `${A + 1}. ${F.funcao_nome || ""} \u2014 ${F.colaborador || ""} | AREN: ${F.aren_resultado || "\u2014"}${Sa === "vci" ? ` | VDVR: ${F.vdvr_resultado || "\u2014"}` : ""} | T: ${F.tempo_exposicao} (${M.toFixed(2)}h)`;
                  p.text(pe, u, h, { maxWidth: 180 }), h += 5, h > 270 && (p.addPage(), h = u);
                }), h += 4, p.setFont("helvetica", "bold"), p.setFontSize(11), p.text("Resultado Final:", u, h), h += 6, p.setFont("helvetica", "normal"), p.setFontSize(10), p.text(`M\xE9dia A(8) \u2014 AREN: ${s(i)} m/s\xB2`, u, h), h += 5, Sa === "vci" && (p.text(`M\xE9dia A(8) \u2014 VDVR: ${s(r)} m/s\xB9\xB7\u2077\u2075`, u, h), h += 5);
                const B = `Media_${Sa.toUpperCase()}_${(D?.razao_social || "empresa").replace(/[^a-z0-9]/gi, "_")}.pdf`;
                p.save(B), I.success("PDF gerado com sucesso!");
              } catch (n) {
                I.error("Erro ao gerar PDF: " + (n?.message || String(n)));
              }
            };
            return /* @__PURE__ */ o(Ut, { children: [
              /* @__PURE__ */ o("div", { className: "space-y-4 py-4", children: [
                /* @__PURE__ */ o("div", { className: "bg-muted/30 border border-border rounded-lg p-4", children: [
                  /* @__PURE__ */ e("div", { className: "text-xs font-bold uppercase tracking-wider text-muted-foreground", children: "F\xF3rmula aplicada" }),
                  /* @__PURE__ */ e("div", { className: "font-mono text-base mt-1", children: c }),
                  /* @__PURE__ */ o("p", { className: "text-xs text-muted-foreground mt-2", children: [
                    "Onde ",
                    /* @__PURE__ */ e("code", { children: "a\u1D62" }),
                    " = acelera\xE7\xE3o medida (AREN ou VDVR) e ",
                    /* @__PURE__ */ e("code", { children: "T\u1D62" }),
                    " = tempo de exposi\xE7\xE3o (horas)."
                  ] })
                ] }),
                t > 0 && /* @__PURE__ */ o("div", { className: "bg-warning/10 border border-warning/30 rounded-lg p-3 text-sm text-warning-foreground", children: [
                  "\u26A0\uFE0F ",
                  t,
                  ' registro(s) ignorado(s) por falta de "Tempo de Exposi\xE7\xE3o".'
                ] }),
                /* @__PURE__ */ e("div", { className: "border rounded-lg overflow-hidden", children: /* @__PURE__ */ o("table", { className: "w-full text-sm", children: [
                  /* @__PURE__ */ e("thead", { className: "bg-muted/50", children: /* @__PURE__ */ o("tr", { children: [
                    /* @__PURE__ */ e("th", { className: "text-left p-2", children: "Fun\xE7\xE3o / Colaborador" }),
                    /* @__PURE__ */ e("th", { className: "text-right p-2", children: "AREN" }),
                    Sa === "vci" && /* @__PURE__ */ e("th", { className: "text-right p-2", children: "VDVR" }),
                    /* @__PURE__ */ e("th", { className: "text-right p-2", children: "Tempo Exp." }),
                    /* @__PURE__ */ e("th", { className: "text-right p-2", children: "T (h)" })
                  ] }) }),
                  /* @__PURE__ */ o("tbody", { children: [
                    a.map((n, p) => /* @__PURE__ */ o("tr", { className: "border-t", children: [
                      /* @__PURE__ */ o("td", { className: "p-2", children: [
                        n.funcao_nome || "",
                        " \u2014 ",
                        n.colaborador || ""
                      ] }),
                      /* @__PURE__ */ e("td", { className: "p-2 text-right font-mono", children: n.aren_resultado || "\u2014" }),
                      Sa === "vci" && /* @__PURE__ */ e("td", { className: "p-2 text-right font-mono", children: n.vdvr_resultado || "\u2014" }),
                      /* @__PURE__ */ e("td", { className: "p-2 text-right", children: n.tempo_exposicao }),
                      /* @__PURE__ */ e("td", { className: "p-2 text-right font-mono", children: Va(n.tempo_exposicao).toFixed(2) })
                    ] }, p)),
                    !a.length && /* @__PURE__ */ e("tr", { children: /* @__PURE__ */ e("td", { colSpan: 5, className: "p-4 text-center text-muted-foreground", children: "Nenhum registro com tempo de exposi\xE7\xE3o v\xE1lido." }) })
                  ] })
                ] }) }),
                /* @__PURE__ */ o("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-3", children: [
                  /* @__PURE__ */ o("div", { className: "bg-primary/5 border-2 border-primary/30 rounded-lg p-4", children: [
                    /* @__PURE__ */ e("div", { className: "text-xs font-bold uppercase tracking-wider text-muted-foreground", children: "M\xE9dia A(8) \u2014 AREN" }),
                    /* @__PURE__ */ o("div", { className: "text-2xl font-bold font-mono mt-1 text-primary", children: [
                      s(i),
                      " ",
                      /* @__PURE__ */ e("span", { className: "text-sm font-normal", children: "m/s\xB2" })
                    ] })
                  ] }),
                  Sa === "vci" && /* @__PURE__ */ o("div", { className: "bg-primary/5 border-2 border-primary/30 rounded-lg p-4", children: [
                    /* @__PURE__ */ e("div", { className: "text-xs font-bold uppercase tracking-wider text-muted-foreground", children: "M\xE9dia A(8) \u2014 VDVR" }),
                    /* @__PURE__ */ o("div", { className: "text-2xl font-bold font-mono mt-1 text-primary", children: [
                      s(r),
                      " ",
                      /* @__PURE__ */ e("span", { className: "text-sm font-normal", children: "m/s\xB9\xB7\u2077\u2075" })
                    ] })
                  ] })
                ] })
              ] }),
              /* @__PURE__ */ o(ra, { className: "sticky bottom-0 bg-background pt-4 border-t mt-4", children: [
                /* @__PURE__ */ e(E, { variant: "outline", onClick: () => gt(!1), children: "Fechar" }),
                /* @__PURE__ */ o(
                  E,
                  {
                    className: "bg-primary text-primary-foreground hover:bg-primary/90 gap-2",
                    onClick: l,
                    disabled: !a.length,
                    children: [
                      /* @__PURE__ */ e(Nn, { className: "w-4 h-4" }),
                      " Baixar PDF"
                    ]
                  }
                )
              ] })
            ] });
          })()
        ]
      }
    ) }),
    /* @__PURE__ */ e(Ze, { open: !!Ho, onOpenChange: (a) => {
      a || St(null);
    }, children: /* @__PURE__ */ o(Xe, { className: "sm:max-w-lg", children: [
      /* @__PURE__ */ e(ca, { children: /* @__PURE__ */ o(Ye, { children: [
        "Copiar riscos para: ",
        Ho?.nome_setor
      ] }) }),
      /* @__PURE__ */ o("div", { className: "py-2 space-y-3", children: [
        /* @__PURE__ */ e("p", { className: "text-sm text-muted-foreground", children: "Selecione os setores de origem. Todos os riscos, agentes, avalia\xE7\xF5es, equipamentos, EPI/EPC, medi\xE7\xF5es e pareceres ser\xE3o copiados como registros novos e independentes." }),
        (() => {
          const a = Be.filter(
            (t) => t.id !== Ho?.id && ie.some((i) => i.setor_id === t.id)
          );
          return a.length === 0 ? /* @__PURE__ */ e("div", { className: "text-sm text-muted-foreground italic p-4 border border-dashed rounded-lg text-center", children: "Nenhum outro setor com riscos cadastrados." }) : /* @__PURE__ */ e("div", { className: "max-h-80 overflow-auto border rounded-lg divide-y", children: a.map((t) => {
            const i = Wo.includes(t.id), r = ie.filter((s) => s.setor_id === t.id).length;
            return /* @__PURE__ */ o(
              "label",
              {
                className: "flex items-center gap-3 p-3 cursor-pointer hover:bg-muted/40",
                children: [
                  /* @__PURE__ */ e(
                    "input",
                    {
                      type: "checkbox",
                      checked: i,
                      onChange: (s) => {
                        Ht(
                          (c) => s.target.checked ? [...c, t.id] : c.filter((l) => l !== t.id)
                        );
                      },
                      className: "h-4 w-4 accent-primary"
                    }
                  ),
                  /* @__PURE__ */ o("div", { className: "flex-1", children: [
                    /* @__PURE__ */ e("div", { className: "font-medium text-sm uppercase", children: t.nome_setor }),
                    t.ghe_ges && /* @__PURE__ */ o("div", { className: "text-[11px] text-muted-foreground", children: [
                      "GHE/GES: ",
                      t.ghe_ges
                    ] })
                  ] }),
                  /* @__PURE__ */ o(Bo, { variant: "outline", className: "text-[10px]", children: [
                    r,
                    " risco(s)"
                  ] })
                ]
              },
              t.id
            );
          }) });
        })()
      ] }),
      /* @__PURE__ */ o(ra, { children: [
        /* @__PURE__ */ e(E, { variant: "outline", onClick: () => St(null), children: "Cancelar" }),
        /* @__PURE__ */ o(
          E,
          {
            disabled: Wo.length === 0 || !Ho,
            onClick: () => {
              const a = Ho;
              if (!a) return;
              const t = ie.filter((r) => Wo.includes(r.setor_id));
              if (t.length === 0) {
                I.info("Nenhum risco encontrado nos setores selecionados");
                return;
              }
              const i = t.map((r) => {
                const s = JSON.parse(JSON.stringify(r));
                s.setor_id = a.id, s.setor_nome = a.nome_setor;
                const c = (l) => {
                  if (Array.isArray(l)) return l.map(c);
                  if (!l || typeof l != "object") return l;
                  const n = { ...l };
                  typeof n.id == "string" && n.id && (n.id = crypto.randomUUID());
                  for (const p of Object.keys(n))
                    p !== "id" && (Array.isArray(n[p]) || n[p] && typeof n[p] == "object") && (n[p] = c(n[p]));
                  return n;
                };
                return s.items = (s.items || []).map((l) => c(l)), s.id = s.items[0]?.id || crypto.randomUUID(), s.items.length || (s.items = [{ id: s.id }]), s.resultados_detalhados = c(s.resultados_detalhados || []), s.resultados_componentes = c(s.resultados_componentes || []), s.resultados_vibracao = c(s.resultados_vibracao || []), s.resultados_calor = c(s.resultados_calor || []), s.equipamentos_avaliacao = c(s.equipamentos_avaliacao || []), s.epi_epc_id = "", s;
              });
              oa((r) => [...r, ...i]), I.success(
                `${i.length} risco(s) copiado(s) para ${a.nome_setor}. Salve para persistir.`
              ), St(null), Ht([]);
            },
            children: [
              "Copiar ",
              Wo.length > 0 ? `(${Wo.length})` : ""
            ]
          }
        )
      ] })
    ] }) })
  ] });
}
export {
  Mi as calcIbutgComCargaSolar,
  Bi as calcIbutgMedio,
  Oi as calcIbutgSemCargaSolar,
  $i as computeComponentesCalculo,
  Rn as computeComponentesResumo,
  Vi as computeDoseMedia,
  kn as computeNenMedio,
  Dn as computeQuimicoMedias,
  Sc as default,
  zi as getIbutgValor,
  Uo as parseMultiNumeros
};
