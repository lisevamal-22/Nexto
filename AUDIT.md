# Auditoría de Nexto (fases 8 y 11)

Hecha usando la app en un navegador, no leyendo el código. **Regla:** nada está «Completo» porque exista su pantalla. Cada línea dice con qué se ha comprobado. Los nombres entre paréntesis son los archivos de prueba de `e2e/` y `src/`.

La columna «Estado al empezar» es la foto del primer día de la fase. Lo que faltaba está en «Problemas», con su arreglo.

Estados: **Completa**, **Parcial**, **Simulada**, **Rota**, **No existe**.

## Inventario

| Fase | Función | Estado al empezar | Prueba |
|---|---|---|---|
| 1 | Inicio, «Siguiente paso», empezar, temporizador, deshacer | Completa | `inicio`, `tareas` |
| 1 | Desahogo: soltar todo y revisar la lista | Completa | `asistente` |
| 1 | Teléfonos de ayuda urgente (024 y 112), sin pasar por la IA | Completa | `inicio` |
| 2 | Conversación, permisos, atascos, modo rescate, volver tras una pausa | Completa en modo demo | `asistente` |
| 2 | Lo mismo con la IA de verdad | **Simulada**: probada con un modelo falso, nunca con el real | `asistente`, `ajustes` |
| 3 | Tareas, pasos, dependencias, proyectos, repeticiones | Completa | `tareas` |
| 3 | Calendario de día, semana y mes | Parcial: en tableta la semana no se podía leer | `tareas`, `pantallas` |
| 4 | Hábitos, frecuencias, cantidades, versiones, rutinas, reservas | Completa | `habitos` |
| 5 | Ajolote, puntos, niveles, logros, cuarto | Parcial: deshacer podía llevarse un logro anterior | `ajolote`, `integrity` |
| 6 | Análisis, observaciones, informe, CSV y PDF | Completa, pero lenta con dos años de datos | `analisis`, `rapidez` |
| 7 | Ajustes, zonas, temas, avisos, repasos, búsqueda | Completa | `ajustes` |
| 7 | Avisos con la app cerrada | **No existe**, y la app lo dice | |
| Todas | Guardar en este navegador | **Rota si el guardado falla** o si hay dos pestañas desconectadas | `fallos` |
| Todas | Copias: descargar y recuperar | Completa. No hay copias automáticas | `migraciones`, `integrity` |
| Todas | Actualizar desde las versiones 1 a 6 | Completa | `migraciones` |
| Todas | Salir de un error, dirección equivocada, sin conexión | **No existía**; ahora completa | `fallos` |
| Todas | Cuentas, sincronización entre aparatos | **No existe**, a propósito (ver `DECISIONS.md`) | |

## Quién escribe y quién lee

Todo se escribe por un solo sitio (`commit`), que completa las relaciones y los puntos, y se guarda por otro (`src/data/store.ts`).

| Registro | Lo escribe | Lo lee |
|---|---|---|
| Tareas y pasos | Tareas, Empezar, Calendario, Asistente, Rescate, Repaso | Todo |
| Proyectos | Tareas, Asistente | Tareas, Análisis, Inicio |
| Ratos del calendario | Calendario, tarea, hábito, Asistente | Calendario, Inicio, «Siguiente paso», Avisos |
| Hábitos, rutinas y sus registros | Hábitos, Empezar, Inicio, Asistente | Hábitos, Inicio, Calendario, Análisis, Avisos |
| Actividad | Lo que se hace, nunca a mano | Análisis, Inicio, Asistente |
| Puntos y logros | Solo `settleRewards`, a partir de lo hecho | Ajolote, Análisis |
| Avisos | Reloj de avisos y puntos | Avisos, campana |
| Memoria y observaciones | Asistente, Análisis, solo si se acepta | Asistente, «Siguiente paso» |
| Preferencias | Configuración, Asistente | Todo |

Las cifras se calculan en un solo sitio, `src/domain/analytics`. `recorridos` compara lo que dicen Análisis, el informe, el cuarto y el asistente sobre un mismo hecho, y `analisis`, cada cifra con sus registros.

## Problemas

