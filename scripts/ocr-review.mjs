#!/usr/bin/env node
/**
 * OCR con el modelo activo de OpenCode en el momento de la llamada.
 *
 * Resuelve {provider, model} con el que se está trabajando: sesión actual
 * (OPENCODE_SESSION_ID), última sesión del directorio, o default de
 * opencode.json — vía session_v2.model en opencode.db — y mapea el provider a su
 * endpoint (providers.<id>.settings.baseURL/apiKey) y:
 *
 *   --resolve              imprime url/modelo/fuente (3 líneas, sin secretos)
 *   --emit-config [dir]    escribe <dir>/config.json (default: bajo el cwd)
 *                          para passingla vía OCR_HOME
 *   (sin flags)            ejecuta `ocr review` (npm run review) con esa
 *                          config aislada + --concurrency 1; los argumentos
 *                          extra se reenvían tal cual
 *
 * Si algo no se resuelve, sale con código 1 (o, en modo review, cae a la
 * config global de OCR ~/.opencodereview/config.json con un aviso).
 * Nunca modifica la config global.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const xdgData = process.env.XDG_DATA_HOME || path.join(homedir(), ".local", "share");
const xdgConfig = process.env.XDG_CONFIG_HOME || path.join(homedir(), ".config");
const OPENCODE_DB = path.join(xdgData, "opencode", "opencode.db");
const OPENCODE_JSON =
  process.env.OPENCODE_CONFIG || path.join(xdgConfig, "opencode", "opencode.json");

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function parseModelRef(raw) {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (parsed?.providerID && parsed?.id) return { providerID: parsed.providerID, id: parsed.id };
  } catch {
    /* fila corrupta */
  }
  return null;
}

function normalizeDir(p) {
  return String(p || "")
    .replace(/\\/g, "/")
    .replace(/\/+$/, "")
    .toLowerCase();
}

/**
 * Modelo {providerID, id} con el que se está trabajando en el momento de la
 * llamada, por prioridad:
 *  1. sesión exacta OPENCODE_SESSION_ID (agentes/shell del hook)
 *  2. última sesión de este directorio (terminal del usuario, TUI)
 *  3. default `model` de opencode.json
 */
function resolveModelRef() {
  if (existsSync(OPENCODE_DB)) {
    let db = null;
    try {
      db = new DatabaseSync(OPENCODE_DB, { readOnly: true });
      const sessionId = process.env.OPENCODE_SESSION_ID;
      if (sessionId) {
        const row = db.prepare("SELECT model FROM session_v2 WHERE id = ?").get(sessionId);
        const parsed = parseModelRef(row?.model);
        if (parsed) return { ...parsed, source: "session" };
      }
      const cwd = normalizeDir(process.cwd());
      const rows = db
        .prepare("SELECT directory, model FROM session_v2 ORDER BY time_updated DESC LIMIT 50")
        .all();
      for (const row of rows) {
        if (normalizeDir(row.directory) !== cwd) continue;
        const parsed = parseModelRef(row.model);
        if (parsed) return { ...parsed, source: "session-cwd" };
      }
    } catch {
      // db ilegible/bloqueada: cae al default de opencode.json
    } finally {
      try {
        db?.close();
      } catch {
        /* nada */
      }
    }
  }
  const cfg = readJson(OPENCODE_JSON);
  const model = typeof cfg?.model === "string" ? cfg.model : "";
  const slash = model.indexOf("/");
  if (slash > 0 && slash < model.length - 1) {
    return {
      providerID: model.slice(0, slash),
      id: model.slice(slash + 1),
      source: "opencode.json",
    };
  }
  return null;
}

/** Endpoint OpenAI-compatible del provider según opencode.json.
 * Soporta ambos esquemas: providers.<id>.settings (config del usuario) y
 * provider.<id>.options (esquema upstream de OpenCode). */
function resolveEndpoint(providerID) {
  const cfg = readJson(OPENCODE_JSON);
  const entry = cfg?.providers?.[providerID] || cfg?.provider?.[providerID] || {};
  const settings = entry.settings || entry.options || {};
  const url = typeof settings.baseURL === "string" ? settings.baseURL.replace(/\/+$/, "") : "";
  if (!url) return null;
  return { url, apiKey: typeof settings.apiKey === "string" ? settings.apiKey : "dummy" };
}

function resolveActive() {
  const ref = resolveModelRef();
  if (!ref) return null;
  const ep = resolveEndpoint(ref.providerID);
  if (!ep) return null;
  return { url: ep.url, model: ref.id, apiKey: ep.apiKey, source: ref.source };
}

