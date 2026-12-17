# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Técnicos de tienda y ensambladores profesionales que preparan configuraciones y presupuestos para clientes. Lo usan en la consulta o en la propia tienda, con el cliente delante o a distancia, y necesitan cerrar una build compatible y un presupuesto presentable en la misma sesión. El entusiasta particular puede usarla, pero no es el usuario que define las prioridades.

## Product Purpose

Configurador de PCs que garantiza la compatibilidad de las piezas en tiempo real, calcula totales multi-moneda y consumo eléctrico, y exporta un presupuesto en PDF. Su éxito es que un técnico produzca un presupuesto válido y presentable en minutos, sin cuentas ni backend.

## Positioning

Un único flujo 100% en el navegador: reglas de compatibilidad en vivo, datos reales de TechPowerUp (CPU/GPU/SSD) con catálogo curado de respaldo, precios editables por moneda, piezas añadidas por enlace de tienda y PDF vectorial. Ningún competidor cercano reúne compatibilidad, presupuesto y exportación sin registro.

## Operating Context

Se usa en navegador durante una consulta de venta o montaje. La configuración vive en localStorage (PWA instalable) y el PDF se comparte con el cliente para aprobar el presupuesto. Las piezas pueden llegar del catálogo, de TechPowerUp o pegando la URL de una tienda (Amazon, Coolmod, PcComponentes…), y el precio siempre se puede corregir a mano sin convertir moneda.

## Capabilities and Constraints

- 8 categorías: CPU, placa base, GPU, RAM, almacenamiento, fuente, chasis y refrigeración.
- Motor de compatibilidad en vivo con motivo explícito; las piezas incompatibles se bloquean y se ordenan al final.
- Datos híbridos: TPU para CPU/GPU/SSD con fallback al catálogo local; catálogo curado para el resto.
- Totales agrupados por moneda (sin conversión), consumo en vatios y validación de la fuente; servicio de montaje opcional.
- Exportación PDF vectorial del desglose completo.
- Restricción dura: 100% cliente, sin backend ni cuentas; persistencia en localStorage.
- Idioma único: español.

## Brand Commitments

- Nombre: PC Factory.
- Idioma de producto: español.
- Identidad visual vigente: mundo grafito industrial + ámbar (tokens, tipografía y reglas en `DESIGN.md`), sin glow y con el ámbar reservado a señal.

## Evidence on Hand

- `README.md`: propósito, características y stack.
- `src/data/catalog.ts`, `src/data/tpu.ts`: catálogo curado y datos TPU.
- `src/data/compatibility.ts`, `src/data/pricing.ts`, `src/data/pdf.ts`: reglas, totales y exportación.
- `docs/custom-part-url.md`: flujo de piezas por enlace.
- Aplicación funcional con 304 tests y build de producción. Estrategia y matriz de pruebas en `docs/test-plan.md`; fases del rediseño en `docs/layout-phases.md`.

## Product Principles

1. Compatibilidad primero: nunca dejar pasar un presupuesto inválido en silencio.
2. Presupuesto presentable en minutos: totales correctos y PDF claro para el cliente.
3. Cero fricción: sin cuentas, sin backend, todo en el navegador.
4. Datos reales con degradación segura: TPU cuando está, catálogo local cuando falla.
5. Español y tono profesional: herramienta de trabajo de tienda, no demo.
