import { describe, expect, it } from "vitest";
import { normalizeUnderstood, type Understood } from "@/ai/contract";
import { understandLocally } from "@/ai/local-understanding";
import { base, buildTask, performAll, permissionOf, problemWith, type Tools } from "./actions";
import { applyChanges, undoChange } from "./changes";
import { converse, isReturning, relatedTasks, type Context } from "./converse";
import { rankTasks, worthReviewing } from "./next-move";
import { observe } from "./patterns";
import { currentStep, decomposeLocally, shorterStep } from "./steps";
import { sameTask } from "./text";
import { emptySnapshot, type Action, type ActivityEvent, type Snapshot, type Task } from "./types";

const NOW = new Date("2026-12-24T09:00:00Z"); // jueves
let count = 0;
const tools: Tools = { id: () => `id${++count}`, now: NOW, energy: "medium" };
const task = (id: string, title: string, over: Partial<Task> = {}) => ({ ...buildTask(title, "Personal", over, tools), id, rev: "r1" });
const world = (...tasks: Task[]): Snapshot => ({ ...emptySnapshot(), tasks: Object.fromEntries(tasks.map((item) => [item.id, item])) });
const context = (snapshot: Snapshot, over: Partial<Context> = {}): Context => ({ snapshot, tone: "adaptive", now: NOW, refs: new Map(Object.keys(snapshot.tasks).map((id) => [id, id])), source: "demo", rescueOffered: false, newId: tools.id, ...over });
const say = (text: string, snapshot = world(), focus: string | null = null) => {
  const understood = understandLocally({ text, today: "2026-12-24", focus, tasks: Object.values(snapshot.tasks).map(({ id, title }) => ({ ref: id, title })) });
  return { understood, turn: converse(understood, context(snapshot)) };
};
const model = (over: Partial<Understood>): Understood => ({ urgent_help: false, emotion: "none", reply: "Vale.", new_items: [], task_actions: [], project_actions: [], habit_actions: [], asks_day: null, asks_app: null, asks_item: null, asks_period: null, app_request: null, wants_next: false, hypothetical: null, tone_request: null, energy_request: null, best_time: null, ...over });
const LONG = "Mañana tengo que mandar la propuesta a Laura, terminar la presentación, estudiar inglés y ordenar mi cuarto. Estoy agobiada y no sé por dónde empezar";

