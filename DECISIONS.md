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

## Phase 3

| Decision | Reason |
|---|---|
| A day without more context ("el jueves") is taken as a deadline, with one tap to say "No es el límite, lo haré ese día" | Losing a real deadline is worse than an extra tap |
| Priority is empty unless someone chose it. The old value 2 was the default, so it became "none" | Nobody had decided it |
| Tasks with a time from phases 1 and 2 became appointments with a block, and lost their deadline | They were already treated as appointments |
| "Ya no hace falta" archives. Only an archived item can be deleted for good, after a warning and without undo | Nothing disappears by accident, and deleting really deletes: its name also leaves the change log |
| A finished piece of a step covers half of what was left of that step | Asking for something smaller must never reduce progress |
| When moving a repeating task the calendar asks "Solo esta vez" or "Esta y las siguientes". The assistant always moves only this one | The narrower change is the safer guess |
| Every action done by dragging elsewhere is done with buttons and fields here; there is no dragging | Works the same with keyboard, touch and screen readers |
| Free time is counted from 09:00 to 21:00 until the user changes it, and the calendar says so | It is an assumption and must be visible |
| How full a day is appears in words (Libre, Ligero...) and never as a score | It informs, it does not judge |
| Past dates are reviewed one at a time and only when asked, with no count | A2 forbids overdue lists and counts |
| The backup is a plain file, not encrypted, and restoring replaces everything at once or nothing | Simple and readable; the screen warns about it |
| Browser database version 3 adds `blocks` and also updates saved messages and the change log | Undo and old conversations must keep working after the update |

## Phase 4

| Decision | Reason |
|---|---|
| Points: 10 for a habit done, 5 for a part, 15 more for a whole routine. Milestones carry no points | Small, predictable, and nothing to chase |
| "Una vez al mes" becomes a window of 25 to 31 days | A fixed day of the month creates a lateness that means nothing |
| Turning a repeating task into a habit keeps its history, without points | The past is real, but it was not recorded as a habit |
| A frequency missing in what was written is asked, never supposed | It is the one thing that defines a habit |
| The assistant always asks before changing a frequency or an amount | It is easy to misread and hard to notice |
| A chore with a frequency ("fregar cada dos días") asks: habit or repeating task | Both are reasonable |
| A habit occupies the calendar only if a time is reserved for it; hiding habits there hides those slots too | A list of habits would fill every day |
| A task with a confirmed deadline in three days or less always goes before any habit | A habit can wait, a deadline cannot |
| Reminders later than five minutes are dropped | Arriving hours late only adds noise |
| Rescue can rest chosen habits for one week | Lighter, with a known way back |
| Browser database version 4 adds habits, records, routines and rewards; older backups are still read | Nothing saved before may be lost |
| Each save is sealed at once and the log is trimmed apart | On a busy machine, reloading right after creating something could lose it |

## Phase 5

| Decision | Reason |
|---|---|
| Levels start at 0, 60, 150, 280, 560, 900, 1400 and 2100 points | Simulated: with modest use the first four arrive in about a month, and later ones take longer without stopping |
| A level or achievement reached is saved with its date, so changing a threshold never removes it | What is given is not taken back |
| Steps give points up to six per task, and starting, once | Splitting a task finely should help, not pay |
| What was done before this phase counts once, except "empezar", and is said in one sentence | Recognized without a shower of messages |
| Deleting something keeps its points; undoing removes them, with the level or achievement they brought | Undoing says it did not happen, deleting does not |
| Coming back gives five points once there have been more than seven days without records | A weekly habit should not trigger it every week |
| One message per action. A level or achievement uses a small panel that takes the place of the usual message | A finished task can bring four good news at once |
| Something already placed in the room stays there even if its level is undone | Its room never changes by surprise |
| The room is redrawn for phones, not shrunk, and trying something does not save it | Everything must be recognizable at 360 px |
| With AI, answers about points use only our text | The model does not see those figures and could make them up |
| Everything is drawn in code, and the sound is three generated notes, off by default | No downloads, no licences, nothing external |
| Browser database version 5 adds `room`; backups from versions 3 and 4 are still read | Nothing saved before may be lost |

## Phase 6

