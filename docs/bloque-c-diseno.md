# Bloque C · propuestas preparadas en aine-v204; C1 activado en aine-v205

Diseño y tests de las cinco propuestas del bloque C de la auditoría
v201, preparados sin activar nada en v204. En v205 Adri activó SOLO
C1 («Activa C1»): la lógica vive ya en `hasData` de `sync.js` (el
runtime sigue sin importar `experimental/bloque-c-propuestas.js`,
que queda como referencia de C1 y propuesta viva de C2). C2, C3 y C5
siguen sin activar y C4 sigue abierto; cada punto restante necesita
el OK explícito de Adri; «Sigue» prepara, no activa.

## C1 · `hasData` ampliado (H1)

- Hoy: `sync.js` `hasData` no ve `boteIncome:false`, `dayCutoffHour`,
  `weeklyContractMinutes`, `spendHorizon`, `nextPayDate`,
  `salaryCents:0` ni cuentas renombradas o con
  `excludeFromSpendable`; en un aparato nuevo `decideSync` puede
  bajar la nube encima sin preguntar.
- Propuesta lista en `experimental/bloque-c-propuestas.js`
  (`hasDataPropuesto`): `hasData` actual **más** todo ajuste distinto
  del perfil de partida (`emptyState`, tema excluido por ser local) y
  toda cuenta distinta de las dos de partida. Tests en
  `tests/v204.test.mjs`: cada caso de H1 pasa de `false` (hoy) a
  `true` (propuesta) y el estado de partida sigue en `false`.
- Activado en aine-v205 con el OK de Adri: `hasData` en `sync.js`
  suma esa lógica (tests en `tests/v205.test.mjs`, incluido que un
  aparato nuevo con solo ajustes pide decisión en vez de bajar la
  nube en silencio). Riesgo asumido: preguntar alguna vez de más;
  nunca pisar en silencio. Rollback: revertir ese commit.

## C2 · Duplicados en `mergeStates` (H11)

- Hoy: dos filas con el mismo id en un lado colapsan en un `Map` y
  una desaparece sin conflicto. La normalización previa ya
  deduplica: riesgo real bajo.
- Propuesta lista: `duplicadosEnEstado`/`informeDuplicados` detectan
  duplicados por colección (id, o fecha en `shifts`/`bote`) sin
  tocar la fusión. Tests en `tests/v204.test.mjs`.
- Activación (con OK): que `mergeStates` devuelva esos duplicados
  como conflictos para que quien llama pregunte, igual que con filas
  que difieren sin marca. Rollback: revertir ese commit.

## C3 · Endurecimiento SQL

- Migración idempotente preparada en
  `docs/bloque-c-migracion.sql` (revoke a `anon`/`public`,
  `force row level security`, CHECK de objeto jsonb, `search_path`
  en `aine_data_touch`, todo en una transacción). **No ejecutada**
  contra producción ni contra ningún proyecto en v204.
- Activación (con OK): primero verificarla en el harness
  `tests/postgres` o en Aine pruebas, después Adri la pega en el SQL
  Editor de producción y se comprueba que sincronizar sigue
  funcionando. Sin OK no se pega nada.

## C4 · Registro público abierto

- Decisión de Adri (2026-12-18): abierto, para que otra persona
  pueda crear su cuenta. No se toca en v204.
- Si algún día quiere endurecerlo sin cerrarlo, en el panel de
  Supabase (sin SQL): CAPTCHA en el alta o confirmación por correo,
  límites de velocidad y protección contra contraseñas filtradas.
  Cada cuenta puede guardar hasta 5 MiB (CHECK de `schema.sql`).

## C5 · Publicar solo `dist/`

- Hoy Pages sirve la raíz del repo, incluidos `tests/`, `docs/` y
  `experimental/`. El pipeline está listo en
  `docs/pages-workflow.yml` pero sin activar: escribir en
  `.github/workflows/` devuelve 403 a la integración.
- Activación (con OK de Adri, paso manual suyo en GitHub):
  1. Crear `.github/workflows/pages.yml` pegando
     `docs/pages-workflow.yml`.
  2. Settings → Pages → Source: «GitHub Actions».
  3. Settings → Secrets and variables → Actions → Variables:
     `AINE_PAGES_ACTIONS = true`.
  4. Verificar que Pages sirve la misma versión y que la app carga.
  Rollback: Source otra vez a la rama `main` y borrar la variable;
  la raíz del repo sigue siendo la app completa.

## Qué queda

- OK explícito de Adri por punto para C2, C3 y C5 (C1 activado en
  v205; C4 abierto por decisión suya).
- Checklist D en su iPhone, sin cambios.
- Ledger sin activar, registro público sin tocar, espejo
  localStorage intacto, producción Supabase/SQL/RLS/grants sin tocar.
