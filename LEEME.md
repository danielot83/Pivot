# PlayPivot — revisión global (4 dic 2026)

Dani, esto es la «vuelta a todo» que pediste. **Sube este zip el último**: incluye todo lo de los dos paquetes anteriores
(estadísticas con todos los jugadores y comparador, y PDF paquete 1), así que si aún no los habías subido ya no hace falta.
Son 23 archivos; se sustituyen en la raíz del repositorio (rama `main`). No hay cambios de base de datos ni SQL nuevo.

## Qué ha cambiado

**1. Todos los PDFs con el mismo estilo (naranja, A4, «Página n de N»).** Asistencia, Informe de temporada, Evaluación
(antes rojo), Hoja de partido (llena y en blanco, antes rojo), Jugada, Sesión de entreno, Ejercicio (Ejercicios,
Biblioteca y fichas dentro de la sesión) y los dos cuadernos. Los que son informes usan la cabecera común (club, subtítulo
naranja, raya naranja, logo). Las fichas con diseño propio (ejercicio y sesión) conservan su diseño: la ficha de ejercicio
pasa de 496,8×720 a A4 escalada sin deformar. Si un nombre o una nota lleva letras que el PDF normal no tiene
(cirílico, griego, etc.) se carga la fuente completa solo en ese momento. Los ✓ de la Hoja de partido se dibujan.

**2. Fallos reales que he encontrado y arreglado por el camino**
- «Hoy» se calculaba en UTC: entre las 00:00 y las 02:00 (hora de verano) la fecha por defecto de evaluaciones,
  asistencia, partidos, entrenos, etc. salía como el día anterior. Ahora usa tu hora local en toda la app.
- Sesión de entreno en ES/FR: los títulos de sección («CATEGORÍAS TRABAJADAS», «TRAS LA SESIÓN: COMENTARIOS»…) se salían de
  la barra naranja y se perdían (texto blanco sobre blanco); «Tiempo (min)» pisaba la columna siguiente; «Total: 45 min» se
  pegaba a «(previsto…)»; «Pausa» salía con un símbolo roto; «Match 5v5» no se traducía.
- Fichas de ejercicio en ES/FR: las listas de categorías, material y edades salían siempre en inglés.
- Informe de temporada: «Trabajado hasta ahora» se montaba encima del primer título y un título podía quedar solo al final
  de la página.
- Hoja de partido: los nombres de jugador se recortaban con «…» (todas las columnas tenían el mismo ancho).
- Jugadas: la flecha «→» de «Variante A → paso 1» salía rota.
- Evaluación: la primera etiqueta del gráfico de medias salía en negrita.
- Entrenos: las fechas de la lista y del PDF usaban «05/10/2026» mientras Partido, Estadísticas e Informe usan «05.10.2026»;
  ahora todas con puntos.

**3. Pantallas más homogéneas**
- Todas las pantallas llevan ahora el mismo pie: bloque «¿Has encontrado un error…? / Contáctanos» y © 2026.
- Evaluación, Comparar, Ajustes y Ayuda ya tienen los avisos de solicitudes y mensajes arriba, como las demás.
- Quitado el enlace «← Volver al panel» de Evaluación, Comparar, Ayuda, Ajustes y Entrenos (el resto de pantallas no lo tenía;
  para volver está el menú lateral).
- El botón «?» de Evaluación estaba pegado al borde derecho; ahora va junto al título como en las demás, y su texto
  de ayuda es el mismo en todas («¿Cómo funciona?»).
- Los títulos de Creador de ejercicios y Biblioteca de ejercicios coinciden con el menú lateral (antes «Crear ejercicio» y
  «Biblioteca»), y también las tarjetas del Panel.

## Cómo probarlo en 5 minutos
1. Exporta un PDF de cada tipo (Asistencia, Informe de temporada, Evaluación, Hoja de partido en blanco y con datos, Jugada,
   Sesión con «incluir fichas», Ejercicio, Cuaderno) y mira que todos son A4, naranja y con «Página n de N».
2. Entra en Evaluación, crea una evaluación nueva: la fecha por defecto debe ser el día de hoy en tu hora.
3. Abre cada pantalla y baja hasta el final: bloque «Contáctanos» y pie igual en todas.

## Qué NO he tocado (ver el informe completo en el proyecto)
Nada de base de datos. No he borrado código sin usar (lo dejo anotado en el informe). Todo se ha probado contra la base de
datos simulada de las pruebas; lo que no he podido comprobar es el comportamiento con datos reales de Supabase, así que
conviene exportar un par de PDFs de verdad antes de dar el paquete por bueno.

La caché de la app sube a v9 (sw.js): al abrir la web por primera vez se refrescan los archivos solos.
