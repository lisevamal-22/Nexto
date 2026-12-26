# Instalar, comprobar y actualizar Nexto

Escrito para quien no lo ha hecho nunca. Los comandos se escriben en una terminal, dentro de la carpeta de Nexto, uno cada vez.

## Qué hace falta

- Un ordenador con [Node.js](https://nodejs.org) 22 o posterior. Para saber si lo tienes: `node -v`.
- Un navegador actual.
- Nada más. Las cuentas y la clave de IA son opcionales.

## Dónde están tus datos

**Sin cuenta, en el navegador donde usas Nexto y en ningún otro sitio.** Tres consecuencias:

- El móvil y el ordenador no comparten datos.
- Cambiar de navegador, de perfil o de dirección es empezar de cero. Para llevártelos, usa una copia.
- Si borras los datos del navegador, se borra todo. Safari puede hacerlo solo si pasas días sin entrar. Descarga una copia de vez en cuando en Configuración, «Privacidad y datos».

**Con cuenta, también en Supabase.** El navegador sigue teniéndolo todo y funciona sin conexión; la cuenta guarda otra copia y la reparte entre aparatos.

## Las tres formas de usarlo

| | Para qué | Cómo |
|---|---|---|
| Desarrollo | Cambiar el código y verlo al momento | `npm run dev`, en http://localhost:3000 |
| Prueba | Saber si algo se ha roto. Usa datos inventados y una IA falsa: no toca lo tuyo ni gasta | `npm run check` |
| Producción | Usarlo de verdad: más rápido y también sin conexión | `npm run build` y después `npm start` |

Aunque compartan ordenador, `npm run dev` y `npm start` usan la misma dirección, así que comparten tus datos. Para trastear sin tocarlos, abre otro perfil del navegador.

### La primera vez

```bash
npm ci
```

```bash
npm run build
```

```bash
npm start
```

Abre http://localhost:3000. Para apagarlo, pulsa Ctrl y C en la terminal.

## Variables

Van en un archivo `.env.local`, que nunca se sube a GitHub. Copia `.env.example` y cámbiale el nombre. Después de tocarlo, apaga y enciende la app.

| Variable | Para qué | Si falta |
|---|---|---|
| `ANTHROPIC_API_KEY` | La clave de la IA | El asistente funciona en modo demo, con reglas sencillas, y lo dice |
| `ACCESS_CODE` | Un código que inventas tú, de 12 caracteres o más. Se escribe una vez en cada navegador, en Configuración, «Asistente», «Más opciones» | En producción la IA queda **apagada**, aunque haya clave. En desarrollo no hace falta |
| `AI_PER_MINUTE` | Cuántas veces por minuto se puede llamar a la IA | 10 |
| `AI_PER_DAY` | Cuántas veces al día | 200 |
| `ASSISTANT_MODEL` | Qué modelo se usa | El que indica `.env.example` |
| `SUPABASE_URL` | La dirección del proyecto de Supabase. Activa las cuentas | No hay cuentas: todo queda en el navegador |
| `SUPABASE_KEY` | Su clave **pública** (`publishable`, antes `anon`). Nunca la secreta (`secret` o `service_role`): la app no la necesita | Igual |
| `PRIVACY_WHO`, `PRIVACY_CONTACT` | Quién responde de los datos y cómo escribirle. Se ven en `/privacidad` | La página dice que es un borrador |
| `DATA_REGION` | Dónde está la base de datos, por ejemplo «Fráncfort, Alemania» | No se dice |
| `NEXTO_TRIAL` | Con `1`, avisa de que es una versión de prueba. En las de prueba de Vercel sale solo | No avisa |

Con cuentas, la IA se abre al entrar: `ACCESS_CODE` no hace falta y cada persona tiene su límite.

Si cambias `ACCESS_CODE`, todos los navegadores tienen que escribir el nuevo. Así se cierra el paso a alguien.

## Gasto de la IA

- Cada mensaje al asistente es una llamada, y a veces hay un segundo intento. Los límites cuentan entre todos los que tengan el código.
- La cuenta se lleva en la memoria del servidor: al reiniciarlo empieza de cero, y si el alojamiento usa varios servidores a la vez, cada uno lleva la suya.
- Por eso, **pon también un límite de gasto en la web del proveedor de la IA**. Es el único que no se puede saltar.
- La IA de verdad todavía no se ha probado con esta app. Antes de fiarte, ejecuta `npm run eval` con tu clave: manda unos cien mensajes, así que cuesta dinero, y dice cuántos entiende bien.

- **Con cuentas**, además, cada persona tiene 60 usos al día y todas juntas 300. Se cuentan en la base de datos y se cambian allí:

```sql
update private.limits set ai_per_person = 40, ai_in_total = 200;
```

## Cómo está montado

```
Navegador ── todo lo tuyo, siempre
   │  solo habla con Nexto
Nexto en Vercel ── páginas, IA y sesión (en una cookie que ninguna página puede leer)
   ├── Supabase ── cuentas y copia de los datos
   └── Anthropic ── IA, si hay clave
```

La base de datos decide qué ve cada persona. Si Nexto se equivocara, seguiría sin poder enseñar lo de otra.

## Los tres entornos

| | Dirección | Base de datos | IA |
|---|---|---|---|
| Desarrollo | Tu ordenador, `npm run dev` | Ninguna, o la de usar y tirar: `node supabase/local.mjs` | Ninguna |
| Prueba | La que Vercel hace para cada rama | Un proyecto de Supabase aparte | Sin clave, o una con tope muy bajo |
| Producción | La definitiva | El suyo | La suya |

En Vercel, cada variable se escribe por separado para «Preview» (prueba) y «Production». **Nunca pongas en prueba la base de datos de producción.** Nada de datos reales en prueba.

## Un enlace para compartir, sin cuentas ni IA

La forma corta. Cada persona tiene su propio Nexto en su navegador y nadie ve lo de otra. No hace falta ninguna variable.

1. ✋ Crea una cuenta en [Vercel](https://vercel.com) con la de GitHub.
2. ✋ En https://vercel.com/new, importa `Nexto`. No toques nada ni escribas variables. Pulsa «Deploy».
3. Abre `/api/salud`: tiene que decir `"ok":true`, `"data":"off"` y `"ai":"off"`.

- Cualquiera que tenga el enlace puede entrar. Los buscadores no lo muestran.
- **Desde entonces, lo que se sube a `main` se publica solo.**
- Tus datos de `localhost` no viajan al enlace: descarga una copia allí y recupérala en la dirección nueva.

## Ponerlo en internet con cuentas

Hoy no está publicado. Cada paso marcado con ✋ lo haces tú, porque es tu cuenta, tu dinero o tu decisión.

1. ✋ Crea una cuenta en [Supabase](https://supabase.com) y otra en [Vercel](https://vercel.com). Los planes gratuitos valen para empezar; mira si tu uso entra en ellos.
2. ✋ En Supabase, crea dos proyectos en una región de la Unión Europea: `nexto-prueba` y `nexto`. Guarda la contraseña de cada base de datos en tu gestor de contraseñas.
3. En cada uno, aplica los archivos de `supabase/migrations`, en orden y enteros (en «SQL Editor»).
4. En cada uno, en «Authentication»:
   - «Site URL»: la dirección de Nexto que le toca.
   - Contraseña mínima: 10 caracteres.
   - Plantillas de correo «Confirm signup», «Reset password» e «Invite user»: pega las de `supabase/templates`. Sin esto los enlaces no llevan a Nexto.
   - **¿Quién puede registrarse?** Si cualquiera con el enlace, deja activado «Allow new users to sign up». Si solo a quien tú invites, desactívalo.
   - **«Confirm email».** Con el correo de Supabase los mensajes solo llegan a tu equipo: hasta tener un servicio de envío, desactívalo o nadie más podrá terminar de crear su cuenta. Mientras tanto, «No recuerdo la contraseña» tampoco llega a los demás.
5. ✋ En Vercel, importa el repositorio de GitHub y escribe las variables: primero las de prueba y luego las de producción.
6. Abre `/api/salud`: tiene que decir `"ok":true` y `"data":"ok"`.
7. Haz la lista de comprobación en la dirección de prueba. Solo después, en la de producción.

**Dominio.** Vercel da una dirección con `https://` gratis. Para una propia: ✋ cómprala, añádela en Vercel y copia donde la compraste los registros que te diga. Cambia también «Site URL». Hazlo antes de usarlo en serio: quien no tenga cuenta empezará de cero.

**Correo.** El de Supabase sirve solo para tu equipo y manda dos a la hora. Para invitar a otras personas sin más, crea su usuario en «Authentication» con una contraseña y que la cambien al entrar. Para abrirla, hace falta un servicio de envío con dominio propio.

## Prueba privada

Empieza una semana solo contigo; después, con tres o cinco personas conocidas. Que cada una haga esto con sus palabras, sin instrucciones:

1. Entrar por primera vez y ajustar lo básico
2. Crear tareas hablando
3. Terminar un paso pequeño
4. Llevar un proyecto
5. Apuntar un hábito flexible
6. Hacer media rutina
7. Entrar en modo rescate
8. Volver tras varios días
9. Decorar el cuarto del ajolote
10. Mirar Análisis
11. Cambiar los avisos
12. Usarlo en el móvil y en el ordenador
13. Quedarse sin conexión un rato

Lo que cuenten con «Contar algo de Nexto» se lee así (`ia` es que el asistente se ha equivocado, y `bien`, que algo ayuda; el resumen por apartado está en `MEJORA.md`):

```sql
select id, at, kind, text, details, severity, state from private.reports order by at desc;
```

| Gravedad | Qué es | Cuándo se arregla |
|---|---|---|
| Crítica | Se pierden datos, se ve lo de otra persona o no se puede entrar | Se para todo y se arregla |
| Alta | Algo importante no funciona y no hay otra forma de hacerlo | Esta semana |
| Media | Molesta o confunde, pero se puede seguir | Con lo siguiente |
| Baja | Aspecto o idea | Se mira si encaja con lo que Nexto quiere ser |

No todo lo que se sugiera se hace. Durante la prueba, solo arreglos.

## Antes de abrirla a cualquiera

- [ ] Dos semanas de prueba privada sin nada crítico ni alto abierto
- [ ] Plan de Supabase con copias diarias, y **una copia recuperada de verdad**
- [ ] `PRIVACY_WHO` y `PRIVACY_CONTACT`, y el texto de `/privacidad` revisado por alguien que sepa. Puede haber datos de salud, como la medicación
- [ ] Servicio de correo con dominio propio
- [ ] `npm run eval` pasado con la IA de verdad y tope de gasto en la web del proveedor
- [ ] Algo que mire `/api/salud` y te avise
- [ ] Revisión de seguridad de alguien de fuera
- [ ] Media hora en un iPhone y en un Android de verdad, también con lector de pantalla

## Copias de la base de datos

| | Plan gratuito | De pago |
|---|---|---|
| Automáticas | **No hay** | Diarias, 7 días |
| A mano | Con el comando de abajo, una por semana mientras dure la prueba | También, una al mes, fuera de Supabase |

La copia sale cifrada. Guárdala con su clave en sitios distintos: sin la clave no se abre. Borra las de más de tres meses, porque dentro sigue lo de quien ya se ha ido.

`DATABASE_URL` es la dirección de conexión que da Supabase en «Connect». No la escribas en ningún archivo del proyecto.

```bash
read -rs DATABASE_URL && read -rs BACKUP_PASSWORD && export DATABASE_URL BACKUP_PASSWORD
```

```bash
supabase/backup.sh ~/copias-nexto
```

**Recuperar.** En un proyecto nuevo con las migraciones puestas, nunca encima del que falla:

```bash
supabase/restore.sh ~/copias-nexto/nexto-FECHA.copia
```

Después cambia `SUPABASE_URL` y `SUPABASE_KEY` en Vercel y vuelve a publicar. La gente entra con la misma contraseña, y cada navegador devuelve a la cuenta lo que se hizo después de la copia. Lo que se borró después puede volver a aparecer.

`pg_dump` tiene que ser de la misma versión que la base de datos o más nuevo; si no, lo dice y no hace nada.

**No uses el botón de recuperar de Supabase sin más.** Deja la base como estaba, pero los navegadores no se enteran. Justo después, antes de abrir la app, ejecuta esto en «SQL Editor»:

```sql
update public.accounts set epoch = gen_random_uuid(), recovered = version;
```

Las pruebas ensayan esto cada vez con datos inventados. En tu Supabase hay que ensayarlo una vez a mano.

## Vigilar

- `/api/salud` dice si responde la app y la base de datos, y qué versión es. Devuelve 503 si la base no contesta.
- Los registros están en Vercel, «Logs». Cada línea tiene `level`, `event` y nada personal. Busca `"level":"error"`.

| `event` | Qué es | Qué mirar |
|---|---|---|
| `accounts.unreachable`, `accounts.failed` | Supabase no contesta o falla | Su página de estado. En el plan gratuito, si se ha parado por falta de uso |
| `data.failed` | No se pudo guardar o leer una cuenta | El `code` y la última migración |
| `account.enter_refused` | Correo o contraseña que no coinciden | Muchas seguidas: alguien prueba claves. A los diez intentos se corta un cuarto de hora |
| `ai.failed` | La IA falló; `kind` 401 es la clave, 429 el límite, 529 está saturada | La web de Anthropic. La app sigue en modo demo |
| `ai.held` | Alguien llegó al límite del día | Si es habitual, sube el límite o mira el gasto |
| `ai.used` | Cuánto gastó cada uso | Para calcular el coste |
| `browser.failed` | Falló una pantalla; `at_line` dice dónde | Repetirlo y hacerle una prueba |

Gasto de IA y uso, sin mirar qué hace nadie:

```sql
select day, count(*) personas, sum(calls) usos, sum(input) entrada, sum(output) salida from private.ai_usage group by day order by day desc;
```

La primera semana, cada día; el primer mes, dos veces por semana; después, una.

## Si algo se cae

1. Abre `/api/salud`. Si no contesta, es Vercel o la última publicación. Si dice `"data":"down"`, es Supabase.
2. **La última publicación:** en Vercel, «Deployments», elige la anterior y «Promote to Production».
3. **Supabase:** no hay que correr. Los navegadores siguen funcionando y envían lo pendiente al volver.
4. **Una clave se ha escapado:** cámbiala en su web y en Vercel, y vuelve a publicar. Las variables no están en el proyecto: apunta en tu gestor de contraseñas cuáles hay.
5. **Se ha visto lo de otra persona:** para el proyecto en Supabase («Pause»), avisa a quien corresponda e investiga antes de abrir. En la Unión Europea puede haber que comunicarlo en 72 horas.

## Cambiar la base de datos

- Un archivo nuevo y numerado en `supabase/migrations`. Los que ya se aplicaron no se tocan.
- Solo se añade. Quitar o renombrar se hace en otra versión, cuando ya nadie use lo anterior: así la versión de antes sigue funcionando y se puede volver atrás.
- Primero las pruebas, después `nexto-prueba`, luego una copia y al final producción. Entre `begin;` y `commit;`: si falla, no cambia nada.
- Una migración que borre algo necesita tu permiso y una copia recuperable.

## Lista de comprobación

- [ ] Abre Inicio y crea una tarea. Recarga: sigue ahí.
- [ ] Termínala y pulsa «Deshacer».
- [ ] Descarga una copia en «Privacidad y datos».
- [ ] En «Desbloquear», mira si dice «modo demo». Si has puesto clave y código, escribe el código y comprueba que cambia.
- [ ] En una ventana privada, sin el código, «Desbloquear» tiene que decir «modo demo».
- [ ] Con cuenta: entra en dos aparatos, crea algo en uno y míralo en el otro.
- [ ] Espera medio minuto, quita la conexión y recarga: la app se abre.

## Actualizar

1. Descarga una copia de tus datos.
2. Apunta dónde estás, por si quieres volver:

```bash
git rev-parse --short HEAD
```

3. Trae lo nuevo y vuelve a construir:

```bash
git pull
```

```bash
npm ci
```

```bash
npm run build
```

```bash
npm start
```

Los datos se adaptan solos al abrir. Quien tuviera la app guardada recibe la nueva en cuanto entra con conexión.

## Volver a la versión anterior

Cambia `ABC1234` por lo que apuntaste:

```bash
git checkout ABC1234
```

Después, `npm ci`, `npm run build` y `npm start`. Para volver a lo último, `git checkout main`.

Si la versión nueva había cambiado la forma de guardar los datos, la anterior no sabrá leerlos: lo dirá, sin borrar nada, y te dejará descargarlos. En ese caso, recupera la copia que hiciste antes de actualizar.

## Si algo falla

| Qué ves | Qué hacer |
|---|---|
| «Puerto en uso» o `EADDRINUSE` | Ya hay una copia encendida. Ciérrala, o usa otra puerta: `npm start -- -p 3001`. Ojo: con otro número, los datos son otros |
| La IA sigue en demo | Mira la terminal: si falta el código, lo dice. Después, escríbelo en Configuración |
| «No se ha podido guardar» | El navegador no tiene sitio o no deja. Pulsa «Reintentar»; si sigue, descarga una copia |
| No se abre | La pantalla explica por qué y deja descargar tus datos tal como están |
| Quieres pedir ayuda | En «Privacidad y datos», «Más opciones», están los últimos fallos técnicos, sin nada de lo que has escrito |
