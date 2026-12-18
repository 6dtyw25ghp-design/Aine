# Fase 2.5 · Propuesta sin aplicar

- Diagnóstico muestra recuento y tamaño de tombstones; no se purgan.
- Compactación propuesta: solo tras inventario de clientes y marca mínima confirmada por todos los aparatos, conservar tombstones posteriores a esa marca y registrar la compactación; requiere OK de Adri.
- Hoy `categories` y `settings.budgets` se fusionan como una sola clave: si dos aparatos editan categorías o presupuestos distintos, gana la marca más reciente y se pierde la otra edición.
- Propuesta: marcas por categoría/presupuesto (`categoriesUpdatedAt`, `budgetsUpdatedAt`) con migración opcional y tests de fusión cruzada; requiere OK de Adri.
