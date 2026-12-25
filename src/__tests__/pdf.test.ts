import { test, expect } from "vitest";
import type { jsPDF } from "jspdf";
import { buildBudgetDocument, buildBudgetRows } from "../data/pdf";
import { formatMoney } from "../data/money";
import { CATALOG } from "../data/catalog";
import { budgetTotal } from "../data/pricing";
import { ASSEMBLY_SERVICE, CATEGORY_LABELS, CATEGORY_ORDER } from "../types";
import type { BuildSelection, Part, PartCategory } from "../types";

/** Operaciones de texto de una pagina del PDF generado. */
function pageOps(doc: jsPDF, page: number): string {
  const pages = (doc.internal as unknown as { pages: Record<number, string[]> }).pages;
  return (pages[page] ?? []).join("\n");
}

function fullBuild(mutate?: (cat: PartCategory, part: Part) => Part): BuildSelection {
  const build: BuildSelection = {};
  for (const cat of CATEGORY_ORDER) {
    const part = CATALOG.find((p) => p.category === cat);
    expect(part, "falta una pieza de " + cat + " en el catalogo").toBeDefined();
    build[cat] = mutate ? mutate(cat, part!) : part!;
  }
  return build;
}

test("el presupuesto es A4, incluye todas las categorias y el total", () => {
  const build = fullBuild();
  const doc = buildBudgetDocument(build, true);

  expect(doc.internal.pageSize.getWidth()).toBeCloseTo(210);
  expect(doc.internal.pageSize.getHeight()).toBeCloseTo(297);
  expect(doc.getNumberOfPages()).toBe(1);

  const page = pageOps(doc, 1);
  expect(page).toContain("PC FACTORY");
  expect(page).toContain("CATEGOR");
  expect(page).toContain("COMPONENTE");
  expect(page).toContain("PRECIO");
  for (const cat of CATEGORY_ORDER) {
    expect(page).toContain(CATEGORY_LABELS[cat]);
  }
  expect(page).toContain(ASSEMBLY_SERVICE.name);
  expect(page).toContain("Subtotal componentes");
  expect(page).toContain("TOTAL");
  // El símbolo € viaja como `\200` en el flujo WinAnsi de jsPDF: se
  // comprueba el importe y el formato en `money.test.ts`.
  expect(page).toContain(formatMoney(budgetTotal(build, true)).replace(" €", ""));
});

test("sin servicio de montaje no aparece la fila ni el cargo", () => {
  const build = fullBuild();
  const doc = buildBudgetDocument(build, false);
  const page = pageOps(doc, 1);

  expect(page).not.toContain(ASSEMBLY_SERVICE.name);
  expect(page).not.toContain("Montaje de componentes");
  expect(page).toContain(formatMoney(budgetTotal(build, false)).replace(" €", ""));
});

test("las filas custom llevan su tienda y el enlace de origen", () => {
  const build = fullBuild();
  build.gpu = {
    ...build.gpu!,
    name: "GPU de tienda",
    price: 1699.95,
    currency: "EUR",
    isCustom: true,
    source: {
      url: "https://www.coolmod.com/msi-rtx-5070-ti",
      store: "coolmod.com",
      fetchedAt: "2026-12-07T00:00:00.000Z",
      confidence: "json-ld",
      priceText: "1.699,95 €",
    },
  };

  const rows = buildBudgetRows(build, true);
  const gpuRow = rows.find((r) => r.category === CATEGORY_LABELS.gpu);
  const cpuRow = rows.find((r) => r.category === CATEGORY_LABELS.cpu);

  expect(gpuRow?.store).toBe("coolmod.com");
  expect(gpuRow?.url).toBe("https://www.coolmod.com/msi-rtx-5070-ti");
  expect(gpuRow?.price).toBe("1.699,95 €");

  // Una pieza cuyo precio impreso no es su referencia (aquí, base 479
  // frente a la oferta de 419,99 del catalogo) tampoco enlaza: el enlace
  // solo acompana al importe que se imprime.
  expect(cpuRow?.store).toBe("—");
  expect(cpuRow?.url).toBeUndefined();

  // La fila de servicios tampoco.
  const service = rows[rows.length - 1];
  expect(service?.category).toBe("Servicios");
  expect(service?.url).toBeUndefined();

  // Y el PDF lo pinta.
  const page = pageOps(buildBudgetDocument(build, true), 1);
  expect(page).toContain("TIENDA");
  expect(page).toContain("coolmod.com");
  expect(page).toContain("1.699,95");
});

