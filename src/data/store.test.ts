import "fake-indexeddb/auto";
import { openDB } from "idb";
import { expect, it } from "vitest";
import { applyChanges, undoChange } from "@/domain/changes";
import { emptySnapshot, type Note } from "@/domain/types";
import { createBrowserStore } from "./store";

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
  await old.put("tasks", { id: "t", title: "Llamar al dentista", microactions: [{ id: "m", title: "x", minutes: 2, doneAt: "2026-12-01" }] });
  await old.put("messages", { id: "a", role: "user", text: "hola", itemIds: ["t"], source: "user", changeId: null });
  await old.put("messages", { id: "b", role: "assistant", text: "vale", itemIds: [], source: "demo", changeId: "c" });
  await old.put("preferences", { id: "me", tone: "direct", energy: "low", seeded: true });
  await old.put("changeLog", { id: "c", at: "1", summary: "s", before: {}, undone: false });
  old.close();
  const { snapshot, log } = await createBrowserStore("fase1").load();
  expect(snapshot.tasks.t).toMatchObject({ title: "Llamar al dentista", microactions: [{ doneAt: "2026-12-01" }] });
  expect(snapshot.messages.a).toMatchObject({ text: "hola", itemIds: ["t"], block: null, queue: [], suggestions: [] });
  expect(snapshot.messages.b).toMatchObject({ text: "vale", changeId: "c", block: null });
  expect(snapshot.preferences.me).toMatchObject({ tone: "direct", energy: "low" });
  expect(snapshot.memories).toEqual({});
  expect(log).toHaveLength(1);
});
