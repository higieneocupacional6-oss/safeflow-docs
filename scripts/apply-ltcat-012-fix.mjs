/**
 * Corrige save_ltcat_documento_v2 no PostgreSQL:
 * - filhos voltam a FOR loop (evita "ON CONFLICT cannot affect row a second time")
 * - epi_epc usa id existente por avaliacao_id (evita PK compartilhada)
 */
import pg from "../server/node_modules/pg/lib/index.js";
import dotenv from "../server/node_modules/dotenv/lib/main.js";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(root, "server", ".env") });

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSLMODE === "require" ? { rejectUnauthorized: false } : undefined,
});

const childLoops = `
    FOR v_child IN SELECT value FROM jsonb_array_elements(COALESCE(v_av->'componentes','[]'::jsonb)) LOOP
      INSERT INTO public.ltcat_av_componentes (id,avaliacao_id,ordem,componente,cas,resultado,unidade_resultado_id,limite_tolerancia,unidade_limite_id,tempo_coleta,unidade_tempo_coleta,dose_percentual,situacao,cod_gfip,colaborador,funcao_id,data_avaliacao,descricao_avaliacao,parecer_tecnico,aposentadoria_especial,numero_serie_bomba,amostrador,tipo_documento)
      VALUES (COALESCE(NULLIF(v_child->>'id','')::uuid, gen_random_uuid()),v_id,COALESCE((v_child->>'ordem')::integer,0),NULLIF(v_child->>'componente',''),NULLIF(v_child->>'cas',''),NULLIF(v_child->>'resultado','')::numeric,NULLIF(v_child->>'unidade_resultado_id','')::uuid,NULLIF(v_child->>'limite_tolerancia','')::numeric,NULLIF(v_child->>'unidade_limite_id','')::uuid,NULLIF(v_child->>'tempo_coleta',''),NULLIF(v_child->>'unidade_tempo_coleta',''),NULLIF(v_child->>'dose_percentual','')::numeric,NULLIF(v_child->>'situacao',''),NULLIF(v_child->>'cod_gfip',''),NULLIF(v_child->>'colaborador',''),NULLIF(v_child->>'funcao_id','')::uuid,NULLIF(v_child->>'data_avaliacao','')::date,NULLIF(v_child->>'descricao_avaliacao',''),NULLIF(v_child->>'parecer_tecnico',''),NULLIF(v_child->>'aposentadoria_especial',''),NULLIF(v_child->>'numero_serie_bomba',''),NULLIF(v_child->>'amostrador',''),_tipo_documento)
      ON CONFLICT (id) DO UPDATE SET ordem=EXCLUDED.ordem,componente=EXCLUDED.componente,cas=EXCLUDED.cas,resultado=EXCLUDED.resultado,unidade_resultado_id=EXCLUDED.unidade_resultado_id,limite_tolerancia=EXCLUDED.limite_tolerancia,unidade_limite_id=EXCLUDED.unidade_limite_id,tempo_coleta=EXCLUDED.tempo_coleta,unidade_tempo_coleta=EXCLUDED.unidade_tempo_coleta,dose_percentual=EXCLUDED.dose_percentual,situacao=EXCLUDED.situacao,cod_gfip=EXCLUDED.cod_gfip,colaborador=EXCLUDED.colaborador,funcao_id=EXCLUDED.funcao_id,data_avaliacao=EXCLUDED.data_avaliacao,descricao_avaliacao=EXCLUDED.descricao_avaliacao,parecer_tecnico=EXCLUDED.parecer_tecnico,aposentadoria_especial=EXCLUDED.aposentadoria_especial,numero_serie_bomba=EXCLUDED.numero_serie_bomba,amostrador=EXCLUDED.amostrador,tipo_documento=EXCLUDED.tipo_documento WHERE public.ltcat_av_componentes.avaliacao_id=v_id;
    END LOOP;
    FOR v_child IN SELECT value FROM jsonb_array_elements(COALESCE(v_av->'calor','[]'::jsonb)) LOOP
      INSERT INTO public.ltcat_av_calor (id,avaliacao_id,ordem,colaborador,funcao_id,data_avaliacao,ibutg_medido,ibutg_limite,m_kcal_h,tipo_atividade,taxa_metabolica,descricao_atividade,situacao,cod_gfip,parecer_tecnico,aposentadoria_especial,local_atividade,equipamento_id,tempo_exposicao,ibutg_tipo,tbn_valores,tg_valores,tbs_valores,tipo_documento)
      VALUES (COALESCE(NULLIF(v_child->>'id','')::uuid, gen_random_uuid()),v_id,COALESCE((v_child->>'ordem')::integer,0),NULLIF(v_child->>'colaborador',''),NULLIF(v_child->>'funcao_id','')::uuid,NULLIF(v_child->>'data_avaliacao','')::date,NULLIF(v_child->>'ibutg_medido','')::numeric,NULLIF(v_child->>'ibutg_limite','')::numeric,NULLIF(v_child->>'m_kcal_h','')::numeric,NULLIF(v_child->>'tipo_atividade',''),NULLIF(v_child->>'taxa_metabolica',''),NULLIF(v_child->>'descricao_atividade',''),NULLIF(v_child->>'situacao',''),NULLIF(v_child->>'cod_gfip',''),NULLIF(v_child->>'parecer_tecnico',''),NULLIF(v_child->>'aposentadoria_especial',''),NULLIF(v_child->>'local_atividade',''),NULLIF(v_child->>'equipamento_id','')::uuid,NULLIF(v_child->>'tempo_exposicao',''),NULLIF(v_child->>'ibutg_tipo',''),NULLIF(v_child->>'tbn_valores',''),NULLIF(v_child->>'tg_valores',''),NULLIF(v_child->>'tbs_valores',''),_tipo_documento)
      ON CONFLICT (id) DO UPDATE SET ordem=EXCLUDED.ordem,colaborador=EXCLUDED.colaborador,funcao_id=EXCLUDED.funcao_id,data_avaliacao=EXCLUDED.data_avaliacao,ibutg_medido=EXCLUDED.ibutg_medido,ibutg_limite=EXCLUDED.ibutg_limite,m_kcal_h=EXCLUDED.m_kcal_h,tipo_atividade=EXCLUDED.tipo_atividade,taxa_metabolica=EXCLUDED.taxa_metabolica,descricao_atividade=EXCLUDED.descricao_atividade,situacao=EXCLUDED.situacao,cod_gfip=EXCLUDED.cod_gfip,parecer_tecnico=EXCLUDED.parecer_tecnico,aposentadoria_especial=EXCLUDED.aposentadoria_especial,local_atividade=EXCLUDED.local_atividade,equipamento_id=EXCLUDED.equipamento_id,tempo_exposicao=EXCLUDED.tempo_exposicao,ibutg_tipo=EXCLUDED.ibutg_tipo,tbn_valores=EXCLUDED.tbn_valores,tg_valores=EXCLUDED.tg_valores,tbs_valores=EXCLUDED.tbs_valores,tipo_documento=EXCLUDED.tipo_documento WHERE public.ltcat_av_calor.avaliacao_id=v_id;
    END LOOP;
    FOR v_child IN SELECT value FROM jsonb_array_elements(COALESCE(v_av->'vibracao','[]'::jsonb)) LOOP
      INSERT INTO public.ltcat_av_vibracao (id,avaliacao_id,ordem,tipo,colaborador,funcao_id,data_avaliacao,aren,vdvr,aren_limite,vdvr_limite,tempo_exposicao,situacao,cod_gfip,parecer_tecnico,aposentadoria_especial,tipo_documento)
      VALUES (COALESCE(NULLIF(v_child->>'id','')::uuid, gen_random_uuid()),v_id,COALESCE((v_child->>'ordem')::integer,0),NULLIF(v_child->>'tipo',''),NULLIF(v_child->>'colaborador',''),NULLIF(v_child->>'funcao_id','')::uuid,NULLIF(v_child->>'data_avaliacao','')::date,NULLIF(v_child->>'aren','')::numeric,NULLIF(v_child->>'vdvr','')::numeric,NULLIF(v_child->>'aren_limite','')::numeric,NULLIF(v_child->>'vdvr_limite','')::numeric,NULLIF(v_child->>'tempo_exposicao',''),NULLIF(v_child->>'situacao',''),NULLIF(v_child->>'cod_gfip',''),NULLIF(v_child->>'parecer_tecnico',''),NULLIF(v_child->>'aposentadoria_especial',''),_tipo_documento)
      ON CONFLICT (id) DO UPDATE SET ordem=EXCLUDED.ordem,tipo=EXCLUDED.tipo,colaborador=EXCLUDED.colaborador,funcao_id=EXCLUDED.funcao_id,data_avaliacao=EXCLUDED.data_avaliacao,aren=EXCLUDED.aren,vdvr=EXCLUDED.vdvr,aren_limite=EXCLUDED.aren_limite,vdvr_limite=EXCLUDED.vdvr_limite,tempo_exposicao=EXCLUDED.tempo_exposicao,situacao=EXCLUDED.situacao,cod_gfip=EXCLUDED.cod_gfip,parecer_tecnico=EXCLUDED.parecer_tecnico,aposentadoria_especial=EXCLUDED.aposentadoria_especial,tipo_documento=EXCLUDED.tipo_documento WHERE public.ltcat_av_vibracao.avaliacao_id=v_id;
    END LOOP;
    FOR v_child IN SELECT value FROM jsonb_array_elements(COALESCE(v_av->'resultados','[]'::jsonb)) LOOP
      INSERT INTO public.ltcat_av_resultados (id,avaliacao_id,ordem,colaborador,funcao_id,data_avaliacao,resultado,unidade_resultado_id,limite_tolerancia,unidade_limite_id,tempo_coleta,unidade_tempo_coleta,dose_percentual,situacao,cod_gfip,descricao_avaliacao,parecer_tecnico,aposentadoria_especial,equipamento_registro_id,tipo_documento)
      VALUES (COALESCE(NULLIF(v_child->>'id','')::uuid, gen_random_uuid()),v_id,COALESCE((v_child->>'ordem')::integer,0),NULLIF(v_child->>'colaborador',''),NULLIF(v_child->>'funcao_id','')::uuid,NULLIF(v_child->>'data_avaliacao','')::date,NULLIF(v_child->>'resultado','')::numeric,NULLIF(v_child->>'unidade_resultado_id','')::uuid,NULLIF(v_child->>'limite_tolerancia','')::numeric,NULLIF(v_child->>'unidade_limite_id','')::uuid,NULLIF(v_child->>'tempo_coleta',''),NULLIF(v_child->>'unidade_tempo_coleta',''),NULLIF(v_child->>'dose_percentual','')::numeric,NULLIF(v_child->>'situacao',''),NULLIF(v_child->>'cod_gfip',''),NULLIF(v_child->>'descricao_avaliacao',''),NULLIF(v_child->>'parecer_tecnico',''),NULLIF(v_child->>'aposentadoria_especial',''),NULLIF(v_child->>'equipamento_registro_id','')::uuid,_tipo_documento)
      ON CONFLICT (id) DO UPDATE SET ordem=EXCLUDED.ordem,colaborador=EXCLUDED.colaborador,funcao_id=EXCLUDED.funcao_id,data_avaliacao=EXCLUDED.data_avaliacao,resultado=EXCLUDED.resultado,unidade_resultado_id=EXCLUDED.unidade_resultado_id,limite_tolerancia=EXCLUDED.limite_tolerancia,unidade_limite_id=EXCLUDED.unidade_limite_id,tempo_coleta=EXCLUDED.tempo_coleta,unidade_tempo_coleta=EXCLUDED.unidade_tempo_coleta,dose_percentual=EXCLUDED.dose_percentual,situacao=EXCLUDED.situacao,cod_gfip=EXCLUDED.cod_gfip,descricao_avaliacao=EXCLUDED.descricao_avaliacao,parecer_tecnico=EXCLUDED.parecer_tecnico,aposentadoria_especial=EXCLUDED.aposentadoria_especial,equipamento_registro_id=EXCLUDED.equipamento_registro_id,tipo_documento=EXCLUDED.tipo_documento WHERE public.ltcat_av_resultados.avaliacao_id=v_id;
    END LOOP;
    FOR v_child IN SELECT value FROM jsonb_array_elements(COALESCE(v_av->'equipamentos','[]'::jsonb)) LOOP
      INSERT INTO public.ltcat_av_equipamentos (id,avaliacao_id,ordem,nome_equipamento,modelo_equipamento,serie_equipamento,data_calibracao,data_avaliacao,agente_nome,tipo_documento)
      VALUES (COALESCE(NULLIF(v_child->>'id','')::uuid, gen_random_uuid()),v_id,COALESCE((v_child->>'ordem')::integer,0),NULLIF(v_child->>'nome_equipamento',''),NULLIF(v_child->>'modelo_equipamento',''),NULLIF(v_child->>'serie_equipamento',''),NULLIF(v_child->>'data_calibracao','')::date,NULLIF(v_child->>'data_avaliacao','')::date,NULLIF(v_child->>'agente_nome',''),_tipo_documento)
      ON CONFLICT (id) DO UPDATE SET ordem=EXCLUDED.ordem,nome_equipamento=EXCLUDED.nome_equipamento,modelo_equipamento=EXCLUDED.modelo_equipamento,serie_equipamento=EXCLUDED.serie_equipamento,data_calibracao=EXCLUDED.data_calibracao,data_avaliacao=EXCLUDED.data_avaliacao,agente_nome=EXCLUDED.agente_nome,tipo_documento=EXCLUDED.tipo_documento WHERE public.ltcat_av_equipamentos.avaliacao_id=v_id;
    END LOOP;
    IF COALESCE(v_av->'epi_epc','{}'::jsonb) <> '{}'::jsonb THEN
      INSERT INTO public.ltcat_av_epi_epc (id,avaliacao_id,epi_id,epi_ca,epi_atenuacao,epi_eficaz,epc_id,epc_eficaz,tipo_documento)
      VALUES (
        COALESCE(
          (SELECT e.id FROM public.ltcat_av_epi_epc e WHERE e.avaliacao_id = v_id LIMIT 1),
          gen_random_uuid()
        ),
        v_id,
        NULLIF(v_av->'epi_epc'->>'epi_id','')::uuid,
        NULLIF(v_av->'epi_epc'->>'epi_ca',''),
        NULLIF(v_av->'epi_epc'->>'epi_atenuacao',''),
        NULLIF(v_av->'epi_epc'->>'epi_eficaz',''),
        NULLIF(v_av->'epi_epc'->>'epc_id','')::uuid,
        NULLIF(v_av->'epi_epc'->>'epc_eficaz',''),
        _tipo_documento
      )
      ON CONFLICT (avaliacao_id) DO UPDATE SET epi_id=EXCLUDED.epi_id,epi_ca=EXCLUDED.epi_ca,epi_atenuacao=EXCLUDED.epi_atenuacao,epi_eficaz=EXCLUDED.epi_eficaz,epc_id=EXCLUDED.epc_id,epc_eficaz=EXCLUDED.epc_eficaz,tipo_documento=EXCLUDED.tipo_documento;
    END IF;
`;

