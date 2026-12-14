import { formatDateOnly } from "@/lib/dateOnly";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ArrowLeft, ChevronsDownUp, ChevronsUpDown, Download, FileText, Loader2, RefreshCw, Save, Settings2, Sparkles, Trash2 } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import {
  construirGrupos, sincronizarGruposComCadastro, medidasDosGrupos, mesclarMedidasPlano, conclusaoTecnica, metodologiaTexto,
  resumoPorGrupo, riscosParaPgr, nivelDeRisco, corNivel, PROB_LABELS, SEV_LABELS,
  INDICADORES_CAMPOS, matrizOcupada, fatorCaracterizado, planoAcaoTexto,
  indicadoresPreenchidos, interpretarIndicadores, FREQUENCIAS_PSICOSSOCIAIS,
  normalizarFrequenciaPsicossocial, normalizarTextoPsicossocial,
  type GrupoRelatorio, type MedidaControle, type NivelRisco,
} from "@/lib/psicoRelatorio";
import { gerarPdfPsicossocial, type PdfPayload } from "@/lib/psicoRelatorioPdf";
import { gerarDocxPsicossocial } from "@/lib/psicoRelatorioDocx";
import { sortGroupsNumerically } from "@/lib/sortGes";
import { carregarSetoresPsicossocial, vinculosDoCadastro } from "@/lib/psicoCadastroAtual";
import { useSetoresFuncoesSync } from "@/hooks/useSetoresFuncoesSync";
import { useDraftAutosave, type DraftSaveStatus } from "@/hooks/useDraftAutosave";
import { useSaveGate } from "@/hooks/useSaveGate";
import { saveAs } from "file-saver";
import { MetodologiaModal, type MetodologiaInfo } from "@/components/psico/MetodologiaModal";
import { montarContexto, gerarTextosIa } from "@/lib/psicoIa";
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const NIVEL_BG: Record<NivelRisco, string> = {
  "Baixo": "bg-emerald-500",
  "Médio": "bg-yellow-500",
  "Alto": "bg-orange-500",
  "Crítico": "bg-red-600",
};

function Secao({ n, titulo, children, acao }: any) {
  return (
    <Card className="p-6 md:p-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <h2 className="font-heading font-semibold text-base flex items-center gap-2.5">
          <span className="w-7 h-7 rounded bg-primary text-primary-foreground text-xs grid place-items-center shrink-0">{n}</span>
          {titulo}
        </h2>
        {acao}
      </div>
      {children}
    </Card>
  );
}

