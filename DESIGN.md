# Design system

The look of Nexto, in one page. The values are in `src/app/themes.css`; no other file writes a color, gradient, shadow, curve or blur by hand (`src/domain/design.test.ts` checks it). The axolotl and its home are rendered images with their own cool palette (`art/`, `CLAUDE.md` A9) and are outside this system.

**Idea:** light through water. A cool white surface, blue that leads, green that accompanies, and depth where it matters.

## Colors

| Token | Use |
|---|---|
| `--ink`, `--ink-soft` | Text, and secondary text |
| `--primary`, `--primary-ink`, `--primary-soft` | What can be touched, its text, and what is chosen |
| `--done`, `--done-soft`, `--done-ink` | Done. Only that |
| `--canvas`, `--surface`, `--raised`, `--veil` | Background, sheet, what is on a sheet, and a quiet block |
| `--line`, `--line-strong`, `--edge` | Separators, soft edges, and edges of fields (3:1) |
| `--info`, `--success`, `--warning`, `--error` | Meaning. Always with words |
| `--step`, `--task`, `--habit` | Series of the charts, checked for color blindness |

The ramps (`--blue-*`, `--green-*`, `--cool-*`) feed these names. Components never use them. A main color only changes `--lead-*` and `--with-*`.

## Gradients

| Token | Use |
|---|---|
| `--grad-canvas` | The page, once and still |
| `--grad-move`, `--grad-deep` | "Siguiente paso" and its deep shape. Nowhere else, except focus mode |
| `--grad-action` | The one main button of a screen |
| `--grad-blue-veil`, `--grad-green-veil` | Quiet blocks: information, and habits |
| `--grad-progress` | Progress bars |
| `--grad-atmosphere` | The shapes behind Inicio, Desbloquear and Análisis |
| `--grad-calm`, `--grad-milestone` | Rescue mode, and something achieved |

## Height

`--e-subtle` a quiet block, `--e-card` a sheet, `--e-lift` a sheet under the pointer, `--e-nav` the sidebar, `--e-highlight` "Siguiente paso", `--e-floating` a bar, `--e-menu` a menu, `--e-modal` a dialog. Sheets are not put inside sheets. `--glass` with `--blur` is for the navigation and the assistant bar.

## Shape, type and movement

- Curves: `--r-s` small pieces, `--r-m` fields, `--r-l` blocks, `--r-xl` sheets, `--r-button` buttons, `--r-pill` tabs, `--r-organic` and `--r-tide` the water shapes.
- Type: Bricolage Grotesque for titles and Atkinson Hyperlegible for the rest. `--step-micro` (14 px) is the smallest text of the interface.
- Movement: `--quick` for an answer, `--calm` for something that enters, `--slow` for progress. With reduced motion nothing moves.

## Always

- Dark, the three main colors, high contrast, large text, compact and calm all work through tokens. High contrast removes glass and gradients behind text.
- 44 px to touch, and a focus ring that is seen on everything.
- Contrast is measured on the real pixels: `npx playwright test contraste --project=recorridos`.
