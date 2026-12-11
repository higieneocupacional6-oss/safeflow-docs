import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pg from "pg";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, "..");
dotenv.config({ path: path.join(serverRoot, ".env") });

const sqlPath = path.join(serverRoot, "migrations", "013_update_shared_record_pcmso.sql");
const sql = fs.readFileSync(sqlPath, "utf8");

const databaseUrl = process.env.DATABASE_URL?.trim();
const host = process.env.PGHOST?.trim();
const user = process.env.PGUSER?.trim();
const database = process.env.PGDATABASE?.trim() || "segcrm";
const password = process.env.PGPASSWORD;
const port = Number(process.env.PGPORT || 5432);

if (!databaseUrl && !(host && user && database)) {
  console.error("Configure DATABASE_URL ou PGHOST/PGUSER/PGDATABASE em server/.env");
  process.exit(1);
}
if (!databaseUrl && (password === undefined || password === null)) {
  console.error("PGPASSWORD ausente em server/.env (precisa ser string, mesmo que vazia).");
  process.exit(1);
}

const pool = databaseUrl
  ? new pg.Pool({ connectionString: databaseUrl })
  : new pg.Pool({
      host,
      port,
      user,
      password: String(password),
      database,
    });

const client = await pool.connect();
try {
  await client.query(sql);
  const check = await client.query(
    `SELECT 1 FROM pg_proc p
     JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'update_shared_record'
     LIMIT 1`,
  );
  const trg = await client.query(
    `SELECT tgname FROM pg_trigger t
     JOIN pg_class c ON c.oid = t.tgrelid
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = 'pcmso_documentos' AND NOT tgisinternal
     ORDER BY tgname`,
  );
  console.log("RPC_OK", check.rowCount > 0);
  console.log("TRIGGERS", trg.rows.map((r) => r.tgname).join(","));
} finally {
  client.release();
  await pool.end();
}