function Chip({ label, valor, className }: { label: string; valor: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${className || ""}`}>
      {label}<b>{valor}</b>
    </span>
  );
}



export default function PsicossocialRelatorio() {
  const { empresaId, contratoId, avaliacaoId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const usarIa = Boolean((location.state as any)?.usarIa);
  const [salvando, setSalvando] = useState(false);
  const [saveState, setSaveState] = useState<DraftSaveStatus>("idle");
  const [gerandoWord, setGerandoWord] = useState(false);
  const [metOpen, setMetOpen] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [iaRodando, setIaRodando] = useState(false);
  const [lacunasIa, setLacunasIa] = useState<string[]>([]);
  const iaFeitaRef = useRef(false);
  const abrirMetRef = useRef(false);
  const [fatoresAbertos, setFatoresAbertos] = useState<string[]>([]);


  // ---------- Dados ----------
  const { data: avaliacao } = useQuery({
    queryKey: ["rel-av", avaliacaoId],
    enabled: !!avaliacaoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("psico_avaliacoes")
        .select("*, empresas(*), contratos(*)")
        .eq("id", avaliacaoId!)
        .maybeSingle();
      if (error) throw error;
      return data as any;
    },
  });

  const { data: respostas = [], isSuccess: respostasFetched } = useQuery({
    queryKey: ["rel-resp", avaliacaoId],
    enabled: !!avaliacaoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("psico_respostas").select("*").eq("avaliacao_id", avaliacaoId!);
      if (error) throw error;
      return data as any[];
    },
  });

  // Fonte oficial: módulo Setores e Funções, sempre da mesma empresa + contrato da avaliação.
  const contratoRef = avaliacao ? (avaliacao.contrato_id ?? null) : undefined;
  const empresaRef = avaliacao?.empresa_id as string | undefined;
  const { data: setores = [], isSuccess: setoresFetched } = useQuery({
    queryKey: ["rel-setores", empresaRef, contratoRef],
    enabled: !!empresaRef && contratoRef !== undefined,
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!empresaRef || contratoRef === undefined) throw new Error("Avaliação não carregada.");
      return carregarSetoresPsicossocial(empresaRef, contratoRef);
    },
  });
  useSetoresFuncoesSync();

  const { data: responsaveis = [] } = useQuery({
    queryKey: ["rel-responsaveis"],
    queryFn: async () => {
      const { data, error } = await supabase.from("responsaveis").select("*").order("nome");
      if (error) throw error;
      return data as any[];
    },
  });

  const { data: indicadoresDb } = useQuery({
    queryKey: ["rel-indic", avaliacaoId],
    enabled: !!avaliacaoId,
    queryFn: async () => {
      const { data } = await supabase
        .from("psico_indicadores").select("dados").eq("avaliacao_id", avaliacaoId!).maybeSingle();
      return ((data as any)?.dados || {}) as Record<string, string>;
    },
  });

  const { data: salvo, isFetched: salvoFetched } = useQuery({
    queryKey: ["rel-doc", avaliacaoId],
    enabled: !!avaliacaoId,
    queryFn: async () => {
      const { data } = await supabase
        .from("psico_relatorios").select("dados, versao").eq("avaliacao_id", avaliacaoId!).maybeSingle();
      return (data as any) || null;
    },
  });

  const vinculos = useMemo(() => vinculosDoCadastro(setores), [setores]);

  const empresa = avaliacao?.empresas;
  const contrato = avaliacao?.contratos;

  const gruposBase = useMemo(
    () => construirGrupos(respostas, vinculos, empresa?.jornada_trabalho || ""),
    [respostas, vinculos, empresa],
  );

  // ---------- Estado editável ----------
  const [ident, setIdent] = useState<Record<string, string>>({});
  const [metInfo, setMetInfo] = useState<MetodologiaInfo>({ periodo: "", participacao: "", observacao: "" });
  const [metodologia, setMetodologia] = useState("");
  const [grupos, setGrupos] = useState<GrupoRelatorio[]>([]);
  const [medidas, setMedidas] = useState<MedidaControle[]>([]);
  const [medidasExcluidas, setMedidasExcluidas] = useState<string[]>([]);
  const [medidaParaExcluir, setMedidaParaExcluir] = useState<MedidaControle | null>(null);
  const [conclusao, setConclusao] = useState("");
  const [introPlano, setIntroPlano] = useState("");
  const [registros, setRegistros] = useState<Record<string, string>>({
    aplicador: "", responsavel_empresa: "", data: "", versao: "1.0",
  });
  const medidasPlano = useMemo(
    () => mesclarMedidasPlano(grupos, medidas, medidasExcluidas),
    [grupos, medidas, medidasExcluidas],
  );

  const indicadores = indicadoresDb || {};

  useEffect(() => {
    if (pronto || !avaliacao || !salvoFetched || !setoresFetched || !respostasFetched) return;
    const s = salvo?.dados || {};

    setIdent({
      razao_social: empresa?.razao_social || "",
      nome_fantasia: empresa?.nome_fantasia || "",
      cnpj: empresa?.cnpj || "",
      cnae: empresa?.cnae_principal || "",
      endereco: empresa?.endereco || "",
      unidade: empresa?.local_trabalho || contrato?.numero_contrato || "",
      responsavel_id: "",
      responsavel_nome: "",
      responsavel_registro: "",
      data_avaliacao: avaliacao?.data_avaliacao
        ? formatDateOnly(avaliacao.data_avaliacao)
        : new Date().toLocaleDateString("pt-BR"),
      ...(s.ident || {}),
    });

    const info: MetodologiaInfo = { periodo: "", participacao: "", observacao: "", ...(s.metInfo || {}) };
    setMetInfo(info);
    const gsBase = sincronizarGruposComCadastro(gruposBase, s.grupos as GrupoRelatorio[] | undefined);
    const removidos = ((s.grupos || []) as GrupoRelatorio[]).filter((g) => !gruposBase.some((atual) => atual.id === g.id));
    const textoAtual = (texto: string | undefined) => removidos.some((g) =>
      (g.ghe !== "—" && texto?.includes(g.ghe)) || texto?.includes(g.setor),
    ) ? "" : texto;
    setMetodologia(
      normalizarTextoPsicossocial(textoAtual(s.metodologia) ||
        metodologiaTexto({
          ...info,
          respondentes: respostas.length,
          empresaNome: empresa?.razao_social || "a empresa avaliada",
          grupos: gsBase,
        })),
    );

    const gs = sortGroupsNumerically(gsBase).map((g) => ({
      ...g,
      fatores: g.fatores.map((f) => ({
        ...f,
        nivel: f.sustentado === false ? "Baixo" : f.nivel,
        frequencia: normalizarFrequenciaPsicossocial(f.frequencia, f.media),
        descricao: normalizarTextoPsicossocial(f.descricao),
        fonte: normalizarTextoPsicossocial(f.fonte),
        situacao: normalizarTextoPsicossocial(f.situacao),
        interpretacao: normalizarTextoPsicossocial(f.interpretacao),
        consequencias: normalizarTextoPsicossocial(f.consequencias),
        controles: normalizarTextoPsicossocial(f.controles),
      })),
    }));
    setGrupos(gs);

    const excluidas = Array.isArray(s.medidasExcluidas) ? s.medidasExcluidas : [];
    setMedidasExcluidas(excluidas);
    setMedidas(mesclarMedidasPlano(gs, s.medidas as MedidaControle[] | undefined, excluidas));

    setConclusao(normalizarTextoPsicossocial(textoAtual(s.conclusao) || conclusaoTecnica(gs, empresa?.razao_social || "a empresa")));
    const introSalva = normalizarTextoPsicossocial(textoAtual(s.introPlano) || "");
    const introLegadaIncluiManutencao = /aç(?:ão|ões) de manutenção|manutenção e monitoramento|melhoria contínua, sem prioridade/i.test(introSalva);
    setIntroPlano(
      introSalva && !introLegadaIncluiManutencao
        ? introSalva
        : planoAcaoTexto(gs, empresa?.razao_social || "a empresa avaliada"),
    );
    setRegistros({ aplicador: "", responsavel_empresa: "", data: "", versao: salvo?.versao || "1.0", ...(s.registros || {}) });

    abrirMetRef.current = !s.metInfo?.periodo;
    if (!usarIa && abrirMetRef.current) setMetOpen(true);
    setPronto(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avaliacao, gruposBase, salvoFetched, setoresFetched, respostasFetched]);

  useEffect(() => {
    if (!pronto || !setoresFetched || !respostasFetched) return;
    setGrupos((anteriores) => sortGroupsNumerically(sincronizarGruposComCadastro(gruposBase, anteriores)));
  }, [gruposBase, pronto, setoresFetched, respostasFetched]);

  // ---------- IA: gera os textos técnicos antes do modal de metodologia ----------
  useEffect(() => {
    if (!pronto || !usarIa || iaFeitaRef.current) return;
    iaFeitaRef.current = true;
    (async () => {
      setIaRodando(true);
      try {
        if (!empresaRef || contratoRef === undefined) throw new Error("Avaliação não carregada.");
        const cadastroAtual = await carregarSetoresPsicossocial(empresaRef, contratoRef);
        const gruposAtuais = sincronizarGruposComCadastro(
          construirGrupos(respostas, vinculosDoCadastro(cadastroAtual), empresa?.jornada_trabalho || ""), grupos,
        );
        setGrupos(gruposAtuais);
        const contexto = montarContexto({
          empresa, contrato, avaliacao, setores: cadastroAtual, indicadores,
          respondentes: respostas.length, grupos: gruposAtuais,
          medidas: mesclarMedidasPlano(gruposAtuais, medidas, medidasExcluidas), metInfo,
        });
        const out = await gerarTextosIa(contexto);
        if (out.metodologia) setMetodologia(normalizarTextoPsicossocial(out.metodologia));
        if (out.conclusao) setConclusao(normalizarTextoPsicossocial(out.conclusao));
        if (out.intro_plano_acao) setIntroPlano(normalizarTextoPsicossocial(out.intro_plano_acao));
        setLacunasIa(out.lacunas || []);
        if (out.grupos?.length) {
          setGrupos((prev) => prev.map((g) => {
            const ia = out.grupos.find((x) => x.grupo_id === g.id);
            if (!ia) return g;
            return {
              ...g,
              atividades: ia.atividades || g.atividades,
              organizacao: ia.organizacao || g.organizacao,
              fatores: g.fatores.map((f) => {
                const fi = ia.fatores?.find((x) => x.fator_key === f.key);
                if (!fi) return f;
                return {
                  ...f,
                  descricao: normalizarTextoPsicossocial(fi.descricao || f.descricao),
                  fonte: normalizarTextoPsicossocial(fi.fonte || f.fonte),
                  situacao: normalizarTextoPsicossocial(fi.situacao || f.situacao),
                  interpretacao: normalizarTextoPsicossocial(fi.interpretacao || f.interpretacao),
                  consequencias: normalizarTextoPsicossocial(fi.consequencias || f.consequencias),
                  controles: normalizarTextoPsicossocial(fi.controles || f.controles),
                  frequencia: normalizarFrequenciaPsicossocial(fi.frequencia, f.media),
                };
              }),
            };
          }));
        }
        if (out.medidas?.length) {
          setMedidas((prev) => prev.map((m) => {
            const mi = out.medidas.find((x) => x.medida_key === m.key);
            return mi
              ? {
                  ...m,
                  medida: mi.medida || m.medida,
                  tipo: mi.tipo || m.tipo,
                  responsavel: mi.responsavel || m.responsavel,
                  prazo: mi.prazo || m.prazo,
                  prioridade: mi.prioridade || m.prioridade,
                }
              : m;
          }));
        }
        toast.success("Textos técnicos gerados com IA. Revise antes da emissão.");
      } catch (e: any) {
        toast.error(e?.message || "Não foi possível gerar os textos com IA.");
      } finally {
        setIaRodando(false);
        if (abrirMetRef.current) setMetOpen(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto, usarIa]);


  const aplicarMetodologia = (v: MetodologiaInfo) => {
    setMetInfo(v);
    setMetodologia(metodologiaTexto({
      ...v,
      respondentes: respostas.length,
      empresaNome: empresa?.razao_social || "a empresa avaliada",
      grupos,
    }));
    toast.success("Texto da metodologia atualizado.");
  };

  const escolherResponsavel = (id: string) => {
    const r = responsaveis.find((x) => x.id === id);
    setIdent((p) => ({
      ...p,
      responsavel_id: id,
      responsavel_nome: r?.nome || p.responsavel_nome,
      responsavel_registro: r?.registro_profissional || p.responsavel_registro,
      responsavel_funcao: r?.funcao || p.responsavel_funcao,
    }));
  };

  const escolherAplicador = (id: string) => {
    const r = responsaveis.find((x) => x.id === id);
    setRegistros((p) => ({
      ...p,
      aplicador_id: id,
      aplicador: r?.nome || p.aplicador,
      aplicador_registro: r?.registro_profissional || "",
      aplicador_funcao: r?.funcao || "",
    }));
  };


  const psicoDraftRef = useRef({
    ident, metInfo, metodologia, grupos, medidas, medidasExcluidas, conclusao, introPlano, registros,
  });
  psicoDraftRef.current = {
    ident, metInfo, metodologia, grupos, medidas, medidasExcluidas, conclusao, introPlano, registros,
  };

  const persistirRelatorio = async (
    proximasMedidas = medidasPlano,
    proximasExcluidas = medidasExcluidas,
    mostrarSucesso = true,
    opts?: { syncCadastro?: boolean },
  ) => {
    setSalvando(true);
    setSaveState("saving");
    try {
    const draft = psicoDraftRef.current;
    const syncCadastro = opts?.syncCadastro !== false;
    const gruposAtuais = syncCadastro ? await atualizarCadastro() : draft.grupos;
    const dados = {
      ident: draft.ident,
      metInfo: draft.metInfo,
      metodologia: draft.metodologia,
      grupos: gruposAtuais,
      medidas: mesclarMedidasPlano(gruposAtuais, proximasMedidas, proximasExcluidas),
      medidasExcluidas: proximasExcluidas,
      conclusao: draft.conclusao,
      introPlano: draft.introPlano,
      registros: draft.registros,
    };
    const { error } = await supabase.from("psico_relatorios").upsert({
      avaliacao_id: avaliacao?.id,
      empresa_id: empresaRef,
      contrato_id: contratoRef,
      versao: draft.registros?.versao || "1.0",
      dados: dados as any,
    } as any, { onConflict: "avaliacao_id" });
    if (error) {
      setSaveState("error");
      if (mostrarSucesso) toast.error(error.message);
      return false;
    }
    setSaveState("saved");
    if (mostrarSucesso) toast.success("Relatório salvo.");
    return true;
    } catch (error) {
      setSaveState("error");
      if (mostrarSucesso) toast.error(error instanceof Error ? error.message : "Não foi possível consultar o cadastro atual.");
      return false;
    } finally {
      setSalvando(false);
    }
  };

  const salvar = async () => { await persistirRelatorio(); };

  const { flush } = useDraftAutosave({
    enabled: pronto && !!avaliacao?.id,
    deps: [ident, metInfo, metodologia, grupos, medidasPlano, medidasExcluidas, conclusao, introPlano, registros],
    debounceMs: 1500,
    offline: {
      scopeKey: `psico-rel:${avaliacao?.id}`,
      getSnapshot: () => ({ ...psicoDraftRef.current }),
      send: async (snap) => {
        psicoDraftRef.current = {
          ident: snap.ident || {},
          metInfo: snap.metInfo || { periodo: "", participacao: "", observacao: "" },
          metodologia: snap.metodologia || "",
          grupos: Array.isArray(snap.grupos) ? snap.grupos : [],
          medidas: Array.isArray(snap.medidas) ? snap.medidas : [],
          medidasExcluidas: Array.isArray(snap.medidasExcluidas) ? snap.medidasExcluidas : [],
          conclusao: snap.conclusao || "",
          introPlano: snap.introPlano || "",
          registros: snap.registros || {},
        };
        const ok = await persistirRelatorio(
          mesclarMedidasPlano(
            psicoDraftRef.current.grupos,
            psicoDraftRef.current.medidas,
            psicoDraftRef.current.medidasExcluidas,
          ),
          psicoDraftRef.current.medidasExcluidas,
          false,
          { syncCadastro: false },
        );
        if (!ok) throw new Error("Falha ao sincronizar relatório psicossocial");
      },
      onRestorePending: (snap) => {
        setIdent(snap.ident || {});
        setMetInfo(snap.metInfo || { periodo: "", participacao: "", observacao: "" });
        setMetodologia(snap.metodologia || "");
        setGrupos(Array.isArray(snap.grupos) ? snap.grupos : []);
        setMedidas(Array.isArray(snap.medidas) ? snap.medidas : []);
        setMedidasExcluidas(Array.isArray(snap.medidasExcluidas) ? snap.medidasExcluidas : []);
        setConclusao(snap.conclusao || "");
        setIntroPlano(snap.introPlano || "");
        setRegistros(snap.registros || { aplicador: "", responsavel_empresa: "", data: "", versao: "1.0" });
        psicoDraftRef.current = {
          ident: snap.ident || {},
          metInfo: snap.metInfo || { periodo: "", participacao: "", observacao: "" },
          metodologia: snap.metodologia || "",
          grupos: Array.isArray(snap.grupos) ? snap.grupos : [],
          medidas: Array.isArray(snap.medidas) ? snap.medidas : [],
          medidasExcluidas: Array.isArray(snap.medidasExcluidas) ? snap.medidasExcluidas : [],
          conclusao: snap.conclusao || "",
          introPlano: snap.introPlano || "",
          registros: snap.registros || {},
        };
      },
    },
    onStatus: setSaveState,
  });

  const { guardExit } = useSaveGate({
    enabled: pronto && !!avaliacao?.id,
    status: saveState,
    flush,
  });

  const excluirMedida = async () => {
    if (!medidaParaExcluir) return;
    const alvo = medidaParaExcluir;
    const anteriores = medidas;
    const excluidasAnteriores = medidasExcluidas;
    const proximas = medidasPlano.filter((m) => m.key !== alvo.key);
    const proximasExcluidas = Array.from(new Set([...medidasExcluidas, alvo.key]));
    setMedidas(proximas);
    setMedidasExcluidas(proximasExcluidas);
    setMedidaParaExcluir(null);
    const ok = await persistirRelatorio(proximas, proximasExcluidas, false);
    if (!ok) {
      setMedidas(anteriores);
      setMedidasExcluidas(excluidasAnteriores);
      return;
    }
    toast.success("Ação excluída do Plano de Ação.");
  };

  const recriarPlano = () => {
    setMedidas(medidasDosGrupos(grupos));
    setMedidasExcluidas([]);
    setIntroPlano(planoAcaoTexto(grupos, empresa?.razao_social || "a empresa avaliada"));
    toast.success("Plano de Ação recriado com os riscos elegíveis atuais. Salve as edições para confirmar.");
  };

  const atualizarCadastro = async () => {
    if (!empresaRef || contratoRef === undefined) throw new Error("Avaliação não carregada.");
    const atuais = await carregarSetoresPsicossocial(empresaRef, contratoRef);
    const atualizados = sortGroupsNumerically(sincronizarGruposComCadastro(
      construirGrupos(respostas, vinculosDoCadastro(atuais), empresa?.jornada_trabalho || ""), grupos,
    ));
    setGrupos(atualizados);
    return atualizados;
  };

  const montarPayloadRelatorio = (gruposAtuais = grupos): PdfPayload => ({
    empresa, contrato, identificacao: ident, metodologia, grupos: gruposAtuais,
    medidas: mesclarMedidasPlano(gruposAtuais, medidas, medidasExcluidas),
    conclusao, indicadores, registros,
    interpretacaoIndicadores: interpretarIndicadores(indicadores, gruposAtuais),
    introPlanoAcao: introPlano || planoAcaoTexto(gruposAtuais, empresa?.razao_social || "a empresa avaliada"),
    titulo: avaliacao?.titulo || "Avaliação Psicossocial",
  });

  const baixarPdf = async () => {
    try {
      gerarPdfPsicossocial(montarPayloadRelatorio(await atualizarCadastro()));
    } catch (e: any) {
      toast.error("Erro ao gerar PDF: " + (e?.message || ""));
    }
  };

  const baixarWord = async () => {
    setGerandoWord(true);
    try {
      const { blob, nome } = await gerarDocxPsicossocial(montarPayloadRelatorio(await atualizarCadastro()));
      saveAs(blob, nome);
    } catch (e: any) {
      toast.error("Erro ao gerar Word: " + (e?.message || ""));
    } finally {
      setGerandoWord(false);
    }
  };

  const setGrupo = (id: string, patch: Partial<GrupoRelatorio>) =>
    setGrupos((p) => p.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const setFator = (gid: string, key: string, patch: any) =>
    setGrupos((p) => p.map((g) => (g.id === gid
      ? { ...g, fatores: g.fatores.map((f) => (f.key === key ? { ...f, ...patch, nivel: nivelDeRisco(patch.probabilidade ?? f.probabilidade, patch.severidade ?? f.severidade) } : f)) }
      : g)));
  const setMedida = (key: string, patch: Partial<MedidaControle>) =>
    setMedidas((p) => {
      if (p.some((m) => m.key === key)) {
        return p.map((m) => (m.key === key ? { ...m, ...patch } : m));
      }
      const base = medidasPlano.find((m) => m.key === key);
      return base ? [...p, { ...base, ...patch }] : p;
    });

  const totalTrab = grupos.reduce((a, g) => a + (g.trabalhadores || 0), 0) || 1;
  // A matriz representa apenas os riscos caracterizados acima do nível Baixo.
  const ocup = useMemo(() => matrizOcupada(grupos), [grupos]);
  const totalMatriz = useMemo(
    () => grupos.flatMap((g) => g.fatores).filter(fatorCaracterizado).length,
    [grupos],
  );
  const pgr = useMemo(() => riscosParaPgr(grupos), [grupos]);
  const gruposComFatores = useMemo(() => grupos.filter((g) => g.fatores.length), [grupos]);
  const indicadoresGraf = useMemo(() => indicadoresPreenchidos(indicadores), [indicadores]);
  const textoIndicadores = useMemo(() => interpretarIndicadores(indicadores, grupos), [indicadores, grupos]);
  const textoPlanoFallback = useMemo(
    () => planoAcaoTexto(grupos, empresa?.razao_social || "a empresa avaliada"),
    [grupos, empresa],
  );

  if (!pronto) {
    return (
      <div className="max-w-7xl mx-auto p-10 text-center text-muted-foreground">
        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3" />
        Consolidando dados da avaliação…
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-6 md:px-10 py-8 space-y-8 print:p-0">
      <div className="flex items-center justify-between gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void guardExit(() => navigate(`/psicossocial/${empresaId}/${contratoId}/avaliacao/${avaliacaoId}`))}
        >
          <ArrowLeft className="w-4 h-4 mr-1" />Voltar
        </Button>
        <div className="flex gap-2">
          <span className="text-xs text-muted-foreground self-center">
            {saveState === "saving" ? "Salvando..." : saveState === "offline" ? "Offline — rascunho local" : saveState === "pending" ? "Pendente de sync" : saveState === "saved" ? "Rascunho salvo" : saveState === "error" ? "Erro ao salvar" : ""}
          </span>
          <Button variant="outline" onClick={salvar} disabled={salvando}>
            {salvando ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Save className="w-4 h-4 mr-1.5" />}
            Salvar edições
          </Button>
          <Button onClick={baixarPdf}><Download className="w-4 h-4 mr-1.5" /> Baixar PDF</Button>
          <Button variant="outline" onClick={baixarWord} disabled={gerandoWord}>
            {gerandoWord ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <FileText className="w-4 h-4 mr-1.5" />} Baixar Word
          </Button>
        </div>
      </div>

      <PageHeader
        title="Relatório Técnico de Avaliação Psicossocial"
        description="NR-01 · NR-17 — todos os textos gerados são editáveis antes da emissão do PDF."
      />

      {iaRodando && (
        <Card className="p-4 flex items-center gap-3 border-primary/40 bg-primary/5">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <p className="text-sm">
            A IA está analisando os dados da empresa, dos setores/GHE, das funções, das avaliações e a
            base técnica cadastrada para elaborar os textos do relatório…
          </p>
        </Card>
      )}

      {!!lacunasIa.length && (
        <Card className="p-5 space-y-2 border-amber-500/50 bg-amber-500/5">
          <p className="text-sm font-semibold">Informações não disponíveis identificadas pela IA</p>
          <ul className="list-disc pl-5 text-sm text-muted-foreground space-y-1">
            {lacunasIa.map((l, i) => <li key={i}>{l}</li>)}
          </ul>
        </Card>
      )}


      {/* 1 - Identificação */}
      <Secao n="1" titulo="Identificação da empresa">
        <div className="grid gap-3 md:grid-cols-3">
          {[
            ["razao_social", "Razão Social"], ["nome_fantasia", "Nome Fantasia"], ["cnpj", "CNPJ"],
            ["cnae", "CNAE"], ["endereco", "Endereço"], ["unidade", "Unidade / Estabelecimento"],
          ].map(([k, l]) => (
            <div key={k} className="grid gap-1.5">
              <Label>{l}</Label>
              <Input value={ident[k] || ""} onChange={(e) => setIdent({ ...ident, [k]: e.target.value })} />
            </div>
          ))}
          <div className="grid gap-1.5">
            <Label>Responsável pela avaliação</Label>
            <Select value={ident.responsavel_id || ""} onValueChange={escolherResponsavel}>
              <SelectTrigger><SelectValue placeholder="Selecionar do cadastro" /></SelectTrigger>
              <SelectContent>
                {responsaveis.map((r) => (
                  <SelectItem key={r.id} value={r.id}>{r.nome}{r.funcao ? ` — ${r.funcao}` : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              className="mt-1"
              placeholder="Nome (edição manual)"
              value={ident.responsavel_nome || ""}
              onChange={(e) => setIdent({ ...ident, responsavel_nome: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Registro profissional</Label>
            <Input value={ident.responsavel_registro || ""} onChange={(e) => setIdent({ ...ident, responsavel_registro: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label>Data da avaliação</Label>
            <Input value={ident.data_avaliacao || ""} onChange={(e) => setIdent({ ...ident, data_avaliacao: e.target.value })} />
          </div>
        </div>
      </Secao>

      {/* 2 - Setores / GHE */}
      <Secao n="2" titulo="Identificação dos setores / GHE-GES">
        <div className="space-y-4">
          {grupos.map((g) => (
            <Card key={g.id} className="p-4 space-y-3 bg-muted/30">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-primary">{g.setor}</Badge>
                <Badge variant="outline">GHE/GES: {g.ghe}</Badge>
                <span className="text-xs text-muted-foreground">{g.funcoes.join(", ")}</span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label>Quantidade de trabalhadores</Label>
                  <Input
                    type="number"
                    value={g.trabalhadores}
                    onChange={(e) => setGrupo(g.id, { trabalhadores: Number(e.target.value) })}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label>Jornada / turno</Label>
                  <Input value={g.jornada} onChange={(e) => setGrupo(g.id, { jornada: e.target.value })} />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>Descrição resumida das atividades</Label>
                <Textarea value={g.atividades} onChange={(e) => setGrupo(g.id, { atividades: e.target.value })} />
              </div>
              <div className="grid gap-1.5">
                <Label>Características da organização do trabalho</Label>
                <Textarea value={g.organizacao} onChange={(e) => setGrupo(g.id, { organizacao: e.target.value })} />
              </div>
            </Card>
          ))}
        </div>
      </Secao>

      {/* 3 - Metodologia */}
      <Secao
        n="3"
        titulo="Metodologia utilizada"
        acao={<Button variant="outline" size="sm" onClick={() => setMetOpen(true)}><Settings2 className="w-4 h-4 mr-1.5" />Informações</Button>}
      >
        <Textarea className="min-h-[320px] text-sm leading-relaxed" value={metodologia} onChange={(e) => setMetodologia(e.target.value)} />
      </Secao>

      {/* 4 - Fatores */}
      <Secao
        n="4"
        titulo="Fatores de risco psicossocial investigados"
        acao={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setFatoresAbertos(gruposComFatores.map((g) => g.id))}>
              <ChevronsUpDown className="w-4 h-4 mr-1.5" />Expandir todos
            </Button>
            <Button variant="outline" size="sm" onClick={() => setFatoresAbertos([])}>
              <ChevronsDownUp className="w-4 h-4 mr-1.5" />Recolher todos
            </Button>
          </div>
        }
      >
        <p className="text-sm text-muted-foreground leading-relaxed">
          Todas as dimensões investigadas no questionário são apresentadas, independentemente do
          resultado. Quando não há evidências suficientes de agravamento, o fator permanece registrado
          como investigado, considerado em conformidade e classificado em nível Baixo.
        </p>

        <Accordion type="multiple" value={fatoresAbertos} onValueChange={setFatoresAbertos} className="space-y-3">
          {gruposComFatores.map((g) => {
            const r = resumoPorGrupo(g);
            return (
              <AccordionItem
                key={g.id}
                value={g.id}
                className="border rounded-xl bg-card overflow-hidden data-[state=open]:border-primary/40"
              >
                <AccordionTrigger className="px-4 py-3 hover:no-underline hover:bg-muted/50">
                  <div className="flex-1 text-left space-y-2 pr-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className="bg-primary">{g.setor}</Badge>
                      <Badge variant="outline">GHE/GES: {g.ghe}</Badge>
                      <Badge variant="outline" className="font-normal">
                        {g.trabalhadores || 0} {(g.trabalhadores || 0) === 1 ? "trabalhador" : "trabalhadores"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {g.funcoes.join(", ") || "Funções não informadas"}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <Chip label="Investigados" valor={r.investigados} className="bg-muted text-foreground" />
                      <Chip label="Baixos" valor={r.cont.Baixo} className="bg-emerald-500/15 text-emerald-700" />
                      <Chip label="Médios" valor={r.cont["Médio"]} className="bg-yellow-500/20 text-yellow-800" />
                      <Chip label="Altos" valor={r.cont.Alto} className="bg-orange-500/20 text-orange-800" />
                      <Chip label="Críticos" valor={r.cont["Crítico"]} className="bg-red-500/15 text-red-700" />
                    </div>
                  </div>
                  <span className="text-xs font-medium text-primary shrink-0 mr-2 hidden sm:inline">Ver avaliação</span>
                </AccordionTrigger>

                <AccordionContent className="px-4 pb-4 pt-1">
                  <div className="space-y-4">
                    {g.fatores.map((f) => (
                      <Card key={f.key} className="p-5 space-y-4 bg-muted/20">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-semibold text-sm">{f.fator}</h4>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className={corNivel(f.nivel)}>{f.nivel}</Badge>
                            <Badge variant="outline">
                              {f.sustentado === false ? "Investigado, considerado em conformidade" : "Fator caracterizado"}
                            </Badge>
                          </div>
                        </div>

                        <div className="grid gap-4 lg:grid-cols-2">
                          <div className="grid gap-1.5">
                            <Label className="text-xs">Descrição</Label>
                            <Textarea value={f.descricao} onChange={(e) => setFator(g.id, f.key, { descricao: e.target.value })} />
                          </div>
                          <div className="grid gap-1.5">
                            <Label className="text-xs">Fonte / Causa</Label>
                            <Textarea value={f.fonte} onChange={(e) => setFator(g.id, f.key, { fonte: e.target.value })} />
                          </div>
                          <div className="grid gap-1.5">
                            <Label className="text-xs">Situação de exposição</Label>
                            <Textarea value={f.situacao} onChange={(e) => setFator(g.id, f.key, { situacao: e.target.value })} />
                          </div>
                          <div className="grid gap-1.5">
                            <Label className="text-xs">Interpretação técnica</Label>
                            <Textarea value={f.interpretacao || ""} onChange={(e) => setFator(g.id, f.key, { interpretacao: e.target.value })} />
                          </div>
                          <div className="grid gap-1.5">
                            <Label className="text-xs">Consequências potenciais</Label>
                            <Textarea value={f.consequencias} onChange={(e) => setFator(g.id, f.key, { consequencias: e.target.value })} />
                          </div>
                          <div className="grid gap-1.5">
                            <Label className="text-xs">Controles existentes</Label>
                            <Textarea value={f.controles} onChange={(e) => setFator(g.id, f.key, { controles: e.target.value })} />
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="grid gap-1.5">
                            <Label className="text-xs">Trabalhadores expostos</Label>
                            <Input type="number" value={f.expostos} onChange={(e) => setFator(g.id, f.key, { expostos: Number(e.target.value) })} />
                          </div>
                          <div className="grid gap-1.5">
                            <Label className="text-xs">Frequência</Label>
                            <Select value={normalizarFrequenciaPsicossocial(f.frequencia, f.media)} onValueChange={(value) => setFator(g.id, f.key, { frequencia: value })}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {FREQUENCIAS_PSICOSSOCIAIS.map((frequencia) => <SelectItem key={frequencia} value={frequencia}>{frequencia}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="grid gap-1.5">
                            <Label className="text-xs">Probabilidade (1-4)</Label>
                            <Input type="number" min={1} max={4} value={f.probabilidade} onChange={(e) => setFator(g.id, f.key, { probabilidade: Math.min(4, Math.max(1, Number(e.target.value))) })} />
                          </div>
                          <div className="grid gap-1.5">
                            <Label className="text-xs">Severidade (1-4)</Label>
                            <Input type="number" min={1} max={4} value={f.severidade} onChange={(e) => setFator(g.id, f.key, { severidade: Math.min(4, Math.max(1, Number(e.target.value))) })} />
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
        {!gruposComFatores.length && (
          <p className="text-sm text-muted-foreground">Nenhum setor/GHE com fatores investigados.</p>
        )}
      </Secao>



      {/* 5 - Resultado */}
      <Secao n="5" titulo="Resultado da avaliação">
        <div className="grid gap-4 md:grid-cols-2">
          {grupos.map((g) => {
            const r = resumoPorGrupo(g);
            return (
              <Card key={g.id} className="p-5 space-y-2.5">
                <p className="font-semibold text-sm">{g.setor} — {g.ghe}</p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span>Fatores investigados: <b>{r.investigados}</b></span>
                  <span>Caracterizados: <b>{r.caracterizados}</b></span>
                  <span>Baixo: {r.cont.Baixo}</span>
                  <span>Médio: {r.cont["Médio"]}</span>
                  <span>Alto: {r.cont.Alto} · Crítico: {r.cont["Crítico"]}</span>
                  <span>Predominante: <b>{r.predominante}</b></span>
                  <span className="col-span-2">Trabalhadores envolvidos: <b>{Math.round(((g.trabalhadores || 0) / totalTrab) * 100)}%</b> ({g.trabalhadores})</span>
                  <span className="col-span-2">Prioritários: {r.criticos.join("; ") || "—"}</span>
                </div>
              </Card>
            );
          })}
        </div>
      </Secao>

      {/* 6 - Matriz */}
      <Secao n="6" titulo="Matriz de risco (Probabilidade × Severidade)">
        <p className="text-sm text-muted-foreground leading-relaxed">
          A matriz representa somente os riscos caracterizados que demandam representação metodológica.
          Fatores classificados como Baixo não são plotados, permanecendo
          registrados nas seções 4 e 6.1 para fins de rastreabilidade.
        </p>
        {totalMatriz === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum risco caracterizado a representar na matriz conforme os critérios da metodologia adotada.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="border-collapse text-sm">
              <tbody>
                {[4, 3, 2, 1].map((s) => (
                  <tr key={s}>
                    <td className="pr-3 text-right font-medium whitespace-nowrap">{SEV_LABELS[s - 1]}</td>
                    {[1, 2, 3, 4].map((p) => {
                      const n = nivelDeRisco(p, s);
                      const qtd = ocup[`${p}-${s}`] || 0;
                      return (
                        <td key={p} className="p-1">
                          <div className={`w-24 h-16 grid place-items-center rounded text-primary-foreground font-bold ${NIVEL_BG[n]} ${qtd ? "" : "opacity-25"}`}>
                            {qtd || ""}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr>
                  <td />
                  {PROB_LABELS.map((l) => (
                    <td key={l} className="text-center pt-2 font-medium">{l}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <div className="space-y-3 pt-2">
          <h3 className="font-semibold text-sm">6.1 Riscos recomendados para gerenciamento no PGR</h3>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Constam todos os fatores investigados, com distinção entre o resultado da avaliação e a
            necessidade de intervenção, assegurando a rastreabilidade completa.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border">
              <thead className="bg-muted">
                <tr>
                  {["Setor", "GHE/GES", "Fator investigado", "Resultado da avaliação", "Intervenção", "Justificativa técnica"].map((h) => (
                    <th key={h} className="border p-2.5 text-left font-semibold align-bottom">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pgr.map((r, i) => (
                  <tr key={i} className="align-top">
                    <td className="border p-2.5">{r.setor}</td>
                    <td className="border p-2.5">{r.ghe}</td>
                    <td className="border p-2.5 font-medium">{r.fator}</td>
                    <td className="border p-2.5">
                      <Badge variant="outline" className={corNivel(r.nivel)}>{r.nivel}</Badge>
                      <span className="block mt-1 text-xs text-muted-foreground">{r.resultado}</span>
                    </td>
                    <td className="border p-2.5">{r.intervencao}</td>
                    <td className="border p-2.5 leading-relaxed">{r.justificativa}</td>
                  </tr>
                ))}
                {!pgr.length && (
                  <tr><td colSpan={6} className="p-4 text-center text-muted-foreground">Nenhum fator investigado registrado.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </Secao>

      {/* 7 - Medidas */}
      <Secao n="7" titulo="Medidas de prevenção e controle">
        <div className="space-y-4">
          {medidasPlano.map((m) => (
            <Card key={m.key} className="p-5 space-y-4 bg-muted/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-sm">{m.grupo} — {m.risco}</p>
                <Badge variant="outline">{m.prioridade}</Badge>
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Medida recomendada</Label>
                <Textarea value={m.medida} onChange={(e) => setMedida(m.key, { medida: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="grid gap-1.5">
                  <Label className="text-xs">Tipo de controle</Label>
                  <Input value={m.tipo} onChange={(e) => setMedida(m.key, { tipo: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-xs">Responsável</Label>
                  <Input value={m.responsavel} onChange={(e) => setMedida(m.key, { responsavel: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-xs">Prazo</Label>
                  <Input value={m.prazo} onChange={(e) => setMedida(m.key, { prazo: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-xs">Prioridade</Label>
                  <Input value={m.prioridade} onChange={(e) => setMedida(m.key, { prioridade: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label className="text-xs">Status (preenchimento posterior)</Label>
                  <Select value={m.status || undefined} onValueChange={(v) => setMedida(m.key, { status: v })}>
                    <SelectTrigger><SelectValue placeholder="A preencher" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Pendente">Pendente</SelectItem>
                      <SelectItem value="Em andamento">Em andamento</SelectItem>
                      <SelectItem value="Monitorado">Monitorado</SelectItem>
                      <SelectItem value="Concluída">Concluída</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </Card>
          ))}
          {!medidasPlano.length && <p className="text-sm text-muted-foreground">Nenhuma medida aplicável.</p>}
        </div>
      </Secao>

      {/* 8 - Indicadores */}
      <Secao n="8" titulo="Indicadores organizacionais">
        {!indicadoresGraf.numericos.length && !indicadoresGraf.qualitativos.length ? (
          <p className="text-sm text-muted-foreground leading-relaxed">
            Não foram informados indicadores organizacionais para esta avaliação.
          </p>
        ) : (
          <>
            {!!indicadoresGraf.numericos.length && (
              <div className="grid gap-5 lg:grid-cols-2">
                <Card className="p-5">
                  <p className="text-sm font-semibold mb-4">Indicadores quantitativos informados</p>
                  <ResponsiveContainer width="100%" height={Math.max(240, indicadoresGraf.numericos.length * 52)}>
                    <BarChart
                      data={indicadoresGraf.numericos}
                      layout="vertical"
                      margin={{ top: 8, right: 40, bottom: 8, left: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                      <XAxis type="number" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                      <YAxis
                        type="category"
                        dataKey="label"
                        width={180}
                        tick={{ fontSize: 11 }}
                        stroke="hsl(var(--muted-foreground))"
                      />
                      <Tooltip cursor={{ fill: "hsl(var(--muted))" }} />
                      <Bar dataKey="valor" radius={[0, 4, 4, 0]} barSize={22}>
                        <LabelList dataKey="valor" position="right" style={{ fontSize: 12 }} />
                        {indicadoresGraf.numericos.map((n) => <Cell key={n.key} fill={n.cor} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
                <div className="grid gap-4 sm:grid-cols-2 content-start">
                  {indicadoresGraf.numericos.map((n) => (
                    <Card key={n.key} className="p-4 border-l-4" style={{ borderLeftColor: n.cor }}>
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground font-medium">{n.label}</p>
                      <p className="text-2xl font-heading font-bold" style={{ color: n.cor }}>{n.texto}</p>
                    </Card>
                  ))}
                </div>
              </div>
            )}
            {!!indicadoresGraf.qualitativos.length && (
              <div className="grid gap-4 md:grid-cols-2">
                {indicadoresGraf.qualitativos.map((q) => (
                  <Card key={q.key} className="p-4">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground font-medium">{q.label}</p>
                    <p className="text-sm leading-relaxed mt-1">{q.texto}</p>
                  </Card>
                ))}
              </div>
            )}
          </>
        )}
        <div className="grid gap-1.5">
          <Label>Análise técnica dos indicadores</Label>
          <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground border rounded-md p-4 bg-muted/20">
            {textoIndicadores}
          </p>
        </div>
      </Secao>

      {/* 9 - Comparativo */}
      <Secao n="9" titulo="Comparativo entre setores">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border">
            <thead className="bg-muted">
              <tr>
                {["Setor / GHE", "Nº de fatores investigados", "Baixo", "Médio", "Alto", "Crítico", "Trabalhadores envolvidos"].map((h) => (
                  <th key={h} className="border p-2.5 text-left font-semibold align-bottom">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) => {
                const r = resumoPorGrupo(g);
                return (
                  <tr key={g.id}>
                    <td className="border p-2.5">{g.setor} — {g.ghe}</td>
                    <td className="border p-2.5">{r.investigados}</td>
                    <td className="border p-2.5">{r.cont.Baixo}</td>
                    <td className="border p-2.5">{r.cont["Médio"]}</td>
                    <td className="border p-2.5">{r.cont.Alto}</td>
                    <td className="border p-2.5">{r.cont["Crítico"]}</td>
                    <td className="border p-2.5">{g.trabalhadores}</td>
                  </tr>
                );
              })}
              {!grupos.length && (
                <tr><td colSpan={7} className="p-4 text-center text-muted-foreground">Nenhum setor avaliado.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Secao>

      {/* 10 - Conclusão */}
      <Secao n="10" titulo="Conclusão técnica">
        <Textarea className="min-h-[300px] text-sm leading-relaxed" value={conclusao} onChange={(e) => setConclusao(e.target.value)} />
      </Secao>

      {/* 11 - Plano de ação */}
      <Secao n="11" titulo="Plano de ação" acao={(
        <Button variant="outline" size="sm" onClick={recriarPlano}>
          <RefreshCw className="w-4 h-4 mr-1.5" />Recriar Plano de Ação
        </Button>
      )}>
        <div className="grid gap-1.5">
          <Label>Texto técnico do plano de ação</Label>
          <Textarea
            className="min-h-[140px] text-sm leading-relaxed"
            value={introPlano || textoPlanoFallback}
            onChange={(e) => setIntroPlano(e.target.value)}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          O campo Status inicia em branco e deve ser preenchido pela empresa durante a execução das ações.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border">
            <thead className="bg-muted">
              <tr>{["Risco", "Ação", "Responsável", "Prazo", "Prioridade", "Status", "Excluir"].map((h) => <th key={h} className="border p-2.5 text-left font-semibold align-bottom">{h}</th>)}</tr>
            </thead>
            <tbody>
              {medidasPlano.map((m) => (
                <tr key={m.key} className="align-top">
                  <td className="border p-2.5 min-w-[180px]">{m.grupo} — {m.risco}</td>
                  <td className="border p-2 min-w-[340px]"><Textarea value={m.medida} onChange={(e) => setMedida(m.key, { medida: e.target.value })} /></td>
                  <td className="border p-2 min-w-[150px]"><Input value={m.responsavel} onChange={(e) => setMedida(m.key, { responsavel: e.target.value })} /></td>
                  <td className="border p-2 min-w-[130px]"><Input value={m.prazo} onChange={(e) => setMedida(m.key, { prazo: e.target.value })} /></td>
                  <td className="border p-2 min-w-[120px]"><Input value={m.prioridade} onChange={(e) => setMedida(m.key, { prioridade: e.target.value })} /></td>
                  <td className="border p-2 min-w-[140px]"><Input value={m.status} placeholder="A preencher" onChange={(e) => setMedida(m.key, { status: e.target.value })} /></td>
                  <td className="border p-2 text-center">
                    <Button variant="ghost" size="icon" onClick={() => setMedidaParaExcluir(m)} aria-label={`Excluir ação ${m.risco}`} title="Excluir ação">
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </td>
                </tr>
              ))}
              {!medidasPlano.length && <tr><td colSpan={7} className="p-4 text-center text-muted-foreground">Nenhuma ação prioritária para riscos Médios ou Altos.</td></tr>}
            </tbody>
          </table>
        </div>
      </Secao>

      <AlertDialog open={!!medidaParaExcluir} onOpenChange={(open) => { if (!open) setMedidaParaExcluir(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tem certeza que deseja excluir esta ação?</AlertDialogTitle>
            <AlertDialogDescription>
              A ação será removida do Plano de Ação e não reaparecerá ao reabrir o relatório.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={excluirMedida}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


      {/* 12 - Responsáveis */}
      <Secao n="12" titulo="Responsáveis e registros">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="grid gap-1.5">
            <Label>Profissional responsável</Label>
            <Select value={ident.responsavel_id || ""} onValueChange={escolherResponsavel}>
              <SelectTrigger><SelectValue placeholder="Selecionar do cadastro de Responsáveis" /></SelectTrigger>
              <SelectContent>
                {responsaveis.map((r) => (
                  <SelectItem key={r.id} value={r.id}>{r.nome}{r.funcao ? ` — ${r.funcao}` : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={ident.responsavel_nome || ""}
              placeholder="Nome do profissional"
              onChange={(e) => setIdent({ ...ident, responsavel_nome: e.target.value })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Registro profissional</Label>
            <Input
              value={ident.responsavel_registro || ""}
              placeholder="Preenchido automaticamente pelo cadastro"
              onChange={(e) => setIdent({ ...ident, responsavel_registro: e.target.value })}
            />
            <p className="text-[11px] text-muted-foreground">
              Função: {ident.responsavel_funcao || "—"}
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label>Aplicador da avaliação</Label>
            <Select value={registros.aplicador_id || ""} onValueChange={escolherAplicador}>
              <SelectTrigger><SelectValue placeholder="Selecionar do cadastro de Responsáveis" /></SelectTrigger>
              <SelectContent>
                {responsaveis.map((r) => (
                  <SelectItem key={r.id} value={r.id}>{r.nome}{r.funcao ? ` — ${r.funcao}` : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              {registros.aplicador ? `${registros.aplicador}${registros.aplicador_registro ? ` · ${registros.aplicador_registro}` : ""}` : "Nenhum aplicador selecionado"}
            </p>
          </div>

          <div className="grid gap-1.5">
            <Label>Responsável da empresa</Label>
            <Input value={registros.responsavel_empresa} onChange={(e) => setRegistros({ ...registros, responsavel_empresa: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label>Data</Label>
            <Input value={registros.data} placeholder={ident.data_avaliacao} onChange={(e) => setRegistros({ ...registros, data: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label>Versão do documento</Label>
            <Input value={registros.versao} onChange={(e) => setRegistros({ ...registros, versao: e.target.value })} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          As assinaturas são impressas no PDF em campo próprio para o profissional responsável e o responsável da empresa.
        </p>
      </Secao>

      <div className="flex justify-end gap-2 pb-8">
        <Button variant="outline" onClick={salvar} disabled={salvando}>
          {salvando ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Save className="w-4 h-4 mr-1.5" />} Salvar edições
        </Button>
        <Button size="lg" onClick={baixarPdf}><Download className="w-4 h-4 mr-1.5" /> Baixar PDF</Button>
        <Button size="lg" variant="outline" onClick={baixarWord} disabled={gerandoWord}>
          {gerandoWord ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <FileText className="w-4 h-4 mr-1.5" />} Baixar Word
        </Button>
      </div>

      <MetodologiaModal open={metOpen} onOpenChange={setMetOpen} valor={metInfo} onConfirm={aplicarMetodologia} />
    </div>
  );
}
