# Novedades

## 0.17.2, sin enlace al cuarto en Inicio

- Junto al ajolote ya no pone «Nivel 1, su cuarto». A su cuarto se entra por «Ajolote», en el menú.

**Volver atrás:** no cambia nada guardado.

## 0.17.1, sin saludo

- Inicio ya no dice «Buenos días» ni «Buenas tardes»: arriba queda la fecha y todo lo demás sube.

**Volver atrás:** no cambia nada guardado.

## 0.17.0, el móvil más recogido

- Al entrar en Inicio, una vez al día, el ajolote te pregunta cuánta energía tienes: dormido, tranquilo o con ganas. Tocas una y desaparece. «Ahora no» también vale.
- La energía ya no ocupa sitio en Inicio. Para cambiarla: «Más», «Cambiar mi energía».
- En el móvil, el saludo va en un renglón, aunque lleve tu nombre, y el ajolote y tu foto se ven más grandes.
- En el móvil, los títulos de cada sección van a la altura de la campana y de tu foto.

**Volver atrás:** no cambia nada guardado.

## 0.16.0, cada persona con su cuenta

- Donde hay cuentas, hay que entrar para usar Nexto. Se crea con correo, contraseña y un nombre de usuario (@ana), siempre en minúscula y de una sola persona.
- Se entra con el usuario o con el correo.
- «Dejar la sesión iniciada»: marcada, se entra directamente la próxima vez. Sin marcar, al cerrar el navegador se cierra y lo tuyo se quita de ese aparato; sigue en la cuenta.
- Salir quita siempre lo tuyo de ese navegador, para que la siguiente persona no lo encuentre.
- Donde no hay cuentas, como en tu ordenador, todo sigue igual.

**Antes de publicar:** aplicar `supabase/migrations/20261227000002_handles.sql`. **Volver atrás:** la migración solo añade; la versión anterior funciona con ella puesta.

## 0.15.1, lista para compartir

- Al publicarla, los buscadores no la muestran: solo entra quien tenga el enlace.

**Volver atrás:** no cambia nada guardado.

## 0.15.0, cada cuánto, a tu manera

- Un hábito puede juntar cuántas veces por semana, qué días te vienen mejor y el descanso entre una vez y otra: «lavarme el pelo 3 veces por semana, martes, jueves y domingo, un día sí y otro no».
- Si un día no sale, se propone al siguiente y lo demás se mueve para respetar el descanso. No se acumula ni pasa a la semana siguiente.
- También cada 2 semanas, una vez al mes, cada 2 meses… con su día o el que sea.
- Las tareas que se repiten también admiten cada varias semanas o meses.

**Volver atrás:** lo guardado antes no cambia. Una versión anterior no entendería las frecuencias nuevas: haz una copia antes de volver.

## 0.14.0, letra nueva

- Los títulos y los números grandes van en Coiny, redonda y gruesa como el ajolote. Lo que se lee seguido (frases, botones, respuestas) sigue en Atkinson Hyperlegible.
- Su V se confundía con la U («Uamos»). Aquí tiene pico.
- En el móvil, la barra de abajo lleva solo iconos. Los lectores de pantalla siguen diciendo su nombre.

**Volver atrás:** no cambia nada de lo guardado.

## 0.13.0, hablar con rodeos

- Puedes hablar como hablas: «ay, pues debería llamar al banco» se guarda como «Llamar al banco». Vale para «tengo que», «necesito», «debería», «tendría que», «habría que», «creo que»…
- Si hablas de seguido, sin pausas, cada cosa sale como una tarea aparte.
- Lo que dices con «debería» o «tendría que» ahora es una tarea. «Me gustaría» y «quiero» siguen siendo ideas para algún día.
- Arreglado: en una frase con varias cosas, si una sonaba a hábito se perdían las demás.
- Arreglado: con los movimientos quitados, ya no se ve un instante de movimiento al abrir una página.

**Volver atrás:** no cambia nada de lo guardado. Los nombres que ya tenías se quedan como están.

## 0.12.0, caricias

- Pasa el ratón por encima del ajolote, o el dedo de lado a lado en el móvil: cierra los ojos, se inclina hacia tu mano y salen corazones. En cualquier sitio donde aparezca.
- No da puntos ni se apunta: es solo un mimo. Con los movimientos quitados, los corazones salen quietos.

**Volver atrás:** no cambia nada de lo guardado.

## 0.11.0, mejorar sin pedir más

- **Solo por estos días**, en «Tu tiempo»: si vas con menos energía o tienes poco tiempo, dilo una vez y se quita solo. También si se lo cuentas al asistente, por ejemplo «esta semana estoy agotada».
- Si cambias tres veces el área de lo mismo, Nexto te pregunta si es siempre así. Nunca lo decide por ti.
- «Contar algo de Nexto» tiene dos opciones más: el asistente se ha equivocado y esto me ayuda. Sin cuenta, se guarda aquí y puedes descargarlo.
- «Cómo te está sirviendo», en Privacidad y datos: una cuenta sobre la app, no sobre ti. No sale de tu navegador y se puede apagar.
- El archivo principal de la app pesa menos de la mitad. La primera visita descarga menos.

**Volver atrás:** las versiones 0.9 y 0.10 no entienden los recuerdos nuevos y su página del asistente fallaría. Antes de volver a ellas, quita «Solo por estos días» y olvida las áreas que hayas aceptado. La 0.8 y las anteriores dirán que los datos son de una más nueva, sin borrar nada.

## 0.10.0, de cristal

- Toda la app cambia de aspecto: luz suave detrás, hojas de cristal y gotas de agua. El azul y el verde son los de siempre.
- Cada apartado tiene su propia luz, siempre quieta.
- La gota de «Siguiente paso» se llena según los minutos, y la de cada hábito según lo que lleves hecho.
- En pantalla ancha, el siguiente paso está al lado de las tareas de hoy.
- Tus datos y todo lo que podías hacer siguen igual.

**Volver atrás:** no cambia nada de lo guardado.

## 0.9.0, para la prueba privada

- Puedes crear una cuenta, si quieres, y tener lo mismo en el móvil y en el ordenador. Sin ella todo sigue igual.
- Lo que haces sin conexión se guarda y se envía al volver.
- Si cambias lo mismo en dos sitios, se conservan los dos cambios.
- «Contar un problema», en Privacidad y datos.
- Una página que explica qué se guarda y quién podría verlo.

**Lo que todavía no hace:** avisar con la app cerrada. La IA de verdad está sin probar y no hay copias automáticas en el plan gratuito.

**Volver atrás:** en Vercel, la publicación anterior. La 0.9.0 añade dos apartados al navegador, así que una versión de antes dirá que los datos son de una más nueva, sin borrar nada.

## Qué es Nexto

Un sitio para organizar el día empezando por algo pequeño. Le cuentas lo que tienes en la cabeza, sin ordenar, y te ayuda a convertirlo en tareas, proyectos e ideas. Te propone un solo paso cada vez, según la energía que dices tener.

Los hábitos pueden ser flexibles y las rutinas valen aunque hagas la mitad: lo que empiezas también cuenta. Un ajolote te acompaña y tiene un cuarto que puedes decorar; nunca se pone triste ni hay que cuidarlo.

No es un tratamiento ni promete que vayas a rendir más. Lo tuyo se queda en tu navegador, o también en tu cuenta si la creas.
