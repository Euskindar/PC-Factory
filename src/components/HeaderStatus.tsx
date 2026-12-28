import type { BuildSelection, Part } from "../types";
import {
  estimateTotalDraw,
  getCompatibilityChecks,
  requiredPsuWatts,
} from "../data/compatibility";

interface HeaderStatusProps {
  build: BuildSelection;
}

type CheckStatus = "ok" | "fail" | "pending";

function milestoneText(status: CheckStatus): string {
  return status === "ok" ? "correcto" : status === "fail" ? "aviso" : "pendiente";
}

function loadToneFor(loadPct: number | null, psuOk: boolean): "idle" | "err" | "ok" | "warn" {
  if (loadPct === null) return "idle";
  if (loadPct > 100) return "err";
  return psuOk ? "ok" : "warn";
}

/**
 * Texto de ayuda de la fuente. Su único canal es el `sr-only` del chip:
 * contenido garantizado para los lectores de pantalla. El `title` se
 * retiró porque en un `role="group"` no enfocable no se anuncia de forma
 * fiable y, junto con el texto `sr-only`, duplicaba el hint.
 */
function psuHintFor(
  psu: Part | undefined,
  psuOk: boolean,
  required: number,
  draw: number,
): string {
  if (!psu) return `Consumo estimado ~${draw} W · elige una fuente para ver el margen`;
  if (psuOk) return `Recomendada ≥ ${required} W para esta build`;
  return `Potencia insuficiente: se recomiendan ${required} W`;
}

/**
 * Estado de la build en la cabecera: barra de progreso de compatibilidad con
 * seis hitos (verde al completarse, rojo ante error) y subtítulo con el
 * mensaje del check activo; junto al consumo y la potencia de la fuente.
 */
export function HeaderStatus({ build }: HeaderStatusProps) {
  const checks = getCompatibilityChecks(build);
  const failures = checks.filter((c) => c.status === "fail");
  const pending = checks.filter((c) => c.status === "pending");
  const okCount = checks.length - failures.length - pending.length;
  const tone = failures.length > 0 ? "fail" : pending.length > 0 ? "pending" : "ok";
  const active = failures[0] ?? pending[0] ?? null;

  const draw = estimateTotalDraw(build);
  const psu = build.psu;
  const required = requiredPsuWatts(build);
  const psuOk = !psu || (psu.wattage ?? 0) >= required;
  const loadPct = psu?.wattage ? Math.round((draw / psu.wattage) * 100) : null;
  const loadTone = loadToneFor(loadPct, psuOk);
  const psuHint = psuHintFor(psu, psuOk, required, draw);

  return (
    <div className="pf-header-status">
      <div className={`pf-compat ${tone}`} role="group" aria-label="Compatibilidad de la build">
        <div className="pf-compat-head">
          <span className="pf-compat-title">Compatibilidad</span>
          <span className="pf-compat-count">
            {okCount}/{checks.length}
          </span>
        </div>

        <div
          className="pf-compat-track"
          role="progressbar"
          aria-label="Progreso de compatibilidad"
          aria-valuemin={0}
          aria-valuemax={checks.length}
          aria-valuenow={okCount}
          aria-valuetext={`${okCount} de ${checks.length} comprobaciones correctas${
            failures.length > 0
              ? `, ${failures.length} ${failures.length === 1 ? "aviso" : "avisos"}`
              : ""
          }`}
        >
          {checks.map((check) => (
            <span key={check.id} className={`pf-compat-milestone ${check.status}`}>
              <span className="pf-sr-only">{`${check.label}: ${milestoneText(check.status)}`}</span>
            </span>
          ))}
        </div>

        <p className={`pf-compat-msg ${tone}`} role="status">
          {active ? (
            <>
              <span className="pf-compat-msg-label">{active.label}</span>
              <span>{active.detail}</span>
            </>
          ) : (
            "Build compatible · todos los checks superados"
          )}
        </p>
      </div>

      <div
        className={`pf-psu-chip ${loadTone}`}
        role="group"
        aria-label="Potencia de la fuente"
      >
        <span className="pf-psu-chip-head">
          <span className="pf-psu-chip-label">Fuente</span>
          <span className="pf-psu-chip-val">
            {psu?.wattage ? `${draw} W / ${psu.wattage} W · ${loadPct ?? 0}%` : `~${draw} W`}
          </span>
        </span>
        <span
          className="pf-psu-chip-bar"
          role="progressbar"
          aria-label="Carga estimada de la fuente"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={psu?.wattage ? Math.min(100, loadPct ?? 0) : 0}
          aria-valuetext={psu?.wattage ? `${loadPct ?? 0} %` : "Sin fuente seleccionada"}
        >
          <span
            className={`pf-psu-fill ${loadTone}`}
            style={{ width: `${psu?.wattage ? Math.min(100, loadPct ?? 0) : 0}%` }}
          />
        </span>
        <span className="pf-sr-only">{psuHint}</span>
      </div>
    </div>
  );
}
