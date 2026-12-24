# PlayPivot — texto libre, vídeo, feedback en estadísticas, ideas y menú Export

**No hay SQL en esta entrega** (el feedback usa las tablas del step97 que ya tenías). Sube todo tal cual a GitHub, respetando las carpetas.

## Qué cambia
1. **Creador de ejercicios → diagrama**: nueva herramienta **Texto libre** (nota corta de hasta 80 caracteres). Clic donde la quieras, escribe; doble clic para editarla (vacía = se borra). Se copia con «Copiar al siguiente diagrama» y sale en los PDF.
2. **Creador de jugadas → GIF en el móvil**: el GIF generado es válido (se mueve en el ordenador), pero las galerías del móvil y WhatsApp lo suelen enseñar como imagen fija. Nuevo botón **⬇ Descargar vídeo (para el móvil)** (MP4, o WebM si el navegador no hace MP4), con todos los pasos o todas las opciones. Además, el GIF tiene mejor ritmo (se queda un momento al final de cada paso).
3. **Plan de temporada → tarjeta «Feedback de las sesiones»**: valoración media, tiempos, objetivo, intensidad, energía, minutos reales vs previstos, incidencias; preguntas rápidas con barras; tabla **por ejercicio** (funcionó / ajustar / quitar, motivos y notas, los peores primero); ideas anotadas; tabla sesión por sesión. Respeta el filtro de mes y «incluir sesiones planificadas». Sin step97 muestra un aviso y el resto de la página sigue igual.
4. **Entrenamiento → «＋ Añadir una idea»**: pop-up para elegir qué trabajar (temas, ejercicio de la sesión o de la biblioteca, y qué hacer: repetir, más fácil, más difícil…). Se añade como línea en «Ideas para la próxima vez».
5. **Entrenamiento → menú «⬇ Export ▾»** (como en Partidos): «PDF de esta sesión» + casilla «Incluir las fichas de ejercicios». «Exportar cuaderno completo» sigue encima de la tabla de sesiones.
6. Ayudas (EN/FR/ES) actualizadas con todo lo anterior, incluida una ficha nueva «Leer el feedback de las sesiones».

## Archivos
Páginas: `exercises.html`, `play_design.html`, `training.html`, `season.html`, `library.html`, `play_library.html`, `court-diagram.js`, `i18n-fr.js`, `i18n-es.js`, `help-*.js`, `help-index.js`, `sw.js` (caché v12).
`tools/`: pruebas nuevas y fuentes de ayuda/traducciones (no se publican en la web, solo para el repositorio).
