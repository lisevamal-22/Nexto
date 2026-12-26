import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanPreferences } from "./preferences";

const css = (name: string) => readFileSync(`src/app/${name}.css`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** Rules, without those of the axolotl, its picture and its room: they have their own art. */
const rules = (name: string) => [...css(name).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector!.trim(), body: body! })).filter(({ selector }) => !/\.(ax|rm|avatar)-|\.room/.test(selector));
const FILES = ["globals", "settings", "analysis", "companion"];

describe("el sistema de diseño", () => {
  it("fuera de themes.css no hay colores, degradados, sombras ni curvas a mano", () => {
    const loose: string[] = [];
    for (const file of FILES) for (const { selector, body } of rules(file)) {
      // The report is paper: its stripes and dots tell the series apart in black and white.
      const paper = selector.includes(".report [data-series");
      for (const part of body.split(";")) {
        const [name = "", ...rest] = part.split(":"), value = rest.join(":").trim();
        if (/#[0-9a-f]{3,8}\b|\b(rgb|hsl|oklch)a?\(/i.test(value)) loose.push(`${file} ${selector}: ${part.trim()}`);
        if (/gradient\(/.test(value) && !paper) loose.push(`${file} ${selector}: ${part.trim()}`);
        if (name.trim() === "box-shadow" && !/^(none|(var\(--[a-z-]+\)(, )?)+|inset 0 0 0 1px var\(--[a-z-]+\))$/.test(value)) loose.push(`${file} ${selector}: ${part.trim()}`);
        if (/border.*radius/.test(name) && /\d(px|rem)/.test(value)) loose.push(`${file} ${selector}: ${part.trim()}`);
        if (name.trim() === "backdrop-filter" && !/^(none|var\(--blur(-pane)?\))$/.test(value)) loose.push(`${file} ${selector}: ${part.trim()}`);
      }
    }
    expect(loose).toEqual([]);
  });
  it("cada nombre que se usa existe", () => {
    const all = ["themes", ...FILES].map(css).join("\n"), made = new Set([...all.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(([, name]) => name));
    expect([...new Set([...all.matchAll(/var\((--[a-z0-9-]+)\)/g)].map(([, name]) => name!))].filter((name) => !made.has(name))).toEqual([]);
  });
  it("los dos colores de la marca son los de siempre", () => {
    expect(css("themes")).toContain("--blue-300: #a9c4d9;");
    expect(css("themes")).toContain("--green-400: #7f9a86;");
  });
  it("ningún color de la interfaz es cálido, salvo lo que avisa", () => {
    const warm = [...css("themes").matchAll(/(--[a-z0-9-]+):\s*#([0-9a-f]{6})\b/g)].filter(([, name, hex]) => { const [r, , b] = [0, 2, 4].map((at) => parseInt(hex!.slice(at, at + 2), 16)); return r! > b! && !/warning|error/.test(name!); });
    expect(warm.map(([text]) => text)).toEqual([]);
  });
  it("quien tenía el color crema, también en una copia antigua, ve el azul", () => {
    expect(cleanPreferences({ accent: "cream" as "blue", name: "Alex" })).toMatchObject({ accent: "blue", name: "Alex" });
  });
});
