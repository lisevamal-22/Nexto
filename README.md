# Nexto

App de organización personal que propone un solo paso cada vez.

Puedes contarle tu día en una conversación, dividir tareas en pasos, entrar en modo rescate cuando todo es demasiado y ver qué recuerda de ti. Lleva hábitos con frecuencias flexibles y rutinas, sin rachas ni castigos: hacer una parte también cuenta. En Análisis ves cómo avanzas, con los registros que hay detrás de cada cifra, y puedes llevártelo en PDF o CSV. Un ajolote te acompaña y tiene su propio cuarto, que crece con puntos y logros que nunca se pierden y que puedes apagar. En Configuración se adapta a ti: horarios, zona, tono, avisos, tema oscuro, tamaño de letra y lo que ves en Inicio. También organiza tareas y proyectos, reserva ratos en un calendario por día, semana o mes, y guarda copias de seguridad en un archivo.

Hace falta Node 22 o posterior.

```bash
npm install
```

```bash
npm run dev
```

Lo nuevo de cada versión está en `NOVEDADES.md`.

Abre http://localhost:3000. Sin clave de IA, el asistente funciona en modo demo.

Para usar IA, copia `.env.example` como `.env.local`, pon tu `ANTHROPIC_API_KEY` y reinicia. Para usarla a diario, ponerla en internet, actualizarla o volver atrás, sigue `DEPLOY.md`: allí está también el código de acceso, sin el cual la IA no funciona fuera del modo de desarrollo.

## Tus datos y las copias

Todo se guarda en este navegador y, si alguien pone las cuentas en marcha y entras en la tuya, también en ella para tenerlo en varios aparatos. **No hay copias automáticas**, ni forma de volver a un día anterior si no es con una copia tuya.

- **Qué lleva una copia:** todo lo que hay en la app (tareas, proyectos, hábitos, historial, puntos, cuarto, conversación, ajustes y foto). No lleva la lista de cambios para deshacer.
- **Cada cuánto:** una vez a la semana si la usas a diario, y siempre antes de actualizar o de cambiar de navegador. Es un archivo sin cifrar: guárdalo donde guardas lo privado.
- **Cómo se recupera:** Configuración, «Privacidad y datos», «Recuperar desde un archivo». Sustituye lo que haya, y antes te lo enseña y te pregunta. Valen las copias de versiones anteriores.

## Comprobar que todo funciona

```bash
npm run check
```

Hace todo seguido: tipos, revisión del código (`npm run lint`), lógica (`npm test`), construcción y navegador (`npm run e2e`). Tarda unos seis minutos. La primera vez hace falta el navegador de pruebas: `npx playwright install chromium`. Las pruebas de las cuentas usan los servicios de Supabase en tu propio ordenador: hacen falta PostgreSQL 16 y Docker. Sin ellos, `SIN_CUENTAS=1 npm run check` hace todas las demás. La evaluación con la IA real gasta saldo y va aparte: `npm run eval`.

El estado de cada parte, con lo que se ha comprobado, está en `AUDIT.md`, las decisiones en `DECISIONS.md` y el diseño en `DESIGN.md`.

Los avisos solo llegan mientras la app está abierta; una cita se puede llevar al calendario del móvil con un archivo.
