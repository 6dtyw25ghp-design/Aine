# RESULTADOS · aine-v228

- Node: v24.22.1 en local; reproducción del runner con Node v22.24.0, TZ=UTC.
- Checkout confirmado en aine-v226 antes de editar, pese al aviso de ejecución; suite base: 899/899. aine-v227 publicada en `main` (`beabc60`) tras crear Adri `.github/workflows/pages.yml` (`e1bd4a9`).
- Run de Pages de v227: rojo en el paso de tests (build failure, deploy omitido). Causa reproducida en checkout limpio con el `ci.yml` real y Node 22: 900/902; fallaban v219 E2 y v222, que exigían en `.github/workflows/ci.yml` contenido solo presente en local/`docs/` (la integración no puede escribir workflows, 403).
- Test primero en rojo: `tests/v228.test.mjs`, 2 casos; expectativas v219/v222 y de versión corregidas explicándolo, sin borrar cobertura. El `ci.yml` local queda igualado al real.
- Suite final en checkout limpio con Node 22 y el paso exacto del workflow (guardia cancelled/fail y total ≥899): 904 tests, 904 pasados, 0 fallados, 0 cancelados, 0 omitidos.
- TypeScript: `npx -y -p typescript@5.9.3 tsc --checkJs --noEmit -p jsconfig.json` → 0 errores.
- E2E Chromium: 60 en verde, 0 en rojo, 0 saltados de 60 en v227; en v228 solo cambian tests/docs/versión, sin tocar runtime salvo VERSION/CACHE. WebKit no ejecutado en local; faltan dependencias del sistema.
- Caché: aine-v228, hash 90df7582b22054fc, `check-cache-version` ok. Build `dist/`: 46 archivos, aine-v228, huella 6eaa738a765921a9.
- Parcial: C5 aún no despliega; faltan la variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions tras ver build en verde. Actualizar el `ci.yml` real sigue siendo paso manual de Adri. Nada declarado «verificado en iPhone» por v228.
