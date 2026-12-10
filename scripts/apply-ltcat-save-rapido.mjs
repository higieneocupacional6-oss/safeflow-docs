/**
 * Aplica no PostgreSQL (DATABASE_URL do server/.env) a RPC save_ltcat_documento_v2
 * otimizada + índices para volume alto de cadastros/avaliações.
 *
 * Uso: node scripts/apply-ltcat-save-rapido.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "../server/node_modules/pg/lib/index.js";
import dotenv from "../server/node_modules/dotenv/lib/main.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(root, "server", ".env") });

const sqlPath = path.join(root, "server", "migrations", "011_ltcat_save_rapido_sem_erro.sql");
const sql = fs.readFileSync(sqlPath, "utf8");

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL ausente em server/.env");
  process.exitCode = 1;
  process.exit();
}

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSLMODE === "require" ? { rejectUnauthorized: false } : undefined,
  connectionTimeoutMillis: 15_000,
});

try {
  console.log("Aplicando 011_ltcat_save_rapido_sem_erro.sql …");
  await pool.query(sql);

  const fn = await pool.query(`
    SELECT pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'save_ltcat_documento_v2'
    ORDER BY 1
  `);
  console.log("Funções save_ltcat_documento_v2:", fn.rows);

  const idx = await pool.query(`
    SELECT indexname
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname IN (
        'idx_ltcat_av_epi_epc_av',
        'idx_ltcat_avaliacoes_empresa_documento',
        'idx_ltcat_pareceres_empresa_setor',
        'idx_documentos_empresa_tipo_status',
        'idx_documentos_empresa_tipo_updated',
        'idx_setores_empresa_nome'
      )
    ORDER BY 1
  `);
  console.log("Índices criados/confirmados:", idx.rows.map((r) => r.indexname));
  console.log("OK — PostgreSQL pronto para volume alto de LTCAT/insalubridade.");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
