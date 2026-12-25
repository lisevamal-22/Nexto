import "fake-indexeddb/auto";
import { openDB } from "idb";
import { expect, it } from "vitest";
import { applyChanges, undoChange } from "@/domain/changes";
import { emptySnapshot, type Note } from "@/domain/types";
import { createBrowserStore } from "./store";

const OLD_TASK = { createdAt: "2026-12-01T09:00:00Z", example: false, description: "", category: "Personal", projectId: null, deadline: null, deadlineConfirmed: false, time: null, estimateMin: 45, actualMin: null, energy: "medium", startDifficulty: 2, status: "open", postponedUntil: null, microactions: [], dependsOn: null, completedAt: null };

it("conserva los datos al volver a abrir, y también lo deshecho", async () => {
  const note: Note = { id: "n", rev: "", createdAt: "2026-12-24", example: false, kind: "info", text: "Portal 4471", firstStep: null };
  const change = applyChanges(emptySnapshot(), { notes: { n: note } }, { id: "c1", at: "1", actor: "assistant", summary: "s", why: "w" });
  await createBrowserStore("prueba").save(change.written, [change.entry]);

  const reopened = await createBrowserStore("prueba").load();
  expect(reopened.snapshot).toEqual(change.snapshot);
  expect(reopened.log).toHaveLength(1);

  const undo = undoChange(reopened.snapshot, reopened.log[0]!)!;
  await createBrowserStore("prueba").save(undo.written, [undo.entry]);
  const last = await createBrowserStore("prueba").load();
  expect(last.snapshot.notes).toEqual({});
  expect(last.log[0]!.undone).toBe(true);
});

it("actualiza una base de la fase 1 sin perder nada", async () => {
  const old = await openDB("fase1", 1, { upgrade(db) {
    for (const name of ["tasks", "projects", "notes", "messages", "events", "preferences"]) db.createObjectStore(name, { keyPath: "id" });
    db.createObjectStore("changeLog", { keyPath: "id" }).createIndex("at", "at");
  } });
  await old.put("tasks", { ...OLD_TASK, id: "t", title: "Llamar al dentista", microactions: [{ id: "m", title: "x", minutes: 2, doneAt: "2026-12-01" }] });
  await old.put("messages", { createdAt: "2026-12-01T09:00:00Z", id: "a", role: "user", text: "hola", itemIds: ["t"], source: "user", changeId: null });
  await old.put("messages", { createdAt: "2026-12-01T09:00:01Z", id: "b", role: "assistant", text: "vale", itemIds: [], source: "demo", changeId: "c" });
  await old.put("preferences", { id: "me", tone: "direct", energy: "low", seeded: true });
  await old.put("tasks", { ...OLD_TASK, id: "cita", rev: "c", title: "Fisio", deadline: "2026-12-24", deadlineConfirmed: true, time: "17:30", dependsOn: { taskId: "t", confirmed: true }, priority: 2 });
  await old.put("tasks", { ...OLD_TASK, id: "alta", rev: "r", title: "Informe", priority: 3 });
  await old.put("projects", { id: "p", rev: "", createdAt: "x", example: false, name: "Mudanza", status: "active", firstSteps: [] });
  await old.put("changeLog", { id: "c", at: "1", actor: "user", summary: "s", why: "", before: { tasks: { cita: { ...OLD_TASK, id: "cita", rev: "b", title: "Fisio", deadline: "2026-12-22", time: "16:00", priority: 2 } } }, undone: false });
  old.close();
  const { snapshot, log } = await createBrowserStore("fase1").load();
  expect(snapshot.tasks.t).toMatchObject({ title: "Llamar al dentista", microactions: [{ doneAt: "2026-12-01" }] });
  expect(snapshot.tasks.t).toMatchObject({ status: "doing", dependsOn: [], repeat: null, appointment: false });
  expect(snapshot.tasks.cita).toMatchObject({ status: "todo", appointment: true, deadline: null, priority: null, dependsOn: [{ taskId: "t", confirmed: true }] });
  expect(snapshot.tasks.cita).not.toHaveProperty("time");
  expect(snapshot.blocks["cita-cita"]).toMatchObject({ taskId: "cita", day: "2026-12-24", start: "17:30" });
  expect(snapshot.tasks.alta).toMatchObject({ status: "todo", priority: 3, prioritySource: "user" });
  expect(snapshot.projects.p).toMatchObject({ name: "Mudanza", status: "active", targetDate: null });
  // Undoing a change made before the update still works, and gives back the day and time of then.
  const undo = undoChange(snapshot, log[0]!)!;
  expect(undo.snapshot.blocks["cita-cita"]).toMatchObject({ day: "2026-12-22", start: "16:00" });
  expect(undo.snapshot.tasks.cita).toMatchObject({ appointment: true, status: "todo" });
  expect(snapshot.messages.a).toMatchObject({ text: "hola", itemIds: ["t"], block: null, queue: [], suggestions: [] });
  expect(snapshot.messages.b).toMatchObject({ text: "vale", changeId: "c", block: null });
  expect(snapshot.preferences.me).toMatchObject({ tone: "direct", energy: "low" });
  expect(snapshot.memories).toEqual({});
  expect(log).toHaveLength(1);
});

