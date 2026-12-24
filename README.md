# Nexto

App de organización personal que propone un solo paso cada vez.

Puedes contarle tu día en una conversación, dividir tareas en pasos, entrar en modo rescate cuando todo es demasiado y ver qué recuerda de ti. También organiza tareas y proyectos, reserva ratos en un calendario por día, semana o mes, y guarda copias de seguridad en un archivo.

Hace falta Node 22 o posterior.

```bash
npm install
```

```bash
npm run dev
```

Abre http://localhost:3000. Sin clave de IA, el asistente funciona en modo demo.

Para usar IA, copia `.env.example` como `.env.local`, pon tu `ANTHROPIC_API_KEY` y reinicia. `ASSISTANT_MODEL` cambia el modelo. Antes de publicar la app en internet, lee el final de `DECISIONS.md`.

Pruebas: `npm test`. Tipos: `npm run typecheck`. Evaluación de la IA real (gasta saldo): `npm run eval`. Los datos se guardan solo en el navegador.
