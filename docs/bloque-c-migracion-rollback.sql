-- Bloque C3 · rollback del endurecimiento (PREPARADO, NO ejecutado).
-- C3 se aplicó en producción el 2026-12-21 con el OK de Adri; este
-- rollback solo se usaría si hubiera que deshacerlo. Idempotente y
-- en una transacción, igual que la migración.
--
-- Deliberadamente NO re-concede privilegios a anon/public: antes de
-- C3 ya no tenían políticas (RLS les denegaba) y la app nunca los
-- necesita; volver atrás no debe dejar la tabla más abierta que
-- antes. El search_path fijo del trigger se queda: es inocuo y
-- quitarlo no arregla nada. Los datos no se tocan.
begin;

set local lock_timeout = '5s';

alter table public.aine_data no force row level security;

alter table public.aine_data
  drop constraint if exists aine_data_data_object;

commit;

notify pgrst, 'reload schema';

-- Verificación posterior (solo lectura):
--   relforcerowsecurity = false; sin constraint aine_data_data_object;
--   authenticated conserva select/insert/update/delete y la app
--   sincroniza (subir y bajar) como antes de C3.
