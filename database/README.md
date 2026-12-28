# database/ — scripts de Supabase (no se publican)

- `migrations/` — cambios de la base, por número de `step`. Se ejecutan en Supabase → SQL Editor, en orden.
- `functions/` — código que corre en Supabase → Edge Functions. Se copia allí a mano; las claves van en sus secretos, nunca aquí.
- `email-templates/` — textos de los correos que envía Supabase. Se pegan a mano en Authentication → Emails.
- `diagnostics/` — solo consultan, no cambian nada. `security_check.sql` dice si la base real tiene los permisos bien cerrados.
- Antes de dar un cambio al dueño: `bash tests/database/run.sh`.
- `maintenance/` — acciones sueltas de administración.

**⚠️ Con estos archivos no se puede reconstruir la base entera.** No hay archivo para los números 1, 3, 43, 52, 65, 69, 88 ni 92 a 101.
Algunos quizá nunca existieron, pero la app menciona al menos el 69, el 92 y el 93.
