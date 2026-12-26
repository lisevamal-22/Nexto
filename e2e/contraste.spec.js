import { test } from "@playwright/test";
import { btn, check, go, open, PHONE, prefs, settled } from "./helpers";
import { full, PAGES } from "./life";

/**
 * Contrast as it is seen: each text against the darkest and the lightest point that is really painted behind it,
 * gradients, veils and glass included. The page is photographed without its letters and read pixel by pixel.
 */
async function low(page) {
  const texts = await page.evaluate(() => {
    const found = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
    while (walk.nextNode()) {
      const node = walk.currentNode, element = node.parentElement;
      if (!node.data.trim() || element.closest(".sr-only, .skip-link, svg, script, style, [aria-hidden=true], :disabled, label:has(:disabled), .report")) continue;
      const style = getComputedStyle(element);
      let seen = 1;
      for (let up = element; up; up = up.parentElement) seen *= Number(getComputedStyle(up).opacity);
      range.selectNodeContents(node);
      const box = [...range.getClientRects()].find((each) => each.width > 4 && each.height > 4);
      if (!box || !element.checkVisibility({ visibilityProperty: true }) || seen < 0.1) continue;
      // Half hidden under a bar that floats, nobody is reading it yet.
      const clear = [[1, 1], [box.width - 1, 1], [1, box.height - 1], [box.width - 1, box.height - 1], [box.width / 2, box.height / 2]].every(([dx, dy]) => {
        const top = document.elementFromPoint(box.x + dx, box.y + dy);
        return top && !(top.closest(".floating, .dock, .bottom-bar, .topbar, .reminder") && !top.closest(".floating, .dock, .bottom-bar, .topbar, .reminder").contains(element));
      });
      const tabs = element.closest(".views")?.getBoundingClientRect();
      if (!clear || (tabs && box.right > tabs.right - 8)) continue;
      const size = parseFloat(style.fontSize);
      found.push({ text: node.data.trim().slice(0, 28), of: `${element.tagName}.${element.className}`, colour: style.color, seen, box: [box.x, box.y, box.width, box.height].map(Math.round), needs: size >= 24 || (size >= 18.6 && Number(style.fontWeight) >= 700) ? 3 : 4.5 });
    }
    return found;
  });
  // Not a <style>: the policy of the app would refuse it.
  await page.evaluate(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync("*, *::before, *::after { color: transparent !important; text-decoration-color: transparent !important; caret-color: transparent !important; transition: none !important; } svg, .mark, .avatar { visibility: hidden !important; }");
    document.adoptedStyleSheets = [sheet];
  });
  const picture = (await page.screenshot({ scale: "css" })).toString("base64");
  await page.evaluate(() => { document.adoptedStyleSheets = []; });
  return page.evaluate(
    async ([picture, texts]) => {
      const bytes = Uint8Array.from(atob(picture), (letter) => letter.charCodeAt(0)), image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const canvas = new OffscreenCanvas(image.width, image.height), draw = canvas.getContext("2d", { willReadFrequently: true });
      draw.drawImage(image, 0, 0);
      const light = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const one = new OffscreenCanvas(1, 1).getContext("2d");
      const bad = [];
      for (const { text, of, colour, seen, box: [x, y, w, h], needs } of texts) {
        one.clearRect(0, 0, 1, 1); one.fillStyle = colour; one.fillRect(0, 0, 1, 1);
        const ink = [...one.getImageData(0, 0, 1, 1).data], left = Math.max(0, x), wide = Math.min(w, image.width - left), high = Math.min(h - 4, image.height - y - 2);
        if (wide < 2 || high < 2) continue;
        const { data } = draw.getImageData(left, Math.max(0, y + 2), wide, high), ratios = [];
        for (let i = 0; i < data.length; i += 4 * 7) {
          const back = [data[i], data[i + 1], data[i + 2]], alpha = (ink[3] / 255) * seen, front = back.map((v, k) => ink[k] * alpha + v * (1 - alpha));
          const [a, b] = [light(front), light(back)].sort((p, q) => q - p);
          ratios.push((a + 0.05) / (b + 0.05));
        }
        // The very worst pixels are edges of something passing by, such as a focus ring. One in fifty may be.
        const worst = ratios.sort((a, b) => a - b)[Math.floor(ratios.length / 50)];
        if (worst < needs) bad.push(`${text} ${worst.toFixed(2)} ${of}`);
      }
      return bad;
    },
    [picture, texts],
  );
}

const LOOKS = [["azul claro", {}], ["azul oscuro", { theme: "dark" }], ["verde claro", { accent: "sage" }], ["verde oscuro", { accent: "sage", theme: "dark" }], ["neutro claro", { accent: "neutral" }], ["neutro oscuro", { accent: "neutral", theme: "dark" }], ["contraste claro", { contrast: true }], ["contraste oscuro", { contrast: true, theme: "dark" }]];
test.describe("Contraste medido en lo pintado", () => {
  for (const [name, look] of LOOKS) for (const phone of [false, true].slice(0, name.startsWith("azul") ? 2 : 1))
    test(`${name}, ${phone ? "móvil" : "ordenador"}`, async ({ browser }) => {
      test.setTimeout(150_000); // It measures colours, not time: a slow machine needs longer.
      const [context, page] = await open(browser, { ...(phone ? PHONE : {}), deviceScaleFactor: 1, reducedMotion: "reduce" });
      await go(page, "/tareas");
      await full(page);
      await prefs(page, look);
      for (const path of PAGES) {
        await go(page, path);
        await settled(page);
        for (const at of [0, 0.5, 1]) {
          const moved = await page.evaluate((part) => { const far = document.documentElement.scrollHeight - innerHeight; if (part && far < 80) return false; scrollTo(0, far * part); return true; }, at);
          if (!moved) break;
          const found = await low(page);
          check(`${name} ${path} ${at}`, !found.length, found.join(" | "));
        }
      }
      // The last screen of the rescue is not an address.
      await go(page, "/rescate"); await btn(page, "Dame solo un paso").click(); await page.locator(".move").waitFor(); await settled(page);
      const found = await low(page); check(`${name} un paso, en el rescate`, !found.length, found.join(" | "));
      await context.close();
    });
});
