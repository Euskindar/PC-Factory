#!/usr/bin/env node
/**
 * OCR con el modelo activo de OpenCode en el momento de la llamada.
 *
 * Resuelve los modelos candidatos por prioridad —default `model` de
 * opencode.json, sesión exacta (OPENCODE_SESSION_ID) y última sesión de este
 * directorio (session_v2.model en opencode.db)— y se queda con el primero cuyo
 * endpoint responda. Así, si el modelo default no está disponible (p. ej. el
 * gateway local está caído), usa el modelo free en uso de OpenCode. El
 * provider integrado `opencode` no está en opencode.json: se resuelve con su
 * endpoint oficial y su clave pública (o `OPENCODE_API_KEY` si está definida).
 *
 * El provider se mapea a su endpoint
 * (providers.<id>.settings.baseURL/apiKey) y:
 *
 *   --resolve              imprime url/modelo/fuente (3 líneas, sin secretos)
 *   --emit-config [dir]    escribe <dir>/config.json (default: bajo el cwd)
 *                          para pasarla vía OCR_HOME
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
import { pathToFileURL } from "node:url";

const xdgData = process.env.XDG_DATA_HOME || path.join(homedir(), ".local", "share");
const xdgConfig = process.env.XDG_CONFIG_HOME || path.join(homedir(), ".config");
const OPENCODE_DB = path.join(xdgData, "opencode", "opencode.db");
const OPENCODE_JSON =
  process.env.OPENCODE_CONFIG || path.join(xdgConfig, "opencode", "opencode.json");

/** Endpoint y credencial pública del provider integrado de OpenCode free. */
const OPENCODE_PROVIDER_URL = "https://opencode.ai/inference/openai/v1";
const OPENCODE_PUBLIC_API_KEY = "public";
/** Tiempo máximo para el sondeo de disponibilidad de cada candidato. */
const ENDPOINT_PROBE_TIMEOUT_MS = 4000;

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