| N.º | Gravedad | Problema | Cómo se veía | Estado |
|---|---|---|---|---|
| 1 | Crítico | Decía «Guardado» antes de guardar. Si fallaba, lo escrito desaparecía al recargar | Impedir que el navegador escriba y crear una tarea | Arreglado |
| 2 | Crítico | Dos pestañas: la última borraba lo que había hecho la otra | Terminar en una y cambiar el título en la otra: la tarea volvía a estar pendiente | Arreglado: se juntan los dos cambios |
| 3 | Crítico | La puerta de la IA no tenía código, límites, tamaño ni control de origen: con una clave puesta, cualquiera podría gastarla | Llamarla desde fuera muchas veces | Arreglado: código, cookie firmada, límites, tamaño y origen (`guard`, `seguridad`) |
| 4 | Alto | Cualquier fallo al abrir decía «ventana privada», y no dejaba sacar los datos | Abrir con datos de una versión más nueva | Arreglado |
| 5 | Alto | Un solo registro dañado impedía abrir la app | Guardar una tarea con el título roto | Arreglado: queda aparte, sin borrarse |
| 6 | Alto | Un error en una pantalla o una dirección equivocada no tenían salida | `/no-existe` | Arreglado |
| 7 | Alto | Sin conexión no se podía recargar | Desconectar y recargar | Arreglado: la app se guarda al abrirla (`fallos`) |
| 8 | Medio | Deshacer podía quitar un logro anterior sin relación, o dar uno nuevo | 120 secuencias al azar, deshaciendo cada paso | Arreglado |
| 9 | Medio | Borrar los avisos dejaba su texto en el registro de cambios guardado | Borrar avisos y mirar lo almacenado | Arreglado |
| 10 | Medio | Tableta: el menú ocupaba el 28 % y los días de la semana se pisaban | 768 px | Arreglado |
| 11 | Medio | Una palabra muy larga se salía de la pantalla, hasta 234 px en «Empezar» | Nombre con una palabra de 34 letras | Arreglado |
| 12 | Medio | Marcar un hábito tardaba 444 ms y abrir Análisis 1.082 ms | 3.000 tareas, 20 hábitos, procesador cuatro veces más lento | Arreglado: 61 ms y 336 ms (`rapidez`) |
| 13 | Medio | Lectores de pantalla: la campana fuera de toda zona, y nombres leídos distintos de lo escrito | Revisión automática (axe) | Arreglado |
| 14 | Medio | Sin linter ni comprobaciones en GitHub, y las pruebas de navegador fuera del proyecto | | Arreglado: `npm run check` y `.github/workflows`. En GitHub se estrenan al subir |
| 15 | Alto | Un modelo podía dejar una prioridad imposible, y con ella la copia de seguridad ya no se podía recuperar | 1.200 respuestas hostiles al azar | Arreglado (`hostile`) |
| 16 | Medio | Terminar dos veces seguidas la misma tarea dejaba dos registros de actividad | Doble toque | Arreglado (`manual`, `recorridos`) |
| 17 | Medio | Un día imposible rompía el gesto de apuntar un hábito, y a mano se admitían nombres sin límite | Los mismos valores absurdos que al modelo | Arreglado (`manual`) |
| 18 | Medio | Recargar perdía lo que se estaba escribiendo al asistente | Recorrido 8 | Arreglado (`recorridos`) |
| 19 | Medio | Al abrir sin conexión, el asistente pasaba a modo demo sin preguntar | Recorrido 8 | Arreglado (`recorridos`) |
| 20 | Bajo | Los puntos de una tarea borrada seguían apuntando a ella | Recorrido 7 | Arreglado (`recorridos`) |
| 21 | Alto | El arreglo automático de datos sueltos, nuevo de esta fase, borraba un registro de hábito válido si su clave era otra, y con miles tardaba más de 8 s en abrir | 14.600 registros con otra clave | Arreglado antes de publicarse: se les pone la suya (`integrity`) |

## Fase 11: trece días seguidos

`semana` vive la app como una persona inventada: un buen día, poca energía, una rutina a medias, cambios de plan, un aviso perdido, un proyecto, seis días sin entrar, la vuelta y el rescate. Cada noche cuenta los registros por su cuenta y los compara con Análisis, el informe y el cuarto. **Las cuentas cuadraron desde el principio**; lo que falló fue el uso. Es una prueba de funcionamiento, no demuestra que ayude a nadie.

