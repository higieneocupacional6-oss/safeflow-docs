import pg from "pg";
import { databaseConfigured, env } from "../config/env.js";

const { Pool } = pg;

let pool: pg.Pool | null = null;

const ssl = () => (env.pg.sslMode === "require" ? { rejectUnauthorized: true } : undefined);

/** Cria o pool só no servidor. A senha permanece na variável de ambiente. */
export const getPool = () => {
  if (!databaseConfigured()) return null;
  if (pool) return pool;

  const poolOpts = {
    ssl: ssl(),
    max: env.pg.poolMax,
    // Mais margem para saves LTCAT grandes (muitos riscos/avaliações).
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
    allowExitOnIdle: true,
  } as const;

  pool = env.databaseUrl
    ? new Pool({
        connectionString: env.databaseUrl,
        ...poolOpts,
      })
    : new Pool({
        host: env.pg.host,
        port: env.pg.port,
        user: env.pg.user,
        password: env.pg.password,
        database: env.pg.database,
        ...poolOpts,
      });

  pool.on("error", (error) => {
    console.error("Falha no pool PostgreSQL:", error.message);
  });

  return pool;
};

export const closePool = async () => {
  if (!pool) return;
  const current = pool;
  pool = null;
  await current.end();
};
