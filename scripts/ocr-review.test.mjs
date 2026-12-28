import { describe, expect, it, vi, afterEach } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  modelStringToRef,
  resolveModelCandidates,
  resolveEndpoint,
  selectActive,
} from "./ocr-review.mjs";

const dirs = [];

afterEach(() => {
  vi.restoreAllMocks();
  while (dirs.length > 0) rmSync(dirs.pop(), { recursive: true, force: true });
});

function makeDir() {
  const dir = mkdtempSync(path.join(tmpdir(), "ocr-review-test-"));
  dirs.push(dir);
  return dir;
}

function writeConfig(dir, cfg) {
  const file = path.join(dir, "opencode.json");
  writeFileSync(file, JSON.stringify(cfg));
  return file;
}

function writeSessions(dir, rows) {
  const file = path.join(dir, "opencode.db");
  const db = new DatabaseSync(file);
  db.exec(
    "CREATE TABLE session_v2 (id TEXT PRIMARY KEY, directory TEXT, model TEXT, time_updated INTEGER)",
  );
  const insert = db.prepare(
    "INSERT INTO session_v2 (id, directory, model, time_updated) VALUES (?, ?, ?, ?)",
  );
  for (const row of rows) {
    insert.run(row.id, row.directory, JSON.stringify(row.model), row.time_updated);
  }
  db.close();
  return file;
}

describe("ocr-review: resolución del modelo activo", () => {
  it("parsea el modelo string de opencode.json", () => {
    expect(modelStringToRef("gateway/qwen4-35b-a3b-ud-iq3_xxs")).toEqual({
      providerID: "gateway",
      id: "qwen4-35b-a3b-ud-iq3_xxs",
    });
    expect(modelStringToRef("sin-slash")).toBeNull();
    expect(modelStringToRef("/vacio")).toBeNull();
  });

  it("ordena candidatos: default, sesión actual y última del directorio", () => {
    const dir = makeDir();
    const configPath = writeConfig(dir, { model: "gateway/qwen4-35b-a3b-ud-iq3_xxs" });
    const dbPath = writeSessions(dir, [
      {
        id: "ses_current",
        directory: "C:/repo",
        model: { id: "deepseek-v4.1-flash-free", providerID: "opencode" },
        time_updated: 100,
      },
      {
        id: "ses_cwd",
        directory: "C:\\repo\\",
        model: { id: "flint-v1.1-free", providerID: "opencode" },
        time_updated: 200,
      },
      {
        id: "ses_other",
        directory: "D:/otro",
        model: { id: "otro-free", providerID: "opencode" },
        time_updated: 300,
      },
    ]);

    const candidates = resolveModelCandidates({
      dbPath,
      configPath,
      sessionId: "ses_current",
      cwd: "C:/repo",
    });

    expect(candidates).toEqual([
      { providerID: "gateway", id: "qwen4-35b-a3b-ud-iq3_xxs", source: "opencode.json" },
      { providerID: "opencode", id: "deepseek-v4.1-flash-free", source: "session" },
      { providerID: "opencode", id: "flint-v1.1-free", source: "session-cwd" },
    ]);
  });

  it("omite candidatos duplicados entre default y sesión", () => {
    const dir = makeDir();
    const configPath = writeConfig(dir, { model: "gateway/qwen4-35b-a3b-ud-iq3_xxs" });
    const dbPath = writeSessions(dir, [
      {
        id: "ses_current",
        directory: "C:/repo",
        model: { id: "qwen4-35b-a3b-ud-iq3_xxs", providerID: "gateway" },
        time_updated: 100,
      },
    ]);

    const candidates = resolveModelCandidates({
      dbPath,
      configPath,
      sessionId: "ses_current",
      cwd: "C:/repo",
    });

    expect(candidates).toEqual([
      { providerID: "gateway", id: "qwen4-35b-a3b-ud-iq3_xxs", source: "opencode.json" },
    ]);
  });

  it("resuelve el provider integrado opencode y los configurados en opencode.json", () => {
    const cfg = {
      providers: {
        gateway: { settings: { baseURL: "http://127.0.0.1:8090/v1/", apiKey: "k" } },
      },
    };

    expect(resolveEndpoint("gateway", { cfg, env: {} })).toEqual({
      url: "http://127.0.0.1:8090/v1",
      apiKey: "k",
    });
    expect(resolveEndpoint("opencode", { cfg, env: {} })).toEqual({
      url: "https://opencode.ai/inference/openai/v1",
      apiKey: "public",
    });
    expect(resolveEndpoint("opencode", { cfg, env: { OPENCODE_API_KEY: "secreta" } })).toEqual({
      url: "https://opencode.ai/inference/openai/v1",
      apiKey: "secreta",
    });
    expect(resolveEndpoint("desconocido", { cfg, env: {} })).toBeNull();
  });

  it("cae al modelo free activo si el endpoint default no responde", async () => {
    const candidates = [
      { providerID: "gateway", id: "qwen4-35b-a3b-ud-iq3_xxs", source: "opencode.json" },
      { providerID: "opencode", id: "deepseek-v4.1-flash-free", source: "session" },
    ];
    const probes = [];

    const active = await selectActive(candidates, {
      getEndpoint: (providerID) =>
        providerID === "gateway"
          ? { url: "http://127.0.0.1:8090/v1", apiKey: "dummy" }
          : { url: "https://opencode.ai/inference/openai/v1", apiKey: "public" },
      probe: async (url) => {
        probes.push(url);
        return !url.startsWith("http://127.0.0.1");
      },
    });

    expect(probes).toEqual([
      "http://127.0.0.1:8090/v1",
      "https://opencode.ai/inference/openai/v1",
    ]);
    expect(active).toMatchObject({
      model: "deepseek-v4.1-flash-free",
      source: "session",
      url: "https://opencode.ai/inference/openai/v1",
    });
  });

  it("si ningún endpoint responde devuelve el primero para que el hook informe del fallo real", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const candidates = [
      { providerID: "gateway", id: "qwen4-35b-a3b-ud-iq3_xxs", source: "opencode.json" },
      { providerID: "opencode", id: "deepseek-v4.1-flash-free", source: "session" },
    ];

    const active = await selectActive(candidates, {
      getEndpoint: (providerID) => ({
        url:
          providerID === "gateway"
            ? "http://127.0.0.1:8090/v1"
            : "https://opencode.ai/inference/openai/v1",
        apiKey: "x",
      }),
      probe: async () => false,
    });

    expect(active).toMatchObject({
      model: "qwen4-35b-a3b-ud-iq3_xxs",
      source: "opencode.json",
    });
    expect(error).toHaveBeenCalled();
  });
});