| Decision | Reason |
|---|---|
| All figures are worked out on the spot from tasks, records and events; nothing is stored already added up | A correction, an undo or a deletion can never leave a wrong total behind |
| From this version, events also note the step, the project and who set the estimate. Older tasks have "origen desconocido" | Past values are not invented |
| A step or a task counts once, on the day it was last marked. Each repetition of a repeated task counts | Unticking and ticking again adds nothing |
| Deleting a task keeps one event per step done and the last time it was finished, without its name | What was done stays true, and what was deleted is forgotten |
| Deleted habits are known only through their rewards, without a name | It is all that is left of them |
| Finishing a task without ticking its steps counts the task, not the steps | They were not marked |
| "Lo que dejas para luego" counts tasks with «Ahora no», not times, over those open in that area. A moved deadline does not count | There is no reliable record of it |
| "Tiempo medido" is only what the timer recorded. Minutes corrected by hand are used for estimated against real, not here | One is time on record, the other a duration |
| Estimates use the middle value of the ratios and separate who estimated | One very long task should not decide |
| Comparisons use the same number of days, and are skipped if the earlier stretch starts before the first record | Four days are not compared with seven |
| Observations need minimums (`EVIDENCE`): two weeks and ten records, six weeks for weekdays, and to repeat in most weeks and beat the next option by a quarter | Tested with 200 random histories: at least 95 of 100 give none |
| Days fixed by a habit are left out of the weekday observation | It would only discover the user's own choice |
| At most two observations of the same kind, two in Resumen and six in Observaciones | Three habits saying the same is one thing |
| A dismissed observation returns only if its value changes clearly. The time of day is shared with "Lo que recuerdo de ti" | Saying no once is enough |
| No observations after a message of serious distress, or with patterns off | Not the moment |
| The AI comment is optional and off. It receives the question, the period and totals, with "hábito 1" instead of names | Figures stay ours and little leaves the browser |
| Own charts in SVG and HTML, without a library. Colours checked for colour blindness; stripes and dots on paper | Small, readable with a keyboard and in black and white |
| The report is a page to print, and saves as PDF from the browser | Nothing is sent anywhere, and text stays text |
| CSV with semicolons and decimal comma. A name that starts like a formula gets an apostrophe | Opens well in Spanish spreadsheets, and safely |
| What the user looks at in Análisis is not recorded | It is not activity |
| Browser database version 6 adds `insights`; backups from versions 3 to 5 are still read | Nothing saved before may be lost |

## Phase 7

| Decision | Reason |
|---|---|
| All preferences in one record, checked one by one when read | A damaged or future value loses only itself |
| Lists keep the order and steps stay open as they were; the smart order and folded steps are choices | Updating should not change a screen someone knows |
| Changing the zone applies from that moment. The history keeps the zone it was lived in | A past day must not change its figures |
| An appointment keeps the time written when the zone changes, and is shown to review | Nobody knows if it was here or there |
| A different load, breathing room or duration changes proposals, not what is planned | The user already decided that |
| On days off, work goes down in "Siguiente paso", except with a confirmed deadline close | Rest without losing something real |
| Notices of appointments and deadlines are on; planned time, reviews and others are off | Missing an appointment has a cost, the rest is noise |
| At most six a day of the app's own, ten minutes apart. The rest wait in the bell | Few enough to be looked at |
| What went by with everything closed goes to the bell, five at most, with one line in Inicio | Nothing pops up all at once on return |
| Only when a notice is saved is that moment marked as looked at | Closing the page in between lost some |
| The confirmed deadline is announced the day before, at the start of the day | With time to do something, and once |
| Notices are deleted after 30 days | It is a bell, not a history |
| Whether a review was done is not stored | It would become one more thing to keep up with |
| One proposal a week at most, each a single time | The app should not ask for attention |
| "Llevar a mi calendario" gives a file that is a copy | The only way to ring with everything closed, without a server |
| Dark theme with its own colours for charts, checked for colour blindness, not inverted | Inverted blues are not told apart |
| Browser database version 7 adds `notices`; backups from versions 3 to 6 are still read | Nothing saved before may be lost |

### What notices with the app closed would need