test("una ficha custom con URL no http(s) se imprime con tienda pero sin enlace", () => {
  const build = fullBuild();
  build.gpu = {
    ...build.gpu!,
    name: "GPU con enlace inseguro",
    price: 100,
    currency: "EUR",
    isCustom: true,
    source: {
      url: "javascript:alert(1)",
      store: "tienda-mala",
      fetchedAt: "2026-12-19T00:00:00.000Z",
      confidence: "manual",
    },
  };

  const rows = buildBudgetRows(build, true);
  const gpuRow = rows.find((r) => r.category === CATEGORY_LABELS.gpu);
  // La tienda se conserva (se pinta como texto); el enlace no llega a
  // `doc.link` porque no es http(s).
  expect(gpuRow?.store).toBe("tienda-mala");
  expect(gpuRow?.url).toBe("");
});

test("la mejor oferta directa con ficha se enlaza cuando es el precio efectivo", () => {
  const build = fullBuild();
  // La build real pasa por `withPrice`: el precio efectivo de la pieza es
  // la oferta más barata; aquí se reproduce sobre una pieza sintética.
  build.gpu = {
    ...build.gpu!,
    price: 149.94,
    offers: {
      pccomponentes: {
        price: 149.94,
        url: "https://www.pccomponentes.com/ficha-producto",
        checkedAt: "2026-12-19",
        source: "manual",
      },
      coolmod: { price: 159 },
    },
  };

  const rows = buildBudgetRows(build, false);
  const gpuRow = rows.find((r) => r.category === CATEGORY_LABELS.gpu);

  expect(gpuRow?.store).toBe("pccomponentes.com");
  expect(gpuRow?.url).toBe("https://www.pccomponentes.com/ficha-producto");
  expect(gpuRow?.price).toBe(formatMoney(149.94));

  // El documento pinta el dominio de la oferta en la columna TIENDA.
  const page = pageOps(buildBudgetDocument(build, false), 1);
  expect(page).toContain("pccomponentes.com");
});

test("sin ficha de oferta, con override o sin oferta no hay enlace", () => {
  const build = fullBuild();
  const gpuRow = () =>
    buildBudgetRows(build, false).find((r) => r.category === CATEGORY_LABELS.gpu);

  // Oferta solo de búsqueda (sin URL): no hay ficha que enlazar.
  build.gpu = { ...build.gpu!, price: 159, offers: { coolmod: { price: 159 } } };
  expect(gpuRow()?.store).toBe("—");
  expect(gpuRow()?.url).toBeUndefined();

  // Override manual que desplaza la oferta: no se enlaza una oferta cuyo
  // importe no es el que se imprime.
  build.gpu = {
    ...build.gpu!,
    price: 200,
    offers: { pccomponentes: { price: 149.94, url: "https://www.pccomponentes.com/ficha" } },
  };
  expect(gpuRow()?.store).toBe("—");
  expect(gpuRow()?.url).toBeUndefined();

  // Pieza estimada (sin ofertas): guion, como hasta ahora.
  build.gpu = { ...build.gpu!, offers: undefined };
  expect(gpuRow()?.store).toBe("—");
  expect(gpuRow()?.url).toBeUndefined();
});

test("pagina multiples repiten cabecera y pie, y el total queda en la ultima", () => {
  const longName = "Componente con un nombre deliberadamente largo ".repeat(12);
  const build = fullBuild((_cat, part) => ({ ...part, name: longName }));
  const doc = buildBudgetDocument(build, true);

  expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  for (let page = 1; page <= doc.getNumberOfPages(); page++) {
    expect(pageOps(doc, page)).toContain("PC FACTORY");
    expect(pageOps(doc, page)).toContain("CATEGOR");
    expect(pageOps(doc, page)).toContain("COMPONENTE");
    expect(pageOps(doc, page)).toContain("Proyecto de demostracion");
  }
  expect(pageOps(doc, doc.getNumberOfPages())).toContain("TOTAL");
});
