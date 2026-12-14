import pg from "pg";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "../.env") });

const pool = process.env.DATABASE_URL?.trim()
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL.trim() })
  : new pg.Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT || 5432),
      user: process.env.PGUSER,
      password: String(process.env.PGPASSWORD ?? ""),
      database: process.env.PGDATABASE || "segcrm",
    });

const { rows } = await pool.query(`
  SELECT indexname, indexdef
  FROM pg_indexes
  WHERE schemaname='public' AND tablename='ltcat_av_epi_epc'
`);
console.log(JSON.stringify(rows, null, 2));
await pool.end();