A server that knows the time of each notice, a service worker, Web Push keys, the browser's permission, and an account to know whose they are. On iPhone, also adding Nexto to the home screen. The server would hold what is private today, so it has to be decided together with accounts. `duesBetween` and `decide` do not touch the screen and could run there.

## Phase 8

| Decision | Reason |
|---|---|
| Changes are joined with what is stored, record by record and field by field, inside one transaction | Two tabs, or one left open for days, lose nothing in silence |
| "Guardado" is said only once it is saved. If it fails, the screen goes back to what is stored and offers to try again | What is on the screen must be true |
| A record that cannot be read is set aside, not deleted. A copy of everything as it is can always be taken | One damaged record must not close the app |
| In production, a key without `ACCESS_CODE` stays off | The safe mistake is the AI not working, not someone else spending it |
| The code gives a signed cookie for 30 days, which JavaScript cannot read. It is a lock for one's own installation, not an account | Enough for one person, without storing anything about them |
| Limits are counted in the server's memory | No database. `DEPLOY.md` says what that does not cover |
| Pages are made on each visit, because the content policy marks the scripts of each reply | A strict policy is worth more than a few milliseconds. `style-src-attr` stays open: bars and the room set their sizes with it, and it cannot run anything |
| zod runs without generating code | The policy forbids it |
| A small service worker keeps only the app itself. With connection the page always comes from the server | It opens without network, and nobody stays in an old version |
| Without connection the assistant says so and offers the demo rules. It never changes by itself | They understand less, and the person must know |
| Each achievement says which records can bring it, and only those are looked at. 300 random lives check that the result is the same | Looking through years at every tap took 0.4 s |
| What was achieved with something deleted stays, without pointing to it | Points are never lost, and nothing points to nothing |
| What is being written to the assistant is kept in the tab until it is sent | Reloading lost it |
| oxlint instead of ESLint | The Next.js rules for ESLint do not support TypeScript 7 yet |
| GitHub Actions do not measure speed | The machine is shared and the figures would mean nothing |

### What accounts would need

Written before phase 12, which did the first two steps of the order below.

- **Data.** The same records in PostgreSQL, each with its owner, its version and the date it was deleted. `store.ts` is the only door, and `merge.ts` already joins changes from two places: it would do the same between two devices.
- **Moving.** The first time someone signs in, their browser uploads a copy with the format it already has. Nothing is deleted from the browser until the server confirms the same number of records.
- **Privacy.** Today nobody else can read anything. With a server someone could: conversations, medicines, habits. It needs encryption in transit and at rest, real deletion, export, a legal text, and to decide whether not even the administrator can read it, which rules out notices and AI on the server.
- **Cost.** Hosting, database with backups, email to recover access and the AI of everyone, plus attending to people. Limits per person instead of per installation.
- **Order.** First an account and a copy in the server, only for oneself. Then synchronization. Then notices with the app closed. Opening it to more people, last, after an outside security review.

## Phase 9: the redesign

| Decision | Why |
|---|---|
| The brand blue `#A9C4D9` and green `#7F9A86` do not change. Everything else is a ramp that comes from them | They are the identity. Text and buttons need deeper steps to be readable |
| Colors, gradients, shadows, curves and blur are written only in `themes.css`. `design.test.ts` checks it | A look made of tokens can change without searching in five files |
| "Cream" is no longer a main color. Who had it, also in an old copy, sees blue | It contradicted the new direction. No other preference changes |
| The deep shape of "Siguiente paso" becomes a corner on a phone | The button that starts must be seen without scrolling |
| A long title in that panel is written smaller | The same reason |
| With little height the assistant bar stops floating | It covered the button that starts |
| Contrast is measured on the pixels of every screen, in eight looks (`contraste.spec.js`) | Tools that read styles cannot tell what is behind a text over a gradient |
| The axolotl and its room are identical, pixel by pixel | They were not part of the change |
| The styles weigh 29 % more, about 5 KB compressed. The aim was 15 % | They are the tokens of the dark theme and of each main color, and nothing in them is unused |

## Phase 10: the 3D axolotl and its home

