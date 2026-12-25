# Instalar, comprobar y actualizar Nexto

Escrito para quien no lo ha hecho nunca. Los comandos se escriben en una terminal, dentro de la carpeta de Nexto, uno cada vez.

## Qué hace falta

- Un ordenador con [Node.js](https://nodejs.org) 22 o posterior. Para saber si lo tienes: `node -v`.
- Un navegador actual.
- Nada más. No hay base de datos ni cuentas. La clave de IA es opcional.

## Dónde están tus datos

**En el navegador donde usas Nexto, y en ningún otro sitio.** El servidor solo entrega la app y, si la activas, habla con la IA. Tres consecuencias:

- El móvil y el ordenador no comparten datos.
- Cambiar de navegador, de perfil o de dirección es empezar de cero. Para llevártelos, usa una copia.
- Si borras los datos del navegador, se borra todo. Safari puede hacerlo solo si pasas días sin entrar. **No existen copias automáticas**: descarga una de vez en cuando en Configuración, «Privacidad y datos».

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

Si cambias `ACCESS_CODE`, todos los navegadores tienen que escribir el nuevo. Así se cierra el paso a alguien.

## Gasto de la IA

- Cada mensaje al asistente es una llamada, y a veces hay un segundo intento. Los límites cuentan entre todos los que tengan el código.
- La cuenta se lleva en la memoria del servidor: al reiniciarlo empieza de cero, y si el alojamiento usa varios servidores a la vez, cada uno lleva la suya.
- Por eso, **pon también un límite de gasto en la web del proveedor de la IA**. Es el único que no se puede saltar.
- La IA de verdad todavía no se ha probado con esta app. Antes de fiarte, ejecuta `npm run eval` con tu clave: manda unos cien mensajes, así que cuesta dinero, y dice cuántos entiende bien.

## Ponerlo en internet

No está publicado en ningún sitio. Para uso propio con código está preparado; **para varias personas no**, porque no hay cuentas.

1. Descarga una copia de tus datos: en la dirección nueva empezarás de cero.
2. Elige un alojamiento que admita Next.js con Node 22 y conéctalo a tu repositorio de GitHub. Comando de construcción: `npm run build`. De arranque: `npm start`.
3. Escribe las variables en la configuración del alojamiento, nunca en el código.
4. Comprueba que la dirección empieza por `https://`. Sin eso no se guarda el código, ni funciona sin conexión.
5. Haz la lista de comprobación y recupera tu copia.

El código protege la IA, no la app: quien tenga la dirección puede abrir Nexto, pero verá el suyo vacío, no tus datos.

## Lista de comprobación

- [ ] Abre Inicio y crea una tarea. Recarga: sigue ahí.
- [ ] Termínala y pulsa «Deshacer».
- [ ] Descarga una copia en «Privacidad y datos».
- [ ] En «Desbloquear», mira si dice «modo demo». Si has puesto clave y código, escribe el código y comprueba que cambia.
- [ ] En una ventana privada, sin el código, «Desbloquear» tiene que decir «modo demo».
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