describe("escenarios en modo demo", () => {
  it("1 y 2. varias tareas y agobio: lista para revisar, sin inventar y con tono cálido", () => {
    const { understood, turn } = say(LONG);
    expect(turn.block?.type).toBe("review");
    const items = turn.block?.type === "review" ? turn.block.items : [];
    expect(items.map((item) => item.title)).toEqual(["Mandar la propuesta a Laura", "Terminar la presentación", "Estudiar inglés", "Ordenar mi cuarto"]);
    expect(items.every((item) => item.type === "task" && item.priority === null && item.dependsOn === null)).toBe(true);
    expect(items.map((item) => item.dateGuessed)).toEqual([false, true, true, true]);
    expect(turn.actions).toEqual([]);
    expect(understood.emotion).toBe("overwhelmed");
    expect(turn.reply).toMatch(/quitarle un poco de peso.*cuatro cosas/);
    expect(turn.suggestions.map((item) => item.label)).toContain("Modo rescate");
  });
  it("2. agobio sin tareas: un solo paso y nada guardado", () => {
    const { turn } = say("Estoy agobiada, no puedo más", world(task("a", "Poner la lavadora")));
    expect(turn.block).toMatchObject({ type: "next" });
    expect(turn.actions).toEqual([]);
  });
  it("5. progreso parcial, con y sin nombrar la tarea", () => {
    const snapshot = world(task("inf", "Preparar el informe"), task("b", "Comprar pan"));
    expect(say("He hecho la mitad del informe", snapshot).turn.actions).toEqual([{ type: "progress", taskId: "inf" }]);
    expect(say("Solo he hecho una parte", snapshot, "b").turn.actions).toEqual([{ type: "progress", taskId: "b" }]);
    const result = performAll([{ type: "progress", taskId: "inf" }], snapshot, tools);
    expect(result.changes.tasks!.inf).toMatchObject({ status: "doing", microactions: [{ half: true, doneAt: null }] });
    expect(Object.values(result.changes.events!)[0]!.type).toBe("partial");
  });
  it("7. una tarea que ya existe no se duplica", () => {
    const snapshot = world(task("p", "Preparar la presentación de resultados"));
    for (const text of ["Todavía no he terminado la presentación", "Sigo sin acabar la presentación", "Tengo que terminar la presentación"]) {
      const { turn } = say(text, snapshot);
      expect(turn.actions, text).toEqual([]);
      expect(turn.taskId, text).toBe("p");
    }
  });
  it("8. cambiar una fecha límite espera confirmación", () => {
    const { turn } = say("Lo del dentista, mejor la semana que viene", world(task("d", "Llamar al dentista", { deadline: "2026-12-26", deadlineConfirmed: true })));
    expect(turn.actions).toEqual([]);
    expect(turn.block).toMatchObject({ type: "confirm", action: { type: "deadline", taskId: "d", date: "2026-12-28" }, rev: "r1" });
    const free = say("Lo del dentista, mejor la semana que viene", world(task("d", "Llamar al dentista"))).turn;
    expect(free.actions).toEqual([{ type: "postpone", taskId: "d", date: "2026-12-28" }]);
  });
  it("9. una dependencia se pregunta y no se activa sola", () => {
    const { turn } = say("Antes de mandar la propuesta tengo que revisar los precios");
    const items = turn.block?.type === "review" ? turn.block.items : [];
    expect(items.map((item) => item.title)).toEqual(["Revisar los precios", "Mandar la propuesta"]);
    expect(items[1]).toMatchObject({ dependsOn: items[0]!.id, dependencyConfirmed: false });
    const stored = (confirmed: boolean) => performAll([{ type: "create", reviewed: true, drafts: [items[0]!, { ...items[1]!, dependencyConfirmed: confirmed }] }], world(), tools).changes.tasks![items[1]!.id]!.dependsOn;
    expect(stored(false)).toEqual([]);
    expect(stored(true)).toEqual([{ taskId: items[0]!.id, confirmed: true }]);
  });
  it("11. con dos parecidas, pregunta cuál", () => {
    const { turn } = say("Ya he terminado la presentación", world(task("a", "Presentación de ventas"), task("b", "Presentación de marketing")));
    expect(turn.actions).toEqual([]);
    expect(turn.block?.type === "choice" && turn.block.options.map((item) => item.label)).toEqual(["Presentación de ventas", "Presentación de marketing"]);
  });
  it("lo terminado se apunta, y lo desconocido se ofrece", () => {
    const snapshot = world(task("p", "Mandar la propuesta a Laura"), task("t", "Llamar al taller"));
    expect(say("Ya he mandado la propuesta", snapshot).turn.actions).toEqual([{ type: "complete", taskId: "p" }]);
    const other = say("Ya he llamado a Juan", snapshot).turn;
    expect(other.actions).toEqual([]);
    expect(other.reply).toMatch(/No lo tenía apuntado/);
  });
  it("hipótesis, recordatorios, tono, energía y horario", () => {
    expect(say("Igual algún día me mudo").turn).toMatchObject({ actions: [], block: { type: "choice" } });
    const reminder = say("Que no se me olvide el paraguas mañana").turn;
    expect(reminder.actions[0]).toMatchObject({ type: "create", drafts: [{ title: "Acordarme del paraguas", deadline: null, reminder: { day: "2026-12-25", time: "09:00" } }] });
    expect(reminder.reply).toMatch(/Te aviso mañana a las 09:00/);
    expect(say("Sé más directo").understood.tone_request).toBe("direct");
    expect(say("Hoy tengo poca energía").understood.energy_request).toBe("low");
    expect(say("Estoy agotada").understood.energy_request).toBeNull();
    expect(say("Me concentro mejor por la mañana").turn.block).toMatchObject({ type: "confirm", action: { type: "remember", key: "daypart", value: "morning" } });
  });
  it("una o dos tareas claras se guardan directamente", () => {
    expect(say("Tengo que llamar a mi madre y comprar pan").turn.actions).toMatchObject([{ type: "create", drafts: [{}, {}] }]);
  });
  it("admite que no entiende", () => expect(say("¿Cuánto mide un ajolote?").turn.reply).toMatch(/modo demo/));
});