| Decision | Why |
|---|---|
| One 3D model written as code (`art/`), rendered with Blender to images. No 3D engine in the browser | Skin like this needs light calculated slowly. An engine would weigh hundreds of KB, spend battery and look worse |
| Each pose comes in up to six layers: shadow, tail, body, lids and gills of each side | The small movement is made in the browser without rendering frames, and the layers together give back the whole render |
| The sad face of the reference is not used | It is never sad because of the user |
| Moods `excited` (a new level) and `surprised` (touched at rest, now and then). "Asleep" has a drowsy image before | Ten moods, each told apart from its image alone |
| An eighth place, `cushion`, with three items. The other 25 keep id, place and how they arrive | Nobody loses anything. An old room or copy opens with the first cushion |
| "Pared crema" is now "Pared blanca", with the id it had | There is no cream any more, and stored rooms must not break |
| What is new is not saved as new data: no change of database version | A place nobody has chosen shows its first item, as always |
| Images carry the version of all of them in their address, and the service worker keeps them apart from the app | They are kept for good, and a new version of the app does not download them again |
| The light of each hour multiplies the colors of the room with a filter, and what is seen outside is left as it is | A colored veil on top made the axolotl gray and cut its head where the opening is |
| The reference image is not in the repository | The repository is public, and the image is the user's |

Speed, phase 9 and phase 10 taking turns in one browser with the processor four times slower, nine visits each (2026-12-25): second visit to Inicio 2.68 s and 2.63 s, opening Análisis 524 ms and 465 ms. The home opens in 356–384 ms (before 411–449). On the machine used, `rapidez.spec.js` stays around the limits of Inicio (2,000 ms) and Análisis (500 ms) with both versions, so it can fail there.

## Phase 11: everything together

| Decision | Why |
|---|---|
| No accounts, database or error service were added | They change what the product is and need an outside service. What is missing is written in `DEPLOY.md` |
| The one note of Inicio comes after the next step, and is drawn beside the axolotl where there is room | Before, it pushed "Empezar" under the floating field, on the days it matters most |
| A routine takes its moment from its name, and has none if the name does not say it | The morning by default was made up, and it decided what was proposed |
| A notice stops asking to be read when it no longer holds. It stays in the list | Nothing is queued, but what had been given kept asking |
| Thirteen simulated days count the records without the code of the app | Using the same code on both sides would hide its mistakes |

## Phase 12: accounts and the way to the internet

| Decision | Why |
|---|---|
| The account is optional and the browser goes on holding everything | Nexto works without connection and at once. The account is a copy that joins devices, not the place where things happen |
| Supabase: PostgreSQL, accounts and an address for the data in one service | Writing our own sign-in would be worse and longer. Everything ours is plain SQL that can be taken elsewhere |
| The browser only talks to Nexto, which carries the session in a cookie no page can read | The content policy stays closed and a script that got in could not take the session away. It costs one more step for each call |
| One table for all the records, as they are kept in the browser | The shape already has one definition (`backup.ts`) and one way of changing. Sixteen tables would be a second one to keep the same |
| The database checks who each row belongs to, and the app has no key that can see everything | A mistake in the app cannot show somebody else's data |
| Each record says which version it started from. If it is no longer that one, it is not written: it is joined on the device, field by field | Two devices without connection for days both keep what they did. Clocks are not trusted |
| What is waiting to be sent is written in the same operation as the data | Closing the page at any moment loses nothing |
| Deleted wins over changed, except what is made again on purpose | The same as between tabs since phase 8 |
| Replacing or deleting everything gives the account another epoch | The other devices know that what they had no longer counts, and still send what nobody had seen |
| Not encrypted with the password of each person, and said so | Forgetting it would mean losing everything. It can be revisited |
| Limits of AI and of attempts are counted in the database | In memory each server would count its own |
| No notices with the app closed, no figures about what people do, no error service | New features, or more places where data goes. Logs say what fails without saying whose it is |
| Tests run the real services of Supabase | An imitation would hide what matters: who can see what |

## Phase 13: glass in the whole app

