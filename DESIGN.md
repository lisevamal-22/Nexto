# Design system

The look of Nexto, in one page. The values are in `src/app/themes.css`; no other file writes a color, gradient, shadow, curve or blur by hand (`src/domain/design.test.ts` checks it). The axolotl and its home are rendered images with their own cool palette (`art/`, `CLAUDE.md` A9) and are outside this system.

**Idea:** a calm place made of light. A soft light of blue and green behind, sheets of glass that float over it, and drops of water that say how much.

## Colors

| Token | Use |
|---|---|
| `--ink`, `--ink-soft` | Text, and secondary text |
| `--primary`, `--primary-ink`, `--primary-soft` | What can be touched, its text, and what is chosen |
| `--done`, `--done-soft`, `--done-ink` | Done. Only that |
| `--canvas`, `--surface` | What is under the light, and a solid sheet: dialogs, menus, paper, high contrast |
| `--line`, `--line-strong`, `--edge` | Separators, soft edges, and edges of fields (3:1) |
| `--error`, `--error-soft` | Something failed. Always with words |
| `--event-plan`, `--event-fixed` | Calendar: planned, and an appointment, which also has a deep edge |
| `--step`, `--task`, `--habit` | Series of the charts, checked for color blindness |

The ramps (`--blue-*`, `--green-*`, `--cool-*`) feed these names. Components never use them. A main color only changes `--lead-*`, `--with-*` and `--light-tint`.

## Light

One fixed layer behind the page (`.light`, in `Shell.tsx`). It is a still picture of 6 to 11 KB, painted by `art/luz.py`, so nothing is blurred live and moving the page never repaints it. There are three, each one also in the dark, and `data-turned` mirrors them. `lightOf` says which section has which.

| Picture | Where |
|---|---|
| `azul` | Inicio, Tareas (turned), focus mode |
| `agua` | Hábitos, Ajolote, Análisis (turned), rescue (turned) |
| `calma` | Calendario, Desbloquear (turned), Avisos, Configuración and the rest |

## Glass

| Token | Use |
|---|---|
| `--pane-light` | What is secondary: tabs, quiet blocks |
| `--pane` | Lists, grids and charts |
| `--pane-strong` | Where one reads or writes a lot |
| `--pane-float` | The one thing that matters on a screen: "Siguiente paso", the panel over the room |
| `--pane-over` | What floats above words that move under it: navigation, assistant bar |
| `--pane-green` | Habits and what has been achieved |
| `--well`, `--button`, `--pick` | The inside of a field, what is pressed, and what is chosen |

- Each sheet has `--rim` as its edge, `--shine` or `--shine-float` as its light, and one `--e-*` shadow.
- **Blur is rare.** `--blur` only on what floats over moving content. `--blur-pane` only on a few main sheets, and on none on a phone. Lists have no blur: the light behind them is already soft.
- A sheet is not put inside a sheet. What is inside separates with a line or with space.
- Without support for blur, with reduced transparency and in high contrast, the sheets are solid.

## Drops

`.drop` and `.move-time`: glass with water up to `--fill`. In "Siguiente paso" the water is the minutes, and in a habit how much is done. The words or the mark beside it say the same. Only for these two things.

## Gradients

| Token | Use |
|---|---|
| `--grad-canvas` | Under the light, once and still |
| `--grad-action` | The one main button of a screen |
| `--grad-progress` | Progress bars |
| `--grad-milestone` | Something achieved |

## Height

`--e-subtle` a quiet block, `--e-card` a sheet, `--e-lift` a sheet under the pointer or a main grid, `--e-nav` the sidebar, `--e-highlight` "Siguiente paso", `--e-floating` a bar, `--e-menu` a menu, `--e-modal` a dialog, `--e-drop` a drop.

## Shape, type and movement

- Curves: `--r-s` small pieces, `--r-m` fields, `--r-l` blocks, `--r-xl` sheets, `--r-button` buttons, `--r-pill` tabs, `--r-circle` drops, `--r-organic` small marks.
- Type: Coiny for titles and big figures, and Atkinson Hyperlegible for everything that is read: sentences, buttons, replies, small labels and the timer. Coiny has one weight, is never condensed nor tightened, and its V was redrawn so it is not read as a U (`fonts.css`). `--step-micro` (14 px) is the smallest text of the interface.
- Movement: `--quick` for an answer, `--calm` for something that enters, `--slow` for progress and for the light when the section changes. Nothing moves on its own behind the content. With reduced motion nothing moves.

## Always

- Dark, the three main colors, high contrast, large text, compact and calm all work through tokens.
- 44 px to touch, and a focus ring that is seen on everything.
- Contrast is measured on the real pixels: `npx playwright test contraste --project=recorridos`.
