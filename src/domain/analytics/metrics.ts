import { clock, shortDay, timeOf } from "../dates";
import { achievementOf } from "../achievements";
import type { Snapshot } from "../types";
import { localDay as spanDay } from "../dayparts";
import { factsIn, factsOf, within, type Fact, type Facts, type Kind, type Span } from "./facts";
import { before, buckets, grainOf, spanText, type Bucket, type Grain, type Period } from "./periods";
import { areaText, GONE, join, plural } from "./words";

/* What every figure means. The screen, the assistant, the report and the CSV all come here. */

export interface Definition { name: string; counts: string; source: string; missing: string; needs: string; limits: string }
export const METRICS = {
  tasks: { name: "Tareas terminadas", counts: "Cada tarea terminada, una vez, el día en que la terminaste.", source: "Tus tareas. Si reabres una, deja de contar hasta que la termines otra vez.", missing: "Las que siguen abiertas no cuentan.", needs: "Nada.", limits: "Cada repetición de una tarea cuenta como una. Las que borraste para siempre cuentan sin su nombre." },
  steps: { name: "Pasos dados", counts: "Cada paso marcado como hecho, el día en que lo marcaste.", source: "Los pasos de tus tareas. Si quitas la marca, deja de contar.", missing: "Los que dejaste a medias se cuentan aparte.", needs: "Nada.", limits: "Al terminar una tarea sin marcar sus pasos, cuenta la tarea y no los pasos." },
  habits: { name: "Veces con tus hábitos", counts: "Cada hábito hecho, una vez por día.", source: "Lo que apuntas en Hábitos, con el día en que lo hiciste aunque lo apuntaras después.", missing: "Lo que no apuntas no cuenta ni para bien ni para mal.", needs: "Nada.", limits: "«Hoy no» no cuenta aquí. Si borras un hábito para siempre, solo queda cuántas veces te dio puntos." },
  projects: { name: "Proyectos con avances", counts: "Cada proyecto con al menos un paso o una tarea hechos.", source: "Los pasos y tareas de cada proyecto.", missing: "Un proyecto sin nada en el periodo no aparece.", needs: "Nada.", limits: "En lo anterior a la última versión se usa el proyecto que la tarea tiene ahora." },
  time: { name: "Tiempo medido", counts: "Los minutos del temporizador, el día en que los usaste.", source: "El temporizador de «Empezar».", missing: "Lo que no se midió no cuenta como cero: no aparece.", needs: "Haber medido algo.", limits: "Es solo una parte de tu tiempo. Las correcciones a mano no tienen día y no se suman aquí." },
  outcomes: { name: "Qué pasó con lo que apuntaste", counts: "Las tareas creadas en el periodo, según cómo están ahora.", source: "Tus tareas, por su día de creación.", missing: "Las borradas para siempre no están.", needs: "Nada.", limits: "Es cómo están hoy, no cómo estaban al acabar el periodo. Archivar es una decisión." },
  postponed: { name: "Lo que sueles aplazar", counts: "Tareas distintas que dejaste con «Ahora no» o para otro día, entre todas las que estaban abiertas en esa área.", source: "El registro de «Ahora no».", missing: "Cambiar una fecha límite no queda registrado como aplazar.", needs: "Cinco tareas en un área.", limits: "Las borradas para siempre no están." },
  estimates: { name: "Tiempo previsto y real", counts: "Cuánto duró cada tarea terminada comparado con lo previsto. La marca es el valor central: la mitad duró menos y la mitad más.", source: "El tiempo estimado y el usado de cada tarea.", missing: "Sin tiempo medido, la tarea se deja fuera. Nunca cuenta como cero.", needs: "Cinco tareas medidas.", limits: "El tiempo medido puede ser solo una parte del real. Hasta esta versión no se guardaba quién puso cada estimación, y esas van aparte." },
  project: { name: "Avance de cada proyecto", counts: "Las tareas hechas y sus pasos, con el peso del tiempo estimado. Es el mismo cálculo que en Tareas.", source: "Las tareas del proyecto que no están archivadas.", missing: "Sin tareas no hay porcentaje.", needs: "Una tarea.", limits: "Puede bajar al añadir tareas nuevas: no has perdido nada, ha crecido el proyecto." },
  frequency: { name: "Tu frecuencia y la que elegiste", counts: "Los días distintos que hiciste el hábito cada semana, junto a los que habías elegido entonces.", source: "Lo que apuntas y la frecuencia que tenía el hábito esa semana.", missing: "Las semanas con pausa y las que no están enteras no se comparan.", needs: "Una semana entera.", limits: "Con «cada X días» se cuenta desde la última vez real, así que se mira el tiempo entre una vez y la siguiente." },
  routines: { name: "Tus rutinas", counts: "Cuántos pasos hiciste de los que tocaban cada día que empezaste la rutina.", source: "Los pasos que tenía la rutina ese día.", missing: "Los días que no la empezaste no cuentan.", needs: "Un día.", limits: "Cambiar la rutina no cambia los días anteriores." },
  moments: { name: "Cuándo avanzas", counts: "Pasos, tareas y hábitos hechos o a medias, por la hora real en que se marcaron.", source: "La hora de cada marca.", missing: "Lo apuntado otro día no tiene hora y se deja fuera.", needs: "Diez avances con hora.", limits: "Es la hora de marcarlo, que puede ser algo después de hacerlo." },
  weekdays: { name: "Qué días avanzas", counts: "La media de avances de cada día de la semana.", source: "Todo lo hecho o a medias, con su día.", missing: "Los días vacíos también cuentan en la media.", needs: "Dos semanas y diez avances.", limits: "Con pocas semanas, un solo día distinto pesa mucho." },
  energy: { name: "Tu energía y lo que haces", counts: "La media de avances por día, según la energía que dijiste tener.", source: "Lo que eliges en «Tu energía ahora».", missing: "Lo hecho sin haber dicho tu energía ese día se deja fuera.", needs: "Tres días con esa energía.", limits: "Describe esos momentos, no cómo eres." },
  days: { name: "Tus días", counts: "Pasos, tareas y hábitos de cada día, hechos o a medias.", source: "Todo lo que has marcado.", missing: "Un día vacío solo dice que no se apuntó nada.", needs: "Nada.", limits: "Antes de tu primer registro no hay datos." },
  returns: { name: "Volver", counts: "Hábitos que retomaste después de un tiempo sin apuntarlos.", source: "Lo que apuntas en Hábitos.", missing: "Las pausas que tú pusiste no cuentan.", needs: "Haber retomado alguno.", limits: "Un hábito que hiciste sin apuntar también puede parecer retomado." },
} satisfies Record<string, Definition>;
export type MetricId = keyof typeof METRICS;

