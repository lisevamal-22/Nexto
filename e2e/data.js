// Test data only: a made-up person, always the same, never part of the app.
const dice = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const plus = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const iso = (d, h, m = 0) => new Date(`${d}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`).toISOString();
const wd = (d) => new Date(d + "T00:00:00Z").getUTCDay();
export const data = (today = "2026-12-24", span = 110, big = false) => {
  const r = dice(7),
    pick = (l) => l[Math.floor(r() * l.length)];
  let n = 0;
  const first = plus(today, -span);
  const st = (d, id) => ({ id: id || "q" + ++n, rev: "t", createdAt: iso(d, 7), example: false });
  const P = [
    ["Mudanza", "Casa", "circle", "blue"],
    ["Curso de cerámica", "Personal", "leaf", "sage"],
    ["Renovar el portfolio", "Trabajo", "drop", "ink"],
  ];
  const projects = P.map(([name, category], i) => ({
    ...st(plus(first, i * 9), "p" + i),
    name,
    description: "",
    category,
    shape: "circle",
    tone: "blue",
    startDate: null,
    targetDate: null,
    status: i === 1 ? "active" : "active",
    statusBefore: null,
    notes: "",
    completedAt: null,
    firstSteps: [],
  }));
  const T = {
    Casa: ["Empaquetar la cocina", "Pedir cajas", "Llamar al casero", "Medir el salón", "Tender la lavadora", "Ordenar el trastero", "Cambiar la bombilla"],
    Trabajo: ["Preparar el informe", "Revisar la propuesta", "Elegir tres trabajos", "Escribir a Marta", "Pasar los apuntes"],
    Gestiones: ["Renovar el DNI", "Pagar el recibo", "Cambiar la dirección", "Pedir el certificado"],
    Personal: ["Comprar barro", "Esmaltar el cuenco", "Reservar la clase", "Llamar a la abuela"],
    Compras: ["Comprar bombillas", "Encargar estantería"],
  };
  const proj = { Casa: "p0", Personal: "p1", Trabajo: "p2" };
  const tasks = [],
    events = [],
    habitLogs = [],
    routineLogs = [];
  const ev = (type, d, h, o) => events.push({ ...st(d), createdAt: iso(d, h), type, taskId: null, category: null, energy: "medium", minutes: null, ...o });
  for (let d = first; d <= today; d = plus(d, 1)) {
    const w = wd(d);
    if (r() < 0.7) ev("energy", d, 7, { energy: pick(["low", "medium", "medium", "high"]) });
    let many = Math.floor(r() * (w === 3 ? 5 : w === 0 ? 1.5 : 2.6));
    if (big) many += 3;
    for (let i = 0; i < many; i++) {
      const c = pick(["Casa", "Casa", "Trabajo", "Trabajo", "Gestiones", "Personal", "Personal"]),
        h = pick([8, 9, 9, 10, 10, 11, 16, 17, 18, 20]),
        end = plus(d, r() < 0.7 ? 0 : Math.floor(r() * 6)),
        est = pick([10, 15, 20, 30, 45]),
        k = Math.floor(r() * 4),
        state = r() < 0.72 && end <= today ? "done" : r() < 0.25 ? "archived" : r() < 0.4 ? "doing" : "todo";
      const steps = Array.from({ length: k }, (_, j) => ({
        id: "s" + ++n,
        title: "Paso " + (j + 1),
        minutes: pick([5, 10, 15]),
        doneAt: state === "done" || (state === "doing" && j === 0) ? iso(r() < 0.5 || end > today ? d : end, h, j * 7) : null,
      }));
      const id = "t" + ++n,
        by = r() < 0.7 ? "user" : "assistant";
      tasks.push({
        ...st(d, id),
        title: pick(T[c]),
        description: "",
        tags: [],
        prioritySource: null,
        appointment: false,
        startDifficulty: 2,
        postponedUntil: null,
        dependsOn: [],
        repeat: null,
        notes: "",
        category: c,
        projectId: r() < 0.7 ? proj[c] || null : null,
        status: state,
        priority: pick([null, null, 2, 3]),
        deadline: null,
        deadlineText: null,
        deadlineConfirmed: false,
        plannedDate: null,
        estimateMin: est,
        estimateBy: by,
        actualMin: state === "done" && r() < 0.45 ? Math.round(est * (c === "Gestiones" ? 1.3 + r() * 0.8 : 0.8 + r() * 0.6)) : null,
        energy: pick(["low", "medium", "high"]),
        microactions: steps,
        completedAt: state === "done" ? iso(end, h, 40) : null,
        skippedAt: null,
      });
      if ((state !== "done" && c === "Gestiones") || r() < 0.06) ev("postponed", d, 12, { taskId: id, category: c });
    }
  }
  const rule = (o) => ({ kind: "weekly", days: [], times: 1, every: 1, min: 1, max: 1, ...o });
  const H = [
    ["Leer", { kind: "weekly", times: 4, min: 1, max: 1 }, 0.5, 21],
    ["Estirar", { kind: "weekly", times: 3, min: 1, max: 1 }, 0.42, 8],
    ["Beber agua al levantarme", { kind: "weekdays", days: [0, 1, 2, 3, 4, 5, 6], every: 1, times: 1, min: 1, max: 1 }, 0.75, 8],
    ["Cerámica en casa", { kind: "weekly", times: 2, min: 1, max: 1 }, 0.2, 19],
    ["Regar las plantas", { kind: "every", every: 3 }, 0.32, 10],
    ["Preparar la ropa", { kind: "weekdays", days: [0, 1, 2, 3, 4], every: 1, times: 1, min: 1, max: 1 }, 0.45, 22],
  ];
  if (big) for (let i = 0; i < 14; i++) H.push(["Hábito con un nombre bastante largo " + i, { kind: "weekly", times: 3, min: 1, max: 1 }, 0.4, 9]);
  const habits = H.map(([name, x], i) => ({
    ...st(first, "h" + i),
    name,
    description: "",
    notes: "",
    category: "Personal",
    shape: "circle",
    tone: "blue",
    effort: "low",
    time: null,
    startDay: first,
    plans: [{ from: first, rule: rule(x), measure: null }],
    versions: null,
    pauses: i === 3 ? [{ from: plus(today, -50), to: plus(today, -30) }] : [],
    reminder: null,
    status: "active",
  }));
  H.forEach(([, , p, h], i) => {
    for (let d = first; d <= today; d = plus(d, 1)) {
      if (i === 3 && d >= plus(today, -52) && d < plus(today, -6)) continue;
      const x = r();
      if (x < p)
        habitLogs.push({
          ...st(d, `h${i}@${d}`),
          habitId: "h" + i,
          day: d,
          state: x < p * 0.12 ? "partial" : "done",
          target: null,
          entries: [{ at: iso(d, h, Math.floor(r() * 50)), amount: null, level: null, energy: "medium" }],
        });
      else if (x > 0.95) habitLogs.push({ ...st(d, `h${i}@${d}`), habitId: "h" + i, day: d, state: "skipped", target: null, entries: [] });
    }
  });
  const routines = [{ ...st(first, "r0"), name: "Antes de dormir", part: "evening", time: null, days: [0, 1, 2, 3, 4, 5, 6], habitIds: ["h0", "h5", "h2"], reminder: null, status: "active" }];
  for (let d = first; d <= today; d = plus(d, 1))
    if (r() < 0.6) routineLogs.push({ ...st(d, "r0@" + d), routineId: "r0", day: d, habitIds: ["h0", "h5", "h2"], due: ["h0", "h5", "h2"], closed: true });
  const rewards = [];
  return { projects, tasks, events, habits, habitLogs, routines, routineLogs, rewards };
};
