# PART A. PERMANENT SPECIFICATION

## A1. What we are building

A web app that helps people run their everyday life, get past task paralysis, build sustainable habits and understand their own behavior. It is for anyone who struggles with organization, consistency, motivation, starting tasks or managing time. It borrows strategies that help people with executive-function difficulties, including ADHD, but it is not a medical or diagnostic product and never presents itself as one.

**Philosophy:** "The app should not require you to have a good day to work. It should work especially well when you don't."

When two solutions compete, choose using these principles, in this order:

1. Starting must be easier than postponing.
2. Fewer decisions and less on screen.
3. Reward progress, not perfection.
4. Adapt to the user's energy and circumstances.
5. Coming back after a break carries no guilt.

## A2. Rules that are never broken

- All interface text is in Spanish (Spain), informal "tú". Code, identifiers and commits are in English.
- No guilt. Do not show broken streaks, counts of overdue tasks, red "late" states, or copy such as "has fallado", "llevas X días sin..." or "deberías haber...".
- Partial progress is real progress. It is stored, shown and counted.
- Points, rewards and pet items are never lost or taken away.
- Show one recommendation by default, never a list, unless the user asks for more.
- No fake functionality. Anything that is not really implemented is labelled "Prototipo" in the interface or left out. No buttons that do nothing.
- No invented data. Example data is marked "Datos de ejemplo", can be deleted in one action, and is never mixed with real data in analytics.
- The app never sends messages, confirms appointments, buys anything or acts outside itself without explicit authorization for that specific action.

## A3. AI assistant

**Role.** The user writes or dictates whatever is on their mind, unorganized. The assistant turns it into something they can act on. Opening line: "Vale, cuéntame. ¿Qué tenemos hoy entre manos?"

**Classification.** Each idea in the input becomes exactly one of:

| Type | What happens |
|---|---|
| Task | Created, with category, estimate and a first microaction |
| Project | Proposed as a project with its first tasks |
| Vague intention | Kept as an intention; offer one concrete first step |
| Said with detours: "ay, pues debería…", "necesito…", "tendría que…" | A task named after the thing itself ("Llamar al banco"), one for each duty (`domain/spoken.ts`). "Me gustaría" and "quiero" stay intentions, named clean too |
| Concern | Acknowledged; not turned into a task unless the user wants that |
| Information | Saved as a note; no action required |

Possible dependencies between items are detected as suggestions and are not active until confirmed.

**Style.** Three modes: Cercano (warm, encouraging), Directo (brief, practical) and Adaptativo (default, mixes both according to context). In every mode: normally 1 to 3 sentences, at most one question per turn, no judgment, no condescension, no lectures, no diagnosis. In Adaptativo, decide first what the person needs: support, instructions or help deciding. If there is distress, acknowledge it in one sentence before proposing anything.

**Serious distress.** If the user expresses thoughts of self-harm or an emergency, stop organizing tasks, respond with care and show the Spanish help lines: 024 (suicidal behavior) and 112 (emergencies).

**Autonomy.**

| Does it directly, with visible "Deshacer" | Asks first |
|---|---|
| Create straightforward tasks | Change important deadlines |
| Categorize and group tasks | Reschedule significant commitments |
| Split tasks into microactions | Delete or archive important information |
| Suggest time estimates | Make a dependency mandatory |
| Flag possible duplicates | Merge duplicates |
| Record progress the user confirmed | Restructure a project |
| Plan a task for a day or time the user named | Move an appointment |
| Create a habit with a stated frequency, record it or skip today | Change a habit's frequency or amount, pause or archive it, create or change a routine |
| Tag, prioritize or start a task when asked | Create, pause, finish or archive a project; put a task in one; set a repetition |

Every automatic change is written to an activity log with what changed, why and how to undo it. If it is unclear which column applies, ask first.

The user can make the assistant ask more often, never less: `autonomy.ts` holds what it may do alone, and the rest always asks, whatever a preference, a copy or the model says.

