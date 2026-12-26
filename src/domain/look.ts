import type { Preferences } from "./types";

/** The looks are also kept in localStorage, so the page has them before it paints and nothing flashes. */
export const LOOK_KEY = "nexto-look";
const KEYS = ["theme", "accent", "textSize", "compact", "contrast", "calm", "motion"] as const;
export function keepLook(preferences: Preferences): void {
  if (typeof document === "undefined") return;
  const look = Object.fromEntries(KEYS.map((key) => [key, preferences[key]]));
  try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch { /* It would only take a moment longer next time. */ }
  (window as unknown as { nextoLook?: (look: unknown) => void }).nextoLook?.(look);
}
/** Runs before the first paint, so it is plain text. Also when the device changes its own theme. */
export const LOOK_SCRIPT = `(function(){var r=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)"),q=matchMedia("(prefers-reduced-motion: reduce)"),l={};
window.nextoLook=function(x){l=x||{};var d=l.theme==="dark"||(l.theme==="system"&&m.matches);r.dataset.theme=d?"dark":"light";r.dataset.accent=l.accent||"blue";r.dataset.text=l.textSize||"normal";r.dataset.motion=q.matches?"none":l.motion||"all";
["compact","contrast","calm"].forEach(function(k){if(l[k]===true)r.dataset[k]="";else delete r.dataset[k]});var t=document.querySelector("meta[name=theme-color]");if(t)t.content=getComputedStyle(r).getPropertyValue("--canvas").trim()||t.content};
try{window.nextoLook(JSON.parse(localStorage.getItem("${LOOK_KEY}")||"{}"))}catch(e){window.nextoLook({})}
m.addEventListener("change",function(){window.nextoLook(l)});})()`;