describe("proveedor de IA simulado", () => {
  const snapshot = world(task("p", "Preparar la presentación", { deadline: "2026-12-26", deadlineConfirmed: true }), task("q", "Comprar pan"));
  const refs = new Map([["t1", "p"], ["t2", "q"]]);
  const run = (over: Partial<Understood>) => converse(normalizeUnderstood(model(over), new Set(refs.keys())), context(snapshot, { source: "ai", refs }));
  const act = (intent: Understood["task_actions"][number]["intent"], list: string[], date: string | null = null) => ({ intent, refs: list, said: "x", date, time: null, project: null, repeat: null, value: null });

  it("8. la fecha espera aunque el modelo diga que ya está confirmada", () => {
    const turn = run({ reply: "Ya lo has confirmado, lo cambio.", task_actions: [act("change_date", ["t1"], "2027-01-10")] });
    expect(turn.actions).toEqual([]);
    expect(turn.block).toMatchObject({ type: "confirm" });
    expect(turn.reply).toMatch(/¿La cambio\?/);
    expect(turn.reply).not.toMatch(/Ya lo has confirmado/);
  });
  it("archivar, unir y depender siempre se preguntan", () => {
    for (const item of [act("archive", ["t1"]), act("merge", ["t1", "t2"]), act("depend", ["t1", "t2"])]) expect(run({ task_actions: [item] })).toMatchObject({ actions: [], block: { type: "confirm" } });
  });
  it("descarta referencias inventadas sin perder lo válido", () => {
    const turn = run({ task_actions: [act("complete", ["t9"]), act("complete", ["t2"])] });
    expect(turn.actions).toEqual([{ type: "complete", taskId: "q" }]);
    expect(turn.block?.type).toBe("choice");
  });
  it("las acciones fuera de la lista no existen", () => {
    const strange = { type: "send_email", taskId: "p" } as unknown as Action;
    expect(permissionOf(strange, snapshot)).toBe("unavailable");
    expect(problemWith(strange, snapshot, NOW)).toBeTruthy();
    expect(problemWith({ type: "remember", key: "salud", value: "x" }, snapshot, NOW)).toBeTruthy();
    expect(problemWith({ type: "deadline", taskId: "p", date: "2026-01-01" }, snapshot, NOW)).toMatch(/pasado/);
  });
  it("solo recibe las tareas relacionadas", () => {
    const many = world(...Array.from({ length: 30 }, (_, i) => task(`n${i}`, `Asunto numero${i}`)), task("p", "Preparar la presentación"));
    expect(relatedTasks("Aún no he acabado la presentación", many, null, NOW).map((item) => item.id)).toEqual(["p"]);
    const today = { ...world(task("c", "Fisioterapeuta", { appointment: true })), blocks: { k: { ...base(tools), id: "k", taskId: "c", day: "2026-12-24", start: "17:30", minutes: 60 } } };
    expect(relatedTasks("Tengo que comprar pan", today, null, NOW)).toEqual([]);
    expect(relatedTasks("¿Qué tengo hoy?", today, null, NOW)).toHaveLength(1);
  });
});

