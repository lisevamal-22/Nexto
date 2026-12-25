import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { MOODS } from "@/domain/companion";
import { ITEMS } from "@/domain/room";
import art from "./art.json";

const DIR = join(process.cwd(), "public/art"), size = (name: string) => statSync(join(DIR, `${name}.webp`)).size;
const files = readdirSync(DIR, { recursive: true }).map(String).filter((name) => name.endsWith(".webp"));
const layers = (pose: string) => Object.keys(art.pet[pose as keyof typeof art.pet]).map((layer) => `${pose}-${layer}`);
describe("las imágenes del ajolote y su casa", () => {
  it("cada estado tiene la suya, y además se adormila y va a los dos lados", () => { for (const pose of [...MOODS, "drowsy", "left", "right"]) for (const layer of layers(pose)) for (const px of ["s", "l"]) expect(existsSync(join(DIR, `${layer}-${px}.webp`)), layer).toBe(true); });
  it("cada cosa del cuarto está en los dos encuadres y en pequeño", () => {
    for (const { id, place } of ITEMS) {
      if (id === "luz-dia") continue;
      expect(existsSync(join(DIR, `casa/${id}.webp`)), id).toBe(true);
      for (const which of ["wide", "tall"] as const) for (const name of place === "bed" ? [id, `${id}-delante`] : [id]) { expect(art[which].items, name).toHaveProperty(name); for (const px of ["s", "l"]) expect(existsSync(join(DIR, `casa/${which}-${name}-${px}.webp`)), name).toBe(true); }
    }
  });
  it("pesan poco: el de Inicio 80 KB, el cuarto 500 KB, todo 6 MB", () => {
    for (const mood of MOODS) expect(layers(mood).reduce((sum, layer) => sum + size(`${layer}-l`), 0), mood).toBeLessThan(80_000);
    const most = (which: "wide" | "tall", place: string) => Math.max(0, ...ITEMS.filter((item) => item.place === place && item.id !== "luz-dia").map(({ id }) => size(`casa/${which}-${id}-l`) + (place === "bed" ? size(`casa/${which}-${id}-delante-l`) : 0)));
    for (const which of ["wide", "tall"] as const) expect(["wall", "bed", "cushion", "rug", "plant", "object", "toy", "light"].reduce((sum, place) => sum + most(which, place), size(`casa/${which}-hojas-l`) + size("casa/view-day") + 80_000), which).toBeLessThan(500_000);
    expect(files.reduce((sum, name) => sum + statSync(join(DIR, name)).size, 0)).toBeLessThan(6_000_000);
  });
  it("está entero: nada acaba cortado en el borde de su imagen", async () => {
    const cut: string[] = [];
    for (const name of files.filter((file) => !file.startsWith("casa/") && !file.includes("shadow") && file.endsWith("-l.webp"))) {
      const { data, info: { width, height } } = await sharp(join(DIR, name)).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
      const solid = (side: number[]) => side.filter((at) => data[at]! > 150).length, down = Array.from({ length: height }, (_, y) => y * width), across = Array.from({ length: width }, (_, x) => x);
      if (Math.max(solid(down), solid(down.map((at) => at + width - 1)), solid(across), solid(across.map((x) => x + (height - 1) * width))) > 4) cut.push(name);
    }
    expect(cut).toEqual([]);
  });
  it("en su casa no hay crema, beige ni amarillo", async () => {
    const warm: string[] = [];
    for (const name of files.filter((file) => file.startsWith("casa/") && !file.endsWith("-s.webp"))) {
      const { data } = await sharp(join(DIR, name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      let seen = 0, count = 0;
      for (let at = 0; at < data.length; at += 4 * 7) { if (data[at + 3]! < 128) continue; seen += 1; const [r, g, b] = [data[at]!, data[at + 1]!, data[at + 2]!]; if (r >= g && g > b && r - b > 24 && r > 120) count += 1; }
      if (count > seen * 0.002) warm.push(`${name} ${((count / seen) * 100).toFixed(1)} %`);
    }
    expect(warm).toEqual([]);
  });
  it("no queda nada del dibujo de antes", () => {
    const code = readdirSync(join(process.cwd(), "src"), { recursive: true }).map(String).filter((name) => /\.(tsx|css)$/.test(name)).map((name) => readFileSync(join(process.cwd(), "src", name), "utf8")).join("\n");
    expect(code).not.toMatch(/ax-filament|ax-stem|ax-fin\b|rm-clay|rm-wood|avatar-gills|#d6bf9b|#a9604f|#b9826f|#f1ebdc|#ddcdb0/i);
  });
});
