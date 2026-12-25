import http from "node:http";

// Stands in for the AI provider, with fixed answers, some of them wrong on purpose. Nothing here is a model.
const seen = [];
http
  .createServer((q, r) => {
    let b = "";
    q.on("data", (d) => (b += d)).on("end", async () => {
      if (q.method === "GET") return r.end(seen.join("\n"));
      const j = JSON.parse(b);
      const c = j.messages[0].content;
      const u = typeof c === "string" ? c : c.map((x) => x.text).join("");
      const m = u.split("<mensaje>")[1] ?? u;
      seen.push(u);
      if (m.includes("FALLA")) {
        r.writeHead(400, { "content-type": "application/json" });
        return r.end('{"type":"error","error":{"type":"invalid_request_error","message":"x"}}');
      }
      if (m.includes("LENTO")) await new Promise((k) => setTimeout(k, 6000));
      const it = (o) => ({
        type: "task",
        title: "Pagar la luz",
        category: "Gestiones",
        priority: 2,
        deadline: null,
        deadline_explicit: false,
        time: null,
        estimate_min: 10,
        energy: "low",
        start_difficulty: 1,
        first_step: "Abre la app del banco",
        first_step_min: 2,
        project_steps: [],
        depends_on: null,
        date_kind: "deadline",
        project: null,
        unclear: false,
        remind: null,
        ...o,
      });
      const base = {
        urgent_help: false,
        emotion: "none",
        reply: "Vamos por partes.",
        new_items: [],
        task_actions: [],
        project_actions: [],
        asks_day: null,
        app_request: null,
        asks_app: null,
        asks_item: null,
        asks_period: null,
        wants_next: false,
        hypothetical: null,
        tone_request: null,
        energy_request: null,
        best_time: null,
        habit_actions: [],
      };
      const X = { time: null, project: null, repeat: null, value: null };
      let out;
      if (u.includes('"totales"')) out = { comment: u.includes('"progress"') ? "Has hecho 987 cosas, el doble que antes." : "Quizá te sirva empezar por lo que ya te sale." };
      else if (m.includes("PROGRESO")) out = { ...base, asks_app: "progress", asks_period: "mes" };
      else if (m.includes("MANTENGO")) out = { ...base, asks_app: "habits_kept", asks_period: "mes" };
      else if (u.includes("paso_actual")) out = { title: "Desbloquea el móvil", minutes: 1 };
      else if (u.startsWith('{"tarea"'))
        out = {
          steps: [
            { title: "Abre el archivo", minutes: 2, level: null },
            { title: "Escribe el índice", minutes: 10, level: null },
            { title: "Repasa", minutes: 15, level: null },
          ],
        };
      else if (m.includes("mover la presentación")) {
        const t = JSON.parse(u.match(/<tareas>(.*?)<\/tareas>/)[1]).find((x) => /presentaci/i.test(x.title));
        out = { ...base, reply: "Ya lo has confirmado, así que la cambio.", task_actions: [{ intent: "change_date", refs: [t?.ref ?? "t9"], said: "la presentación", date: "2027-02-10", ...X }] };
      } else if (m.includes("PLAN")) {
        const t = JSON.parse(u.match(/<tareas>(.*?)<\/tareas>/)[1]).find((x) => /luz/i.test(x.title));
        out = { ...base, task_actions: [{ ...X, intent: "plan", refs: [t?.ref ?? "t9"], said: "pagar la luz", date: "2027-01-12", time: "10:00" }] };
      } else if (m.includes("PROYECTO")) out = { ...base, project_actions: [{ intent: "create", ref: null, name: "Viaje de prueba" }] };
      else if (m.includes("BASURA"))
        out = {
          ...base,
          task_actions: [{ ...X, intent: "plan", refs: ["t99"], said: "xyzzy", date: "2027-13-40", time: "99:99" }],
          project_actions: [{ intent: "archive", ref: "p99", name: "Nada" }],
        };
      else if (m.includes("HABITO")) {
        const H = { refs: [], name: "", frequency: null, amount: null, unit: null, partial: false, date: null, time: null, part: null, steps: [], unsure: false };
        const F = { kind: "weekly", days: [], every: 1, times: 3, min: 1, max: 1 };
        const hs = JSON.parse(u.match(/<habitos>(.*?)<\/habitos>/)?.[1] ?? "[]");
        const h = hs.find((x) => /Leer/i.test(x.name))?.ref;
        out = {
          ...base,
          reply: "Vale.",
          habit_actions: m.includes("CREA")
            ? [{ ...H, intent: "create", name: "Leer", frequency: F, amount: 20, unit: "páginas" }]
            : m.includes("LEIDO")
              ? [{ ...H, intent: "log", refs: [h], name: "Leer", amount: 10 }]
              : m.includes("CAMBIA")
                ? [{ ...H, intent: "frequency", refs: [h], name: "Leer", frequency: { ...F, times: 1 } }]
                : [
                    { ...H, intent: "log", refs: ["h99"], name: "Xyz", amount: -5 },
                    { ...H, intent: "frequency", refs: ["h99"], name: "Nada", frequency: { ...F, times: 99 } },
                  ],
        };
      } else out = { ...base, new_items: [it({}), it({ title: "Mandar el justificante", deadline: "2027-01-10", depends_on: 0 }), it({ type: "concern", title: "Voy justo de dinero" })] };
      r.writeHead(200, { "content-type": "application/json" });
      r.end(
        JSON.stringify({
          id: "m",
          type: "message",
          role: "assistant",
          model: j.model,
          content: [{ type: "text", text: JSON.stringify(out) }],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 1, output_tokens: 1 },
        }),
      );
    });
  })
  .listen(3200);