| Decision | Why |
|---|---|
| The look is ethereal glass: light behind, translucent sheets, drops of water. The solid gradients of phase 9 go | Asked for. The exact blue and green stay |
| The light of each section is a small still picture and not live blur | Large blurred shapes repaint and cost battery. A picture of 10 KB costs nothing when the page moves |
| Lists have no blur, and on a phone only what floats has it | Behind them the light is already soft, so nobody would see it, and many blurred layers make scrolling slow |
| The water of a drop means something: minutes, or how much of a habit is done | A bubble without meaning would be decoration |
| "Tareas, Hoy" puts "Siguiente paso" beside the list on a wide screen | The list is seen without going down. No new function |
| The panel of the room floats over its lower edge, and is not there while decorating | It would cover what is being placed |
| Appointments are tinted glass with a deep edge, no longer solid blue | No large blocks of solid color. They are still told apart from plans without color |
| Calm mode uses the quietest light everywhere | Fewer things in view |

## Phase 14: improving without asking for more

| Decision | Why |
|---|---|
| Use is counted only in the browser, in totals by week, and never sent unless the user attaches it to a comment | Phase 12 said no figures about what people do, and it stands. This answers "is it helping me", not "what are they doing" |
| Not in the database but in `localStorage`, and out of copies and accounts | It is about the app and not part of the user's data. Being in `events` it would travel to the account |
| No active users, time spent or days coming back | Improving those numbers is not improving anybody's day |
| Corrections are worked out by comparing what was understood (`Message.guesses`) with how it is now | Nothing else is stored, and deleting the conversation deletes them |
| Three equal changes and none against, then it asks. Only for the area | One correction can be about that day. The area is the only field where a word predicts it |
| "Solo por estos días" always has an end, thirty days at most | Something temporary with no end is a preference nobody remembers setting |
| It is offered when the user says it with its span, and never deduced from use | Guessing that someone is unwell would be watching them |
| Comments without an account are kept here, with a file to download | There is nobody to send them to. Saying "sent" would be false |
| The limits of `friccion` were written before measuring | Otherwise they would only describe what there is |
| Validation is imported by name (`domain/zod.ts`) | Whole, it brought its messages in fifty languages to every page: 360 kB of 430 |
| `dayOf` works out the day with a sum when the clock does not change that day | It is asked thousands of times on opening. A test compares it with the system in seven zones |

`MEJORA.md` holds the cycle, the priorities and the maintenance calendar.

## Measuring the real AI

`src/ai/eval/messages.ts` holds 99 messages with their expected result. `npm test` runs them against the demo rules. `npm run eval` also sends them to the real model: it needs `ANTHROPIC_API_KEY` in the environment, costs money and passes at 90 %. It has not been run yet.

## Accounts are the way in, where there are accounts

- **Nothing is shown before knowing who is in.** Whoever is still in does not wait for the answer, so it also opens without connection.
- **Leaving always takes the data away.** Now that everybody comes in with an account, data left behind would be joined to the next person's.
- **The user name also opens the door, but never gives away the e-mail.** The database only answers with the e-mail to whoever brings the right password, and counts its own attempts.
- **"Dejar la sesión iniciada" starts unchecked.** Without it, the session goes with the browser; what is on the device goes too, but only once the account has all of it.

## After trying it: caresses, spoken tasks, type and frequencies

- **A caress gives nothing.** No points and no record, so it can never become a duty.
- **"Debería" is a task.** People say what they have to do in many ways. The title is the thing itself (`domain/spoken.ts`). "Me gustaría" is still a wish.
- **Coiny for titles, Atkinson for reading.** Its V was almost a U ("Uamos"), so it was redrawn; the licence allows it.
- **Icons only in the bar of the phone.** The names stay for screen readers.
- **One frequency with layers, not three that compete.** How many times a week, then the days that suit it (`on`), then the rest between times (`gap`). When a day does not work out, the next one will do, inside the same week; the rest between times wins over the usual day. Nothing is carried to the next week.
- **By weeks and months it counts from the usual day nearest to the last time**, so doing it a little early or late does not move the series.
- **The energy is asked, not shown.** One card a day on opening Inicio, then it is out of the way. Two taps to change it later instead of one: the first screen stays with a single thing on it. "Ahora no" is kept on the device, an answer is an event.
- **On a phone the title shares the line of the bell.** A title that changes (the dates) shrinks to stay on one line (`fitted`).
- **Inicio does not greet.** "Buenas tardes" said nothing useful and took a line. The title is the day.
- **No link to the room on Inicio.** "Nivel 1, su cuarto" was one more thing to read beside the next step. The room is in the menu, and what the axolotl says stays.
