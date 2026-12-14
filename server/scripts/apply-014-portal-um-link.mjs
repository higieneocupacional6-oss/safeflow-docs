import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pg from "pg";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, "..");
dotenv.config({ path: path.join(serverRoot, ".env") });

const sqlPath = path.join(serverRoot, "migrations", "014_portal_clientes_um_link_por_empresa.sql");
const sql = fs.readFileSync(sqlPath, "utf8");

const databaseUrl = process.env.DATABASE_URL?.trim();
const host = process.env.PGHOST?.trim();
const user = process.env.PGUSER?.trim();
const database = process.env.PGDATABASE?.trim() || "segcrm";
const password = process.env.PGPASSWORD;
const port = Number(process.env.PGPORT || 5432);

const pool = databaseUrl
  ? new pg.Pool({ connectionString: databaseUrl })
  : new pg.Pool({
      host,
      port,
      user,
      password: String(password ?? ""),
      database,
    });

const client = await pool.connect();
try {
  await client.query(sql);
  const idx = await client.query(
    `select indexname from pg_indexes
     where schemaname = 'public' and indexname = 'portal_clientes_links_empresa_ativo_uidx'`,
  );
  const counts = await client.query(
    `select empresa_id, count(*)::int as n
     from portal_clientes_links where ativo = true
     group by empresa_id having count(*) > 1`,
  );
  console.log("INDEX_OK", idx.rowCount > 0);
  console.log("DUPLICATES_LEFT", counts.rowCount);
} finally {
  client.release();
  await pool.end();
}