| N.º | Gravedad | Problema | Estado |
|---|---|---|---|
| 22 | Alto | En un portátil, con una nota arriba, la barra de escribir tapaba «Empezar». Pasaba al volver y los días de poca energía | Arreglado: la nota va al lado del ajolote o debajo (`pantallas`, `semana`) |
| 23 | Medio | En «Empezar» y en el rescate, la pantalla podía quedarse corrida y el texto, cortado por la izquierda | Arreglado (`semana`) |
| 24 | Medio | En el último paso del rescate no se leía el esfuerzo: gris sobre azul | Arreglado (`contraste`) |
| 25 | Medio | Un aviso de algo ya hecho, movido o de otro día seguía pidiendo que se leyera | Arreglado (`personal`, `semana`) |
| 26 | Medio | «Antes de dormir» se creaba como rutina de la mañana y se proponía a las once | Arreglado: el momento sale del nombre y, si no lo dice, no se inventa (`semana`) |
| 27 | Bajo | «Quiero organizar la mudanza» creaba un proyecto con el «Quiero» | Arreglado (`domain`) |
| 28 | Medio | En un portátil bajo, un título de tres líneas dejaba «Empezar» fuera de la pantalla. Lo encontró la comprobación de GitHub, donde la letra sale algo más ancha | Arreglado: ahí el título es más pequeño (`pantallas`, también con títulos largos) |

## Fase 12: cuentas y salida a internet

| Parte | Estado |
|---|---|
| Cuentas: crear, confirmar, entrar, salir, recuperar, cambiar contraseña y borrar | Hecho y probado con los servicios de Supabase en local (`cuenta`) |
| Cada persona solo ve lo suyo, también yendo directo a la base de datos | Hecho y probado (`cuenta`) |
| Varios aparatos, sin conexión, cambios a la vez, respuestas perdidas | Hecho y probado (`sync`, `cuenta`) |
| Límite de IA por persona, contar un problema, salud y registros | Hecho y probado con una IA falsa |
| Copia cifrada y recuperación en otra base | Ensayado en local. En el Supabase de verdad, no |
| Publicación, dominio, IA de verdad, correo propio, prueba con personas | **No hecho.** Necesita cuentas, claves y permiso |

## Fase 14: mejorar

| N.º | Gravedad | Problema | Estado |
|---|---|---|---|
| 29 | Medio | Todas las páginas cargaban una librería de validación entera, con mensajes en unos 50 idiomas: 360 de los 430 kB del archivo principal | Arreglado: 179 kB (`velocidad`) |
| 30 | Bajo | Al abrir se calculaba el día de miles de registros con el formateador del sistema, que es lento | Arreglado, y comparado con el sistema en siete zonas horarias (`improve`) |
| 31 | Bajo | Sin cuenta no se podía contar un problema | Arreglado: se guarda aquí y se descarga (`mejora`) |

**Fricción.** Doce cosas de cada día, en el móvil y desde Inicio, con el límite puesto antes de medir. Las doce lo cumplen a la primera, así que no se ha cambiado ninguna (`friccion`). Mide toques, no si se entiende.

**Tono.** Las respuestas del modo demo a los 99 mensajes, en los tres tonos: ninguna culpa ni mete prisa, y ninguna hace más de una pregunta (`improve`). La IA de verdad no se ha medido.

## Lo que sigue abierto

**De las cuentas**

- Al cambiar la contraseña, otro aparato ya abierto puede seguir dentro hasta una hora, lo que dura su pase.
- Supabase cuenta los intentos por dirección de internet, y a todos los verá venir desde Vercel. Para unas pocas personas sobra; antes de abrirla hay que subir esos límites en «Authentication, Rate Limits».
- Los datos no van cifrados con la clave de cada persona: quien administra la base puede leerlos.
- Si se recupera una copia antigua de la base, lo borrado después puede volver a aparecer.

| Gravedad | Qué | Efecto | Qué haría falta |
|---|---|---|---|
| Medio | La IA de verdad nunca se ha probado con la app | No se sabe cuánto acierta. Lo que devuelva se comprueba igual que lo del modelo falso | Una clave y ejecutar `npm run eval`, que cuesta dinero |
| Medio | Sin cuenta, los datos viven en un solo navegador y no hay copias automáticas | Si se borran sus datos, se pierde todo lo que no esté en una copia | Cuentas (`DECISIONS.md`) |
| Bajo | Sin cuentas, los límites de la IA se cuentan en la memoria del servidor | Reiniciar los pone a cero | Un límite de gasto en la web del proveedor |
| Bajo | No se ha probado con un lector de pantalla de verdad, ni en un móvil o un Safari reales | Puede haber detalles que el navegador de pruebas no enseña | Media hora con un iPhone y VoiceOver |
| Bajo | Abrir Inicio con 3.000 tareas en un procesador cuatro veces más lento tarda entre 1,7 y 2,3 s, según el momento, y el límite propio es 2 s | `rapidez` puede fallar en ese punto. La fase 14 ha quitado lo que sobraba, y casi todo lo que queda es leer 27.000 registros del navegador | Cargar primero lo de ahora y después el historial (`MEJORA.md`) |
