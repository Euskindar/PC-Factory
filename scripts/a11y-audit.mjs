#!/usr/bin/env node
/**
 * Auditoría de accesibilidad (axe-core) sobre `dist/` servido por HTTP local.
 *
 * Por qué no se llama a axe directamente sobre dist/index.html:
 *  - `file://` bloquea los módulos ES del build y axe audita una página vacía.
 *  - `dist/index.html` sin esquema se interpreta como `http://dist/index.html`.
 *  - En equipos sin Chrome, Edge (Chromium) sirve vía `-b MicrosoftEdge`;
 *    Selenium Manager aporta el driver.
 *
 * Uso: `npm run audit:a11y` (requiere `npm run build` previo).
 * Sale con 0 solo si hay 0 violaciones; deja `audit.json` (gitignored) como
 * informe para revisar y limpiar después.
 */
import { createServer } from "node:http";
import { createReadStream, existsSync, readFileSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const DIST = join(ROOT, "dist");
const REPORT = join(ROOT, "audit.json");
const require = createRequire(import.meta.url);

/**
 * Binario `axe` declarado por `@axe-core/cli` (package.json → bin), no una
 * ruta interna de node_modules: sobrevive a cambios de layout del paquete.
 */
function resolveAxeBin() {
  let pkgFile;
  try {
    pkgFile = require.resolve("@axe-core/cli/package.json");
  } catch (error) {
    return {
      bin: null,
      error: `no se pudo resolver @axe-core/cli/package.json: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  try {
    const pkg = JSON.parse(readFileSync(pkgFile, "utf8"));
    const bin = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.axe;
    if (!bin) {
      return { bin: null, error: `${pkgFile} no declara bin.axe` };
    }
    return { bin: resolve(dirname(pkgFile), bin), error: null };
  } catch (error) {
    return {
      bin: null,
      error: `no se pudo leer/parsear ${pkgFile}: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

const { bin: AXE_BIN, error: AXE_BIN_ERROR } = resolveAxeBin();
const LOAD_DELAY_MS = 2500;
// Deadline del proceso axe: si el driver se cuelga (p. ej. Selenium
// Manager sin red para descargar el driver), el gate no puede bloquearse
// para siempre (OCR p07).
const AXE_TIMEOUT_MS = 10 * 60 * 1000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".map": "application/json",
  ".txt": "text/plain; charset=utf-8",
};

function fail(message, code = 1) {
  console.error(`audit:a11y: ${message}`);
  process.exit(code);
}

if (!existsSync(join(DIST, "index.html"))) {
  fail("no existe dist/index.html; ejecuta `npm run build` antes");
}
if (!AXE_BIN) {
  fail(`no se pudo resolver el binario de @axe-core/cli: ${AXE_BIN_ERROR}`);
}
if (!existsSync(AXE_BIN)) {
  fail(`el binario axe declarado por @axe-core/cli no existe: ${AXE_BIN}`);
}

function startStaticServer() {
  const server = createServer((req, res) => {
    try {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
      if (rel === "" || rel.endsWith("/")) rel += "index.html";
      const file = resolve(DIST, rel);
      if (file !== DIST && !file.startsWith(DIST + sep)) {
        res.writeHead(403).end("forbidden");
        return;
      }
      if (!existsSync(file) || !statSync(file).isFile()) {
        res.writeHead(404).end("not found");
        return;
      }
      res.writeHead(200, {
        "content-type": MIME[extname(file).toLowerCase()] || "application/octet-stream",
      });
      const stream = createReadStream(file);
      stream.once("error", () => {
        if (!res.headersSent) {
          res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
        }
        res.destroy();
      });
      res.once("close", () => stream.destroy());
      stream.pipe(res);
    } catch {
      res.writeHead(500).end("error");
    }
  });
  return new Promise((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("no pude obtener el puerto del servidor local"));
        return;
      }
      resolvePromise({ server, url: `http://127.0.0.1:${address.port}/` });
    });
  });
}

/** Motivo de accesibilidad del entorno: Chrome si existe; si no, Edge. */
function browserArgs() {
  if (process.platform !== "win32") return [];
  const chromePaths = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    join(process.env.LOCALAPPDATA || "", "Google", "Chrome", "Application", "chrome.exe"),
  ];
  if (chromePaths.some((p) => p && existsSync(p))) return [];
  const edgePaths = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  if (edgePaths.some((p) => existsSync(p))) return ["-b", "MicrosoftEdge"];
  fail("no hay Chrome ni Edge instalados para ejecutar axe-core");
}

