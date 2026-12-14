import pg from "pg";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "../.env") });

const databaseUrl = process.env.DATABASE_URL?.trim();
const host = process.env.PGHOST?.trim();
const user = process.env.PGUSER?.trim();
const database = process.env.PGDATABASE?.trim() || "segcrm";
const password = process.env.PGPASSWORD;
const port = Number(process.env.PGPORT || 5432);

if (!databaseUrl && !(host && user && database)) {
  console.error("Configure DATABASE_URL ou PGHOST/PGUSER/PGDATABASE");
  process.exit(1);
}

const pool = databaseUrl
  ? new pg.Pool({ connectionString: databaseUrl })
  : new pg.Pool({
      host,
      port,
      user,
      password: String(password ?? ""),
      database,
    });

console.log("CONNECT", databaseUrl ? "url" : `${host}/${database}`, "pwdType", typeof password);
const client = await pool.connect();
try {
  const fn = await client.query(`
    SELECT pg_get_functiondef(p.oid) AS def
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname='public' AND p.proname='save_ltcat_documento_v2'
    ORDER BY p.oid DESC LIMIT 1
  `);
  const def = fn.rows[0]?.def || "";
  console.log("HAS_FOR_LOOP_RESULTADOS", /FOR v_res IN SELECT \* FROM jsonb_array_elements/i.test(def) || /jsonb_array_elements\(.*resultados/i.test(def));
  console.log("HAS_UNNEST_RESULTADOS", /jsonb_array_elements\(_av->'resultados'\)/i.test(def) || /FROM jsonb_array_elements\(COALESCE\(v_av->'resultados'/i.test(def));
  console.log("HAS_EPI_PK_AV", /ON CONFLICT \(avaliacao_id\)/i.test(def));
  console.log("HAS_EPI_PER_ROW", /ltcat_av_epi_epc/i.test(def) && /FOR v_epi/i.test(def));
  console.log("DEF_LEN", def.length);
  console.log("SNIPPET_RESULTADOS");
  const idx = def.indexOf("ltcat_av_resultados");
  console.log(def.slice(Math.max(0, idx - 80), idx + 500));

  const cons = await client.query(`
    SELECT c.conname, c.contype, pg_get_constraintdef(c.oid) AS def
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname='public' AND t.relname IN ('ltcat_av_resultados','ltcat_av_epi_epc','ltcat_avaliacoes')
    ORDER BY t.relname, c.conname
  `);
  console.log("CONSTRAINTS", JSON.stringify(cons.rows, null, 2));
} finally {
  client.release();
  await pool.end();
}
