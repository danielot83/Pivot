# Cambios publicados, para poder volver atrás

Una línea por cada versión publicada, la más nueva arriba. GitHub guarda la web entera de cada versión: aquí solo se apunta qué cambió y cómo era antes.

**Para volver atrás:** di «vuelve a como era antes de la v47» o «recupera la opción de la foto». Se deshace solo ese cambio y se conserva lo demás. Si algo posterior depende de él, se avisa antes.

**Lo que esto no guarda:** los datos (jugadores, ejercicios, partidos). Están en Supabase, y volver atrás en la web no los toca.

| Versión | Fecha | Qué cambió | Cómo era antes |
|---|---|---|---|
| v61 | sin publicar | Todas las páginas con el mismo aspecto: «?» y «Personalizar» junto al título, mismos márgenes, tarjetas, títulos, botones y pie; en Plan de temporada y Estadísticas primero se elige el equipo, como en las demás; en el móvil, más sitio | Cada página tenía su copia de estos estilos, un poco distinta; en Día de partido los títulos llevaban números sueltos («4. Partidos») |
| v60 | sin publicar | Entrenamientos, valoración: «Preguntar a la IA» (solo la cuenta de la plataforma) propone qué ejercicios repetir, cambiar o probar la próxima vez, según lo marcado; no lee los comentarios. Usa la misma función `exercise-ai` | Las ideas para el siguiente entreno se escribían a mano |
| v59 | sin publicar | Entrenamientos: «Prepararlo con IA» (solo la cuenta de la plataforma) monta la sesión con los ejercicios de la biblioteca, pausas, partido y minutos. Hay que copiar otra vez en Supabase la función `exercise-ai`. En el móvil, el paso «Ejercicios» ya no se sale de la pantalla y el plan se ve entero | Las sesiones se montaban ejercicio a ejercicio; la IA solo hacía ejercicios |
| v58 | 29.12.2026 | Todos dan un código del móvil al entrar, una vez en cada aparato. Lo exige también la base de datos con el SQL step106, que se ejecuta después de publicar | Bastaba la contraseña; el código solo protegía los datos personales |
| v57 | 28.12.2026 | Para recuperar la contraseña llega un código de números, que se escribe en PlayPivot. El texto del correo está en `database/email-templates/` y se pone a mano en Supabase. La ventana del código del móvil explica que los 6 números están en Google o Microsoft Authenticator | Llegaba un enlace, y algunos correos de trabajo lo gastaban al revisarlo |
| v56 | 28.12.2026 | Olvidar la contraseña tiene sus propias pantallas: pedir el correo, definir la nueva y, si la propone PlayPivot, guardarla antes de entrar. Ofrece guardarla en el dispositivo. Si el enlace del correo ya no vale, lo dice y deja pedir otro | Con un enlace usado o caducado salía «Iniciar sesión» sin explicar nada; el navegador no siempre ofrecía guardar la contraseña |
| v55 | 28.12.2026 | La contraseña automática lleva también símbolos, y su botón se llama «Que la proponga PlayPivot». Al escribir una propia, la app dice si faltan mayúsculas, minúsculas o números | Solo letras y números, con el botón «Crear una por mí»; la app solo pedía 12 caracteres y Supabase la rechazaba con un error |
| v54 | 28.12.2026 | Toda visita por `http` pasa a `https` en el servidor. Al dibujar, las preguntas (número del jugador, quitar un punto) usan la ventana de PlayPivot. Pruebas nuevas: seguridad, web publicada y revisión de la base de datos | Solo lo hacía la propia página; al dibujar salía la ventana gris del navegador |
| v53 | 28.12.2026 | Los datos personales del jugador (foto, AVS, dirección, correo) piden un código del móvil, una vez al día por aparato. Lo activa el SQL step105; para quitarlo, ejecutar otra vez step104 | Se abrían después de aceptar el aviso, solo con la contraseña |
| v52 | 28.12.2026 | Contraseñas de 12 caracteres como mínimo, con botón «Crear una por mí» (aleatoria). Se cambia desde Ajustes. Quien tiene una corta entra igual y se le propone cambiarla. Un aparato sin usar 30 días pide entrar de nuevo | Bastaban 6 caracteres; solo se cambiaba con «¿Olvidaste tu contraseña?»; la sesión no caducaba |
| v51 | 28.12.2026 | Reglas de seguridad del servidor (`.htaccess`): otra web no puede mostrar PlayPivot dentro de la suya, y la lista de archivos publicados queda cerrada. Se conservan las dos reglas que tenía Infomaniak | En el servidor solo estaban las reglas de Infomaniak: comprimir los archivos y cerrar `.git` |
| v50 | 28.12.2026 | Partido, entrenamiento, evaluación y jugada se rellenan paso a paso. «Ver todo a la vez» (o «Paso a paso» en Personalizar) devuelve la página entera. Avisa al volver a la lista con cambios sin guardar | Todos los campos a la vez, debajo de la lista; al abrir otro partido lo no guardado se perdía sin avisar |
| v49 | 28.12.2026 | Partido: se quita «Importar → Desde una foto». Siguen «Desde Excel» y «Rellenar con IA» (con la foto en tu propio ChatGPT) | Leía la foto en el propio aparato con un programa de otro servidor; con letra a mano fallaba |
| v48 | 27.12.2026 | Seguridad: publicación cifrada, librerías de PDF (4.2.1) y Excel (0.20.3) sin los fallos conocidos y el Creador de ejercicios sin código de fuera | Publicación sin cifrar, librerías de PDF 2.5.1 y Excel 0.18.5, y el Creador permitía jsDelivr |
| v47 | 26.12.2026 | Creador de ejercicios paso a paso: primero «A mano» o «Con IA». Botón «Abrir ChatGPT» con la petición preparada. Se quita «Rellenar desde una foto» | Todo a la vista al entrar: tres textos, tres botones (IA, foto, ejercicio existente) y el formulario entero |
| v46 | 26.12.2026 | La IA escribe en el idioma de la página; el dictado sigue tras una pausa | Usaba el campo «Idioma» del formulario; el dictado se paraba solo |
| v45 | 26.12.2026 | Botón «Dictar» | Solo se podía escribir |
| v44 | 26.12.2026 | «Crear el ejercicio» con IA dentro de PlayPivot, solo para la cuenta de plataforma | Solo copiar y pegar en un chat de IA |
| v43 | 25.12.2026 | Número de licencia y foto recuadrada en los datos personales | Datos personales sin licencia ni foto |
| hasta v42 | 25.12.2026 | Orden por módulos, ficha de jugador, «Personalizar», datos personales, temporada nueva desde «Copiar jugadores» | El detalle está en el historial de GitHub |
| copia del 24.12.2026 | 24.12.2026 | La web entera antes de los grandes cambios | Rama `backup-24.12.2026` |

Para quien programa: el código de una versión es el commit que puso su número en `sw.js` (`git log --oneline -S"shell-v47" -- sw.js`, el más antiguo de los que salen). Se deshace con `git revert`.