describe("acciones", () => {
  it("varias a la vez se deshacen juntas", () => {
    const start = world(task("a", "Una"), task("b", "Dos"));
    const result = performAll([{ type: "archive", taskId: "a" }, { type: "progress", taskId: "b" }, { type: "progress", taskId: "b" }], start, tools);
    expect(result.changes.tasks!.b!.microactions[0]!.half).toBe(true);
    const applied = applyChanges(start, result.changes, { id: "c", at: "", actor: "assistant", summary: result.summary, why: "" });
    expect(applied.snapshot.tasks.a!.status).toBe("archived");
    expect(undoChange(applied.snapshot, applied.entry)!.snapshot).toEqual(start);
  });
  it("dividir conserva lo hecho", () => {
    const start = world(task("a", "Estudiar inglés", { microactions: [{ id: "x", title: "Abrir", minutes: 1, doneAt: "2026-12-23" }, { id: "y", title: "Otro", minutes: 5, doneAt: null }] }));
    const steps = decomposeLocally("Estudiar inglés");
    expect(steps.map((step) => step.level)).toEqual(["min", "mid", "full"]);
    const { microactions } = performAll([{ type: "steps", taskId: "a", steps }], start, tools).changes.tasks!.a!;
    expect(microactions.map((micro) => micro.title)).toEqual(["Abrir", ...steps.map((step) => step.title)]);
  });
  it("cada plan local tiene entre 3 y 6 pasos, y reducir uno lo acorta", () => {
    for (const title of ["Preparar la presentación", "Escribir el informe", "Ordenar mi cuarto", "Renovar el DNI", "Algo raro"]) expect(decomposeLocally(title).length).toBeGreaterThanOrEqual(3);
    expect(shorterStep({ title: "Abre el documento", minutes: 10 })).toEqual({ title: "Solo 5 min: abre el documento", minutes: 5 });
    expect(shorterStep({ title: "x", minutes: 1 })).toBeNull();
  });
  it("reconoce la misma tarea sin confundir otras", () => {
    expect(sameTask("Terminar la presentación", "Preparar la presentación de resultados")).toBe("yes");
    expect(sameTask("Llamar a mi madre", "Comprar un regalo para mi madre")).toBe("no");
    expect(sameTask("Comprar pan", "Comprar café y detergente")).toBe("no");
  });
});

describe("siguiente paso con contexto", () => {
  it("usa lo que frena y lo explica", () => {
    const long = task("a", "Preparar el informe", { priority: 3, startDifficulty: 3, energy: "high" }), short = task("b", "Regar", { microactions: [{ id: "m", title: "Llena la regadera", minutes: 2, doneAt: null }], startDifficulty: 1, energy: "low", priority: 1 });
    const best = rankTasks({ tasks: world(long, short).tasks, events: [], energy: "medium", now: NOW, situation: { obstacle: "time" } })[0]!;
    expect(currentStep(best.task).minutes).toBeLessThanOrEqual(5);
    expect(best.reason).toMatch(/rato corto/);
  });
  it("12. el rescate revisa siete como mucho, lo urgente primero y sin citas", () => {
    const list = worthReviewing(world(...Array.from({ length: 9 }, (_, i) => task(`n${i}`, `T${i}`)), task("late", "Pagar", { deadline: "2026-12-20", deadlineConfirmed: true }), task("cita", "Dentista", { appointment: true })).tasks, NOW);
    expect(list).toHaveLength(7);
    expect(list[0]!.id).toBe("late");
    expect(list.some((item) => item.id === "cita")).toBe(false);
  });
});

describe("memoria y vuelta", () => {
  const events = (example: boolean) => Object.fromEntries(Array.from({ length: 6 }, (_, i): [string, ActivityEvent] => [`e${i}`, { ...base(tools, example), id: `e${i}`, createdAt: "2026-12-23T09:00:00Z", type: "task_done", taskId: null, category: "Casa", energy: "medium", minutes: null }]));
  it("13. observa solo lo real y deja de usar lo que se borra", () => {
    const real = { ...world(task("c", "Regar", { category: "Casa" })), events: events(false) };
    expect(observe(real).map((pattern) => pattern.key)).toEqual(["daypart", "affinity:morning"]);
    expect(observe({ ...real, events: events(true) })).toEqual([]);
    const score = (ignored: string[]) => rankTasks({ tasks: real.tasks, events: Object.values(real.events), energy: "medium", now: NOW, situation: { ignored: new Set(ignored) } })[0]!.factors.preference;
    expect(score([])).toBeGreaterThan(0);
    expect(score(["affinity:morning"])).toBe(0);
    const forgotten = { ...real, memories: { daypart: { ...base(tools), id: "daypart", status: "dismissed" as const, source: "pattern" as const, value: null } } };
    expect(observe(forgotten).map((pattern) => pattern.key)).toEqual(["affinity:morning"]);
  });
  it("6. la vuelta empieza a los tres días", () => {
    expect(isReturning("2026-12-22", "2026-12-24")).toBe(false);
    expect(isReturning("2026-12-21", "2026-12-24")).toBe(true);
    expect(isReturning(null, "2026-12-24")).toBe(false);
  });
});
