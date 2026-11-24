import type { BuildSelection } from "../types";

/**
 * Modelado simple de rendimiento esperado.
 * Los índices (0–100) de CPU/GPU de cada pieza se combinan
 * con pesos por juego/herramienta para estimar FPS y scores.
 */

export type Resolution = "1080p" | "1440p" | "4K";

export interface GameDef {
  id: string;
  name: string;
  tag: "Gaming" | "Esports" | "AAA";
  /** FPS a 1080p con GPU índice 0. */
  base: number;
  /** FPS extra a 1080p cuando la GPU tiene índice 100. */
  gpuGain: number;
  /** FPS extra que aporta una CPU con índice 100. */
  cpuGain: number;
  settings: string;
}

export interface GameEstimate {
  game: GameDef;
  fps: Record<Resolution, number>;
  /** "gpu" | "cpu" — componente limitante. */
  bottleneck: "GPU" | "CPU";
}

export interface ToolDef {
  id: string;
  name: string;
  desc: string;
  /** Peso de la CPU en el score (0–1); el resto va a GPU. */
  cpuWeight: number;
}

export interface ToolEstimate {
  tool: ToolDef;
  score: number; // 0–100
  label: string;
}

export const GAMES: GameDef[] = [
  { id: "valorant", name: "Valorant", tag: "Esports", base: 140, gpuGain: 180, cpuGain: 160, settings: "Competitivo · Alto" },
  { id: "cs2", name: "Counter-Strike 2", tag: "Esports", base: 110, gpuGain: 170, cpuGain: 130, settings: "Competitivo · Alto" },
  { id: "fortnite", name: "Fortnite", tag: "Gaming", base: 60, gpuGain: 140, cpuGain: 60, settings: "Epic · 1080p" },
  { id: "warzone", name: "Call of Duty: Warzone", tag: "Gaming", base: 35, gpuGain: 115, cpuGain: 50, settings: "Alto · 1080p" },
  { id: "cyberpunk", name: "Cyberpunk 2077", tag: "AAA", base: 15, gpuGain: 75, cpuGain: 30, settings: "Ultra + Ray Tracing" },
  { id: "eldenring", name: "Elden Ring", tag: "AAA", base: 25, gpuGain: 50, cpuGain: 20, settings: "Máximo · 1080p" },
  { id: "rdr2", name: "Red Dead Redemption 2", tag: "AAA", base: 20, gpuGain: 90, cpuGain: 30, settings: "Ultra · 1080p" },
  { id: "gtav", name: "GTA V Enhanced", tag: "AAA", base: 30, gpuGain: 110, cpuGain: 40, settings: "Ultra · 1080p" },
];

/** Escalas de resolución aplicadas a la parte GPU de los FPS. */
const RES_SCALE: Record<Resolution, number> = {
  "1080p": 1,
  "1440p": 0.68,
  "4K": 0.38,
};

export const TOOLS: ToolDef[] = [
  { id: "blender", name: "Blender", desc: "Modelado 3D · render Cycles", cpuWeight: 0.3 },
  { id: "premiere", name: "Premiere Pro", desc: "Edición de vídeo 4K", cpuWeight: 0.5 },
  { id: "davinci", name: "DaVinci Resolve", desc: "Color grading · GPU", cpuWeight: 0.35 },
  { id: "afterfx", name: "After Effects", desc: "Motion graphics · composición", cpuWeight: 0.6 },
  { id: "compile", name: "Compilar código", desc: "Proyectos grandes · CI local", cpuWeight: 0.85 },
  { id: "obs", name: "Streaming · OBS", desc: "Codificación AV1 + juego", cpuWeight: 0.6 },
  { id: "photoshop", name: "Photoshop", desc: "Filtros neuronales · capas", cpuWeight: 0.4 },
];

export function estimateGames(build: BuildSelection): GameEstimate[] | null {
  const gpuIndex = build.gpu?.gpuIndex ?? 0;
  const cpuGameIndex = build.cpu?.cpuGameIndex ?? 0;
  if (!build.gpu || !build.cpu) return null;

  return GAMES.map((game) => {
    const gpuPart = game.base + game.gpuGain * (gpuIndex / 100);
    const cpuPart = game.cpuGain * (cpuGameIndex / 100);

    const fps: Record<Resolution, number> = {
      "1080p": Math.round(gpuPart * RES_SCALE["1080p"] + cpuPart),
      "1440p": Math.round(gpuPart * RES_SCALE["1440p"] + cpuPart),
      "4K": Math.round(gpuPart * RES_SCALE["4K"] + cpuPart),
    };

    // Cuello de botella: el componente con más margen de mejora respecto
    // a una CPU/GPU de referencia (índice 100).
    const gpuHeadroom = (1 - gpuIndex / 100) * game.gpuGain;
    const cpuHeadroom = (1 - cpuGameIndex / 100) * game.cpuGain;
    const bottleneck: "GPU" | "CPU" = gpuHeadroom >= cpuHeadroom ? "GPU" : "CPU";

    return { game, fps, bottleneck };
  });
}

export function estimateTools(build: BuildSelection): ToolEstimate[] | null {
  const gpuIndex = build.gpu?.gpuIndex ?? 0;
  const cpuIndex = build.cpu?.cpuIndex ?? 0;
  if (!build.gpu || !build.cpu) return null;

  return TOOLS.map((tool) => {
    const gpuWeight = 1 - tool.cpuWeight;
    const score = Math.round(tool.cpuWeight * cpuIndex + gpuWeight * gpuIndex);
    return { tool, score, label: scoreLabel(score) };
  });
}

export function scoreLabel(score: number): string {
  if (score >= 85) return "Excelente";
  if (score >= 70) return "Muy bueno";
  if (score >= 55) return "Bueno";
  if (score >= 35) return "Aceptable";
  return "Limitado";
}

/** Nivel de color para un score (0–100). */
export function scoreColor(score: number): string {
  if (score >= 85) return "#4ade80";
  if (score >= 70) return "#a3e635";
  if (score >= 55) return "#facc15";
  if (score >= 35) return "#fb923c";
  return "#f87171";
}
