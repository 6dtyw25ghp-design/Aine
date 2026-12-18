# Fase 4 · Cobertura y tests [texto] (auditoría v170, 4.3)

- Informe de cobertura sin umbral, en local o CI:
  `node --test --experimental-test-coverage tests/*.test.mjs`
  (verificado que el comando corre; añadirlo a `.github/workflows/ci.yml`
  sigue bloqueado por el 403 de la integración de GitHub al escribir en
  `.github/workflows/`, como en la fase 3: es paso manual de Adri).
- Tests marcados `[texto]`: 108 al cerrar la fase 4. No se convierten en
  bloque: muchos fijan CSS/HTML que solo se ve en navegador; la conversión
  útil es a E2E con estilos calculados, pantalla a pantalla.
- Exports de `model.js` sin importadores (4.4):
  `node scripts/unused-exports.mjs model.js` → 7 de 120
  (EVERY_MONTHS_OPTIONS, anchorPeriodOf, ensureWorkedMark, isSkippedPeriod,
  monthKey, scrubMovementRefs, spendableBalance). No se borran: son API
  interna estable y borrarlos no cambia el bundle (mismo módulo).