it("cambia todos los datos por los de una copia", async () => {
  const store = createBrowserStore("copia");
  const note = (id: string): Note => ({ id, rev: "", createdAt: "x", example: false, kind: "info", text: id, firstStep: null });
  await store.save({ notes: { a: note("a") } });
  await store.replace({ ...emptySnapshot(), notes: { b: note("b") } });
  expect((await createBrowserStore("copia").load()).snapshot.notes).toEqual({ b: note("b") });
});

it("actualiza una base de la fase 4: añade el cuarto y no toca lo demás", async () => {
  const names = ["tasks", "projects", "notes", "messages", "events", "preferences", "memories", "blocks", "habits", "habitLogs", "routines", "routineLogs", "rewards"];
  const old = await openDB("fase4", 4, { upgrade(db) { for (const name of names) db.createObjectStore(name, { keyPath: "id" }); db.createObjectStore("changeLog", { keyPath: "id" }).createIndex("at", "at"); } });
  const reward = { id: "habit:h:2026-12-20", rev: "r", createdAt: "2026-12-20T10:00:00Z", example: false, reason: "habit", points: 10, sourceId: "h", day: "2026-12-20", amount: null };
  await old.put("rewards", reward);
  await old.put("preferences", { id: "me", tone: "direct", energy: "low", seeded: true });
  old.close();
  const store = createBrowserStore("fase4"), { snapshot } = await store.load();
  expect(snapshot.rewards[reward.id]).toEqual(reward);
  expect(snapshot.preferences.me).toMatchObject({ tone: "direct" });
  expect(snapshot.room).toEqual({});
  await store.save({ room: { room: { id: "room", rev: "", createdAt: "x", example: false, items: { rug: null }, seen: [] } } });
  expect((await createBrowserStore("fase4").load()).snapshot.room.room!.items).toEqual({ rug: null });
});

it("dos pestañas que cambian la misma nota no se pisan, y deshacer vuelve a lo de la otra", async () => {
  const note: Note = { id: "n", rev: "0", createdAt: "2026-12-24", example: false, kind: "info", text: "Portal 4471", firstStep: null };
  const one = createBrowserStore("pestañas"), two = createBrowserStore("pestañas"), start = { ...emptySnapshot(), notes: { n: note } };
  await one.save({ notes: { n: note } });
  const change = (id: string, over: Partial<Note>) => applyChanges(start, { notes: { n: { ...note, ...over } } }, { id, at: id, actor: "user", summary: "", why: "" });
  const first = change("c1", { text: "Portal 9" }), second = change("c2", { firstStep: "Subir" }), base = { notes: { n: note } };
  expect(await one.save(first.written, [first.entry], base)).toEqual({ joined: [], gone: [] });
  expect(await two.save(second.written, [second.entry], base)).toEqual({ joined: ["notes"], gone: [] });
  const { snapshot, log } = await one.load();
  expect(snapshot.notes.n).toMatchObject({ text: "Portal 9", firstStep: "Subir" });
  expect(undoChange(snapshot, log[0]!)!.snapshot.notes.n).toMatchObject({ text: "Portal 9", firstStep: null });
  // Deleted there, edited here: it does not come back.
  await one.save({ notes: { n: null } });
  expect(await two.save(change("c3", { text: "Otra" }).written, [], { notes: { n: snapshot.notes.n! } })).toEqual({ joined: [], gone: ["notes"] });
  expect((await one.load()).snapshot.notes).toEqual({});
});
it("lo que no se puede leer se queda aparte y sale en la descarga tal como está", async () => {
  const store = createBrowserStore("dañada");
  await store.save({ notes: { roto: { id: "roto", text: 7 } as never } });
  const { snapshot, apart } = await store.load();
  expect([snapshot.notes, apart]).toEqual([{}, 1]);
  expect(await store.raw()).toContain('"roto"');
});
