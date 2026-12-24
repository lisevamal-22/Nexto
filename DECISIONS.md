# Decisions

Decisions taken where the specification left room. 

## Phase 1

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

## Phase 2

| Decision | Reason |
|---|---|
| In a review list, pressing "Guardar todo" accepts the dates it shows, even if the question about them was not answered. Dependencies stay off unless ticked | The date is visible next to each task; a dependency hides tasks, so silence is not enough |
| Saving a list and closing it are one change | Undoing brings the list back as it was |
| Next to a confirmation, the model's own reply is not shown | It may claim that the change is already done or confirmed |
| Today's tasks go to the AI only when the message asks about today | An unrelated message has no reason to reveal appointments |
| What is in the way ("El tiempo", "Las ganas"...) and the rejection count live only in the session | They describe a moment, not the person |
| A tone asked for in the conversation lasts until the page is reloaded unless the user makes it permanent | It was asked for "this conversation" |
| Decomposing in demo mode uses a few templates by kind of task | Honest and predictable; the AI gives specific steps |
| Rescue decisions are applied together at the end, also when leaving halfway | One confirmation and one undo |
| Observed affinities have a small effect without asking; best time of day and typical duration wait for a yes | The first only nudges ties, the others change suggestions and estimates |
| Deleting the conversation also removes the copies kept in the change log, and has no undo | Deleting must really delete |
| Browser database version 2; phase 1 messages gain empty new fields and nothing else changes | Nothing saved in phase 1 may be lost |

## Before putting it online

`/api/assistant` has no login or usage limit yet. With an API key configured, anyone who can open the site can spend it. Keep it local or behind a password until accounts arrive in phase 4.

## Measuring the real AI

`src/ai/eval/messages.ts` holds 31 messages with their expected result. `npm test` runs them against the demo rules. `npm run eval` also sends them to the real model: it needs `ANTHROPIC_API_KEY` in the environment, costs money and passes at 90 %. It has not been run yet.
