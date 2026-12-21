# RESULTADOS · aine-v219

- Base v218, suite previa 3 ejecuciones: 849/850, 850/850, 850/850. Intermitente: `tests/v12-fase1.test.mjs` reloj híbrido en la frontera exacta +24 h (A4).
- Suite final: 10 ejecuciones consecutivas, 872/872 en todas (872 tests, 0 fallos). Antes de corregir la copia raíz de `cache-version.json`, una tanda dio 871/872 diez veces por ese duplicado desfasado; corregido y repetida la tanda completa.
- TypeScript: `npx --yes --package=typescript@5.9.3 tsc --noEmit --checkJs -p jsconfig.json` → 0 errores.
- E2E Chromium: 57/57 en verde, 0 en rojo, 0 saltados (incluye teclado v219 y barrido 320–430).
- E2E WebKit: no ejecutado; faltan dependencias del sistema (libgtk-4-1, libgstreamer1.0-0, etc.). No se instalaron paquetes del sistema.
- Caché: `node tests/check-cache-version.mjs` → ok, aine-v219, hash f53dd542d20a188b.
- Build: `node scripts/build.mjs` → dist 46 archivos, aine-v219.
- Capturas después: 71 en el informe de entrega (195/260/320/375/390/430 claro y oscuro; hojas 375×667, 390×844 y 195×700). Antes: capturas-auditoria de v218.
- Rendimiento medido: sellado 1 edición entre 20.000 filas = 2 rowContent, ~41 ms (diff completo ~465 ms); merge 20k ~806→~571 ms; normalize 20k ~391→~198–249 ms.
- No verificado en iPhone: falta veredicto de Adri con texto grande.
- ASSETS finales: 46 entradas, 1.108.004 bytes crudo, 444.672 bytes gzip (suma por archivo, sin '.').
