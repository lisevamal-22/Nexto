# Decisions

Decisions taken where the specification left room. Phase 1.

| Decision | Reason |
|---|---|
| Energy, tone and conversations are saved but left out of the change log | They are preferences or history, not changes to someone's plans |
| The reason in "Siguiente paso" is written by code, not by AI, even in AI mode (deviates from A4) | It comes from the factor that weighed the most, so it is always true, instant and free |
| Tasks with a time are appointments: shown in the day, never recommended | You attend them, you do not "start" them |
| "Otra sugerencia" is remembered for the browser session only | Rejecting is a neutral signal, so it never affects the score |
| "Con esto me vale por hoy" records progress and brings the task back tomorrow | It closes the day without closing the task |
| A change can be undone only while nothing newer touched the same records | Prevents undo from silently deleting later work |
| The log keeps the last 200 changes | Enough to review, without growing forever |
| Self-harm and emergency phrases are checked locally first, in both modes | Help must not depend on a network call |
| "Tareas" shows a plain list and lets you recover archived tasks although the section comes later | A3 and A7 require that nothing archived is lost |
| Mobile: the assistant input sits below "Siguiente paso" instead of floating | Floating covered the "Empezar" button |
| Added "Ajustes" (tone, data, change log) | The specification needs those controls and names no place for them |

## Before putting it online

`/api/assistant` has no login or usage limit yet. With an API key configured, anyone who can open the site can spend it. Keep it local or behind a password until accounts arrive in phase 4.
