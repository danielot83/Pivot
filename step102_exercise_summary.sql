-- =============================================================================
-- PlayPivot -- step102_exercise_summary
-- =============================================================================
-- Dani, 2026-12-09: en el PDF de la sesión, la columna del programa enseñaba un
-- recorte de la descripción del ejercicio. Pidió un campo propio, "mini resumen"
-- (1-2 frases), que se crea junto con el ejercicio (también lo genera el prompt de
-- IA de exercises.html: bloque "SUMMARY:") y es el que se imprime ahí.
--
-- Una columna de texto nueva, opcional. Seguro de correr varias veces y sin tocar
-- filas existentes: los ejercicios creados antes quedan con summary = NULL y el PDF
-- sigue usando el principio de su descripción para ellos.
-- visible_exercises() devuelve "setof exercises" (select *): recoge la columna sola.
-- No hace falta ningún cambio de policy.
-- =============================================================================

alter table public.exercises
  add column if not exists summary text;

comment on column public.exercises.summary is
  'Mini resumen del ejercicio (1-2 frases, máx. ~240 caracteres). Se imprime junto al ejercicio en el PDF de la sesión. NULL = ejercicio anterior a esta columna: el PDF usa el principio de la descripción.';
