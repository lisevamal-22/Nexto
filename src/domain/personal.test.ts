import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { understandLocally } from "@/ai/local-understanding";
import { readCopy, writeCopy } from "@/data/backup";
import { buildBlock, buildProject, buildTask, permissionOf, type Tools } from "./actions";
import { ALONE } from "./autonomy";
import { drawnWeek, entriesBetween, freeGaps, loadOf, proposeTimes } from "./calendar";
import { buildHabit } from "./habit-actions";
import { ruleOf } from "./habits";
import { addDays, clock, dayOf, instantOf, longDay, setFormats, setZones, shortDay, weekStart } from "./dates";
import { calendarFile } from "./ics";
import { mergeMoves } from "./habit-moves";
import { pressing, rankTasks, tasteOf } from "./next-move";
import { decide, isLive, unread, isQuietTime, laterOptions, NEUTRAL, noticeFrom, noticeText, type Due } from "./notices";
import { cleanPreferences, DEFAULT_PREFERENCES, hoursOn, preferencesOf } from "./preferences";
import { focusWeek, offerFor, openToday, toDecide } from "./review";
import { findSettings, INTERNAL, keysToReset, SECTIONS, SETTINGS, settingsIn, summaryOf } from "./settings";
import { emptySnapshot, type Action, type Notice, type Preferences, type ScheduledBlock, type Snapshot, type Task } from "./types";

const TODAY = "2026-12-24"; // jueves
let count = 0;
const tools: Tools = { id: () => `p${count++}`, now: new Date("2026-12-20T09:00:00Z"), energy: "medium" };
const task = (id: string, over: Partial<Task> = {}) => buildTask(id, "Personal", { id, microactions: [], ...over }, tools);
const block = (taskId: string, day: string, start: string | null, minutes = 60): ScheduledBlock => ({ ...buildBlock(taskId, day, start, minutes, tools), id: `b-${taskId}` });
const by = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((item) => [item.id, item]));
const world = ({ tasks = [], blocks = [], me = {}, ...more }: { tasks?: Task[]; blocks?: ScheduledBlock[]; me?: Partial<Preferences> } & Partial<Omit<Snapshot, "tasks" | "blocks">> = {}): Snapshot => ({ ...emptySnapshot(), tasks: by(tasks), blocks: by(blocks), preferences: { me: { ...DEFAULT_PREFERENCES, ...me } }, ...more });
/** A daily habit with a notice. */
function appendHabit(snapshot: Snapshot, name: string, time: string): Snapshot {
  const habit = { ...buildHabit(name, ruleOf({ kind: "every", every: 1 }), { startDay: "2026-12-01" }, snapshot, tools), reminder: { time, days: null } };
  return { ...snapshot, habits: { ...snapshot.habits, [habit.id]: habit } };
}
/** An instant on the user's clock. */
const at = (time: string, day = TODAY) => Date.parse(instantOf(day, time));
const idle = { busy: false, waiting: new Set<string>() };
/** As the app does it: looks every quarter of a minute and keeps what it gives. */
function live(snapshot: Snapshot, from: number, to: number, busy: (now: number) => boolean = () => false) {
  const given: { at: number; due: Due; how: "pop" | "center" }[] = [];
  let world = snapshot, waiting = new Set<string>(), seen = from;
  for (let now = from; now <= to; now += 15_000) {
    const { pop, center, wait } = decide(world, seen, now, { busy: busy(now), waiting });
    const fresh = [...pop.map((due) => noticeFrom(due, new Date(now), { shown: true })), ...center.map((due) => noticeFrom(due, new Date(now), { missed: due.missed }))];
    if (fresh.length) world = { ...world, notices: { ...world.notices, ...by(fresh) } };
    given.push(...pop.map((due) => ({ at: now, due, how: "pop" as const })), ...center.map((due) => ({ at: now, due, how: "center" as const })));
    waiting = new Set(wait.map(({ id }) => id)); seen = now;
  }
  return { given, world };
}
const times = (given: ReturnType<typeof live>["given"]) => given.map(({ at: moment, due, how }) => `${how} ${due.name} ${new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(moment)}`);