function runAxe(url) {
  const args = [AXE_BIN, url, "--save", "audit.json", "--load-delay", String(LOAD_DELAY_MS), ...browserArgs()];
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, args, { cwd: ROOT, stdio: "inherit" });
    let settled = false;
    let timer;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise(result);
    };
    child.once("error", (error) => {
      // Un fallo de spawn (node_modules corrupto, intérprete inválido)
      // antes se resolvía sin imprimir nada: el gate salía con 1 y cero
      // diagnóstico, muy difícil de depurar (OCR p07).
      console.error(`audit:a11y: no pude ejecutar axe-core: ${error.message}`);
      finish({ code: 1, error: true });
    });
    child.once("exit", (code) => finish({ code: code ?? 1, error: false }));
    // Deadline: si el driver se cuelga (Selenium Manager sin red, p. ej.),
    // sin esto el gate se bloquea para siempre. En win32 `child.kill()`
    // solo mata node y deja vivos al navegador y al driver (hijos), así
    // que se mata el árbol completo con taskkill /T /F (OCR p07).
    timer = setTimeout(() => {
      console.error(`audit:a11y: axe-core superó el límite de ${AXE_TIMEOUT_MS / 60000} min; terminando el proceso`);
      if (process.platform === "win32" && child.pid !== undefined) {
        const killer = spawn("taskkill", ["/T", "/F", "/PID", String(child.pid)]);
        killer.once("error", (error) => {
          console.error(`audit:a11y: no pude terminar el árbol de procesos: ${error.message}`);
        });
      } else {
        child.kill();
      }
      finish({ code: 124, error: false });
    }, AXE_TIMEOUT_MS);
  });
}

function summarizeReport() {
  let report;
  try {
    report = JSON.parse(readFileSync(REPORT, "utf8"));
  } catch (error) {
    fail(`no pude leer audit.json: ${error.message}`);
  }
  const pages = Array.isArray(report) ? report : [report];
  const violations = pages.flatMap((page) => page?.violations || []);
  if (violations.length === 0) return 0;
  console.error(`audit:a11y: ${violations.length} regla(s) con violaciones`);
  for (const v of violations) {
    const nodes = v.nodes || [];
    console.error(`  [${v.impact || "?"}] ${v.id} (${nodes.length} nodo(s)): ${v.help}`);
    for (const node of nodes.slice(0, 8)) {
      console.error(`    - ${(node.target || []).join(" ")}`);
    }
  }
  return violations.length;
}

const { server, url } = await startStaticServer();
let exitCode = 0;
try {
  // Se borra el informe de la corrida anterior: si axe no llega a escribir
  // uno nuevo (fallo de spawn, timeout), el resumen no debe reportar como
  // violaciones datos de otra ejecución (OCR p07).
  rmSync(REPORT, { force: true });
  const result = await runAxe(url);
  if (result.code !== 0 && !result.error) {
    console.error(`audit:a11y: axe falló (código ${result.code}); revisa la salida anterior`);
  }
  // El resumen se emite SIEMPRE que exista informe, sea cual sea el código
  // de axe: muchas versiones del CLI salen con ≠0 al encontrar violaciones
  // y, antes, el fallo se quedaba solo con la salida cruda del CLI, sin
  // recuento ni reglas afectadas (OCR p07).
  // Si axe sale con 0 pero no escribió el informe, NO se puede asumir
  // «0 violaciones» (fail-open): se aborta sin dar el gate por superado.
  const hasReport = existsSync(REPORT);
  if (result.code === 0 && !hasReport) {
    fail("axe terminó con código 0 pero no generó audit.json; no puedo confirmar 0 violaciones");
  }
  const violationCount = hasReport ? summarizeReport() : 0;
  exitCode = result.code !== 0 ? result.code : violationCount > 0 ? 1 : 0;
  if (exitCode === 0) {
    console.log("audit:a11y: 0 violaciones de accesibilidad (informe en audit.json)");
  }
} finally {
  server.close();
}
process.exit(exitCode);
