import { useState } from "react";
import { brandLabel, storeLogoUrl } from "../data/productUrl";
import type { PartCategory } from "../types";

interface PartThumbProps {
  category: PartCategory;
  image: string;
  accent: string;
  size?: number;
  /** Foto remota de una pieza traída por enlace. Si falla, se usa el logo. */
  imageUrl?: string;
  /** Marca del producto (catálogo o detectada en el título). */
  brand?: string;
  /** Tienda del enlace; su logo es el segundo recurso. */
  store?: string;
}

/**
 * Miniatura de un componente, con tres recursos en cascada:
 *
 * 1. La foto del producto (`imageUrl`), si la tienda la publica.
 * 2. El logo de la tienda del enlace, si la foto no carga.
 * 3. El icono propio de la categoría, etiquetado con la marca reconocida
 *    en el título («Intel» bajo el procesador, «ASUS» bajo la gráfica).
 *
 * El fallo se recuerda por URL y no con un booleano: al cambiar de pieza
 * en la misma caja, la foto nueva debe intentarse otra vez.
 */
export function PartThumb({
  category,
  image,
  accent,
  size = 56,
  imageUrl,
  brand,
  store,
}: PartThumbProps) {
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const [failedLogo, setFailedLogo] = useState<string | null>(null);

  const logo = storeLogoUrl(store);

  if (imageUrl && failedPhoto !== imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="part-thumb part-thumb-img"
        onError={() => setFailedPhoto(imageUrl)}
        onLoad={(event) => {
          // Un píxel de seguimiento (1×1) carga bien pero no es una foto:
          // se trata como fallo para pasar al logo de la tienda.
          const img = event.currentTarget;
          const ratio = img.naturalWidth / img.naturalHeight;
          if (img.naturalWidth <= 2 || img.naturalHeight <= 2 || ratio < 0.25 || ratio > 4) {
            setFailedPhoto(imageUrl);
          }
        }}
        style={{ objectFit: "contain", borderRadius: 6 }}
      />
    );
  }

  if (logo && failedLogo !== logo) {
    return (
      <img
        src={logo}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="part-thumb part-thumb-logo"
        onError={() => setFailedLogo(logo)}
      />
    );
  }

  const label = brandLabel(brand ?? image);

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role="img"
      aria-hidden="true"
      className="part-thumb"
      style={{ background: "radial-gradient(120% 120% at 30% 20%, #1a1e24 0%, #0c0e12 70%)" }}
    >
      {renderShape(category, accent)}
      {label && (
        <g>
          <rect x={2} y={52} width={60} height={11} rx={3} fill="#0c0e12" opacity={0.82} />
          <text
            x={32}
            y={60.2}
            textAnchor="middle"
            fontSize={label.length <= 4 ? 9 : label.length <= 8 ? 7.4 : 6}
            fontFamily="'JetBrains Mono', monospace"
            fill="#ede8e0"
            fontWeight="bold"
            letterSpacing="0.3"
          >
            {label}
          </text>
        </g>
      )}
    </svg>
  );
}

function renderShape(category: PartCategory, accent: string) {
  switch (category) {
    case "cpu":
      return <CpuShape accent={accent} />;
    case "motherboard":
      return <MotherboardShape accent={accent} />;
    case "gpu":
      return <GpuShape accent={accent} />;
    case "ram":
      return <RamShape accent={accent} />;
    case "storage":
      return <StorageShape accent={accent} />;
    case "psu":
      return <PsuShape accent={accent} />;
    case "case":
      return <CaseShape accent={accent} />;
    case "cooler":
      return <CoolerShape accent={accent} />;
  }
}

const EDGE = "#ede8e0";

function CpuShape({ accent }: { accent: string }) {
  return (
    <g>
      {/* Pines */}
      {[14, 22, 30, 38, 46, 54].map((x) => (
        <rect key={`top-${x}`} x={x} y={8} width={2} height={5} fill="#4a505a" />
      ))}
      {[14, 22, 30, 38, 46, 54].map((x) => (
        <rect key={`bot-${x}`} x={x} y={51} width={2} height={5} fill="#4a505a" />
      ))}
      {[14, 22, 30, 38, 46, 54].map((y) => (
        <rect key={`l-${y}`} x={8} y={y} width={5} height={2} fill="#4a505a" />
      ))}
      {[14, 22, 30, 38, 46, 54].map((y) => (
        <rect key={`r-${y}`} x={51} y={y} width={5} height={2} fill="#4a505a" />
      ))}
      {/* Disipador */}
      <rect
        x={14}
        y={13}
        width={36}
        height={38}
        rx={5}
        fill="#191c22"
        stroke={EDGE}
        strokeWidth={1.2}
      />
      <rect x={18} y={17} width={28} height={30} rx={3} fill="#242830" />
      {/* Die */}
      <rect x={23} y={22} width={18} height={18} rx={2} fill={accent} opacity={0.9} />
      <rect x={23} y={22} width={18} height={9} rx={2} fill="#ffffff" opacity={0.18} />
    </g>
  );
}

