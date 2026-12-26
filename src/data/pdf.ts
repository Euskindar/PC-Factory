import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { BuildSelection, Part } from "../types";
import { ASSEMBLY_SERVICE, CATEGORY_LABELS, CATEGORY_ORDER } from "../types";
import { formatMoney, totalsByCurrency } from "./money";
import { bestOfferLink, isValidHttpUrl, partReferencePrice } from "./storeOffers";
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

const VERSION = "v0.9.5";

/** Fila del presupuesto, ya formateada y con su enlace de compra. */
export interface BudgetRow {
  category: string;
  name: string;
  /** Dominio de la tienda; "—" si la pieza no tiene enlace de compra. */
  store: string;
  detail: string;
  /** Precio ya formateado en su moneda. */
  price: string;
  /**
   * Enlace de compra: la ficha de la mejor oferta directa cuando el precio
   * efectivo viene de ella, o la pieza custom añadida por enlace.
   */
  url?: string;
}

/** Detalle compacto de una pieza; cae a sus highlights si no hay specs. */
function partSpec(part: Part): string {
  const bits: string[] = [];
  if (part.socket) bits.push(part.socket);
  if (part.cores) bits.push(part.cores + "C/" + part.threads + "T");
  if (part.tdp) bits.push(part.tdp + "W TDP");
  if (part.vram) bits.push(part.vram + " GB VRAM");
  if (part.length) bits.push(part.length + " mm");
  if (part.ramType) bits.push(part.ramType);
  if (part.ramSpeed) bits.push(part.ramSpeed);
  if (part.ramCapacity) bits.push(part.ramCapacity);
  if (part.storageCapacity) bits.push(part.storageCapacity);
  if (part.storageInterface) bits.push(part.storageInterface);
  if (part.wattage) bits.push(part.wattage + "W");
  if (part.formFactor) bits.push(part.formFactor);
  if (part.chipset) bits.push(part.chipset);
  if (part.coolerType) bits.push(part.coolerType === "aio" ? "AIO liquido" : "Aire");
  if (part.tdpRating) bits.push("hasta " + part.tdpRating + "W");
  return bits.length ? bits.join(" · ") : part.highlights.join(" · ");
}

/**
 * Enlace de compra de una fila del presupuesto:
 * - la mejor oferta directa con ficha, solo si el precio efectivo impreso
 *   (ya resuelto por `withPrice` al montar la build) coincide con la
 *   referencia: un override manual que la desplazó manda y ya no se enlaza
 *   una oferta cuyo importe no es el que se imprime;
 * - si no, la pieza custom conserva la ficha de su origen. Aquí el enlace
 *   denota procedencia (de dónde se sacó la pieza), NO la fuente del
 *   precio impreso: con un override manual el importe de la tienda y el
 *   que se imprime pueden diferir a propósito — la columna TIENDA indica
 *   dónde se consiguió la pieza, no quién fijó su precio.
 */
function purchaseLink(part: Part): { store: string; url: string } | undefined {
  if (part.price === partReferencePrice(part)) {
    const offer = bestOfferLink(part);
    if (offer) return { store: offer.host, url: offer.url };
  }
  // `source.url` se incrusta tal cual en `doc.link`: solo se enlaza si es
  // http(s). "" (alta manual sin enlace) conserva la tienda sin enlace.
  if (part.source) {
    return {
      store: part.source.store,
      url: isValidHttpUrl(part.source.url) ? part.source.url : "",
    };
  }
  return undefined;
}

/**
 * Filas del presupuesto, sin tocar jsPDF. Permite testear nombres,
 * tiendas, precios y enlaces sin renderizar el documento.
 */
export function buildBudgetRows(build: BuildSelection, assemblyService: boolean): BudgetRow[] {
  const rows: BudgetRow[] = [];

  for (const cat of CATEGORY_ORDER) {
    const part = build[cat];
    if (!part) continue; // La exportacion solo ocurre con build completa.
    const link = purchaseLink(part);
    rows.push({
      category: CATEGORY_LABELS[cat],
      name: part.name,
      store: link?.store ?? "—",
      detail: partSpec(part),
      price: formatMoney(part.price, part.currency),
      ...(link ? { url: link.url } : {}),
    });
  }

  if (assemblyService) {
    rows.push({
      category: "Servicios",
      name: ASSEMBLY_SERVICE.name,
      store: "—",
      detail: ASSEMBLY_SERVICE.description,
      price: formatMoney(ASSEMBLY_SERVICE.price),
    });
  }

  return rows;
}