**Conversation.** "Desbloquear" is one continuous thread. A reply carries at most one interactive block. One or two clear tasks are saved directly; three or more, or any doubt, go to an editable list first. A completed or pending task the user already has is used, never duplicated. Emotions shape the reply and are never stored as data about the person.

**Technical contract.** The model proposes actions from a closed list and code decides the permission (`src/domain/actions.ts`), whatever the model claims. The model returns structured data validated against a schema, and application code applies the changes. The model never writes to the database directly. If the response is invalid or the service fails, the user's text is kept and they can retry. Calls go through the server; the key never reaches the browser.

## A4. Next Move ("Siguiente paso")

Application code chooses the task with an explicit, testable scoring function and writes the reason from the factor that weighed most. The AI only helps break the task down. This makes recommendations consistent and explainable.

1. **Exclude** tasks that are completed, discarded, postponed to later or blocked by a confirmed dependency.
2. **Score** the rest on: real deadline proximity, importance, fit with declared energy, estimated duration, difficulty of starting, and observed preferences. Low energy favors short, easy-to-start tasks. Keep the weights in one configuration file.
3. **Show** one task, its first microaction, estimated duration and one sentence saying why this one.

Actions: Empezar, Hazlo más pequeño, Otra sugerencia, Ver más opciones (up to 3), Ahora no (postpone), Descartar, Tengo poca energía. Emphasize "Empezar", keep two others visible and put the rest in a menu.

- Rejecting a suggestion is a neutral signal. It is not repeated in that session.
- An inferred deadline or dependency never counts as real until the user confirms it.
- After three rejections in a row, ask one question about what is in the way and use the answer.
- With no candidates, say so calmly and offer to unload thoughts or rest. Do not invent a task.

## A5. Tasks

Fields: title, description, notes, tags, category, project, priority (none unless someone chose it), deadline, estimated duration, actual duration, energy requirement (low, medium, high), difficulty of starting, status, dependencies, repetition and microactions.

Status: Bandeja, Pendiente, En marcha, Terminada, Archivada. "Bandeja" holds what is not organized yet; organizing it is optional.

**Three kinds of date, never mixed.** A *deadline* is when it must be done. A *plan* is when the user means to do it, and moving it never touches the deadline. An *appointment* happens at a fixed time and is attended, not started. Plans and appointments are scheduled blocks; the deadline belongs to the task.

**Progress** is computed by code and never goes down because a step was made smaller. No percentage is shown when it would be invented (fewer than two steps, or effort levels). A project weighs its tasks by estimated time. Finishing all the steps offers to close the task and never closes it alone.

**Projects** are Propuesto, Activo, En pausa, Terminado or Archivado. The tasks of a paused or closed project rest with it, unchanged, and are not recommended. Closing a project with open tasks asks what to do with them.

A task can have three effort levels. Example, "Estudiar inglés": **Mínimo** open the app, **Intermedio** learn five words, **Completo** a full lesson. Any level reached counts as an achievement for that day. A task with progress shows what was done, never what is missing. The user decides whether a lower level closes the task or leaves it open.

## A6. Habits and routines

| Recurrence | Next occurrence | If a day is missed |
|---|---|---|
| Specific weekdays | Next chosen weekday | Goes to the next chosen day |
| Every X days | Actual completion date + X days | Stays available today; nothing accumulates |
| X times per week | Any day until the weekly count is met | Count resets on Monday, with no debt |
| X times per week, with usual days and rest | Its usual days; if one is missed, the next day that keeps the rest | Never carried to the next week |
| Every X weeks or months, with a day or without | From that day until it is done | Counts from the usual day nearest to the last time |
| Approximate frequency | A window, e.g. every 5 to 8 days after completion | Shown as "buen momento", never as late |

Habits use all the rows. Repeating tasks use chosen weekdays, every X days and a day of the month, and the first and last can be every X weeks or months. Only one real occurrence exists at a time; the following ones are drawn as "Previsto" and never accumulate.