afterEach(() => { setZones([]); setFormats({ hour12: false, shortDates: false, weekFromSunday: false }); });

describe("preferencias", () => {
  it("un valor sin sentido vuelve al recomendado sin arrastrar a los demás", () => {
    const clean = cleanPreferences({ theme: "rosa" as "dark", dayStart: "25:99", workDays: [1, 9], accent: "sage", noticeMax: -4, name: "Alex", home: ["today", "nada" as "today"] });
    expect(clean).toMatchObject({ theme: "light", dayStart: "09:00", workDays: [1, 2, 3, 4, 5], accent: "sage", noticeMax: 6, name: "Alex" });
    expect(cleanPreferences({ dayStart: "20:00", dayEnd: "08:00" })).toMatchObject({ dayStart: "09:00", dayEnd: "21:00" });
    expect(cleanPreferences({ photo: "javascript:alert(1)", picture: "photo" })).toMatchObject({ photo: null, picture: "axolotl" });
  });
  it("las copias de la 3 a la 7 se leen, y la 7 vuelve entera", () => {
    const { theme: _t, home: _h, zones: _z, ...old } = DEFAULT_PREFERENCES;
    const { notices: _n, ...data } = { ...emptySnapshot(), preferences: { me: { ...old, dayStart: "07:30" } } };
    for (const version of [3, 4, 5, 6]) expect(preferencesOf(readCopy(JSON.stringify({ app: "nexto", version, data }))!)).toMatchObject({ dayStart: "07:30", theme: "light", home: ["today", "advances"] });
    const full = world({ tasks: [task("t", { reminder: { day: TODAY, time: "09:00" } })], me: { theme: "dark", noticeMax: null, dayHours: { "5": { start: "10:00", end: "14:00" } } } });
    expect(readCopy(writeCopy(full, new Date()))).toEqual(full);
  });
  it("cada preferencia tiene un sitio y solo uno", () => {
    const listed = Object.values(SETTINGS).flatMap(({ keys }) => keys), internal = new Set(INTERNAL);
    expect(listed.filter((key, index) => listed.indexOf(key) !== index)).toEqual([]);
    expect((Object.keys(DEFAULT_PREFERENCES) as (keyof Preferences)[]).filter((key) => !listed.includes(key) && !internal.has(key) && key !== "petHome")).toEqual([]);
  });
  it("cada ajuste cambia algo: se lee fuera de Configuración", () => {
    const files = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(join(folder, entry.name)) : /\.tsx?$/.test(entry.name) && !/\.test\.|types\.ts|preferences\.ts|settings\.ts/.test(entry.name) && !/components.settings|app.configuracion/.test(folder) ? [join(folder, entry.name)] : []));
    const code = files("src").map((file) => readFileSync(file, "utf8")).join("\n") + readFileSync("src/domain/preferences.ts", "utf8").split("What they mean")[1];
    const unused = Object.values(SETTINGS).flatMap(({ keys }) => keys).filter((key) => key !== "lastCopy" && !new RegExp(`\\b${key}\\b`).test(code));
    expect(unused).toEqual([]);
  });
  it("no hay más de siete a la vista por página, y «lo recomendado» no toca lo tuyo", () => {
    for (const { slug } of SECTIONS) { expect(settingsIn(slug).filter(([, setting]) => !("more" in setting && setting.more)).length, slug).toBeLessThanOrEqual(7); expect(summaryOf(slug, DEFAULT_PREFERENCES).length).toBeGreaterThan(0); }
    for (const key of ["name", "photo", "zones", "keptPrivate"] as const) expect(SECTIONS.flatMap(({ slug }) => keysToReset(slug))).not.toContain(key);
  });
  it.each([["letra", "letra"], ["ruido", "calma"], ["foto", "imagen"], ["oscuro", "tema"], ["recordatorios", "avisar"], ["eliminar", "borrar"], ["cansancio", "energia"]])("buscar «%s» lleva a %s", (word, id) => expect(findSettings(word).map(([found]) => found)).toContain(id));
});

