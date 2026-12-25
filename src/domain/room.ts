import { achievementOf } from "./achievements";
import type { Mood } from "./companion";
import { achievementId, levelOf } from "./recognition";
import type { Place, Room, Snapshot } from "./types";

export const PLACE_NAME: Record<Place, string> = { wall: "Pared", bed: "Cama", cushion: "Cojín", rug: "Alfombra", plant: "Planta", object: "Objeto", toy: "Juguete", light: "Luz" };
/** These two always have something. */
export const REQUIRED: ReadonlySet<Place> = new Set<Place>(["wall", "bed"]);

/** How it arrives: from the start, with a level, or with an achievement. */
export type Source = { level: number } | { achievement: string };
export interface Item { id: string; place: Place; name: string; /** To say it inside a sentence. */ text: string; from: Source }
const at = (level: number): Source => ({ level }), by = (achievement: string): Source => ({ achievement });

/** The first one of each place is what the room comes with. */
export const ITEMS: Item[] = [
  { id: "pared-crema", place: "wall", name: "Pared blanca", text: "las paredes blancas", from: at(1) },
  { id: "pared-azul", place: "wall", name: "Pared azul", text: "las paredes azules", from: at(3) },
  { id: "pared-lago", place: "wall", name: "Pared con vistas al lago", text: "el lago pintado en la pared", from: at(5) },
  { id: "pared-noche", place: "wall", name: "Pared de noche", text: "las paredes azul noche", from: at(7) },
  { id: "cama-cojin", place: "bed", name: "Cama de cojín", text: "su cama de cojín", from: at(1) },
  { id: "cama-nido", place: "bed", name: "Cama nido", text: "su cama nido", from: at(4) },
  { id: "cama-hoja", place: "bed", name: "Cama de hoja", text: "su cama de hoja", from: at(8) },
  { id: "cojin-redondo", place: "cushion", name: "Cojín redondo", text: "un cojín redondo", from: at(1) },
  { id: "cojin-hoja", place: "cushion", name: "Cojín de hoja", text: "un cojín de hoja", from: at(3) },
  { id: "cojin-gota", place: "cushion", name: "Cojín de gota", text: "un cojín de gota", from: at(6) },
  { id: "alfombra-redonda", place: "rug", name: "Alfombra redonda", text: "una alfombra redonda", from: at(1) },
  { id: "alfombra-rayas", place: "rug", name: "Alfombra de rayas", text: "una alfombra de rayas", from: at(2) },
  { id: "alfombra-musgo", place: "rug", name: "Alfombra de musgo", text: "una alfombra de musgo", from: at(6) },
  { id: "helecho", place: "plant", name: "Helecho", text: "un helecho", from: at(1) },
  { id: "planta-colgante", place: "plant", name: "Planta colgante", text: "una planta colgante", from: at(2) },
  { id: "cactus", place: "plant", name: "Cactus", text: "un cactus", from: at(6) },
  { id: "nenufar", place: "plant", name: "Nenúfar", text: "un nenúfar", from: by("volver-a-empezar") },
  { id: "concha", place: "object", name: "Concha", text: "una concha", from: at(1) },
  { id: "libros", place: "object", name: "Pila de libros", text: "una pila de libros", from: at(5) },
  { id: "lamina", place: "object", name: "Lámina", text: "una lámina enmarcada", from: at(8) },
  { id: "tarro", place: "object", name: "Tarro de piedras", text: "un tarro de piedras", from: by("mi-propio-ritmo") },
  { id: "pelota", place: "toy", name: "Pelota", text: "una pelota", from: at(1) },
  { id: "aro", place: "toy", name: "Aro", text: "un aro", from: at(4) },
  { id: "barco", place: "toy", name: "Barco de papel", text: "un barco de papel", from: by("objetivo-alcanzado") },
  { id: "cometa", place: "toy", name: "Cometa", text: "una cometa", from: by("adaptarse") },
  { id: "luz-dia", place: "light", name: "Luz de día", text: "la luz que entra de fuera", from: at(1) },
  { id: "farolillo", place: "light", name: "Farolillo", text: "un farolillo", from: at(3) },
  { id: "guirnalda", place: "light", name: "Guirnalda de luces", text: "una guirnalda de luces", from: at(7) },
];
const BY_ID = new Map(ITEMS.map((item) => [item.id, item]));
export const itemOf = (id: string) => BY_ID.get(id);
export const itemsIn = (place: Place) => ITEMS.filter((item) => item.place === place);
export const achievementItem = (id: string) => ITEMS.find((item) => "achievement" in item.from && item.from.achievement === id);
export const levelItems = (level: number) => ITEMS.filter((item) => "level" in item.from && item.from.level === level);

/** With points off there is nothing to reach, so everything is there. */
export function isAvailable(item: Item, rewards: Snapshot["rewards"], points: boolean): boolean {
  return !points || ("level" in item.from ? item.from.level <= levelOf(rewards).level : !!rewards[achievementId(item.from.achievement)]);
}
export const howItArrives = ({ from }: Item) => ("level" in from ? `Con el nivel ${from.level}` : `Con el logro ${achievementOf(from.achievement)?.name}`);

export type RoomItems = Record<Place, string | null>;
const FIRST = Object.fromEntries((Object.keys(PLACE_NAME) as Place[]).map((place) => [place, itemsIn(place)[0]!.id])) as RoomItems;
/** What is in each place: what was chosen or, if nothing was, what it came with. */
export function roomItems(room: Pick<Room, "items"> | undefined): RoomItems {
  const items = { ...FIRST };
  for (const place of Object.keys(FIRST) as Place[]) {
    const chosen = room?.items[place];
    if (chosen === null) { if (!REQUIRED.has(place)) items[place] = null; }
    else if (chosen && itemOf(chosen)?.place === place) items[place] = chosen;
  }
  return items;
}
/** New since the panel was last opened. The first ones were always there. */
export const newItems = (room: Room | undefined, rewards: Snapshot["rewards"], points: boolean) =>
  points ? ITEMS.filter((item) => !("level" in item.from && item.from.level === 1) && isAvailable(item, rewards, true) && !room?.seen.includes(item.id)) : [];

const DOING: Record<Mood, string> = { calm: "descansa", happy: "te saluda", excited: "está ilusionado", surprised: "abre mucho los ojos", curious: "mira a su alrededor", playful: "juega", asleep: "duerme", celebrating: "da saltos de alegría", with_you: "te hace compañía", focused: "está atento" };
/** The room in one sentence, for those who do not see it. */
export function roomText(items: RoomItems, mood: Mood): string {
  const text = (place: Place) => (items[place] ? itemOf(items[place])!.text : null);
  const toy = text("toy"), around = [text("cushion"), text("plant"), text("object"), mood === "playful" ? null : toy].filter((value): value is string => !!value);
  const where = mood === "asleep" ? ` en ${text("bed")}` : mood === "playful" && toy ? ` con ${toy}` : text("rug") ? ` sobre ${text("rug")}` : "";
  const near = around.length ? `, junto a ${new Intl.ListFormat("es-ES").format(around)}` : "";
  return `Tu ajolote ${DOING[mood]}${where}${near}. Al fondo, ${text("wall")}${mood === "asleep" ? "" : ` y ${text("bed")}`}${text("light") ? `, con ${text("light")}` : ""}.`;
}