Example: washing hair every 2 days, planned for Monday and done on Tuesday, is next due on Thursday. Recurrence works on calendar dates in the user's time zone. Default zone: Europe/Madrid.

A routine is a set of steps tracked separately. Three of five is recognized as meaningful progress. Completing them all adds an extra achievement. A routine holds habits, not copies: a habit can be in several and is recorded once per day.

**A habit is something practised; a task is something finished.** If it is unclear which one applies, ask. A habit never becomes late, never leaves debt and never shows what was not done. "Hoy no" needs no reason.

**Records.** One per habit and day: done, partly done or skipped. A partial record always counts. Any of the three versions (Mínimo, Intermedio, Completo) is a full "hecho". Changing the frequency applies from that day on and never rewrites the past. A paused habit is not expected, suggested or reminded.

**Recognition** is one system for the whole app (`recognition.ts`, `rewards.ts`, `achievements.ts`), computed by code from the records, once each, and only ever taken back by undoing. Levels say how far the room has grown, never anything about the person. No streaks, no currency, no penalties, no deadlines and nothing random. The assistant can explain points, never give or change them. Points can be turned off: then no figure appears anywhere and everything in the room is available.

**Reminders** are off until the user sets one. How any notice is given is in A13.

**Treatments and medicines** are recorded and reminded, never negotiated: the assistant does not suggest, shrink, skip or re-schedule them.

## A7. Energy, rescue mode and return

**Energy.** Baja, Media or Alta. Asked once a day on opening Inicio, in a card with three scenes of the axolotl that can be left ("Ahora no") and does not insist (`EnergyCard.tsx`). It is not shown on Inicio; it changes at any time from "Más" in the next step. It describes this moment, not the person. It is never a score.

**Rescue mode ("Modo rescate").** The user can start it at any time; the app may offer it but never forces it. Steps: hide everything non-essential, review what is truly pressing, propose what to drop, postpone or shrink, then offer one manageable action. Never move all overdue tasks to tomorrow automatically. Anything dropped is archived after confirmation and can be recovered.

**Return.** After 3 or more inactive days, replace the normal Home with a short welcome and one easy action. Do not mention the number of days or pending tasks. Offer to review the backlog later.

**Memory.** What the user said, what code observed (at least 5 real events, never examples) and the working context are kept apart. "Lo que recuerdo de ti" shows origin and use, and allows editing and deleting. No health data, emotions or personality inferences.

## A8. Analytics

A main pillar: the user enjoys data and discovering patterns. The purpose is self-understanding, not judgment.

Metrics: completed tasks, partial actions, completion rates, habit frequency, weekly and monthly trends, time per project, estimated versus actual time, frequently postponed tasks, activity by time of day, declared energy versus completed activity, and return after inactivity.

Compute everything from a log of real events, recorded from the first version. Show an insight only when there is enough data (initially 14 days and 10 relevant events); otherwise explain what is still needed. Phrase findings as observations, not causes: "Sueles completar más por la mañana".

**One source.** Every figure comes from `src/domain/analytics`: the screen, the assistant, the report and the CSV call the same functions, and each metric is defined once in `METRICS`. Figures and sentences are always written by code. The model may only add a comment below, with permission, and it is dropped if it contains a figure that was not sent or judges the person (`safeComment`).

**Always.** Each figure opens the records behind it, as many as it says. Compare only stretches of the same length, and not at all without enough earlier data. "Sin datos" is not zero. Fewer than five points are told, not drawn. Each chart has a question as its title, its answer in a sentence and a table. Treatments get no observations and are left out of what is exported unless the user includes them. New sentences must pass the `JUDGES` test.

## A9. Companion: the axolotl

**Personality:** loving, curious, playful, gentle, expressive, supportive. Its affection never depends on productivity. It never dies, leaves, gets ill, goes hungry, needs care or becomes sad because of the user.