describe("zonas y formatos", () => {
  it("cambiar de zona no mueve de día lo que ya pasó", () => {
    const before = "2026-12-10T22:30:00Z", since = "2026-12-20T00:00:00Z", after = "2026-12-24T03:00:00Z";
    expect(dayOf(new Date(before))).toBe("2026-12-10");
    setZones([{ zone: "America/Mexico_City", since }]);
    expect(dayOf(new Date(before))).toBe("2026-12-10");
    expect(dayOf(new Date(after))).toBe("2026-12-23");
    expect(instantOf("2026-12-24", "09:00")).toBe("2026-12-24T15:00:00.000Z");
  });
  it("los cambios de hora no rompen las horas", () => {
    expect(instantOf("2027-03-28", "09:00")).toBe("2027-03-28T07:00:00.000Z");
    expect(instantOf("2027-03-27", "09:00")).toBe("2027-03-27T08:00:00.000Z");
    expect(instantOf("2027-10-31", "09:00")).toBe("2027-10-31T08:00:00.000Z");
  });
  it("la hora, la fecha y la semana se escriben como se elige", () => {
    setFormats({ hour12: true, shortDates: true, weekFromSunday: true });
    expect([clock("18:30"), clock("00:05"), clock("12:00")]).toEqual(["6:30 p. m.", "12:05 a. m.", "12:00 p. m."]);
    expect(shortDay(TODAY)).toMatch(/24\/12/); expect(longDay(TODAY)).toMatch(/24\/12/);
    expect(weekStart(TODAY)).toBe("2026-12-20"); expect(drawnWeek(TODAY)[6]).toBe("2026-12-26");
  });
});

describe("tu tiempo", () => {
  it("horas distintas por día, respiro y carga", () => {
    const preferences = { ...DEFAULT_PREFERENCES, dayHours: { "4": { start: "10:00", end: "14:00" } } };
    expect(hoursOn(preferences, TODAY)).toEqual({ start: "10:00", end: "14:00" }); expect(hoursOn(preferences, "2026-12-25")).toEqual({ start: "09:00", end: "21:00" });
    const snapshot = world({ tasks: [task("a")], blocks: [block("a", TODAY, "11:00")] }), entries = entriesBetween(snapshot, TODAY, TODAY, TODAY);
    expect(freeGaps(entries, "10:00", "14:00", 15)).toEqual([{ start: "10:00", minutes: 45 }, { start: "12:15", minutes: 105 }]);
    expect(loadOf(entries, "09:00", "21:00", 45)).toBe("over"); expect(loadOf(entries, "09:00", "21:00")).toBe("light");
  });
  it("propone un día o un hueco según se prefiera, y el trabajo solo en días de trabajo", () => {
    const now = new Date(at("18:00", "2026-12-25")), ask = { minutes: 60, work: true, now }; // viernes por la tarde
    expect(proposeTimes(world(), ask).every(({ day, start }) => start === null && ![0, 6].includes(new Date(day).getUTCDay()))).toBe(true);
    const [first] = proposeTimes(world({ me: { planWith: "hours" } }), ask);
    expect(first).toEqual({ day: "2026-12-25", start: "18:15" });
    expect(proposeTimes(world({ me: { planWith: "hours" } }), { ...ask, minutes: 200 })[0]!.day).toBe("2026-12-28");
  });
});

