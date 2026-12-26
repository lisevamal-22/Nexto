/** Comments of whoever has no account, kept in this browser until they decide what to do with them. */
export interface Comment { id: string; at: string; kind: string; text: string; details: Record<string, string> }
const KEY = "nexto-comments", KEEP = 50;
export function readComments(): Comment[] {
  try { const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(list) ? list : []; } catch { return []; }
}
function write(list: Comment[]): boolean { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } }
/** The oldest are never dropped to make room: it says there is none. */
export const keepComment = (comment: Comment): boolean => { const list = readComments(); return list.length < KEEP && write([comment, ...list]); };
export const dropComment = (id: string) => write(readComments().filter((comment) => comment.id !== id));
