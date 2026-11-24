import type { BuildSelection } from "../types";
import {
  estimateGames,
  estimateTools,
  scoreColor,
} from "../data/performance";
import type { GameEstimate } from "../data/performance";

interface PerformancePanelProps {
  build: BuildSelection;
}

export function PerformancePanel({ build }: PerformancePanelProps) {
  const games = estimateGames(build);
  const tools = estimateTools(build);

  return (
    <section className="pf-perf" aria-label="Rendimiento esperado">
      <header className="pf-perf-head">
        <div>
          <h2>Rendimiento esperado</h2>
          <p className="pf-perf-sub">
            Estimación con la CPU y GPU seleccionadas — valores orientativos
            a 1080p con ajustes altos, sin upscaling.
          </p>
        </div>
        {games && (
          <div className="pf-perf-summary">
            <BottleneckChip games={games} />
          </div>
        )}
      </header>

      {!games || !tools ? (
        <div className="pf-perf-empty">
          <span className="pf-perf-empty-icon" aria-hidden="true">
            ⚡
          </span>
          <p>
            Selecciona al menos una <strong>CPU</strong> y una{" "}
            <strong>tarjeta gráfica</strong> para ver el rendimiento esperado
            en juegos y herramientas.
          </p>
        </div>
      ) : (
        <div className="pf-perf-grid">
          {/* ── Juegos ── */}
          <div className="pf-perf-col">
            <h3 className="pf-perf-col-title">🎮 Juegos actuales</h3>
            <div className="pf-games">
              <div className="pf-games-row pf-games-head">
                <span>Juego</span>
                <span className="pf-g-num">1080p</span>
                <span className="pf-g-num">1440p</span>
                <span className="pf-g-num">4K</span>
              </div>
              {games.map((g) => (
                <GameRow key={g.game.id} estimate={g} />
              ))}
            </div>
          </div>

          {/* ── Herramientas ── */}
          <div className="pf-perf-col">
            <h3 className="pf-perf-col-title">🛠 Herramientas de trabajo</h3>
            <ul className="pf-tools">
              {tools.map((t) => (
                <li key={t.tool.id} className="pf-tool">
                  <div className="pf-tool-head">
                    <span className="pf-tool-name">{t.tool.name}</span>
                    <span className="pf-tool-label" style={{ color: scoreColor(t.score) }}>
                      {t.label}
                    </span>
                  </div>
                  <div className="pf-tool-desc">{t.tool.desc}</div>
                  <div
                    className="pf-tool-bar"
                    role="progressbar"
                    aria-valuenow={t.score}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${t.tool.name}: ${t.score} de 100`}
                  >
                    <div
                      className="pf-tool-bar-fill"
                      style={{
                        width: `${t.score}%`,
                        background: `linear-gradient(90deg, ${scoreColor(t.score)}55, ${scoreColor(t.score)})`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}

function GameRow({ estimate }: { estimate: GameEstimate }) {
  const { game, fps, bottleneck } = estimate;
  return (
    <div className="pf-games-row">
      <div className="pf-games-name">
        <span className="pf-games-title">{game.name}</span>
        <span className="pf-games-tag">{game.tag}</span>
      </div>
      <span className="pf-g-num">{fps["1080p"]}</span>
      <span className="pf-g-num">{fps["1440p"]}</span>
      <span className="pf-g-num">{fps["4K"]}</span>
      <span className={`pf-bottleneck pf-bottleneck-${bottleneck.toLowerCase()}`}>
        {bottleneck}
      </span>
    </div>
  );
}

function BottleneckChip({ games }: { games: GameEstimate[] }) {
  const cpuLimited = games.filter((g) => g.bottleneck === "CPU").length;
  const gpuLimited = games.length - cpuLimited;
  return (
    <div className="pf-bn-chip" title="Componente limitante según juego">
      <span className="pf-bn-item">
        <b className="pf-bn-val pf-bn-cpu">{cpuLimited}</b> juegos limitados
        por CPU
      </span>
      <span className="pf-bn-sep" aria-hidden="true">·</span>
      <span className="pf-bn-item">
        <b className="pf-bn-val pf-bn-gpu">{gpuLimited}</b> por GPU
      </span>
    </div>
  );
}