function MotherboardShape({ accent }: { accent: string }) {
  return (
    <g>
      <rect
        x={10}
        y={8}
        width={44}
        height={44}
        rx={4}
        fill="#12161c"
        stroke={EDGE}
        strokeWidth={1.2}
      />
      {/* Socket */}
      <rect
        x={30}
        y={14}
        width={16}
        height={16}
        rx={2}
        fill="#1b2029"
        stroke={accent}
        strokeWidth={1.4}
      />
      <rect x={33} y={17} width={10} height={10} rx={1} fill={accent} opacity={0.5} />
      {/* Slots RAM */}
      <rect x={50} y={14} width={2.5} height={22} rx={1} fill={accent} opacity={0.8} />
      <rect x={54} y={14} width={2.5} height={22} rx={1} fill={accent} opacity={0.8} />
      {/* PCIe */}
      <rect x={14} y={38} width={26} height={3} rx={1.5} fill={accent} opacity={0.6} />
      <rect x={14} y={44} width={26} height={3} rx={1.5} fill={accent} opacity={0.35} />
      {/* VRM + chipset */}
      <rect x={14} y={14} width={10} height={6} rx={1} fill="#2e343d" />
      <rect
        x={30}
        y={36}
        width={12}
        height={12}
        rx={2}
        fill="#222833"
        stroke={EDGE}
        strokeWidth={0.8}
      />
    </g>
  );
}

function GpuShape({ accent }: { accent: string }) {
  const fan = (cx: number) => (
    <g>
      <circle cx={cx} cy={31} r={9.5} fill="#0e1116" stroke={EDGE} strokeWidth={1.2} />
      <circle cx={cx} cy={31} r={6} fill="none" stroke={accent} strokeWidth={1.4} />
      <circle cx={cx} cy={31} r={2.2} fill={accent} />
      {[45, 135, 225].map((a) => (
        <line
          key={a}
          x1={cx}
          y1={31}
          x2={cx + 5.6 * Math.cos((a * Math.PI) / 180)}
          y2={31 + 5.6 * Math.sin((a * Math.PI) / 180)}
          stroke={accent}
          strokeWidth={1.6}
          strokeLinecap="round"
        />
      ))}
    </g>
  );
  return (
    <g>
      {/* Chapa trasera + card */}
      <rect
        x={6}
        y={20}
        width={52}
        height={22}
        rx={4}
        fill="#191c22"
        stroke={EDGE}
        strokeWidth={1.2}
      />
      <rect x={6} y={20} width={52} height={8} rx={4} fill="#ffffff" opacity={0.06} />
      {fan(22)}
      {fan(44)}
      {/* Conector */}
      <rect x={6} y={43} width={14} height={4} rx={1} fill={accent} opacity={0.8} />
      <rect x={6} y={16} width={46} height={4} rx={2} fill="#2a2f38" />
    </g>
  );
}

function RamShape({ accent }: { accent: string }) {
  return (
    <g>
      <rect
        x={18}
        y={10}
        width={28}
        height={40}
        rx={3}
        fill="#191c22"
        stroke={EDGE}
        strokeWidth={1.2}
      />
      {/* Heatsink */}
      <rect x={18} y={12} width={28} height={30} rx={2} fill="#21262e" />
      <rect x={18} y={12} width={28} height={30} rx={2} fill="url(#ramStripes)" />
      <defs>
        <pattern
          id="ramStripes"
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="7" height="7" fill="transparent" />
          <rect width="3" height="7" fill={accent} opacity={0.25} />
        </pattern>
      </defs>
      {/* LED */}
      <rect x={21} y={15} width={22} height={2.5} rx={1} fill={accent} />
      {/* Patillas */}
      {[21, 26, 31, 36, 41].map((x) => (
        <rect key={x} x={x} y={50} width={2.5} height={4} fill="#9aa0a8" />
      ))}
      <rect x={28} y={49.5} width={4} height={4.5} fill="#0c0e12" />
    </g>
  );
}

function StorageShape({ accent }: { accent: string }) {
  return (
    <g>
      {/* M.2 stick */}
      <g transform="rotate(-8 32 32)">
        <rect
          x={10}
          y={24}
          width={44}
          height={16}
          rx={3}
          fill="#191c22"
          stroke={EDGE}
          strokeWidth={1.2}
        />
        <rect x={14} y={27} width={14} height={10} rx={1.5} fill={accent} opacity={0.85} />
        <rect x={31} y={27} width={14} height={10} rx={1.5} fill={accent} opacity={0.55} />
        <rect x={10} y={24} width={44} height={5} rx={2} fill="#ffffff" opacity={0.07} />
        {/* Notch */}
        <rect x={46} y={40} width={4} height={3} fill="#0c0e12" />
      </g>
    </g>
  );
}