describe("siguiente paso", () => {
  const now = new Date(at("10:00"));
  const rank = (tasks: Task[], me: Partial<Preferences> = {}, energy: "low" | "medium" | "high" = "medium", last: string | null = null, when = now) => rankTasks({ tasks: by(tasks), events: [], energy, now: when, situation: { taste: tasteOf({ ...DEFAULT_PREFERENCES, ...me }, when, last) } });
  it("con energía en «nada» da igual la que se diga", () => {
    const tasks = [task("dura", { energy: "high", estimateMin: 90 }), task("fácil", { energy: "low", estimateMin: 10 })];
    const order = (energy: "low" | "high") => rank(tasks, { energyWeight: "none" }, energy).map(({ task: item, score }) => `${item.id}${score}`);
    expect(order("low")).toEqual(order("high"));
    expect(rank(tasks, {}, "low")[0]!.task.id).toBe("fácil");
  });
  it("sin contar fechas, la de mañana no sube, pero se dice aparte", () => {
    const tasks = by([task("urgente", { deadline: "2026-12-25", deadlineConfirmed: true }), task("otra", { priority: 3, prioritySource: "user" })]);
    expect(rank(Object.values(tasks))[0]!.task.id).toBe("urgente");
    expect(rank(Object.values(tasks), { useDeadlines: false })[0]!.task.id).toBe("otra");
    expect(pressing(tasks, now)?.id).toBe("urgente");
  });
  it("en un día libre el trabajo baja, salvo con la fecha encima", () => {
    const work = task("trabajo", { category: "Trabajo", priority: 2 }), own = task("propia", { priority: 2 }), sunday = new Date(at("10:00", "2026-12-27"));
    expect(rank([work, own], {}, "medium", null, sunday)[0]!.task.id).toBe("propia");
    expect(rank([{ ...work, deadline: "2026-12-28", deadlineConfirmed: true }, own], {}, "medium", null, sunday)[0]!.task.id).toBe("trabajo");
  });
  it("seguir con el mismo proyecto y lo que importa esta semana suben, y el motivo lo dice", () => {
    const tasks = [task("a"), task("b", { projectId: "p" })];
    expect(rank(tasks, { useProject: true }, "medium", "p")[0]!.task.id).toBe("b"); expect(rank(tasks, {}, "medium", "p")[0]!.task.id).toBe("a");
    const chosen = rank(tasks, { energyWeight: "none", weekFocus: { monday: "2026-12-21", taskIds: ["b"] } })[0]!;
    expect(chosen.task.id).toBe("b"); expect(chosen.reason).toMatch(/semana/);
    expect(rank(tasks, { weekFocus: { monday: "2026-12-14", taskIds: ["b"] } })[0]!.task.id).toBe("a");
  });
  it("sin hábitos queda solo lo que ya había", () => expect(mergeMoves(rank([task("a")]), [], now).map(({ id }) => id)).toEqual(["a"]));
});

describe("permisos", () => {
  const snapshot = (askFirst: string[] = []) => world({ tasks: [task("t")], me: { askFirst } });
  const remind: Action = { type: "task_remind", taskId: "t", at: { day: "2026-12-25", time: "09:00" } }, deadline: Action = { type: "deadline", taskId: "t", date: "2026-12-30" };
  it("se puede pedir que pregunte más, nunca que pregunte menos", () => {
    expect(permissionOf(remind, snapshot())).not.toBe("confirm"); expect(permissionOf(remind, snapshot(["remind"]))).toBe("confirm");
    for (const askFirst of [[], ["nada"], ALONE.map(({ key }) => key)]) expect(permissionOf(deadline, snapshot(askFirst))).toBe("confirm");
  });
});

