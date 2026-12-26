import { expect, it } from "vitest";
import { handleOf, isHandle, isHeld } from "./handle";

it("se queda en minúscula y sin la arroba", () => expect(handleOf(" @Ana.Ruiz ")).toBe("ana.ruiz"));
it.each(["ana", "ana.ruiz", "leo_22"])("%s vale", (name) => expect(isHandle(name)).toBe(true));
it.each(["an", "2ana", "ana ruiz", "añil", "Ana", "ana@casa.es", "a".repeat(21), "", undefined])("%s no vale", (name) => expect(isHandle(name)).toBe(false));
it("algunos no se dan a nadie", () => expect([isHeld("nexto"), isHeld("ana")]).toEqual([true, false]));
