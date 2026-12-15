/**
 * Mantém a API SegCRM (:4000) e o Vite (:3080) rodando em segundo plano,
 * fora do terminal do Cursor — reinicia se cair.
 *
 *   npm run dev:daemon        # sobe / garante
 *   npm run dev:daemon:stop   # encerra
 *   npm run dev:daemon:status # status
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stateDir = path.join(root, ".segcrm-dev");
const pidPath = path.join(stateDir, "daemon.pid");
const logPath = path.join(stateDir, "daemon.log");
const isWin = process.platform === "win32";
const cmd = process.argv[2] || "start";

const ensureDir = () => {
  if (!fs.existsSync(stateDir)) fs.mkdirSync(stateDir, { recursive: true });
};

const log = (msg) => {
  ensureDir();
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  fs.appendFileSync(logPath, line);
  console.log(msg);
};

const readPid = () => {
  try {
    const raw = fs.readFileSync(pidPath, "utf8").trim();
    const pid = Number(raw);
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
};

const isAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const probe = (port, pathname = "/health") =>
  new Promise((resolve) => {
    const req = http.get(
      { host: "127.0.0.1", port, path: pathname, timeout: 2500 },
      (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 500);
      },
    );
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });

const stopTree = (pid) => {
  if (!pid || !isAlive(pid)) return;
  if (isWin) {
    spawn("taskkill", ["/PID", String(pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });
  } else {
    try {
      process.kill(-pid, "SIGTERM");
    } catch {
      try {
        process.kill(pid, "SIGTERM");
      } catch {
        /* ignore */
      }
    }
  }
};

const stop = () => {
  const pid = readPid();
  if (pid) {
    log(`Encerrando daemon PID ${pid}`);
    stopTree(pid);
  }
  try {
    fs.unlinkSync(pidPath);
  } catch {
    /* ignore */
  }
  console.log("Daemon parado.");
};

const status = async () => {
  const pid = readPid();
  const alive = pid ? isAlive(pid) : false;
  const api = await probe(4000, "/health");
  const ready = await probe(4000, "/health/ready");
  const web = await probe(3080, "/");
  console.log(
    JSON.stringify(
      {
        daemonPid: pid,
        daemonAlive: alive,
        api: api,
        databaseReady: ready,
        vite: web,
        log: logPath,
      },
      null,
      2,
    ),
  );
};

const startWatchdog = () => {
  ensureDir();
  const out = fs.openSync(logPath, "a");
  const child = spawn(process.execPath, [path.join(root, "scripts", "dev-daemon-watchdog.mjs")], {
    cwd: root,
    detached: true,
    stdio: ["ignore", out, out],
    windowsHide: true,
    env: process.env,
  });
  fs.writeFileSync(pidPath, String(child.pid));
  child.unref();
  log(`Daemon iniciado PID ${child.pid}`);
  console.log("SegCRM em segundo plano.");
  console.log("  API:  http://127.0.0.1:4000");
  console.log("  App:  http://127.0.0.1:3080");
  console.log(`  Log:  ${logPath}`);
  console.log("  Parar: npm run dev:daemon:stop");
};

if (cmd === "stop") stop();
else if (cmd === "status") await status();
else if (cmd === "start" || cmd === "restart") {
  const existing = readPid();
  if (existing && isAlive(existing) && cmd === "start") {
    const api = await probe(4000, "/health");
    if (api) {
      console.log(`Daemon já ativo (PID ${existing}). API ok.`);
      await status();
      process.exit(0);
    }
    log("Daemon vivo mas API caída — reiniciando");
    stop();
    await new Promise((r) => setTimeout(r, 800));
  } else if (cmd === "restart") {
    stop();
    await new Promise((r) => setTimeout(r, 800));
  }
  startWatchdog();
  // Espera curta para confirmar.
  await new Promise((r) => setTimeout(r, 4000));
  await status();
} else {
  console.error("Uso: node scripts/dev-daemon.mjs [start|stop|status|restart]");
  process.exit(1);
}
