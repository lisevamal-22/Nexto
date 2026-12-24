/** Lower case without accents, keeping one character per character so indexes still match. */
export function plain(text: string): string {
  return Array.from(text.normalize("NFC"), (char) => {
    const base = char.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return base.length === char.length ? base : char;
  }).join("");
}
export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase("es-ES") + text.slice(1);
}
const FILLER = new Set("a al de del el la los las un una unos unas para por con y en mi mis tu lo que hacer".split(" "));
function keywords(title: string): Set<string> {
  return new Set(plain(title).split(/[^a-z0-9]+/).filter((word) => word.length > 1 && !FILLER.has(word)));
}
/** Same meaningful words, in any order. Deliberately strict: a false alarm costs attention. */
export function looksDuplicate(a: string, b: string): boolean {
  const left = keywords(a), right = keywords(b);
  if (!left.size || !right.size) return false;
  const shared = [...left].filter((word) => right.has(word)).length;
  return shared / Math.max(left.size, right.size) >= 0.75;
}
