# RESULTADOS · aine-v226

- Node: v24.22.1.
- Checkout confirmado en aine-v225 antes de editar; suite base: 896 tests, 896 pasados, 0 fallados, 0 cancelados, 0 omitidos.
- C3 en producción: Adri lo ejecutó primero en Aine pruebas y después en Aine. Lectura anónima posterior contra producción con la clave publishable: HTTP 401, código 42501, «permission denied for table aine_data».
- Test primero en rojo: `tests/v226.test.mjs`, 3 casos en rojo antes de endurecer `schema.sql`, documentar C3 y subir la versión.
- Suite final: 899 tests, 899 pasados, 0 fallados, 0 cancelados, 0 omitidos, 0 todo.
- TypeScript: `npx -y -p typescript@5.9.3 tsc --checkJs --noEmit -p jsconfig.json` → 0 errores.
- E2E Chromium: 60 en verde, 0 en rojo, 0 saltados de 60.
- E2E WebKit: no ejecutado; faltan dependencias del sistema.
- Caché: aine-v226, hash 90df7582b22054fc, `check-cache-version` ok. Build `dist/`: 46 archivos, aine-v226, huella 8a12279081e5b470.
- Parcial: falta que Adri sincronice desde la app tras C3 (subir y bajar) para cerrar la comprobación con su sesión. Nada declarado «verificado en iPhone» por v226.