/** One record behind a figure. */
export interface Row { id: string; title: string; detail: string; href: string | null }
export interface Figure { id: MetricId; value: number; /** Done in part, apart from the value. */ half: number; rows: Row[]; halfRows: Row[] }

export const hrefOf = (fact: Pick<Fact, "taskId" | "habitId">) => (fact.taskId ? `/tareas/${fact.taskId}` : fact.habitId ? `/habitos/${fact.habitId}` : null);
export function rowOf(fact: Fact): Row {
  return { id: fact.id, title: fact.title ?? GONE, detail: [shortDay(fact.day), fact.at && `a las ${clock(timeOf(new Date(fact.at)))}`, fact.of && `en «${fact.of}»`].filter(Boolean).join(", "), href: hrefOf(fact) };
}

/** Everything a view needs, worked out once. */
export interface World { snapshot: Snapshot; facts: Facts; list: Fact[]; period: Period; today: string; previous: Span | null }
export function worldOf(snapshot: Snapshot, period: Period, today: string): World {
  const facts = factsOf(snapshot);
  return { snapshot, facts, list: factsIn(facts, period), period, today, previous: before(period, facts.first) };
}

/** The rows are only written when someone opens them. */
function countKind(id: MetricId, kind: Kind, list: Fact[]): Figure {
  const own = list.filter((fact) => fact.kind === kind), done = own.filter((fact) => !fact.half), half = own.filter((fact) => fact.half);
  return { id, value: done.length, half: half.length, get rows() { return done.map(rowOf); }, get halfRows() { return half.map(rowOf); } };
}
/** For tasks, "in part" is a task that moved forward and is still open. */
function tasksFigure(snapshot: Snapshot, list: Fact[]): Figure {
  const figure = countKind("tasks", "task", list), moved = new Map<string, Row>();
  for (const { taskId, kind, of } of list) if (kind === "step" && taskId && !snapshot.tasks[taskId]?.completedAt && !moved.has(taskId)) moved.set(taskId, { id: taskId, title: of ?? GONE, detail: `${plural(list.filter((fact) => fact.taskId === taskId).length, "avance", "avances")}`, href: `/tareas/${taskId}` });
  return { id: figure.id, value: figure.value, half: moved.size, halfRows: [...moved.values()], get rows() { return figure.rows; } };
}
function projectsFigure(snapshot: Snapshot, list: Fact[]): Figure {
  const counts = new Map<string, number>();
  for (const { projectId } of list) if (projectId && snapshot.projects[projectId]) counts.set(projectId, (counts.get(projectId) ?? 0) + 1);
  return { id: "projects", value: counts.size, half: 0, halfRows: [], rows: [...counts].map(([id, count]) => ({ id, title: snapshot.projects[id]!.name, detail: plural(count, "avance", "avances"), href: `/tareas/proyecto/${id}` })) };
}
export function figuresIn(snapshot: Snapshot, list: Fact[]) {
  return { tasks: tasksFigure(snapshot, list), steps: countKind("steps", "step", list), habits: countKind("habits", "habit", list), projects: projectsFigure(snapshot, list) };
}
export type Figures = ReturnType<typeof figuresIn>;
export function timeIn(facts: Facts, span: Span): Figure {
  const rows = facts.timed.filter(({ day }) => within(day, span)).sort((a, b) => a.day.localeCompare(b.day));
  return { id: "time", value: rows.reduce((sum, { minutes }) => sum + minutes, 0), half: 0, halfRows: [], rows: rows.map((row, index) => ({ id: `${index}`, title: row.title ?? GONE, detail: `${shortDay(row.day)}, ${row.minutes} min`, href: null })) };
}

