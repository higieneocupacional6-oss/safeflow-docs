import pg from "pg";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = resolve(root, ".env");
for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (!m || process.env[m[1]]) continue;
  process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
}

const url = process.env.DATABASE_URL?.trim();
const pool = url
  ? new pg.Pool({ connectionString: url })
  : new pg.Pool({
      host: process.env.PGHOST || "127.0.0.1",
      port: Number(process.env.PGPORT || 5432),
      user: process.env.PGUSER || "postgres",
      password: process.env.PGPASSWORD || "",
      database: process.env.PGDATABASE || "segcrm",
    });

try {
  const emp = await pool.query(`
    SELECT id, razao_social, nome_fantasia, cnpj, created_at
    FROM empresas
    WHERE razao_social ILIKE '%IBQ%'
       OR nome_fantasia ILIKE '%IBQ%'
       OR razao_social ILIKE '%QUIMICAS%'
    ORDER BY created_at DESC NULLS LAST
    LIMIT 20
  `);
  console.log("EMPRESAS", JSON.stringify(emp.rows, null, 2));
  if (!emp.rows[0]) {
    console.log("Nenhuma empresa IBQ encontrada");
    process.exit(0);
  }

  for (const empresa of emp.rows) {
    const id = empresa.id;
    console.log("\n=== EMPRESA", empresa.razao_social || empresa.nome_fantasia, id, "===");

    const cols = await pool.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema='public' AND table_name='documentos'
      ORDER BY ordinal_position
    `);
    console.log("DOCUMENTOS_COLS", cols.rows.map((r) => r.column_name).join(", "));

    const docs = await pool.query(
      `
      SELECT id, tipo, status, nome_documento, empresa_id, contrato_id, row_version,
             updated_at, created_at,
             (draft_snapshot IS NOT NULL) AS has_draft,
             CASE WHEN draft_snapshot IS NULL THEN 0 ELSE length(draft_snapshot::text) END AS draft_len
      FROM documentos
      WHERE empresa_id = $1
        AND (upper(tipo) LIKE '%LTCAT%' OR lower(tipo) = 'ltcat' OR upper(tipo) LIKE '%INSALUB%' OR upper(tipo) LIKE '%PERICUL%')
      ORDER BY updated_at DESC NULLS LAST
      LIMIT 30
    `,
      [id],
    );
    console.log("DOCS", JSON.stringify(docs.rows, null, 2));

    const allDocs = await pool.query(
      `
      SELECT id, tipo, status, nome_documento, updated_at, created_at, row_version,
             CASE WHEN draft_snapshot IS NULL THEN 0 ELSE length(draft_snapshot::text) END AS draft_len
      FROM documentos
      WHERE empresa_id = $1
      ORDER BY updated_at DESC NULLS LAST
      LIMIT 40
    `,
      [id],
    );
    console.log("ALL_DOCS", JSON.stringify(allDocs.rows, null, 2));

    const avCols = await pool.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema='public' AND table_name='ltcat_avaliacoes'
      ORDER BY ordinal_position
    `);
    console.log("AV_COLS", avCols.rows.map((r) => r.column_name).join(", "));

    const draft = await pool.query(
      `SELECT draft_snapshot, revisoes, current_step, responsavel_tecnico, data_elaboracao
       FROM documentos WHERE id = $1`,
      ["99e470b8-d6c9-4b63-b2e8-887bf0f1d7a6"],
    );
    console.log("DRAFT", JSON.stringify(draft.rows[0], null, 2));

    const av = await pool.query(
      `
      SELECT id, documento_id, setor_id, funcao_id, data_avaliacao, tipo_documento,
             tipo_agente, codigo_esocial, colaborador, resultado, created_at
      FROM ltcat_avaliacoes
      WHERE empresa_id = $1
      ORDER BY created_at DESC NULLS LAST
      LIMIT 80
    `,
      [id],
    );
    console.log("AVALIACOES_COUNT", av.rows.length);
    console.log("AVALIACOES", JSON.stringify(av.rows.slice(0, 40), null, 2));

    const byDoc = await pool.query(
      `
      SELECT documento_id, count(*)::int AS n
      FROM ltcat_avaliacoes
      WHERE empresa_id = $1
      GROUP BY documento_id
    `,
      [id],
    );
    console.log("AV_BY_DOC", JSON.stringify(byDoc.rows, null, 2));

    const orphan = await pool.query(
      `
      SELECT count(*)::int AS n
      FROM ltcat_avaliacoes
      WHERE empresa_id = $1
        AND (documento_id IS NULL OR documento_id NOT IN (SELECT id FROM documentos WHERE empresa_id = $1))
    `,
      [id],
    );
    console.log("ORPHAN_AVALIACOES", orphan.rows[0]);

    const setores = await pool.query(
      `SELECT id, nome_setor, ghe_ges, contrato_id FROM setores WHERE empresa_id = $1 ORDER BY nome_setor LIMIT 50`,
      [id],
    );
    console.log("SETORES_COUNT", setores.rows.length);
    console.log("SETORES", JSON.stringify(setores.rows, null, 2));

    const funcoes = await pool.query(
      `SELECT f.id, f.nome_funcao, f.setor_id FROM funcoes f
       JOIN setores s ON s.id = f.setor_id WHERE s.empresa_id = $1
       ORDER BY f.nome_funcao LIMIT 80`,
      [id],
    );
    console.log("FUNCOES_COUNT", funcoes.rows.length);

    const childCounts = await pool.query(`
      SELECT
        (SELECT count(*)::int FROM ltcat_av_resultados r JOIN ltcat_avaliacoes a ON a.id = r.avaliacao_id WHERE a.empresa_id = $1) AS resultados,
        (SELECT count(*)::int FROM ltcat_av_componentes r JOIN ltcat_avaliacoes a ON a.id = r.avaliacao_id WHERE a.empresa_id = $1) AS componentes,
        (SELECT count(*)::int FROM ltcat_pareceres p WHERE p.empresa_id = $1) AS pareceres
    `, [id]);
    console.log("CHILD_COUNTS", JSON.stringify(childCounts.rows[0], null, 2));
  }
} finally {
  await pool.end();
}
