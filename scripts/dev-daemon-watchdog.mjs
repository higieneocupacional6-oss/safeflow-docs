/**
 * Watchdog interno: sobe API+Vite e reinicia se a API cair.
 * Não use diretamente — use npm run dev:daemon.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stateDir = path.join(root, ".segcrm-dev");
const logPath = path.join(stateDir, "daemon.log");
const isWin = process.platform === "win32";

if (!fs.existsSync(stateDir)) fs.mkdirSync(stateDir, { recursive: true });

const log = (msg) => {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    fs.appendFileSync(logPath, line);
  } catch {
    /* ignore */
  }
};

const probe = (port, pathname) =>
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

let stack = null;

const killStack = () => {
  if (!stack || stack.killed) return;
  if (isWin) {
    spawn("taskkill", ["/PID", String(stack.pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });
  } else {
    try {
      process.kill(-stack.pid, "SIGTERM");
    } catch {
      try {
        process.kill(stack.pid, "SIGTERM");
      } catch {
        /* ignore */
      }
    }
  }
  stack = null;
};

const startStack = () => {
  killStack();
  log("Subindo npm run dev:full");
  const child = spawn(isWin ? "npm.cmd" : "npm", ["run", "dev:full"], {
    cwd: root,
    shell: isWin,
    detached: !isWin,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      // Aceita conexões locais por qualquer interface (Vite na LAN + proxy).
      HOST: process.env.HOST || "0.0.0.0",
    },
  });
  stack = child;
  child.stdout?.on("data", (buf) => {
    try {
      fs.appendFileSync(logPath, buf);
    } catch {
      /* ignore */
    }
  });
  child.stderr?.on("data", (buf) => {
    try {
      fs.appendFileSync(logPath, buf);
    } catch {
      /* ignore */
    }
  });
  child.on("exit", (code, signal) => {
    log(`dev:full saiu code=${code} signal=${signal || ""}`);
    if (stack === child) stack = null;
  });
};

startStack();

let bootingUntil = Date.now() + 25_000;
let failStreak = 0;

setInterval(async () => {
  if (Date.now() < bootingUntil) return;
  const ok = await probe(4000, "/health");
  if (ok) {
    failStreak = 0;
    return;
  }
  failStreak += 1;
  // Evita reinício no meio do boot lento (Vite + tsx).
  if (failStreak < 2) return;
  log("API sem resposta — reiniciando stack");
  failStreak = 0;
  bootingUntil = Date.now() + 25_000;
  startStack();
}, 8000);

process.on("SIGINT", () => {
  killStack();
  process.exit(0);
});
process.on("SIGTERM", () => {
  killStack();
  process.exit(0);
});
