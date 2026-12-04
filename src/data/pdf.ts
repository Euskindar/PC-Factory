import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { BuildSelection } from "../types";
import {
  ASSEMBLY_SERVICE,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
} from "../types";
import { budgetTotal, partsTotal } from "./pricing";
import { getPdfTokens } from "./pdfTokens";

/**
 * Genera el presupuesto de la build en un PDF A4.
 *
 * La tabla se compone con jspdf-autotable (MIT): columnas declarativas,
 * salto de linea en celdas y paginacion automatica. La cabecera, la zebra
 * y los totales se dibujan con jsPDF para conservar el estilo original.
 * Los colores vienen de los tokens CSS de la app (src/data/pdfTokens.ts).
 */

/** jsPDF no declara el campo que añade el plugin de autotable. */
type BudgetDoc = jsPDF & { lastAutoTable?: { finalY: number } };

const VERSION = "v0.8";

/** Documento listo para inspeccionar en tests; sin descarga ni efectos. */
export function buildBudgetDocument(
  build: BuildSelection,
  assemblyService: boolean,
): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" }) as BudgetDoc;
  const tokens = getPdfTokens();
  const rgb = {
    accent: hexToRgb(tokens.accent),
    accentSoft: hexToRgb(tokens.accentSoft),
    ink: hexToRgb(tokens.ink),
    dim: hexToRgb(tokens.dim),
    faint: hexToRgb(tokens.faint),
    line: hexToRgb(tokens.line),
    headBg: hexToRgb(tokens.headBg),
    zebra: hexToRgb(tokens.zebra),
  };

  const pageW = doc.internal.pageSize.getWidth(); // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  const margin = 16;
  const contentW = pageW - margin * 2;
  const tableTop = margin + 26 + 12;
  const money = (n: number) => "$" + n.toLocaleString("en-US");

  /** Cabecera y pie: se repiten en todas las paginas del presupuesto. */
  const drawChrome = (page: number) => {
    doc.setPage(page);

    doc.setFillColor(...rgb.accentSoft);
    doc.roundedRect(margin, margin, contentW, 26, 3, 3, "F");
    doc.setDrawColor(...rgb.accent);
    doc.setLineWidth(0.6);
    doc.line(margin, margin, margin, margin + 26);

    doc.setFont("helvetica", "bold");
    doc.setTextColor(...rgb.ink);
    doc.setFontSize(16);
    doc.text("PC FACTORY", margin + 8, margin + 11);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...rgb.dim);
    doc.text(
      "Presupuesto de la build · generado el " +
        new Date().toLocaleDateString("es-ES"),
      margin + 8,
      margin + 18,
    );

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...rgb.accent);
    doc.text(VERSION, margin + contentW - 8, margin + 11, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...rgb.faint);
    doc.text("PCFactory.app", margin + contentW - 8, margin + 18, {
      align: "right",
    });

    doc.setFontSize(7);
    // jsPDF usa WinAnsiEncoding: el guion largo (U+2014) se mapea a viñeta.
    doc.text(
      "PC Factory · Proyecto de demostracion - precios y rendimientos orientativos.",
      margin,
      pageH - 10,
    );
  };

  const spec = (cat: (typeof CATEGORY_ORDER)[number]) => {
    const p = build[cat];
    if (!p) return "—";
    const bits: string[] = [];
    if (p.socket) bits.push(p.socket);
    if (p.cores) bits.push(p.cores + "C/" + p.threads + "T");
    if (p.tdp) bits.push(p.tdp + "W TDP");
    if (p.vram) bits.push(p.vram + " GB VRAM");
    if (p.length) bits.push(p.length + " mm");
    if (p.ramType) bits.push(p.ramType);
    if (p.ramSpeed) bits.push(p.ramSpeed);
    if (p.ramCapacity) bits.push(p.ramCapacity);
    if (p.storageCapacity) bits.push(p.storageCapacity);
    if (p.storageInterface) bits.push(p.storageInterface);
    if (p.wattage) bits.push(p.wattage + "W");
    if (p.formFactor) bits.push(p.formFactor);
    if (p.chipset) bits.push(p.chipset);
    if (p.coolerType) bits.push(p.coolerType === "aio" ? "AIO liquido" : "Aire");
    if (p.tdpRating) bits.push("hasta " + p.tdpRating + "W");
    return bits.length ? bits.join(" · ") : p.highlights.join(" · ");
  };

  const body: string[][] = [];
  for (const cat of CATEGORY_ORDER) {
    const part = build[cat];
    if (!part) continue; // La exportacion solo ocurre con build completa.
    body.push([CATEGORY_LABELS[cat], part.name, spec(cat), money(part.price)]);
  }
  if (assemblyService) {
    body.push([
      "Servicios",
      ASSEMBLY_SERVICE.name,
      ASSEMBLY_SERVICE.description,
      money(ASSEMBLY_SERVICE.price),
    ]);
  }

  autoTable(doc, {
    head: [["CATEGORÍA", "COMPONENTE", "DETALLE", "PRECIO"]],
    body,
    startY: tableTop,
    margin: { top: tableTop, left: margin, right: margin, bottom: 22 },
    theme: "plain",
    tableWidth: contentW,
    showHead: "everyPage",
    // Evita que una fila larga se corte a mitad de pagina.
    rowPageBreak: "avoid",
    styles: {
      font: "helvetica",
      fontSize: 8,
      textColor: rgb.ink,
      lineColor: rgb.line,
      lineWidth: { bottom: 0.2 },
      cellPadding: { top: 3, right: 4, bottom: 3, left: 4 },
      overflow: "linebreak",
      valign: "top",
    },
    headStyles: {
      fillColor: rgb.headBg,
      textColor: rgb.dim,
      fontStyle: "bold",
      fontSize: 7.5,
      lineWidth: { bottom: 0.3 },
      cellPadding: { top: 4, right: 4, bottom: 4, left: 4 },
    },
    columnStyles: {
      0: { cellWidth: 40, fontSize: 7, textColor: rgb.dim },
      1: { cellWidth: 66, fontStyle: "bold" },
      2: { cellWidth: "auto" },
      3: { cellWidth: 28, halign: "right", fontStyle: "bold" },
    },
    willDrawCell: (data) => {
      if (data.section === "body" && data.row.index % 2 === 1) {
        data.cell.styles.fillColor = rgb.zebra;
      }
    },
    didDrawPage: (data) => drawChrome(data.pageNumber),
  });

  let y = (doc.lastAutoTable?.finalY ?? tableTop) + 6;
  doc.setPage(doc.getNumberOfPages());

  /** Abre una pagina nueva si el bloque de totales no cabe. */
  const ensureRoom = (height: number) => {
    if (y + height <= pageH - 22) return;
    doc.addPage();
    drawChrome(doc.getNumberOfPages());
    y = tableTop;
  };

  ensureRoom(12);
  doc.setDrawColor(...rgb.line);
  doc.setLineWidth(0.3);
  doc.line(margin, y, margin + contentW, y);
  y += 7;

  const labelX = margin + 50;
  const valX = margin + contentW - 8;
  const totalRow = (label: string, value: number, strong: boolean) => {
    doc.setFont("helvetica", strong ? "bold" : "normal");
    doc.setFontSize(strong ? 11 : 9);
    doc.setTextColor(...(strong ? rgb.ink : rgb.dim));
    doc.text(label, labelX, y);
    doc.text(money(value), valX, y, { align: "right" });
    y += strong ? 7 : 5.5;
  };

  totalRow("Subtotal componentes", partsTotal(build), false);
  if (assemblyService) {
    totalRow("Montaje de componentes", ASSEMBLY_SERVICE.price, false);
  }

  ensureRoom(14);
  doc.setFillColor(...rgb.accentSoft);
  doc.roundedRect(margin, y - 4.5, contentW, 10, 2, 2, "F");
  doc.setDrawColor(...rgb.accent);
  doc.setLineWidth(0.6);
  doc.line(margin, y - 4.5, margin, y + 5.5);
  y += 0.5;
  totalRow("TOTAL", budgetTotal(build, assemblyService), true);

  return doc;
}

/** Descarga el presupuesto en PDF (envuelve al constructor puro). */
export async function exportBuildPdf(
  build: BuildSelection,
  assemblyService: boolean,
): Promise<void> {
  buildBudgetDocument(build, assemblyService).save("pc-factory-build.pdf");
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
