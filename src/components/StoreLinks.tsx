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
        let value: string;
        if (link.direct) {
          value = priceText ?? "Ver ficha";
        } else {
          value = priceText ? `Buscar · ref. ${priceText}` : "Buscar";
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