export function modelStringToRef(model) {
  if (typeof model !== "string") return null;
  const slash = model.indexOf("/");
  if (slash > 0 && slash < model.length - 1) {
    return { providerID: model.slice(0, slash), id: model.slice(slash + 1) };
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
 * Modelos candidatos {providerID, id, source} sin duplicados, por prioridad:
 *  1. default `model` de opencode.json (p. ej. gateway local)
 *  2. sesión exacta OPENCODE_SESSION_ID (agentes/shell del hook)
 *  3. última sesión de este directorio (terminal del usuario, TUI)
 *
 * La disponibilidad del endpoint se comprueba después en `selectActive`: así
 * un default caído no impide usar el modelo free activo de OpenCode.
 */
export function resolveModelCandidates({
  dbPath = OPENCODE_DB,
  configPath = OPENCODE_JSON,
  sessionId = process.env.OPENCODE_SESSION_ID,
  cwd = process.cwd(),
} = {}) {
  const candidates = [];
  const seen = new Set();
  const add = (ref, source) => {
    if (!ref) return;
    const key = `${ref.providerID}/${ref.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ providerID: ref.providerID, id: ref.id, source });
  };

  const cfg = readJson(configPath);
  const defaultModel = cfg?.model;
  const defaultRef =
    modelStringToRef(defaultModel) ||
    (defaultModel && typeof defaultModel === "object"
      ? parseModelRef({ providerID: defaultModel.providerID, id: defaultModel.model ?? defaultModel.id })
      : null);
  add(defaultRef, "opencode.json");

  if (existsSync(dbPath)) {
    let db = null;
    try {
      db = new DatabaseSync(dbPath, { readOnly: true });
      if (sessionId) {
        const row = db.prepare("SELECT model FROM session_v2 WHERE id = ?").get(sessionId);
        add(parseModelRef(row?.model), "session");
      }
      const normCwd = normalizeDir(cwd);
      const rows = db
        .prepare("SELECT directory, model FROM session_v2 ORDER BY time_updated DESC LIMIT 50")
        .all();
      for (const row of rows) {
        if (normalizeDir(row.directory) !== normCwd) continue;
        const parsed = parseModelRef(row.model);
        if (parsed) {
          add(parsed, "session-cwd");
          break;
        }
      }
    } catch {
      // db ilegible/bloqueada: quedan los candidatos de opencode.json
    } finally {
      try {
        db?.close();
      } catch {
        /* nada */
      }
    }
  }
  return candidates;
}

/**
 * Endpoint OpenAI-compatible del provider según opencode.json.
 * Soporta ambos esquemas: providers.<id>.settings (config del usuario) y
 * provider.<id>.options (esquema upstream de OpenCode). Para el provider
 * integrado `opencode` usa su endpoint oficial si no hay baseURL configurada.
 */
export function resolveEndpoint(
  providerID,
  { cfg = readJson(OPENCODE_JSON), env = process.env } = {},
) {
  const entry = cfg?.providers?.[providerID] || cfg?.provider?.[providerID] || {};
  const settings = entry.settings || entry.options || {};
  const url = typeof settings.baseURL === "string" ? settings.baseURL.replace(/\/+$/, "") : "";
  if (url) {
    return { url, apiKey: typeof settings.apiKey === "string" ? settings.apiKey : "dummy" };
  }
  if (providerID === "opencode") {
    return {
      url: OPENCODE_PROVIDER_URL,
      apiKey: typeof env?.OPENCODE_API_KEY === "string" && env.OPENCODE_API_KEY
        ? env.OPENCODE_API_KEY
        : OPENCODE_PUBLIC_API_KEY,
    };
  }
  return null;
}

/** Sondea GET <url>/models; cualquier respuesta HTTP cuenta como disponible. */
export async function endpointReachable(url, apiKey) {
  try {
    const resp = await fetch(`${url}/models`, {
      method: "GET",
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
      signal: AbortSignal.timeout(ENDPOINT_PROBE_TIMEOUT_MS),
    });
    try {
      await resp.body?.cancel();
    } catch {
      /* cuerpo ya cerrado */
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Elige el primer candidato cuyo endpoint responde. Si ninguno responde
 * devuelve el primero con endpoint resoluble para que el hook/CLI informen
 * del fallo real (en vez de caer a un fallback inventado).
 */
export async function selectActive(
  candidates,
  { probe = endpointReachable, getEndpoint = resolveEndpoint } = {},
) {
  let first = null;
  for (const ref of candidates) {
    const ep = getEndpoint(ref.providerID);
    if (!ep) continue;
    const active = {
      providerID: ref.providerID,
      url: ep.url,
      model: ref.id,
      apiKey: ep.apiKey,
      source: ref.source,
    };
    if (!first) first = active;
    if (await probe(ep.url, ep.apiKey)) return active;
  }
  if (first) {
    console.error(
      `ocr-review: ningún endpoint responde; uso ${first.model} en ${first.url} (fuente: ${first.source})`,
    );
  }
  return first;
}

async function resolveActive() {
  return selectActive(resolveModelCandidates());
}

async function emitConfig(dir, active) {
  if (!active) active = await resolveActive();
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
 * Entorno del hijo: quita node_modules\.bin del PATH. npm lo antepones al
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

async function runReview(extraArgs) {
  const active = await resolveActive();
  const env = childEnv();
  if (active) {
    env.OCR_HOME = await emitConfig(undefined, active);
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
  (sin flags)          ocr review --concurrency 1 --format json --output review.json + args extra
`;

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === "--help" || argv[0] === "-h") {
    process.stdout.write(USAGE);
  } else if (argv[0] === "--resolve") {
    const active = await resolveActive();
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
    process.stdout.write((await emitConfig(argv[1])) + "\n");
  } else {
    await runReview(argv);
  }
}

// Solo ejecuta la CLI cuando se invoca directamente (los tests importan las
// funciones exportadas sin lanzar `ocr review`).
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main();
}
