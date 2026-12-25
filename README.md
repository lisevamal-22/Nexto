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

Abre http://localhost:3000. Sin clave de IA, el asistente funciona en modo demo.

Para usar IA, copia `.env.example` como `.env.local`, pon tu `ANTHROPIC_API_KEY` y reinicia. `ASSISTANT_MODEL` cambia el modelo. Antes de publicar la app en internet, lee el final de `DECISIONS.md`.

Pruebas: `npm test`. Tipos: `npm run typecheck`. Evaluación de la IA real (gasta saldo): `npm run eval`. Los datos se guardan solo en el navegador. Los avisos solo llegan mientras la app está abierta; una cita se puede llevar al calendario del móvil con un archivo.