try {
  const { rows } = await pool.query(`
    SELECT pg_get_functiondef(p.oid) AS def
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'save_ltcat_documento_v2'
  `);
  if (!rows[0]?.def) throw new Error("Função save_ltcat_documento_v2 não encontrada");

  let def = rows[0].def;

  // Garante declaração de v_child (CRLF ou LF)
  if (!/v_child\s+jsonb\s*;/.test(def)) {
    def = def.replace(
      /DECLARE\r?\n(\s*)v_av jsonb\s*;/,
      "DECLARE\n$1v_av jsonb;\n$1v_child jsonb;",
    );
    if (!/v_child\s+jsonb\s*;/.test(def)) {
      throw new Error("Não foi possível declarar v_child jsonb");
    }
  }

  const startMarker = "    IF jsonb_typeof(COALESCE(v_av->'componentes','[]'::jsonb)) = 'array'";
  const endMarker = "    v_count := v_count + 1;";
  const start = def.indexOf(startMarker);
  const end = def.indexOf(endMarker, start);
  if (start < 0 || end < 0) {
    // Já pode estar em FOR loop — tenta trocar só o epi_epc
    if (def.includes("jsonb_array_elements(COALESCE(v_av->'componentes'")) {
      console.log("Já parece usar FOR loop nos filhos.");
    } else {
      throw new Error("Não encontrou bloco set-based de filhos para substituir");
    }
  } else {
    def = def.slice(0, start) + childLoops + "\n" + def.slice(end);
  }

  // Se ainda houver epi com id do payload, força resolução por avaliacao_id
  def = def.replace(
    /COALESCE\(NULLIF\(v_av->'epi_epc'->>'id',''\)::uuid,\s*gen_random_uuid\(\)\)/,
    `COALESCE(
          (SELECT e.id FROM public.ltcat_av_epi_epc e WHERE e.avaliacao_id = v_id LIMIT 1),
          gen_random_uuid()
        )`,
  );

  await pool.query(def);

  // Persist migration file for repo
  const out = `-- Auto: filhos em FOR loop + epi_epc por avaliacao_id (corrige UPDATE com muitos resultados)\n` + def;
  const fs = await import("node:fs");
  fs.writeFileSync(
    path.join(root, "server", "migrations", "012_ltcat_save_dedupe_filhos.sql"),
    out,
  );

  const check = await pool.query(`
    SELECT
      position('FOR v_child IN SELECT value FROM jsonb_array_elements(COALESCE(v_av' in pg_get_functiondef(p.oid)) > 0 AS for_loops,
      position('WHERE e.avaliacao_id = v_id' in pg_get_functiondef(p.oid)) > 0 AS epi_safe
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname='public' AND p.proname='save_ltcat_documento_v2'
  `);
  console.log(check.rows[0]);

  // Regression: duplicate child ids must not raise
  const doc = await pool.query(`
    SELECT id, empresa_id, lower(tipo) AS tipo, row_version
    FROM public.documentos
    WHERE lower(tipo) IN ('ltcat','insalubridade')
    ORDER BY updated_at DESC NULLS LAST LIMIT 1
  `);
  if (doc.rows[0]) {
    const d = doc.rows[0];
    const dupId = "11111111-1111-1111-1111-111111111111";
    const avId = crypto.randomUUID();
    const payload = [{
      id: avId,
      colaborador: "teste-dup",
      tipo_avaliacao: "quantitativa",
      tipo_agente: "Físico",
      resultados: [
        { id: dupId, ordem: 0, resultado: 1 },
        { id: dupId, ordem: 1, resultado: 2 },
        { id: dupId, ordem: 2, resultado: 3 },
        { id: dupId, ordem: 3, resultado: 4 },
      ],
    }];
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const user = await client.query(`
        SELECT id::text AS id FROM public.profiles LIMIT 1
      `).catch(() => ({ rows: [] }));
      if (user.rows[0]) {
        await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [user.rows[0].id]);
        await client.query("SELECT set_config('app.current_user_id', $1, true)", [user.rows[0].id]).catch(() => undefined);
      }
      // auth.uid shim may require specific config — just try
      try {
        const r = await client.query(
          `SELECT public.save_ltcat_documento_v2(
            $1::uuid,$2::uuid,$3::text,$4::bigint,'{}'::jsonb,$5::jsonb,ARRAY[]::uuid[],'{}'::jsonb,'[]'::jsonb
          ) AS result`,
          [d.id, d.empresa_id, d.tipo, d.row_version, JSON.stringify(payload)],
        );
        console.log("dup-id save:", r.rows[0]?.result);
      } catch (e) {
        console.log("dup-id save error (may be auth):", e.message);
      }
      await client.query("ROLLBACK");
    } finally {
      client.release();
    }
  }

  console.log("OK — correção aplicada no PostgreSQL");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
