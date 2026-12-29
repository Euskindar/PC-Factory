import { describe, expect, it } from "vitest";
import type { BuildSelection, Part } from "../types";
import { getCompatibilityChecks, requiredPsuWatts } from "../data/compatibility";

function part(base: Partial<Part> & Pick<Part, "id" | "name" | "category">): Part {
  return {
    brand: "Test",
    price: 100,
    image: "",
    accent: "#888888",
    highlights: [],
    ...base,
  };
}

const CPU_AM5 = part({
  id: "cpu-am5",
  name: "CPU AM5",
  category: "cpu",
  socket: "AM5",
  tdp: 120,
});

const CPU_LGA = part({
  id: "cpu-lga",
  name: "CPU LGA",
  category: "cpu",
  socket: "LGA1700",
  tdp: 125,
});

const MB_AM5_ATX = part({
  id: "mb-am5",
  name: "Placa AM5 ATX",
  category: "motherboard",
  socket: "AM5",
  ramType: "DDR5",
  formFactor: "ATX",
});

const MB_LGA_DDR5 = part({
  id: "mb-lga",
  name: "Placa LGA DDR5",
  category: "motherboard",
  socket: "LGA1700",
  ramType: "DDR5",
  formFactor: "ATX",
});

const RAM_DDR5 = part({
  id: "ram-ddr5",
  name: "RAM DDR5",
  category: "ram",
  ramType: "DDR5",
});

const RAM_DDR4 = part({
  id: "ram-ddr4",
  name: "RAM DDR4",
  category: "ram",
  ramType: "DDR4",
});

const GPU_320 = part({
  id: "gpu-320",
  name: "GPU 320",
  category: "gpu",
  length: 320,
  tdp: 300,
});

const GPU_357 = part({
  id: "gpu-357",
  name: "GPU 357",
  category: "gpu",
  length: 357,
  tdp: 300,
});

const CASE_ATX = part({
  id: "case-atx",
  name: "Caja ATX",
  category: "case",
  caseFormFactors: ["ATX", "mATX"],
  maxGpuLength: 350,
  maxCoolerHeight: 160,
});

const CASE_ITX = part({
  id: "case-itx",
  name: "Caja ITX",
  category: "case",
  caseFormFactors: ["ITX"],
  maxGpuLength: 320,
  maxCoolerHeight: 150,
});

const COOLER_AIR_150 = part({
  id: "cooler-air-150",
  name: "Disipador 150",
  category: "cooler",
  coolerType: "air",
  height: 150,
  supportedSockets: ["AM5"],
  tdpRating: 200,
});

const COOLER_AIR_165 = part({
  id: "cooler-air-165",
  name: "Disipador 165",
  category: "cooler",
  coolerType: "air",
  height: 165,
  supportedSockets: ["AM5"],
  tdpRating: 250,
});

const COOLER_AIO = part({
  id: "cooler-aio",
  name: "Refrigeración líquida",
  category: "cooler",
  coolerType: "aio",
  supportedSockets: ["AM5"],
  tdpRating: 250,
});

const PSU_750 = part({
  id: "psu-750",
  name: "Fuente 750",
  category: "psu",
  wattage: 750,
});

const PSU_450 = part({
  id: "psu-450",
  name: "Fuente 450",
  category: "psu",
  wattage: 450,
});

function fullCompatibleBuild(): BuildSelection {
  return {
    cpu: CPU_AM5,
    motherboard: MB_AM5_ATX,
    gpu: GPU_320,
    ram: RAM_DDR5,
    storage: part({ id: "ssd", name: "SSD", category: "storage" }),
    psu: PSU_750,
    case: CASE_ATX,
    cooler: COOLER_AIR_150,
  };
}