function PsuShape({ accent }: { accent: string }) {
  return (
    <g>
      <rect
        x={10}
        y={14}
        width={44}
        height={36}
        rx={5}
        fill="#191c22"
        stroke={EDGE}
        strokeWidth={1.2}
      />
      {/* Ventilador */}
      <circle cx={32} cy={32} r={11} fill="#0e1116" stroke={accent} strokeWidth={1.4} />
      <circle cx={32} cy={32} r={3} fill={accent} />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <line
          key={a}
          x1={32 + 4 * Math.cos((a * Math.PI) / 180)}
          y1={32 + 4 * Math.sin((a * Math.PI) / 180)}
          x2={32 + 9 * Math.cos(((a + 25) * Math.PI) / 180)}
          y2={32 + 9 * Math.sin(((a + 25) * Math.PI) / 180)}
          stroke={accent}
          strokeWidth={1.8}
          strokeLinecap="round"
          opacity={0.85}
        />
      ))}
      {/* Cables */}
      <rect x={12} y={50} width={6} height={4} rx={1} fill="#4a505a" />
      <rect x={20} y={50} width={6} height={4} rx={1} fill="#4a505a" />
    </g>
  );
}

function CaseShape({ accent }: { accent: string }) {
  return (
    <g>
      {/* Torre vista de 3/4 */}
      <path
        d="M16 10 L46 10 L52 16 L52 54 L46 58 L16 58 Z"
        fill="#14141e"
        stroke={EDGE}
        strokeWidth={1.2}
      />
      <path d="M16 10 L46 10 L52 16 L22 16 Z" fill="#222730" />
      {/* Panel de vidrio */}
      <rect
        x={24}
        y={20}
        width={22}
        height={32}
        rx={2}
        fill="#0e1116"
        stroke={accent}
        strokeWidth={1}
        opacity={0.9}
      />
      {/* Componentes dentro del vidrio */}
      <rect x={27} y={24} width={16} height={4} rx={1} fill={accent} opacity={0.9} />
      <rect x={27} y={31} width={12} height={3} rx={1} fill={accent} opacity={0.5} />
      <circle cx={34} cy={44} r={4} fill="none" stroke={accent} strokeWidth={1.2} opacity={0.7} />
      {/* Glow inferior */}
      <rect x={16} y={54} width={36} height={2.5} fill={accent} opacity={0.8} />
    </g>
  );
}

function CoolerShape({ accent }: { accent: string }) {
  return (
    <g>
      {/* Torre de aletas */}
      {[14, 18, 22, 26, 30, 34, 38, 42].map((y) => (
        <rect key={y} x={22} y={y} width={20} height={2.4} rx={1} fill="#2f353e" />
      ))}
      {/* Heatpipes */}
      <path d="M26 46 C 26 14, 38 14, 38 46" fill="none" stroke="#9aa0a8" strokeWidth={2.4} />
      <path d="M32 46 C 32 18, 44 18, 44 46" fill="none" stroke="#9aa0a8" strokeWidth={2.4} />
      {/* Ventilador frontal: anillo + 5 palas curvas (estilo fan) */}
      <circle cx={32} cy={31} r={11.5} fill="#0e1116" stroke={accent} strokeWidth={1.4} />
      <circle
        cx={32}
        cy={31}
        r={10.6}
        fill="none"
        stroke={accent}
        strokeWidth={0.5}
        opacity={0.35}
      />
      {[0, 72, 144, 216, 288].map((a) => (
        <g key={a} transform={`rotate(${a} 32 31)`}>
          <path
            d="M32 31 L32.5 21.2 Q34.5 23.5 33.8 27.5 Q33.2 30.5 32 31 Z"
            fill={accent}
            opacity={0.8}
          />
          <path
            d="M32 31 L32.5 21.2 Q34.5 23.5 33.8 27.5 Q33.2 30.5 32 31 Z"
            fill="none"
            stroke="#ffffff"
            strokeWidth={0.35}
            opacity={0.35}
          />
        </g>
      ))}
      {/* Hub con pines */}
      <circle cx={32} cy={31} r={3.4} fill="#17171f" stroke={accent} strokeWidth={1.1} />
      <circle cx={32} cy={31} r={1.4} fill={accent} />
      {[45, 135, 225, 315].map((a) => (
        <circle
          key={a}
          cx={32 + 2.4 * Math.cos((a * Math.PI) / 180)}
          cy={31 + 2.4 * Math.sin((a * Math.PI) / 180)}
          r={0.45}
          fill={accent}
          opacity={0.8}
        />
      ))}
      {/* Base + clips */}
      <rect x={24} y={48} width={16} height={4} rx={1.5} fill={accent} opacity={0.9} />
    </g>
  );
}