describe("avisos", () => {
  const appointment = task("cita", { title: "Dentista", appointment: true });
  it("una cita avisa una vez con su antelación, y nunca después de empezar", () => {
    const snapshot = world({ tasks: [appointment], blocks: [block("cita", TODAY, "17:00")] });
    expect(times(live(snapshot, at("16:00"), at("18:00")).given)).toEqual(["pop Dentista 16:45"]);
    expect(times(live({ ...snapshot, preferences: { me: { ...DEFAULT_PREFERENCES, appointmentLead: 60 } } }, at("15:30"), at("18:00")).given)).toEqual(["pop Dentista 16:00"]);
    expect(decide(snapshot, at("12:00"), at("17:30"), idle)).toEqual({ pop: [], center: [], wait: [] });
    expect(decide(snapshot, at("12:00"), at("16:58"), idle).center.map(({ missed, name }) => [missed, name])).toEqual([[true, "Dentista"]]);
  });
  it("mover, terminar, archivar o parar el proyecto lo corrige al momento", () => {
    const base = world({ tasks: [{ ...appointment, projectId: "p" }], blocks: [block("cita", TODAY, "17:00")], projects: { p: buildProject("P", { id: "p", status: "active" }, emptySnapshot(), tools) } }), look = (snapshot: Snapshot) => decide(snapshot, at("16:44"), at("16:45"), idle).pop.length;
    expect(look(base)).toBe(1);
    expect(look({ ...base, blocks: by([block("cita", TODAY, "19:00")]) })).toBe(0);
    for (const status of ["done", "archived"] as const) expect(look({ ...base, tasks: { cita: { ...base.tasks.cita!, status } } })).toBe(0);
    expect(look({ ...base, tasks: {} })).toBe(0);
    expect(look({ ...base, projects: { p: { ...base.projects.p!, status: "paused" } } })).toBe(0);
  });
  it("la fecha límite avisa la víspera al empezar el día, sin repetirse al día siguiente", () => {
    const snapshot = world({ tasks: [task("t", { title: "Informe", deadline: "2026-12-25", deadlineConfirmed: true })] });
    expect(times(live(snapshot, at("08:30"), at("09:30")).given)).toEqual(["pop Informe 09:00"]);
    expect(live(world({ tasks: [task("t", { deadline: "2026-12-25" })] }), at("08:30"), at("09:30")).given).toEqual([]);
  });
  it("horario tranquilo: espera a que acabe, salvo tratamientos y horas puestas a mano", () => {
    const snapshot = world({ tasks: [task("t", { title: "Vuelo", appointment: true }), task("m", { title: "Llamar", reminder: { day: TODAY, time: "23:00" } }), task("w", { title: "Regar", reminder: { day: TODAY, time: "23:10", wait: true } })], blocks: [block("t", "2026-12-25", "07:50")], me: { appointmentLead: 15 } });
    const { given } = live(snapshot, at("22:30"), at("09:30", "2026-12-25"));
    expect(times(given)).toEqual(["pop Llamar 23:00", "pop Regar 08:00"]); // El vuelo ya ha salido: tarde no sirve.
    expect(isQuietTime(DEFAULT_PREFERENCES, "23:00")).toBe(true); expect(isQuietTime(DEFAULT_PREFERENCES, "08:00")).toBe(false); expect(isQuietTime({ quiet: true, quietStart: "14:00", quietEnd: "16:00" }, "15:00")).toBe(true);
  });
  it("como mucho seis al día de los suyos, y los de la persona aparte", () => {
    const many = Array.from({ length: 9 }, (_, index) => task(`c${index}`, { title: `Cita ${index}`, appointment: true })), blocks = many.map((item, index) => ({ ...block(item.id, TODAY, `${10 + index}:00`, 15), id: `b${index}` }));
    const { given } = live(world({ tasks: [...many, task("m", { title: "Mía", reminder: { day: TODAY, time: "18:30" } })], blocks }), at("09:00"), at("20:00"));
    expect(given.filter(({ how, due }) => how === "pop" && due.kind === "appointment")).toHaveLength(6);
    expect(given.filter(({ how }) => how === "center")).toHaveLength(3);
    expect(given.find(({ due }) => due.name === "Mía")!.how).toBe("pop");
  });
  it("concentrada, espera; en silencio, a la campana; un tratamiento, siempre", () => {
    const snapshot = appendHabit(world({ tasks: [appointment], blocks: [block("cita", TODAY, "17:00")] }), "Tomar la medicación", "16:50");
    const busy = live(snapshot, at("16:30"), at("17:30"), (now) => now < at("16:55"));
    expect(times(busy.given)).toEqual(["pop Tomar la medicación 16:50", "pop Dentista 16:55"]);
    const silent = live({ ...snapshot, preferences: { me: { ...DEFAULT_PREFERENCES, silence: { from: new Date(at("16:00")).toISOString(), until: null } } } }, at("16:30"), at("17:30"));
    expect(times(silent.given)).toEqual(["center Dentista 16:45", "pop Tomar la medicación 16:50"]);
  });
  it("con la app cerrada queda en la campana lo que aún sirve, cinco como mucho", () => {
    const many = Array.from({ length: 8 }, (_, index) => task(`m${index}`, { reminder: { day: TODAY, time: `1${index}:00` } }));
    const { pop, center } = decide(world({ tasks: many, me: { noticePlans: true } }), at("09:00"), at("20:00"), idle);
    expect(pop).toEqual([]); expect(center).toHaveLength(5); expect(center.every(({ missed }) => missed)).toBe(true);
  });
  it("dos pestañas no lo dan dos veces: el mismo momento tiene el mismo nombre", () => {
    const snapshot = world({ tasks: [appointment], blocks: [block("cita", TODAY, "17:00")] });
    const [one] = decide(snapshot, at("16:44"), at("16:45"), idle).pop, [two] = decide(snapshot, at("16:40"), at("16:46"), idle).pop;
    expect(one!.id).toBe(two!.id);
    expect(decide({ ...snapshot, notices: by([noticeFrom(one!, new Date(at("16:45")), { shown: true })]) }, at("16:44"), at("16:46"), idle).pop).toEqual([]);
  });
  it("«recordar más tarde» vuelve una vez y solo si sigue pendiente", () => {
    const base = world({ tasks: [task("t", { title: "Llamar", reminder: { day: TODAY, time: "10:00" } })] }), { world: after } = live(base, at("09:59"), at("10:01"));
    const [notice] = Object.values(after.notices) as Notice[], again = { ...after, notices: { [notice!.id]: { ...notice!, read: true, again: new Date(at("11:00")).toISOString() } } };
    expect(times(live(again, at("10:30"), at("12:00")).given)).toEqual(["pop Llamar 11:00"]);
    expect(live({ ...again, tasks: { t: { ...again.tasks.t!, status: "done" } } }, at("10:30"), at("12:00")).given).toEqual([]);
    expect(isLive(notice!, { ...after, tasks: {} }, at("10:01"))).toBe(false);
    expect(laterOptions(new Date(at("19:30"))).map(({ label }) => label)).toEqual(["En 10 minutos", "En una hora"]);
  });
  it("lo que ya está hecho, se ha movido o era de otro día no pide que se lea", () => {
    const eve = at("09:00"), snapshot = world({ tasks: [task("t", { title: "Informe", deadline: addDays(TODAY, 1), deadlineConfirmed: true })] }), { world: after } = live(snapshot, eve - 60_000, eve + 60_000), left = (over: Partial<Task>, now = eve) => unread({ ...after, tasks: { t: { ...after.tasks.t!, ...over } } }, now).length;
    expect(left({})).toBe(1); expect(left({ status: "done" })).toBe(0); expect(left({ status: "archived" })).toBe(0); expect(left({ deadline: addDays(TODAY, 9) })).toBe(0); expect(left({}, eve + 3 * 864e5)).toBe(0);
    const habit = live(appendHabit(world({}), "Leer", "11:00"), at("10:59"), at("11:01")).world;
    expect(unread(habit, at("12:00"))).toHaveLength(1); expect(unread(habit, at("12:00") + 864e5)).toHaveLength(0);
  });
  it("los niveles y las clases mandan, y apagarlos apaga todo", () => {
    const snapshot = (me: Partial<Preferences>) => world({ tasks: [appointment, task("t", { reminder: { day: TODAY, time: "16:45" } })], blocks: [block("cita", TODAY, "17:00")], me }), names = (me: Partial<Preferences>) => decide(snapshot(me), at("16:44"), at("16:45"), idle).pop.map(({ recordId }) => recordId).sort();
    expect(names({})).toEqual(["cita", "t"]); expect(names({ noticeLevel: "important" })).toEqual(["cita"]); expect(names({ noticeAppointments: false })).toEqual(["t"]); expect(names({ reminders: false })).toEqual([]);
  });
  it("hablan sin culpa ni prisa, y fuera de la app no dicen de qué va", () => {
    const snapshot = appendHabit(world({ tasks: [appointment, task("t", { title: "Informe", deadline: "2026-12-25", deadlineConfirmed: true, reminder: { day: TODAY, time: "12:00" } })], blocks: [block("cita", TODAY, "17:00")], me: { dailyReview: true, noticePlans: true } }), "Leer", "11:00");
    const texts = live(snapshot, at("08:00"), at("21:00")).given.map(({ due }) => due.text);
    expect(texts.length).toBe(5);
    for (const text of texts) expect(text).not.toMatch(/!|tienes que|deberías|todavía no|aún no|atras|olvid|racha|pierd|urgente|última/i);
    expect(noticeText([{ text: "a", name: "Leer" }, { text: "b", name: "Dentista" }])).toBe("Para tener en cuenta: «Leer» y «Dentista».");
    expect(NEUTRAL).not.toMatch(/dentista|leer/i);
  });
  it("diez años de registros se miran en menos de 20 ms", () => {
    const tasks = Array.from({ length: 4000 }, (_, index) => task(`t${index}`, { status: index % 10 ? "done" : "todo", deadline: addDays("2024-01-01", index % 1200), deadlineConfirmed: true }));
    const snapshot = appendHabit(world({ tasks, blocks: tasks.slice(0, 2000).map((item, index) => ({ ...block(item.id, addDays("2024-01-01", index % 1200), "10:00"), id: `b${index}` })) }), "Leer", "21:00");
    decide(snapshot, at("10:00"), at("10:01"), idle);
    const start = performance.now(); for (let index = 0; index < 20; index++) decide(snapshot, at("10:00"), at("10:01"), idle);
    expect((performance.now() - start) / 20).toBeLessThan(20);
  });
});

