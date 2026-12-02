import { jsPDF } from "jspdf";
import type { BuildSelection } from "../types";
import {
  ASSEMBLY_SERVICE,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
} from "../types";
import { budgetTotal, partsTotal } from "./pricing";

const C = {
  ink: "#1c1c26",
  dim: "#6b6b80",
  faint: "#9a9ab0",
  line: "#e2e2ec",
  accent: "#8b5cf6",
  accentSoft: "#efeafe",
  headBg: "#f5f5fa",
  zebra: "#fafafd",
};

/**
 * Genera un PDF limpio con la build completa:
 * cada componente con su precio y el total del presupuesto
 * (incluido el servicio de montaje si está activo).
 */
export async function exportBuildPdf(
  build: BuildSelection,
  assemblyService: boolean,
): Promise<void> {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth(); // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  const margin = 16;
  const contentW = pageW - margin * 2;

  const money = (n: number) => `$${n.toLocaleString("en-US")}`;
  let zebra = false;

  /* ── Cabecera ── */
  doc.setFillColor(...hexToRgb(C.accentSoft));
  doc.roundedRect(margin, margin, contentW, 26, 3, 3, "F");
  doc.setDrawColor(...hexToRgb(C.accent));
  doc.setLineWidth(0.6);
  doc.line(margin, margin, margin, margin + 26);

  doc.setFont("helvetica", "bold");
  doc.setTextColor(...hexToRgb(C.ink));
  doc.setFontSize(16);
  doc.text("PC FACTORY", margin + 8, margin + 11);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...hexToRgb(C.dim));
  doc.text(
    "Presupuesto de la build · generado el " +
      new Date().toLocaleDateString("es-ES"),
    margin + 8,
    margin + 18,
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...hexToRgb(C.accent));
  doc.text("v0.5", margin + contentW - 8, margin + 11, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...hexToRgb(C.faint));
  doc.text("PCFactory.app", margin + contentW - 8, margin + 18, {
    align: "right",
  });

  /* ── Tabla ── */
  let y = margin + 26 + 12;

  const colCat = margin + 8;
  const colName = colCat + 42;
  const colSpecs = colName + 80;
  const colPriceX = margin + contentW - 8; // alineado a la derecha
  const textW = contentW - 8 - 118; // ancho aprox. para nombre/detalle

  // Cabecera de columna
  doc.setFillColor(...hexToRgb(C.headBg));
  doc.roundedRect(margin, y, contentW, 9, 1.5, 1.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...hexToRgb(C.dim));
  doc.text("CATEGORÍA", colCat, y + 5.8);
  doc.text("COMPONENTE", colName, y + 5.8);
  doc.text("DETALLE", colSpecs, y + 5.8);
  doc.text("PRECIO", colPriceX, y + 5.8, { align: "right" });
  y += 13;

  const row = (
    label: string,
    name: string,
    detail: string,
    price: number,
    strong = false,
  ) => {
    const lineH = 4.6;
    const detailLines = doc.splitTextToSize(detail, textW) as string[];
    const nameLines = doc.splitTextToSize(name, textW) as string[];
    const nameMax = Math.min(nameLines.length, 2);
    const detailMax = Math.min(detailLines.length, 3);
    const rowH = Math.max(2 * lineH, detailMax * lineH, nameMax * lineH) + 4.4;

    if (zebra) {
      doc.setFillColor(...hexToRgb(C.zebra));
      doc.rect(margin + 1, y, contentW - 2, rowH, "F");
    }
    zebra = !zebra;

    doc.setDrawColor(...hexToRgb(C.line));
    doc.setLineWidth(0.2);
    doc.line(margin, y, margin + contentW, y);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...hexToRgb(C.faint));
    doc.text(label.toUpperCase(), colCat, y + 5.5);

    doc.setFont("helvetica", strong ? "bold" : "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...hexToRgb(C.ink));
    doc.text(nameLines.slice(0, 2).join("\n"), colName, y + 5.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...hexToRgb(C.dim));
    doc.text(detailLines.slice(0, 3).join("\n"), colSpecs, y + 5.5);

    doc.setFont("helvetica", strong ? "bold" : "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...hexToRgb(C.ink));
    doc.text(money(price), colPriceX, y + 5.5, { align: "right" });

    y += rowH;
  };

  const spec = (cat: (typeof CATEGORY_ORDER)[number]) => {
    const p = build[cat];
    if (!p) return "—";
    const bits: string[] = [];
    if (p.socket) bits.push(p.socket);
    if (p.cores) bits.push(`${p.cores}C/${p.threads}T`);
    if (p.tdp) bits.push(`${p.tdp}W TDP`);
    if (p.vram) bits.push(`${p.vram} GB VRAM`);
    if (p.length) bits.push(`${p.length} mm`);
    if (p.ramType) bits.push(p.ramType);
    if (p.ramSpeed) bits.push(p.ramSpeed);
    if (p.ramCapacity) bits.push(p.ramCapacity);
    if (p.storageCapacity) bits.push(p.storageCapacity);
    if (p.storageInterface) bits.push(p.storageInterface);
    if (p.wattage) bits.push(`${p.wattage}W`);
    if (p.formFactor) bits.push(p.formFactor);
    if (p.chipset) bits.push(p.chipset);
    if (p.coolerType) bits.push(p.coolerType === "aio" ? "AIO líquido" : "Aire");
    if (p.tdpRating) bits.push(`hasta ${p.tdpRating}W`);
    return bits.length ? bits.join(" · ") : p.highlights.join(" · ");
  };

  for (const cat of CATEGORY_ORDER) {
    const part = build[cat];
    if (!part) continue; // La exportación solo ocurre con build completa.
    row(CATEGORY_LABELS[cat], part.name, spec(cat), part.price);
  }

  if (assemblyService) {
    row(
      "Servicios",
      ASSEMBLY_SERVICE.name,
      ASSEMBLY_SERVICE.description,
      ASSEMBLY_SERVICE.price,
    );
  }

  /* ── Totales ── */
  y += 2;
  doc.setDrawColor(...hexToRgb(C.line));
  doc.setLineWidth(0.3);
  doc.line(margin, y, margin + contentW, y);
  y += 7;

  const labelX = colName;
  const valX = colPriceX;

  const totalRow = (label: string, value: number, strong: boolean) => {
    doc.setFont("helvetica", strong ? "bold" : "normal");
    doc.setFontSize(strong ? 11 : 9);
    doc.setTextColor(...hexToRgb(strong ? C.ink : C.dim));
    doc.text(label, labelX, y);
    doc.text(money(value), valX, y, { align: "right" });
    y += strong ? 7 : 5.5;
  };

  totalRow("Subtotal componentes", partsTotal(build), false);
  if (assemblyService) {
    totalRow("Montaje de componentes", ASSEMBLY_SERVICE.price, false);
  }

  // Fondo del total
  doc.setFillColor(...hexToRgb(C.accentSoft));
  doc.roundedRect(margin, y - 4.5, contentW, 10, 2, 2, "F");
  doc.setDrawColor(...hexToRgb(C.accent));
  doc.setLineWidth(0.6);
  doc.line(margin, y - 4.5, margin, y + 5.5);
  y += 0.5;
  totalRow("TOTAL", budgetTotal(build, assemblyService), true);

  /* ── Pie de página ── */
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(...hexToRgb(C.faint));
  // Nota: jsPDF usa WinAnsiEncoding; el guion largo U+2014 se mapea a
  // 0x97 (viñeta), por lo que aquí se usa guion corto "-".
  doc.text(
    "PC Factory · Proyecto de demostración - precios y rendimientos orientativos.",
    margin,
    pageH - 10,
  );

  doc.save("pc-factory-build.pdf");
}

/** Convierte "#rrggbb" a [r, g, b] para la API de jsPDF. */
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}
