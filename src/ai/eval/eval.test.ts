import { describe, expect, it } from "vitest";
import { normalizeUnderstood, type Understood } from "../contract";
import { understandLocally } from "../local-understanding";
import { CASES, HABITS, PROJECTS, ROUTINES, TASKS, TODAY } from "./messages";

const refs = new Set([...TASKS, ...PROJECTS, ...HABITS, ...ROUTINES].map((item) => item.ref));
function report(name: string, results: { text: string; expected: string; ok: boolean }[]) {
  const failed = results.filter((result) => !result.ok);
  console.log([`${name}: ${results.length - failed.length} de ${results.length}`, ...failed.map((result) => `  ✗ ${result.text} (se esperaba: ${result.expected})`)].join("\n"));
  return results.length - failed.length;
}

describe("mensajes de evaluación", () => {
  it("el modo demo los entiende todos", () => {
    const results = CASES.map(({ text, expected, check }) => ({ text, expected, ok: check(understandLocally({ text, today: TODAY, focus: null, tasks: TASKS, projects: PROJECTS, habits: HABITS, routines: ROUTINES })) }));
    expect(report("Modo demo", results)).toBe(CASES.length);
  });
  // Costs money: only with `npm run eval` and a key.
  it.runIf(process.env.EVAL_AI === "1")("IA real", { timeout: 300_000 }, async () => {
    const { createClaudeProvider } = await import("../claude");
    const provider = createClaudeProvider();
    const results: { text: string; expected: string; ok: boolean }[] = [];
    for (let at = 0; at < CASES.length; at += 5) {
      results.push(...await Promise.all(CASES.slice(at, at + 5).map(async ({ text, expected, check }) => {
        const answer = await provider.converse({ action: "converse", text, tone: "adaptive", energy: "medium", today: TODAY, turns: [], tasks: TASKS, projects: PROJECTS, habits: HABITS.map(({ title, ...rest }) => ({ ...rest, name: title, today: "sin apuntar" })), routines: ROUTINES, preferences: [] }).catch((): Understood | null => null);
        return { text, expected, ok: !!answer && check(normalizeUnderstood(answer, refs)) };
      })));
    }
    expect(report("IA real", results)).toBeGreaterThanOrEqual(Math.ceil(CASES.length * 0.9));
  });
});
