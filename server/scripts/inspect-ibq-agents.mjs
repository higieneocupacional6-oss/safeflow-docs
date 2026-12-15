import pg from "pg";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
for (const line of readFileSync(resolve(root, ".env"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
}
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const ids = [
  "d6987bd8-03ee-4d1d-be88-f51b76a85ce1",
  "9e073135-750e-44d0-b762-efcf144319d4",
  "17f43334-ff6e-4f49-856f-ed544238b8b7",
];
const reg = await pool.query(
  `SELECT to_regclass('public.riscos') AS riscos, to_regclass('public.agentes') AS agentes`,
);
console.log("REG", reg.rows);
try {
  const c = await pool.query(`SELECT count(*)::int AS n FROM riscos`);
  console.log("RISCOS_COUNT", c.rows[0]);
  const a = await pool.query(`SELECT id, nome, tipo FROM riscos WHERE id = ANY($1::uuid[])`, [ids]);
  console.log("AGENTS", a.rows);
} catch (e) {
  console.error("riscos query failed", e.message);
}
await pool.end();
