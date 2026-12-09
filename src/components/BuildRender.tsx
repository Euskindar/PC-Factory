import type { BuildSelection } from "../types";

interface BuildRenderProps {
  build: BuildSelection;
}

/**
 * Render básico de la build: vista lateral estilizada de la torre.
 * Cada zona corresponde a una categoría; si falta la pieza, se dibuja
 * en punteado como hueco por rellenar.
 */
export function BuildRender({ build }: BuildRenderProps) {
  const cpu = build.cpu;
  const cooler = build.cooler;
  const ram = build.ram;
  const gpu = build.gpu;
  const storage = build.storage;
  const psu = build.psu;
  const cs = build["case"];
  const mb = build.motherboard;

  return (
    <div className="pf-render">
      <div className="pf-render-head">
        <h2 className="pf-render-title">Tu build</h2>
        <span className="pf-render-badge">Render</span>
      </div>

      <div className="pf-render-stage">
        <svg
          viewBox="0 0 340 380"
          className="pf-render-svg"
          role="img"
          aria-label="Render de la build"
        >
          <defs>
            <linearGradient id="caseGlow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8b5cf6" stopOpacity="0.5" />
              <stop offset="1" stopColor="#8b5cf6" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.10" />
              <stop offset="1" stopColor="#8b5cf6" stopOpacity="0.04" />
            </linearGradient>
          </defs>

          {/* Suelo / sombra */}
          <ellipse cx="170" cy="362" rx="130" ry="12" fill="#000" opacity="0.5" />

          {/* Tormenta / carcaza del chasis */}
          <g>
            <rect
              x="30"
              y="18"
              width="280"
              height="336"
              rx="18"
              fill="#101018"
              stroke={cs ? "#e8e8f2" : "#3f3f52"}
              strokeWidth={2}
              strokeDasharray={cs ? undefined : "6 6"}
            />
            {/* Borde superior brillante */}
            <rect
              x="30"
              y="18"
              width="280"
              height="4"
              rx="2"
              fill={cs ? "#e8e8f2" : "#3f3f52"}
              opacity="0.8"
            />
            {/* Glow interior inferior */}
            {cs && <rect x="32" y="330" width="276" height="22" rx="8" fill="url(#caseGlow)" />}
            {/* Panel de vidrio */}
            <rect
              x="44"
              y="32"
              width="252"
              height="290"
              rx="10"
              fill="url(#glass)"
              stroke="#2a2a38"
              strokeWidth="1"
            />
          </g>

          {!cs && (
            <text x="170" y="34" textAnchor="middle" className="pf-render-hint">
              Chasis
            </text>
          )}

          {/* Placa base */}
          <Motherboard x={64} y={54} present={!!mb} accent={mb?.accent} />

          {/* Refrigeración + CPU */}
          <CoolerGroup x={128} y={78} cpu={cpu} cooler={cooler} />

          {/* RAM */}
          <RamGroup x={232} y={72} present={!!ram} accent={ram?.accent} />

          {/* GPU */}
          <GpuBar x={72} y={188} present={!!gpu} accent={gpu?.accent} />

          {/* Almacenamiento (M.2) */}
          <StorageBar x={72} y={252} present={!!storage} accent={storage?.accent} />

          {/* Fuente */}
          <PsuBox x={210} y={292} present={!!psu} accent={psu?.accent} />

          {/* Pegatinas de esquina: ventiladores */}
          <circle
            cx="286"
            cy="52"
            r="9"
            fill="none"
            stroke={cs ? "#8b5cf6" : "#3f3f52"}
            strokeWidth="1.4"
            strokeDasharray={cs ? undefined : "3 3"}
          />
          <circle cx="286" cy="52" r="3" fill={cs ? "#8b5cf6" : "#3f3f52"} />
        </svg>
      </div>

      {/* Leyenda de estado */}
      <ul className="pf-render-legend">
        <LegendItem present={!!cpu} label="CPU" />
        <LegendItem present={!!cooler} label="Cooler" />
        <LegendItem present={!!mb} label="Placa" />
        <LegendItem present={!!ram} label="RAM" />
        <LegendItem present={!!gpu} label="GPU" />
        <LegendItem present={!!storage} label="SSD" />
        <LegendItem present={!!psu} label="Fuente" />
        <LegendItem present={!!cs} label="Chasis" />
      </ul>
    </div>
  );
}

