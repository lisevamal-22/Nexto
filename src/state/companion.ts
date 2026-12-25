import { isAvailable, itemOf, REQUIRED, roomItems } from "@/domain/room";
import { preferencesOf } from "./selectors";
import { SILENT, type AppState, type Core } from "./types";

type Companion = Pick<AppState, "dismissNews" | "react" | "greet" | "decorate" | "seenItems">;
const ROOM = "room", LASTS = 4000;
let timer: ReturnType<typeof setTimeout> | undefined;

export function companionSlice({ set, get, uid, base, commit, event }: Core): Companion {
  return {
    // Its plain message says the same thing, so it goes too.
    dismissNews: () => set((state) => ({ news: null, toast: state.toast && state.toast.undo === state.news?.undo ? null : state.toast })),
    react(what) {
      clearTimeout(timer);
      set({ moment: { what, id: uid() } });
      timer = setTimeout(() => set({ moment: null }), LASTS);
    },
    greet() {
      // Touched while it rests, now and then it opens its eyes wide before greeting.
      get().react(!get().moment && Math.random() < 0.2 ? "touched" : "greeted");
      // Greeting it is recognized once. Doing it often changes nothing, and neither does not doing it.
      if (!Object.values(get().snapshot.events).some((item) => item.type === "greeted")) commit({ events: event("greeted", null) }, SILENT);
    },
    decorate(place, item) {
      const { snapshot } = get(), stored = snapshot.room[ROOM], current = roomItems(stored)[place];
      if (item === current || (item === null ? REQUIRED.has(place) : itemOf(item)?.place !== place || !isAvailable(itemOf(item)!, snapshot.rewards, preferencesOf(snapshot).points))) return;
      const room = stored ?? { ...base(), id: ROOM, items: {}, seen: [] };
      const name = itemOf(item ?? current ?? "")?.name.toLowerCase() ?? "";
      commit({ room: { [ROOM]: { ...room, items: { ...room.items, [place]: item } } } }, { summary: item ? `Pusiste en el cuarto: ${name}` : `Quitaste del cuarto: ${name}`, why: "Lo elegiste tú.", toast: item ? "Puesto." : "Quitado. Sigue siendo tuyo." });
    },
    seenItems(ids) {
      const { snapshot } = get(), stored = snapshot.room[ROOM];
      const fresh = ids.filter((id) => !stored?.seen.includes(id));
      if (fresh.length) commit({ room: { [ROOM]: { ...(stored ?? { ...base(), id: ROOM, items: {}, seen: [] }), seen: [...(stored?.seen ?? []), ...fresh] } } }, SILENT);
    },
  };
}