export interface Series extends Bucket { step: number; task: number; habit: number }
export function activityBy(list: Fact[], span: Span, grain: Grain): Series[] {
  const groups: Series[] = buckets(span, grain).map((bucket) => ({ ...bucket, step: 0, task: 0, habit: 0 }));
  let at = 0;
  for (const fact of list) { while (at < groups.length && fact.day > groups[at]!.to) at++; if (groups[at] && fact.day >= groups[at]!.from) groups[at]![fact.kind]++; }
  return groups;
}

export interface Moment { id: string; day: string; text: string; href: string | null }
/** Projects finished and achievements of the period. */
export function moments({ snapshot, period }: World): Moment[] {
  const points = snapshot.preferences.me?.points ?? true;
  const projects = Object.values(snapshot.projects).flatMap((project): Moment[] => { const day = project.completedAt && !project.example && project.status === "done" ? spanDay(project.completedAt) : null; return day && within(day, period) ? [{ id: project.id, day, text: `Terminaste el proyecto «${project.name}»`, href: `/tareas/proyecto/${project.id}` }] : []; });
  const achievements = points ? Object.values(snapshot.rewards).flatMap((reward): Moment[] => { const item = reward.reason === "achievement" && reward.sourceId ? achievementOf(reward.sourceId) : null; return item && within(reward.day, period) ? [{ id: reward.id, day: reward.day, text: `Logro: ${item.name}`, href: "/ajolote" }] : []; }) : [];
  return [...projects, ...achievements].sort((a, b) => b.day.localeCompare(a.day));
}

/** Up to three true things about the period, in one or two sentences. */
export function summary(world: World): string {
  const { snapshot, list, period, today } = world, figures = figuresIn(snapshot, list);
  const parts = [
    ...(figures.tasks.value ? [figures.tasks.value === 1 ? "has terminado una tarea" : `has terminado ${figures.tasks.value} tareas`] : []),
    ...(figures.steps.value ? [figures.steps.value === 1 ? "has dado un paso" : `has dado ${figures.steps.value} pasos`] : []),
    ...(figures.habits.value ? [`has estado con tus hábitos ${plural(figures.habits.value, "vez", "veces")}`] : []),
  ];
  const lead = capital(period.name === "esos días" ? spanText(period, today) : period.name);
  const halves = list.filter((fact) => fact.half).length;
  if (!parts.length) return halves ? `${lead} has avanzado ${plural(halves, "cosa", "cosas")} a medias. Eso también cuenta.` : `${lead} no hay nada apuntado aquí. Puede que descansaras o que lo hicieras sin apuntarlo.`;
  const areas = new Map<string, number>();
  for (const fact of list) if (fact.category && !fact.treatment) areas.set(fact.category, (areas.get(fact.category) ?? 0) + 1);
  const [top, second] = [...areas].sort((a, b) => b[1] - a[1]);
  const extra = parts.length < 3 && list.length >= 10 && top && top[1] > (second?.[1] ?? 0) ? ` Donde más has avanzado es en ${areaText(top[0] as never)}.` : "";
  return `${lead} ${join(parts)}.${extra}`;
}
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export interface Comparison { text: string; rows: [string, number, number][] }
/** Both figures, side by side, over the same number of days. */
export function compare(world: World): Comparison | string {
  const { snapshot, facts, period, previous, today } = world;
  if (!facts.first) return "Cuando haya algo apuntado, aquí podrás compararlo con los días anteriores.";
  if (!previous) return `No lo comparo con antes: tus primeros registros son ${facts.first === today ? "de hoy" : `del ${shortDay(facts.first)}`}, y faltan días para que la comparación sea justa.`;
  const now = figuresIn(snapshot, world.list), then = figuresIn(snapshot, factsIn(facts, previous));
  return { text: `${capital(plural(period.days, "día", "días"))} frente a ${period.days === 1 ? "otro" : `otros ${period.days}`}: ${spanText(period, today)} y ${spanText(previous, today)}.`, rows: [["Tareas terminadas", now.tasks.value, then.tasks.value], ["Pasos dados", now.steps.value, then.steps.value], ["Veces con tus hábitos", now.habits.value, then.habits.value]] };
}
export { grainOf };
