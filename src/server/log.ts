import "server-only";

/**
 * One line for each thing that matters, in a form a program can search. Only words of ours and figures:
 * never an address of e-mail, a text, a title nor who it was.
 */
type Fact = string | number | boolean | null;
export function note(level: "info" | "warn" | "error", event: string, facts: Record<string, Fact> = {}) {
  console[level](JSON.stringify({ level, event, at: new Date().toISOString(), version: versionOf(process.env), ...facts }));
}
export const versionOf = (env: Record<string, string | undefined>) => (env.VERCEL_GIT_COMMIT_SHA ?? env.NEXTO_VERSION ?? "local").slice(0, 7);
/** What kind of failure it was, without its message, which could repeat something of the person's. */
export const kindOf = (error: unknown): Fact => (error as { status?: number })?.status ?? (error instanceof Error ? error.name : "unknown");
