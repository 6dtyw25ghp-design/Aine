# RESULTADOS · aine-v229

- Checkout confirmado en aine-v228 pese al aviso de ejecución; suite base 904/904 y remoto `main` en `03aa4d0` antes de editar.
- Captura de Adri (2026-12-21, texto grande): chips de «Tipo» enormes y desiguales. Test primero en rojo: `tests/v229.test.mjs`, 2 casos.
- Hecho: `#s-types` en rejilla 3×2 de celdas iguales (`repeat(3,minmax(0,1fr))`, filas `1fr`), chips de 48px con padding simétrico y letra acotada por ancho (`clamp(12px,4.1vw,17px)`), sin recorte de «Vacaciones».
- Geometría Chromium con raíz 23px: 320 → 6×(88×48, 13,12px); 390 → 6×(111,3×48, 15,99px); 402 → 6×(115,3×48, 16,48px); 430 → 6×(124,7×48, 17px). Sin recorte en ninguna. Capturas en `~/workspace/aine-v229-capturas/`.
- Suite final: 906 tests, 906 pasados, 0 fallados, 0 cancelados, 0 omitidos. TypeScript 5.9.3: 0 errores. E2E Chromium: 60 en verde, 0 en rojo, 0 saltados de 60. WebKit no ejecutado.
- Caché aine-v229, hash 81a430800c8d8e05, `check-cache-version` ok. Build `dist/`: 46 archivos, aine-v229, huella 6d1fc58f0511b0fb.
- Parcial: falta el veredicto de Adri en su iPhone con su tamaño de texto; nada declarado «verificado en iPhone». C5 sigue sin desplegar (variable y Source pendientes). C2 sin activar; ledger en observación; registro público abierto; sync/cifrado/formato/producción Supabase sin tocar; cifras intactas, dinero en céntimos enteros.
