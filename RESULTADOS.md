# RESULTADOS · aine-v227

- Node: v24.22.1.
- Checkout confirmado en aine-v226 antes de editar, pese al aviso de ejecución; suite base: 899 tests, 899 pasados, 0 fallados, 0 cancelados, 0 omitidos.
- C5 en curso: Adri creó `.github/workflows/pages.yml` en GitHub (commit `e1bd4a9`, contenido idéntico al bloque preparado). Con ese archivo presente, el test histórico de v210 («pages.yml no existe») se puso en rojo, reproducido en local: era la expectativa, no la app.
- Test primero en rojo: `tests/v227.test.mjs`, 3 casos; expectativas históricas de v173/v204/v205/v210/v226 y de versión actualizadas explicándolo, sin borrar cobertura. `docs/pages-workflow.yml` sincronizada con el workflow real; diseño C5 y README con el estado real.
- Suite final: 902 tests, 902 pasados, 0 fallados, 0 cancelados, 0 omitidos, 0 todo.
- TypeScript: `npx -y -p typescript@5.9.3 tsc --checkJs --noEmit -p jsconfig.json` → 0 errores.
- E2E Chromium: 60 en verde, 0 en rojo, 0 saltados de 60.
- E2E WebKit: no ejecutado; faltan dependencias del sistema.
- Caché: aine-v227, hash 90df7582b22054fc, `check-cache-version` ok. Build `dist/`: 46 archivos, aine-v227, huella c18976611c9bb123.
- Parcial: C5 aún no despliega; faltan la variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions tras ver build en verde. Hasta entonces Pages sirve la raíz de `main` y deploy se omite. Nada declarado «verificado en iPhone» por v227.