function emitConfig(dir, active = resolveActive()) {
  if (!active) {
    console.error("ocr-review: no pude resolver el modelo activo de OpenCode");
    process.exit(1);
  }
  const globalCfg = readJson(
    path.join(
      process.env.OCR_CONFIG_FILE || path.join(homedir(), ".opencodereview"),
      "config.json",
    ),
  );
  const timeoutSec = globalCfg?.llm?.timeout_sec || 900;
  const config = {
    provider: "local",
    custom_providers: {
      local: {
        api_key: active.apiKey,
        url: active.url,
        protocol: "openai",
        model: active.model,
        timeout_sec: timeoutSec,
      },
    },
    llm: { timeout_sec: timeoutSec },
  };
  const target = dir || path.resolve(".opencodereview", "active-config", sanitize(active.model));
  mkdirSync(target, { recursive: true });
  writeFileSync(path.join(target, "config.json"), JSON.stringify(config, null, 2) + "\n");
  console.error(
    `ocr-review: modelo activo ${active.model} en ${active.url} (fuente: ${active.source})`,
  );
  return target;
}

function sanitize(name) {
  const safe = name.replace(/[^A-Za-z0-9._-]/g, "_");
  return /^\.+$/.test(safe) ? "_" + safe : safe;
}

/**
 * Entorno del hijo: quita node_modules\\.bin del PATH. npm lo antepones al
 * invocar scripts y su shim `ocr` (versión local del dev-dependency, más
 * vieja) sombreaba al CLI global — verificado 2026-12-10: 1.13.10 ignora
 * OCR_HOME, 1.14.11 lo respeta. Así el review usa el mismo CLI que el
 * hook pre-push.
 */
function childEnv() {
  const env = { ...process.env };
  const localBin = path.resolve("node_modules", ".bin").toLowerCase();
  const pathKey = Object.keys(env).find((k) => k.toUpperCase() === "PATH");
  if (pathKey && typeof env[pathKey] === "string") {
    env[pathKey] = env[pathKey]
      .split(path.delimiter)
      .filter((entry) => path.resolve(entry).toLowerCase() !== localBin)
      .join(path.delimiter);
  }
  return env;
}

function runReview(extraArgs) {
  const active = resolveActive();
  const env = childEnv();
  if (active) {
    env.OCR_HOME = emitConfig(undefined, active);
  } else {
    console.error("ocr-review: sin modelo activo resolvable; uso la config global de OCR");
  }
  const args = [
    "review",
    "--concurrency",
    "1",
    "--format",
    "json",
    "--output",
    "review.json",
    ...extraArgs,
  ];
  const child =
    process.platform === "win32"
      ? spawn("cmd.exe", ["/c", "ocr", ...args.map((a) => (/\s/.test(a) ? `"${a}"` : a))], {
          stdio: "inherit",
          env,
        })
      : spawn("ocr", args, { stdio: "inherit", env });
  child.on("error", (err) => {
    console.error("ocr-review: no puedo ejecutar 'ocr': " + err.message);
    process.exit(1);
  });
  child.on("exit", (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    else process.exit(code ?? 1);
  });
}

const USAGE = `uso: node scripts/ocr-review.mjs [--resolve | --emit-config [dir] | <args extra de ocr review>]
  --resolve            imprime url/modelo/fuente del modelo activo (3 líneas, sin secretos)
  --emit-config [dir]  escribe config.json aislada para OCR_HOME (default: .opencodereview/active-config/<modelo>)
  (sin flags)          ocr review --concurrency 1 --format json --output review.json + args extra\n`;

const argv = process.argv.slice(2);
if (argv[0] === "--help" || argv[0] === "-h") {
  process.stdout.write(USAGE);
} else if (argv[0] === "--resolve") {
  const active = resolveActive();
  if (!active) {
    console.error(
      "ocr-review: no pude resolver el modelo activo (sesión OpenCode / opencode.json)",
    );
    process.exit(1);
  }
  // El api_key no se expone: los consumidores solo necesitan url/modelo/fuente.
  process.stdout.write([active.url, active.model, active.source].join("\n") + "\n");
} else if (argv[0] === "--emit-config") {
  // Sin <dir>: .opencodereview/active-config/<modelo> bajo el cwd (repo).
  process.stdout.write(emitConfig(argv[1]) + "\n");
} else {
  runReview(argv);
}
