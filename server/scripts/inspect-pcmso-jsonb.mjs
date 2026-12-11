import pg from "pg";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "../.env") });

const pool = new pg.Pool({
  host: process.env.PGHOST,
  port: Number(process.env.PGPORT || 5432),
  user: process.env.PGUSER,
  password: String(process.env.PGPASSWORD || ""),
  database: process.env.PGDATABASE || "segcrm",
});

const { rows } = await pool.query(`
  SELECT id, current_step,
    jsonb_typeof(revisoes) AS revisoes_t,
    jsonb_typeof(setores_snapshot) AS setores_t,
    jsonb_typeof(epi_blocos) AS epi_t,
    jsonb_typeof(treinamento_blocos) AS trein_t,
    jsonb_typeof(cronograma) AS crono_t,
    left(coalesce(setores_snapshot::text,''), 200) AS setores_sample,
    left(coalesce(epi_blocos::text,''), 200) AS epi_sample,
    left(coalesce(revisoes::text,''), 200) AS revisoes_sample
  FROM public.pcmso_documentos
  ORDER BY updated_at DESC NULLS LAST
  LIMIT 20
`);
console.log(JSON.stringify(rows, null, 2));
await pool.end();