function LegendItem({ present, label }: { present: boolean; label: string }) {
  return (
    <li className={`pf-legend-item ${present ? "on" : "off"}`}>
      <span className="pf-legend-dot" aria-hidden="true" />
      {label}
    </li>
  );
}

/* ─────────── Sub-elementos del render ─────────── */

interface PresentProps {
  present: boolean;
  accent?: string;
}

function Motherboard({ x, y, present, accent }: PresentProps & { x: number; y: number }) {
  const stroke = present ? (accent ?? "#8b5cf6") : "#3f3f52";
  return (
    <g>
      <rect
        x={x}
        y={y}
        width="212"
        height="180"
        rx="8"
        fill={present ? "#12161f" : "transparent"}
        stroke={stroke}
        strokeWidth={1.6}
        strokeDasharray={present ? undefined : "5 5"}
      />
      {present && (
        <>
          {/* Trama de pistas */}
          <path
            d={`M${x + 14} ${y + 150} h180 M${x + 14} ${y + 128} h120`}
            stroke={accent}
            strokeWidth="1"
            opacity="0.35"
            fill="none"
          />
          <rect
            x={x + 170}
            y={y + 120}
            width="26"
            height="26"
            rx="3"
            fill="#1b2331"
            stroke="#2a3448"
            strokeWidth="1"
          />
        </>
      )}
      {!present && (
        <text x={x + 8} y={y + 16} className="pf-render-hint" textAnchor="middle">
          Placa
        </text>
      )}
    </g>
  );
}

function CoolerGroup({
  x,
  y,
  cpu,
  cooler,
}: {
  x: number;
  y: number;
  cpu?: BuildSelection["cpu"];
  cooler?: BuildSelection["cooler"];
}) {
  const cpuPresent = !!cpu;
  const coolerPresent = !!cooler;
  return (
    <g>
      {/* Socket CPU */}
      <rect
        x={x - 14}
        y={y - 12}
        width="44"
        height="44"
        rx="5"
        fill={cpuPresent ? "#1c1c2a" : "transparent"}
        stroke={cpuPresent ? cpu.accent : "#3f3f52"}
        strokeWidth={1.6}
        strokeDasharray={cpuPresent ? undefined : "4 4"}
      />
      {cpuPresent && (
        <rect x={x - 6} y={y - 4} width="28" height="28" rx="3" fill={cpu.accent} opacity="0.85" />
      )}
      {!cpuPresent && (
        <text x={x + 8} y={y + 14} className="pf-render-hint" textAnchor="middle">
          CPU
        </text>
      )}

      {/* Cooler (torre) encima del socket */}
      <g>
        <rect
          x={x - 18}
          y={y - 34}
          width="52"
          height="26"
          rx="5"
          fill={coolerPresent ? "#17171f" : "transparent"}
          stroke={coolerPresent ? cooler.accent : "#3f3f52"}
          strokeWidth={1.5}
          strokeDasharray={coolerPresent ? undefined : "4 4"}
        />
        {coolerPresent && (
          <>
            <circle
              cx={x + 8}
              cy={y - 21}
              r="8"
              fill="none"
              stroke={cooler.accent}
              strokeWidth="1.5"
            />
            <circle cx={x + 8} cy={y - 21} r="2.5" fill={cooler.accent} />
          </>
        )}
        {!coolerPresent && (
          <text x={x + 8} y={y - 18} className="pf-render-hint" textAnchor="middle">
            Cooler
          </text>
        )}
      </g>
    </g>
  );
}

function RamGroup({ x, y, present, accent }: PresentProps & { x: number; y: number }) {
  const stroke = present ? (accent ?? "#38bdf8") : "#3f3f52";
  return (
    <g>
      {[0, 12, 24, 36].map((dx, i) => (
        <rect
          key={dx}
          x={x + dx}
          y={y}
          width="7"
          height="52"
          rx="2"
          fill={present ? (i % 2 === 0 ? stroke : "#2a2a3e") : "transparent"}
          stroke={present ? stroke : "#3f3f52"}
          strokeWidth={1.2}
          strokeDasharray={present ? undefined : "3 3"}
          opacity={present ? 0.95 : 1}
        />
      ))}
      {!present && (
        <text x={x + 21} y={y + 62} className="pf-render-hint" textAnchor="middle">
          RAM
        </text>
      )}
    </g>
  );
}

