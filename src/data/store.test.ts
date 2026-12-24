import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { applyChanges, undoChange } from "@/domain/changes";
import { emptySnapshot, type Note } from "@/domain/types";
import { createBrowserStore } from "./store";

it("conserva los datos al volver a abrir, y también lo deshecho", async () => {
  const note: Note = { id: "n", rev: "", createdAt: "2026-12-24", example: false, kind: "info", text: "Portal 4471", firstStep: null };
  const change = applyChanges(emptySnapshot(), { notes: { n: note } }, { id: "c1", at: "1", actor: "assistant", summary: "s", why: "w" });
  await createBrowserStore("prueba").save(change.written, change.entry);

  const reopened = await createBrowserStore("prueba").load();
  expect(reopened.snapshot).toEqual(change.snapshot);
  expect(reopened.log).toHaveLength(1);

  const undo = undoChange(reopened.snapshot, reopened.log[0]!)!;
  await createBrowserStore("prueba").save(undo.written, undo.entry);
  const last = await createBrowserStore("prueba").load();
  expect(last.snapshot.notes).toEqual({});
  expect(last.log[0]!.undone).toBe(true);
});
