import type { Part } from "../types";
import { formatMoney } from "../data/money";
import { storeLinks } from "../data/storeOffers";

interface StoreLinksProps {
  part: Part;
}

/**
 * Lupa decorativa de los enlaces de búsqueda: no aporta texto al lector de
 * pantalla (el nombre accesible del enlace vive en su aria-label) y hereda
 * el color del contenedor del valor vía currentColor (`--accent-soft` en
 * `.pf-store-link-value`, ligado a los temas).
 */
function SearchIcon() {
  return (
    <svg
      className="pf-store-link-search-icon"
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

/**
 * Enlaces de compra y búsqueda de una pieza seleccionada.
 *
 * Cada tienda conocida ocupa un enlace: ficha directa si la oferta (o la
 * pieza custom) trae URL, o búsqueda en la tienda en caso contrario. La
 * oferta más barata solo se destaca cuando compite con otra en la misma
 * moneda; el estado se anuncia también con texto, no solo con color.
 */
export function StoreLinks({ part }: StoreLinksProps) {
  const links = storeLinks(part);

  return (
    <ul className="pf-store-links" aria-label={`Tiendas para ${part.name}`}>
      {links.map((link) => {
        const priceText =
          link.price === null ? null : formatMoney(link.price, link.currency ?? part.currency);
        let value: string;
        if (link.direct) {
          value = priceText ?? "Ver ficha";
        } else {
          // La búsqueda sustituye el texto «Buscar» por la lupa de SearchIcon;
          // solo se conserva la referencia de precio, si existe (sin el punto
          // separador antiguo, que delimitaba «Buscar» y «ref.»).
          value = priceText ? `ref. ${priceText}` : "";
        }
        const bestSuffix = link.best ? " (más barato)" : "";
        // Cláusula de precio del nombre accesible: «por X» en una ficha
        // directa, «precio de referencia X» en una búsqueda.
        let priceClause = "";
        if (priceText) {
          priceClause = link.direct ? ` por ${priceText}` : `; precio de referencia ${priceText}`;
        }
        const verb = link.direct ? "Ver" : "Buscar";
        const accessibleName = `${verb} ${part.name} en ${link.label}${priceClause}${bestSuffix}`;

        return (
          <li key={link.store} className="pf-store-item">
            <a
              className={`pf-store-link ${link.best ? "pf-store-link-best" : ""}`}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={accessibleName}
              title={accessibleName}
            >
              <span className="pf-store-link-name">{link.label}</span>
              <span className="pf-store-link-value">
                {!link.direct && <SearchIcon />}
                {value}
              </span>
              {link.best && (
                <span className="pf-store-link-best-tag" aria-hidden="true">
                  Más barato
                </span>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