/** Documento listo para inspeccionar en tests; sin descarga ni efectos. */
export function buildBudgetDocument(build: BuildSelection, assemblyService: boolean): jsPDF {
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

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentW = pageW - margin * 2;
  const tableTop = margin + 26 + 12;
  const money = (n: number, currency?: string) => formatMoney(n, currency);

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
      "Presupuesto de la build · generado el " + new Date().toLocaleDateString("es-ES"),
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

  const rows = buildBudgetRows(build, assemblyService);
  const body = rows.map((row) => [row.category, row.name, row.store, row.detail, row.price]);

  autoTable(doc, {
    head: [["CATEGORÍA", "COMPONENTE", "TIENDA", "DETALLE", "PRECIO"]],
    body,
    startY: tableTop,
    // Reserva sitio para el bloque de totales: sin esto, una tabla larga
    // termina al pie y los totales se van solos a una página nueva.
    margin: { top: tableTop, left: margin, right: margin, bottom: 60 },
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
      0: { cellWidth: 34, fontSize: 7, textColor: rgb.dim },
      1: { cellWidth: 54, fontStyle: "bold" },
      // 34 mm para que un dominio largo ("pccomponentes.com") quepa en una
      // linea a 7 pt sin partirse a mitad de palabra.
      2: { cellWidth: 34, fontSize: 7, textColor: rgb.dim },
      3: { cellWidth: "auto" },
      4: { cellWidth: 26, halign: "right", fontStyle: "bold" },
    },
    willDrawCell: (data) => {
      if (data.section === "body" && data.row.index % 2 === 1) {
        data.cell.styles.fillColor = rgb.zebra;
      }
      // Cualquier fila con enlace (oferta directa o ficha de una pieza custom)
      // pinta la tienda como enlace.
      if (data.section === "body" && data.column.index === 2) {
        if (rows[data.row.index]?.url) {
          data.cell.styles.textColor = rgb.accent;
          data.cell.styles.fontStyle = "bold";
        }
      }
    },
    didDrawCell: (data) => {
      // Toda la celda TIENDA es clicable: el PDF imprimible sigue
      // mostrando el dominio, así que el dato no se pierde al imprimir.
      if (data.section !== "body" || data.column.index !== 2) return;
      const url = rows[data.row.index]?.url;
      if (!url) return;
      doc.link(data.cell.x, data.cell.y, data.cell.width, data.cell.height, {
        url,
      });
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
  const totalRow = (label: string, value: number, strong: boolean, currency?: string) => {
    doc.setFont("helvetica", strong ? "bold" : "normal");
    doc.setFontSize(strong ? 11 : 9);
    doc.setTextColor(...(strong ? rgb.ink : rgb.dim));
    doc.text(label, labelX, y);
    doc.text(money(value, currency), valX, y, { align: "right" });
    y += strong ? 7 : 5.5;
  };

  // Un subtotal por moneda: si la build mezcla € y $, se imprimen dos
  // líneas en vez de sumarlos con un tipo de cambio inventado.
  const componentTotals = totalsByCurrency(build, false);
  for (const t of componentTotals) {
    totalRow("Subtotal componentes", t.total, false, t.currency);
  }
  if (assemblyService) {
    totalRow("Montaje de componentes", ASSEMBLY_SERVICE.price, false);
  }

  const grandTotals = totalsByCurrency(build, assemblyService);
  ensureRoom(14 + Math.max(0, grandTotals.length - 1) * 7);
  doc.setFillColor(...rgb.accentSoft);
  doc.roundedRect(margin, y - 4.5, contentW, 10, 2, 2, "F");
  doc.setDrawColor(...rgb.accent);
  doc.setLineWidth(0.6);
  doc.line(margin, y - 4.5, margin, y + 5.5);
  y += 0.5;
  for (const t of grandTotals) {
    totalRow(
      grandTotals.length > 1 ? "TOTAL (" + t.currency + ")" : "TOTAL",
      t.total,
      true,
      t.currency,
    );
  }

  return doc;
}

/** Descarga el presupuesto en PDF (envuelve al constructor puro). */
export async function exportBuildPdf(
  build: BuildSelection,
  assemblyService: boolean,
): Promise<void> {
  buildBudgetDocument(build, assemblyService).save("pc-factory-build.pdf");
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