function GpuBar({ x, y, present, accent }: PresentProps & { x: number; y: number }) {
  const stroke = present ? (accent ?? "#76b900") : "#3f3f52";
  return (
    <g>
      <rect
        x={x}
        y={y}
        width="186"
        height="34"
        rx="5"
        fill={present ? "#15151f" : "transparent"}
        stroke={stroke}
        strokeWidth={1.6}
        strokeDasharray={present ? undefined : "5 5"}
      />
      {present ? (
        <>
          <circle cx={x + 28} cy={y + 17} r="11" fill="none" stroke={stroke} strokeWidth="1.5" />
          <circle cx={x + 28} cy={y + 17} r="3" fill={stroke} />
          <circle cx={x + 62} cy={y + 17} r="11" fill="none" stroke={stroke} strokeWidth="1.5" />
          <circle cx={x + 62} cy={y + 17} r="3" fill={stroke} />
          <rect x={x + 90} y={y + 6} width="88" height="4" rx="2" fill={stroke} opacity="0.5" />
          <rect x={x + 90} y={y + 14} width="88" height="4" rx="2" fill={stroke} opacity="0.3" />
          <rect x={x + 90} y={y + 22} width="60" height="4" rx="2" fill={stroke} opacity="0.2" />
        </>
      ) : (
        <text x={x + 93} y={y + 21} className="pf-render-hint" textAnchor="middle">
          GPU
        </text>
      )}
    </g>
  );
}

function StorageBar({ x, y, present, accent }: PresentProps & { x: number; y: number }) {
  const stroke = present ? (accent ?? "#5ea8ff") : "#3f3f52";
  return (
    <g>
      <rect
        x={x}
        y={y}
        width="88"
        height="16"
        rx="3"
        fill={present ? "#15151f" : "transparent"}
        stroke={stroke}
        strokeWidth={1.4}
        strokeDasharray={present ? undefined : "4 4"}
      />
      {present && (
        <>
          <rect x={x + 4} y={y + 4} width="18" height="8" rx="1.5" fill={stroke} opacity="0.85" />
          <rect x={x + 26} y={y + 4} width="18" height="8" rx="1.5" fill={stroke} opacity="0.5" />
        </>
      )}
      {!present && (
        <text x={x + 44} y={y + 12} className="pf-render-hint" textAnchor="middle">
          SSD
        </text>
      )}
    </g>
  );
}

function PsuBox({ x, y, present, accent }: PresentProps & { x: number; y: number }) {
  const stroke = present ? (accent ?? "#38bdf8") : "#3f3f52";
  return (
    <g>
      <rect
        x={x}
        y={y}
        width="100"
        height="58"
        rx="7"
        fill={present ? "#14141e" : "transparent"}
        stroke={stroke}
        strokeWidth={1.6}
        strokeDasharray={present ? undefined : "5 5"}
      />
      {present ? (
        <>
          <circle cx={x + 34} cy={y + 29} r="17" fill="none" stroke={stroke} strokeWidth="1.6" />
          <circle cx={x + 34} cy={y + 29} r="5" fill={stroke} />
          {[0, 72, 144, 216, 288].map((a) => (
            <line
              key={a}
              x1={x + 34 + 7 * Math.cos((a * Math.PI) / 180)}
              y1={y + 29 + 7 * Math.sin((a * Math.PI) / 180)}
              x2={x + 34 + 13 * Math.cos(((a + 24) * Math.PI) / 180)}
              y2={y + 29 + 13 * Math.sin(((a + 24) * Math.PI) / 180)}
              stroke={stroke}
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.85"
            />
          ))}
          <rect x={x + 60} y={y + 16} width="32" height="6" rx="2" fill={stroke} opacity="0.5" />
          <rect x={x + 60} y={y + 28} width="32" height="6" rx="2" fill={stroke} opacity="0.3" />
        </>
      ) : (
        <text x={x + 50} y={y + 33} className="pf-render-hint" textAnchor="middle">
          Fuente
        </text>
      )}
    </g>
  );
}
