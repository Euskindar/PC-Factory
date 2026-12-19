import type { Part } from "../types";
import { formatMoney } from "../data/money";
import { storeLinks } from "../data/storeOffers";

interface StoreLinksProps {
  part: Part;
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
        const value = link.direct
          ? (priceText ?? "Ver ficha")
          : priceText
            ? `Buscar · ref. ${priceText}`
            : "Buscar";
        const bestSuffix = link.best ? " (más barato)" : "";
        const accessibleName = link.direct
          ? priceText
            ? `Ver ${part.name} en ${link.label} por ${priceText}${bestSuffix}`
            : `Ver ${part.name} en ${link.label}${bestSuffix}`
          : priceText
            ? `Buscar ${part.name} en ${link.label}; precio de referencia ${priceText}${bestSuffix}`
            : `Buscar ${part.name} en ${link.label}${bestSuffix}`;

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
              <span className="pf-store-link-value">{value}</span>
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