**The character:** mint green, with a round head wider than its body, large dark eyes set wide apart, a thin wavy smile, soft rosy cheeks, three leaf-shaped sage gills on each side and a leaf-shaped tail. Matte skin. It is one 3D model, kept as code in `art/` and rendered beforehand to images in layers (`public/art/`). A pose turns or slides parts; it never changes a size. Nobody draws it again by hand: a new pose is added to `art/scene.py` and rendered. It is not interactive 3D and is never called that.

**Behavior:** ten moods, decided by `moodOf` from what is happening now and the time of day. That function receives nothing about absence or productivity, on purpose. Each action gives one single reaction. Big things wait while the user writes, during "Empezar" and in rescue mode. With serious distress there is no axolotl, points or celebration. A caress (`stroke.ts`: the mouse passing over, a finger going sideways) makes it close its eyes and lean, with small hearts; it gives nothing, is not recorded and is never asked for. Its movement, celebrations, sound and each of its places can be turned off, and without movement every mood still reads.

**Movement:** a new mood changes the image. The rest (breathing, blinking, gills, tail, hops) moves the layers with `transform` and `opacity` only, is almost still most of the time, and stops out of view.

**Home:** a rounded nook by the water, in cool white, pale mint, sage and light blue: no cream, beige or yellow. Two compositions, wide and tall. Eight places, one item in each, always one of ours; each item is rendered in its place with its own shadow, so any mixture goes together. Every item not yet available says how it arrives. The ids of the items never change. It creates no chores or obligations.

## A10. Visual design

Ethereal glass: a calm place made of soft light, translucent sheets and drops of water. Refined, contemporary, memorable and welcoming. It must not look like a children's game or a generic AI dashboard. `DESIGN.md` says which token to use for what; read it before styling anything.

- **Base, almost everywhere:** a cool white canvas with a soft light of blue and green that changes a little in each section, translucent sheets on it, generous whitespace, clear hierarchy, few containers.
- **Signature:** the "Siguiente paso" panel, a sheet of floating glass with a drop whose water is the minutes. One per screen; nothing else competes with it.
- **Depth:** tone, edge and shadow together, always from an `--e-*` token. In the dark, what is higher is lighter.
- **Glass:** four levels, by what they hold (`DESIGN.md`). Blur only on what floats and on a few main sheets, never on lists, and hardly any on a phone. No large blocks of solid color.
- **Organic shapes:** in the light behind the content, always still, and in the drops. Never as loose decoration.

**Color.** Blue leads, green accompanies and means done. The brand colors are blue `#A9C4D9` and green `#7F9A86`; their ramps come from them. Neutrals are cool: no cream, beige or warm grey in the interface. The axolotl and its home have their own cool palette (A9). Color has a fixed meaning and never carries information alone. Avoid excessive pink and stereotypically feminine aesthetics.

**Typography.** One expressive typeface for headings and one highly legible typeface for the interface. Both must support Spanish characters.

**Avoid:** decorative gradients, heavy shadows, rows of identical cards, emoji as icons, a metrics strip at the top of Home, and decoration without a function.

**Quality floor:** WCAG AA contrast, full keyboard use, visible focus, touch targets of at least 44 px, `prefers-reduced-motion` respected, and layouts that work from 360 px to 1440 px and beyond. Animations are short and explain a change or celebrate progress.

## A11. Structure

| Section | Purpose |
|---|---|
| Inicio | Today, assistant and Next Move |
| Desbloquear | Unload thoughts and organize them with AI |
| Tareas | Tasks, projects and microactions |
| Calendario | Day, week and month |
| Hábitos | Habits and routines |
| Análisis | Statistics and insights |
| Ajolote | The companion and its room |

Avisos and Configuración are not sections: they open from the bell and the picture, on every page.

Desktop: sidebar with all seven. Mobile: bottom bar with Inicio, Tareas, Desbloquear (center, emphasized), Hábitos and Más.

The modules form one system: completing something updates the task, the event log, the calendar, the rewards and the axolotl from a single action. You may propose improvements to this structure if you explain them.

## A12. Technical basis

