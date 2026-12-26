/**
 * Marca reconocida en el título de un producto.
 *
 * El orden importa. Primero los fabricantes de la tarjeta o del equipo
 * (ASUS, MSI, Gigabyte…), después el fabricante del chip (NVIDIA, AMD,
 * Intel): una «ASUS TUF RTX 5070» es de ASUS aunque el chip sea NVIDIA,
 * y una «MSI GeForce RTX» es de MSI.
 *
 * Se devuelve el nombre que se pinta en la miniatura, ya corto. Si no hay
 * coincidencia devuelve `undefined` y la miniatura se queda con el icono
 * de la categoría sin etiqueta.
 */
const BRANDS: Array<[display: string, pattern: RegExp]> = [
  ["ASUS", /\basus\b|\btuf gaming\b|\brog\b/i],
  ["MSI", /\bmsi\b|\bventus\b|\bmpg\b|\bmag\b/i],
  ["Gigabyte", /\bgigabyte\b|\baorus\b/i],
  ["ASRock", /\basrock\b|\btaichi\b/i],
  ["Sapphire", /\bsapphire\b|\bnitro\+/i],
  ["PowerColor", /\bpowercolor\b|\bred devil\b/i],
  ["XFX", /\bxfx\b/i],
  ["Zotac", /\bzotac\b/i],
  ["Palit", /\bpalit\b|\bgainward\b/i],
  ["PNY", /\bpny\b/i],
  ["Inno3D", /\binno3d\b/i],
  ["EVGA", /\bevga\b/i],
  ["Corsair", /\bcorsair\b/i],
  ["Kingston", /\bkingston\b|\bfury\b|\brenegade\b/i],
  ["G.Skill", /\bg\.?\s?skill\b|\btrident\b|\bripjaws\b/i],
  ["TeamGroup", /\bteamgroup\b|\bteam group\b|\bt-force\b|\bt-create\b/i],
  ["Patriot", /\bpatriot\b|\bviper\b/i],
  ["ADATA", /\badata\b|\bxpg\b/i],
  ["Crucial", /\bcrucial\b|\bballistix\b/i],
  ["Samsung", /\bsamsung\b/i],
  ["WD", /\bwestern digital\b|\bwd\b/i],
  ["Seagate", /\bseagate\b|\bbarracuda\b|\bfirecuda\b|\bironwolf\b/i],
  ["SanDisk", /\bsandisk\b/i],
  ["Lexar", /\blexar\b/i],
  ["Kioxia", /\bkioxia\b/i],
  ["Toshiba", /\btoshiba\b/i],
  ["Seasonic", /\bseasonic\b/i],
  ["be quiet!", /\bbe\s?quiet\b/i],
  ["Thermaltake", /\bthermaltake\b|\btoughpower\b/i],
  ["Cooler Master", /\bcooler\s?master\b|\bhyper 212\b/i],
  ["NZXT", /\bnzxt\b|\bkraken\b/i],
  ["Lian Li", /\blian\s?li\b/i],
  ["Fractal", /\bfractal\b/i],
  ["Phanteks", /\bphanteks\b/i],
  ["Noctua", /\bnoctua\b/i],
  ["Arctic", /\barctic\b/i],
  ["Deepcool", /\bdeepcool\b/i],
  ["Thermalright", /\bthermalright\b/i],
  ["Montech", /\bmontech\b/i],
  ["Mars Gaming", /\bmars gaming\b/i],
  ["Nox", /\bnox\b/i],
  ["Forgeon", /\bforgeon\b/i],
  ["Tempest", /\btempest\b/i],
  ["Krom", /\bkrom\b/i],
  ["Newskill", /\bnewskill\b/i],
  ["Aerocool", /\baerocool\b/i],
  ["HP", /\bhp\b/i],
  ["Dell", /\bdell\b|\balienware\b/i],
  ["Lenovo", /\blenovo\b|\blegion\b|\bloq\b/i],
  ["Acer", /\bacer\b|\bpredator\b/i],
  ["Apple", /\bapple\b|\bmacbook\b/i],
  ["Razer", /\brazer\b/i],
  ["Logitech", /\blogitech\b/i],
  ["HyperX", /\bhyperx\b/i],
  ["SteelSeries", /\bsteelseries\b/i],
  // Fabricantes de chip al final: solo ganan si no hay marca de tarjeta.
  ["AMD", /\bamd\b|\bryzen\b|\bthreadripper\b|\bathlon\b|\bepyc\b|\bradeon\b/i],
  ["NVIDIA", /\bnvidia\b|\bgeforce\b|\brtx\b|\bgtx\b/i],
  [
    "Intel",
    /\bintel\b|\bcore\s?i[3579]\b|\bcore\s?ultra\b|\bxeon\b|\bpentium\b|\bceleron\b|\barc\s?a\d{3}\b/i,
  ],
];

/** Marca detectada en un texto libre (título de la ficha). */
export function detectBrand(text: string | undefined): string | undefined {
  if (!text) return undefined;
  return BRANDS.find(([, pattern]) => pattern.test(text))?.[0];
}

/**
 * Texto válido para la etiqueta de la miniatura. Se descarta lo que no es
 * una marca (una URL, un dominio de tienda, espacios) para no pintar
 * «COOLMOD.COM» debajo del icono.
 */
export function brandLabel(text: string | undefined): string | undefined {
  const value = text?.trim();
  if (!value || value.includes(".") || value.length > 24) return undefined;
  return value.toUpperCase();
}