describe("getCompatibilityChecks", () => {
  it("devuelve los 6 checks pendientes en orden para una build vacía", () => {
    const checks = getCompatibilityChecks({});
    expect(checks.map((c) => c.id)).toEqual([
      "socket",
      "ram",
      "formFactor",
      "gpuLength",
      "coolerHeight",
      "psu",
    ]);
    expect(checks.map((c) => c.label)).toEqual([
      "Socket CPU",
      "Tipo de RAM",
      "Formato placa/chasis",
      "Largo de GPU",
      "Altura del disipador",
      "Margen de fuente",
    ]);
    expect(checks.every((c) => c.status === "pending")).toBe(true);
  });

  it("marca los 6 checks como ok en una build compatible", () => {
    const build = fullCompatibleBuild();
    const checks = getCompatibilityChecks(build);
    expect(checks.map((c) => c.status)).toEqual(["ok", "ok", "ok", "ok", "ok", "ok"]);
    expect(checks.map((c) => c.detail)).toEqual([
      "AM5 en CPU y placa",
      "DDR5 compatible",
      "ATX admitido por el chasis",
      "320 mm · máx. 350 mm",
      "150 mm · máx. 160 mm",
      `750 W · necesita ${requiredPsuWatts(build)} W`,
    ]);
  });

  it("detecta socket incompatible", () => {
    const build: BuildSelection = {
      ...fullCompatibleBuild(),
      cpu: CPU_LGA,
    };
    const socket = getCompatibilityChecks(build).find((c) => c.id === "socket")!;
    expect(socket.status).toBe("fail");
    expect(socket.detail).toContain("Socket LGA1700 no coincide con el AM5 de la placa base");
  });

  it("detecta tipo de RAM incompatible", () => {
    const build: BuildSelection = {
      ...fullCompatibleBuild(),
      ram: RAM_DDR4,
      motherboard: MB_LGA_DDR5,
      cpu: CPU_LGA,
    };
    const ram = getCompatibilityChecks(build).find((c) => c.id === "ram")!;
    expect(ram.status).toBe("fail");
    expect(ram.detail).toBe("Es DDR4 y la placa base solo admite DDR5");
  });

  it("detecta formato de placa incompatible con el chasis", () => {
    const build: BuildSelection = {
      ...fullCompatibleBuild(),
      case: CASE_ITX,
    };
    const form = getCompatibilityChecks(build).find((c) => c.id === "formFactor")!;
    expect(form.status).toBe("fail");
    expect(form.detail).toBe("Formato ATX no cabe en el chasis");
  });

  it("detecta GPU demasiado larga para el chasis", () => {
    const build: BuildSelection = {
      ...fullCompatibleBuild(),
      gpu: GPU_357,
      case: CASE_ITX,
    };
    const gpuLength = getCompatibilityChecks(build).find((c) => c.id === "gpuLength")!;
    expect(gpuLength.status).toBe("fail");
    expect(gpuLength.detail).toBe("Mide 357 mm y la caja admite GPUs hasta 320 mm");
  });

  it("detecta disipador de aire demasiado alto para el chasis", () => {
    const build: BuildSelection = {
      ...fullCompatibleBuild(),
      cooler: COOLER_AIR_165,
      case: CASE_ITX,
    };
    const cooler = getCompatibilityChecks(build).find((c) => c.id === "coolerHeight")!;
    expect(cooler.status).toBe("fail");
    expect(cooler.detail).toBe("Altura de 165 mm: la caja permite 150 mm");
  });

  it("detecta fuente insuficiente", () => {
    const build: BuildSelection = {
      ...fullCompatibleBuild(),
      psu: PSU_450,
    };
    const psu = getCompatibilityChecks(build).find((c) => c.id === "psu")!;
    expect(psu.status).toBe("fail");
    expect(psu.detail).toBe(
      `Potencia insuficiente: se recomiendan ${requiredPsuWatts(build)}W para esta build`,
    );
  });

  it("trata la refrigeración líquida como ok sin límite de altura", () => {
    const build: BuildSelection = {
      ...fullCompatibleBuild(),
      cooler: COOLER_AIO,
      case: CASE_ITX,
    };
    const cooler = getCompatibilityChecks(build).find((c) => c.id === "coolerHeight")!;
    expect(cooler.status).toBe("ok");
    expect(cooler.detail).toBe("Líquida · sin límite de altura");
  });

  it("deja el largo de GPU pendiente si la GPU custom no trae medidas", () => {
    const build: BuildSelection = {
      ...fullCompatibleBuild(),
      gpu: part({ id: "custom-gpu", name: "GPU custom", category: "gpu", isCustom: true }),
    };
    const gpuLength = getCompatibilityChecks(build).find((c) => c.id === "gpuLength")!;
    expect(gpuLength.status).toBe("pending");
    expect(gpuLength.detail).toBe("Sin medidas de longitud");
  });

  it("deja pendientes los checks dependientes si solo hay CPU", () => {
    const checks = getCompatibilityChecks({ cpu: CPU_AM5 });
    expect(checks.map((c) => c.status)).toEqual([
      "pending",
      "pending",
      "pending",
      "pending",
      "pending",
      "pending",
    ]);
    expect(checks[0].detail).toBe("Elige CPU y placa base");
    expect(checks[5].detail).toBe("Elige una fuente");
  });
});