- TypeScript, React and Next.js, with server routes for AI. If the project already uses another stack, keep it and tell me.
- Domain logic (scoring, recurrence, rewards, analytics) in pure functions, separate from the interface and covered by tests.
- Storage behind a single data-access layer: persistent in the browser (IndexedDB), and with an optional account also in PostgreSQL.
- Core entities: User, Preferences, Project, Task, Microaction, Habit, HabitLog, Routine, RoutineStep, EnergyLog, ScheduledBlock, ConversationMessage, ActivityEvent, Memory, Reward, PetState.
- AI provider behind an interface, with the model name in an environment variable. Check the provider's current documentation before integrating it.
- Without a key, the assistant uses a simple local parser and the interface says "Asistente en modo demo". Never pass this off as AI.
- Private content is not written to server logs or analytics services.
- **Saving.** Everything goes through `commit`, and it is only said to be saved once it is. A new kind of record needs its schema in `backup.ts`, its rules in `integrity.ts` and its place in `COLLECTIONS`. A new achievement declares `one` or `reads`, or the random test fails.
- **AI route.** `guard.ts` decides who enters. In production, without `ACCESS_CODE`, no request reaches the provider. Nothing in the reply of a model is trusted: `hostile.test.ts` must keep passing.
- **Accounts** (off until configured; where they are on, one has to be signed in to use the app; `src/server/accounts.ts`, `src/data/sync.ts`, `supabase/`). The browser holds everything; the account is a copy. All that is written goes through `store.ts`, which notes what has to be sent in the same transaction. Whatever joins two versions is in `merge.ts`. Example data never leaves the browser. The secret key of Supabase is never used. A new table needs row level security, its grants and its line in the test of the wall. Migrations only add, and those applied are not touched. `FORMAT` in `sync.ts` goes up with the version of the copies.
- **Logs** go through `note`, with words of ours and figures only.
- **Content policy** (`src/proxy.ts`): no inline script without its nonce and nothing that writes code while running. Do not loosen it to make a library work.
- **Speed limits**, with the processor four times slower, 3,000 tasks and 20 habits: Inicio 2 s, changing section 500 ms, marking 100 ms, typing 50 ms.
- **Checks.** `npm run check` runs everything. A fault gets first a test that fails. A test that fails sometimes is a failure. Never real data, keys or fixed waits in `e2e/`.

## A13. Preferences and notices

**One place.** Every preference is read with `preferencesOf`, which returns to its default only what is invalid. Every setting is declared once in `settings.ts`: that feeds its page, the search and the links. A new preference needs its default, its entry there, a visible effect outside Configuración and a test. No fixed value a setting covers may stay in screens or domain.

**Settings help, they are not homework.** The app is complete without touching any. At most seven in view on each page, the rest in "Más opciones". They save alone, with "Deshacer". Ask only before changing the zone, restoring or deleting.

**Zones.** Each zone is kept with the instant since it applies, so the past never changes day. Build days and hours with `dates.ts`, never with the device's. Weekly counts always go from Monday to Sunday, whatever the calendar draws.

**Notices** are worked out from the records at that moment (`notices.ts`), so moving, finishing or pausing something corrects them. Only those given are stored, with an identity that stops two tabs repeating one. They only arrive while Nexto is open, and the interface says so. Never in "Empezar", rescue mode, while writing or after serious distress. Quiet hours and the daily maximum do not hold back treatments or times set by hand. No blame, hurry or mention of absence. The bell shows a dot, never a number.

**Reviews** are optional and leave no trace of having been done or skipped. Nothing moves by itself.

**Colours** come only from the tokens in `themes.css`, checked in light and dark and with each accent. The report and paper are always light.

**Private.** Name, photo, notices, settings and what was withdrawn never go to the AI. "Privacidad y datos" must describe exactly what is sent.

The look and its tokens are in `DESIGN.md`. Decisions already taken are in `DECISIONS.md`, the state of each part in `AUDIT.md`, and how to run and update it in `DEPLOY.md`.