describe("repasos y propuestas", () => {
  const now = new Date(at("20:00"));
  it("el del día no enseña ni citas ni ejemplos, y el de la semana trae siete como mucho", () => {
    const tasks = [task("hoy", { status: "doing" }), task("cita", { appointment: true, status: "doing" }), { ...task("ejemplo", { status: "doing" }), example: true }];
    expect(openToday(world({ tasks }), now).map(({ id }) => id)).toEqual(["hoy"]);
    const old = Array.from({ length: 12 }, (_, index) => ({ ...task(`v${index}`), createdAt: "2026-10-01T09:00:00Z" }));
    expect(toDecide(world({ tasks: old }), now)).toHaveLength(7); expect(toDecide(world({ tasks: [task("nueva")] }), now)).toEqual([]);
  });
  it("de jueves a domingo se mira a la semana que viene", () => { expect(focusWeek(TODAY)).toEqual({ monday: "2026-12-28", next: true }); expect(focusWeek("2026-12-22")).toEqual({ monday: "2026-12-21", next: false }); });
  it("una propuesta por semana, y cada una una sola vez", () => {
    const me = { createdAt: "2026-12-01T09:00:00Z", noticesTold: true, setup: "done" as const };
    expect(offerFor(world({ me }), now)).toBe("home");
    expect(offerFor(world({ me: { ...me, offers: ["home"], lastOffer: "2026-12-20" } }), now)).toBeNull();
    expect(offerFor(world({ me: { ...me, offers: ["home"], lastOffer: "2026-12-10" } }), now)).toBe("review");
    expect(offerFor(world({ me: { ...me, offers: ["home", "review"], lastOffer: "2026-12-10" } }), now)).toBeNull();
    expect(offerFor(world({ me: { ...me, createdAt: "2026-12-22T09:00:00Z" } }), now)).toBeNull();
  });
});

