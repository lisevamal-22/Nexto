import { addDays, clock, dayOf, relativeDay } from "@/domain/dates";
import { KEEP_DAYS, unread } from "@/domain/notices";
import type { Notice } from "@/domain/types";
import { preferencesOf } from "./selectors";
import { SILENT, type AppState, type Core } from "./types";

type Notices = Pick<AppState, "giveNotices" | "readNotices" | "readAllNotices" | "removeNotice" | "deleteNotices" | "snoozeNotices" | "setReminder">;
export function noticesSlice({ set, get, uid, store, commit, persist, whenSaved, withTask }: Core): Notices {
  const change = (ids: string[], patch: Partial<Notice>) => ({ notices: Object.fromEntries(ids.flatMap((id) => { const notice = get().snapshot.notices[id]; return notice ? [[id, { ...notice, ...patch }]] : []; })) });
  return {
    async giveNotices(notices) {
      if (!notices.length) return [];
      const rev = uid();
      // The database decides, so two tabs that look at the same moment do not both give it.
      const fresh = await store().claim(notices.map((notice) => ({ ...notice, rev })));
      if (fresh.length) {
        set(({ snapshot }) => ({ snapshot: { ...snapshot, notices: { ...snapshot.notices, ...Object.fromEntries(fresh.map((notice) => [notice.id, notice])) } } }));
        const old = addDays(dayOf(new Date()), -KEEP_DAYS), gone = Object.values(get().snapshot.notices).filter((notice) => notice.day < old && !notice.again);
        if (gone.length) commit({ notices: Object.fromEntries(gone.map(({ id }) => [id, null])) }, SILENT);
      }
      return fresh;
    },
    readNotices(ids) { const waiting = ids.filter((id) => get().snapshot.notices[id]?.read === false); if (waiting.length) commit(change(waiting, { read: true }), SILENT); },
    readAllNotices() {
      const ids = [...unread(get().snapshot, Date.now()).map(({ id }) => id)];
      if (ids.length) commit(change(ids, { read: true }), { summary: "Marcaste los avisos como leídos", why: "Lo pediste tú.", toast: "Todos leídos." });
    },
    removeNotice: (id) => { commit(change([id], { removed: true, read: true, again: null }), { summary: "Quitaste un aviso", why: "Lo pediste tú.", toast: "Quitado." }); },
    // Their identity stays, so nothing already given is given again. The text goes.
    deleteNotices() {
      const { snapshot, log } = get(), ids = Object.keys(snapshot.notices);
      commit(change(ids, { removed: true, read: true, again: null, text: "" }), SILENT);
      const cleaned = log.filter((entry) => entry.before.notices).map((entry) => { const before = { ...entry.before }; delete before.notices; return { ...entry, before }; });
      set({ log: log.map((entry) => cleaned.find((item) => item.id === entry.id) ?? entry) });
      void persist({}, cleaned, snapshot);
      whenSaved(() => get().notify("Avisos borrados."));
    },
    snoozeNotices(ids, at) { commit(change(ids, { again: at, read: true }), SILENT); },
    setReminder: (taskId, at) => withTask(taskId, (task) => {
      const { reminders } = preferencesOf(get().snapshot);
      commit({ tasks: { [taskId]: { ...task, reminder: at } } }, { summary: `${at ? "Pusiste un aviso a" : "Quitaste el aviso de"} «${task.title}»`, why: "Lo cambiaste tú.", toast: !at ? "Sin aviso." : reminders ? `Aviso puesto: ${relativeDay(at.day, dayOf(new Date()))}, a las ${clock(at.time)}.` : "Puesto, pero tienes los avisos apagados en Configuración." });
    }),
  };
}