describe("llevar a mi calendario", () => {
  it("es un evento con alarma, en su hora, y sin líneas largas ni signos sueltos", () => {
    const file = calendarFile({ id: "b", title: `Cita; con la fisio, ${"ñandú ".repeat(20)}`, day: "2027-07-01", start: "17:30", minutes: 45, alarm: 15 }, new Date("2026-12-24T09:00:00Z"));
    expect(file).toContain("DTSTART:20270701T153000Z\r\nDTEND:20270701T161500Z"); expect(file).toContain("TRIGGER:-PT15M"); expect(file).toContain("SUMMARY:Cita\\; con la fisio\\,");
    for (const line of file.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});

describe("hablando con el asistente", () => {
  const hear = (text: string) => understandLocally({ text, today: TODAY, focus: null, tasks: [{ ref: "t1", title: "Llamar al dentista" }] });
  it.each([["Pon el tema oscuro", "theme_dark"], ["Silencia los avisos una hora", "silence_hour"], ["¿Dónde cambio el tamaño de la letra?", "open_look"]])("%s", (text, request) => expect(hear(text).app_request).toBe(request));
  it.each(["Escribir el tema oscuro de la novela", "Silenciar el grupo de clase del cole", "Cambiar la letra de la canción"])("«%s» es una tarea", (text) => { const heard = hear(text); expect(heard.app_request).toBeNull(); expect(heard.new_items).toHaveLength(1); });
});
