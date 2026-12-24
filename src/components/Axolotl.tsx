"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import type { Mood } from "@/domain/companion";

const HEAD = "M105 50C152 50 184 76 184 116C184 154 150 174 105 174C60 174 26 154 26 116C26 76 58 50 105 50Z";
const BODY = "M118 150C140 104 214 96 254 126C284 148 280 190 246 202C214 212 150 212 126 202C104 192 106 170 118 150Z";

/** One feathery gill branch, drawn pointing up from (0,0) and placed with a transform. */
function Gill({ x, y, angle, size, order }: { x: number; y: number; angle: number; size: number; order: number }) {
  const filaments = [16, 25, 34, 43, 52, 60];
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${size})`}>
      <g className={`ax-gill ${angle < 0 ? "ax-gill-left" : "ax-gill-right"}`}><g className="ax-sway" style={{ animationDelay: `${order * -0.45}s` }}>
        {filaments.map((at, index) => {
          const reach = 15 - Math.abs(index - 2) * 1.8;
          return <path key={at} d={`M0 ${-at}q${-reach * 0.7} -1 ${-reach} ${-reach * 0.75}M0 ${-at}q${reach * 0.7} -1 ${reach} ${-reach * 0.75}`} className="ax-filament" />;
        })}
        <path d="M-6 4C-7 -22 -5 -48 0 -72C5 -48 7 -22 6 4Z" className="ax-stem" />
        <path d="M-1.5 0C-2 -20 -1 -40 0 -58" className="ax-vein" />
      </g></g>
    </g>
  );
}

/** Movement stops while it is out of view, so a page left open costs nothing. */
export function useOffscreenPause<T extends Element>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => node.toggleAttribute("data-still", !entry!.isIntersecting));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return ref;
}

/** The animal alone, to put inside another drawing. Moods only change its pose and its face. */
export function AxolotlFigure({ mood }: { mood: Mood }) {
  const id = useId();
  const clip = (name: string) => `url(#${id}${name})`;
  return (
    <g className={`ax ax-${mood}`}>
      <defs>
        {/* Barely there: they turn the shapes without ever shining */}
        <radialGradient id={`${id}s`} cx=".38" cy=".22" r=".95"><stop offset="0" stopColor="#e2cfae" /><stop offset=".5" stopColor="#d9c3a0" /><stop offset="1" stopColor="#c3a67c" /></radialGradient>
        <radialGradient id={`${id}d`}><stop offset=".45" stopColor="#8f7048" stopOpacity=".34" /><stop offset="1" stopColor="#8f7048" stopOpacity="0" /></radialGradient>
        <clipPath id={`${id}h`}><path d={HEAD} /></clipPath>
        <clipPath id={`${id}b`}><path d={BODY} /></clipPath>
      </defs>
      <ellipse className="ax-shadow" cx="188" cy="219" rx="112" ry="9" />
      <g className="ax-hop">
        {/* Tail, with its fin, curling up behind the body */}
        <g className="ax-tail"><g className="ax-swing">
          <path className="ax-fin" d="M262 158C300 170 338 150 334 108C332 88 316 80 308 92C312 118 296 134 262 128Z" />
          <path className="ax-body" d="M252 192C300 196 330 160 322 112C320 100 312 100 310 110C308 136 288 148 250 142Z" />
          <path className="ax-shade" d="M253 190C298 193 326 160 321 118C320 152 292 184 252 184Z" />
        </g></g>
        {/* Far legs */}
        <path className="ax-body ax-far" d="M196 186c-2 14 0 24 4 28c6 4 18 4 22 0c2-10 4-20 2-30z" />
        <path className="ax-body ax-far" d="M170 188c-2 12 0 22 3 26c6 4 16 4 20 0c2-8 3-18 2-26z" />
        {/* Compact, chubby body */}
        <path className="ax-body" d={BODY} fill={clip("s")} />
        <g clipPath={clip("b")}>
          <ellipse cx="128" cy="160" rx="82" ry="62" fill={clip("d")} />
          <path className="ax-belly" d="M136 212C160 200 226 198 250 206L240 222H140Z" />
        </g>
        <g className="ax-spots"><circle cx="214" cy="126" r="5" /><circle cx="236" cy="140" r="3.5" /><circle cx="226" cy="150" r="2.5" /><circle cx="254" cy="156" r="4" /><circle cx="205" cy="140" r="2.5" /><circle cx="292" cy="158" r="3" /></g>
        <g className="ax-grain"><circle cx="196" cy="162" r="1.3" /><circle cx="212" cy="170" r="1.1" /><circle cx="238" cy="166" r="1.3" /><circle cx="246" cy="178" r="1.1" /><circle cx="204" cy="180" r="1.2" /><circle cx="262" cy="172" r="1.1" /><circle cx="222" cy="184" r="1" /></g>
        <path className="ax-outline" d={BODY} />
        {/* Near legs */}
        <path className="ax-limb" d="M230 184c-7 12-6 24-2 30c-6 3-6 7 0 7h26c6-2 6-10 4-16c4-7 6-13 5-20" />
        <path className="ax-toes" d="M233 221v-5M241 221v-5" />
        <g className="ax-arm ax-arm-down"><path className="ax-limb" d="M135 186c-6 11-7 20-4 27c-6 3-6 8 0 8h24c6-2 6-8 4-14c3-7 4-12 3-19" /><path className="ax-toes" d="M136 221v-5M144 221v-5" /></g>
        <g className="ax-arm ax-arm-far"><path className="ax-limb" d="M84 150C52 168 34 160 27 148C21 137 7 144 12 156C20 178 54 192 100 170" /><path className="ax-toes" d="M13.5 149l5 1.5M18 143.5l3.5 4" /></g>
        <g className="ax-head"><g className="ax-breath">
          {/* Three gill branches on each side */}
          <Gill x={52} y={76} angle={-38} size={0.92} order={0} />
          <Gill x={36} y={100} angle={-68} size={0.86} order={1} />
          <Gill x={38} y={126} angle={-100} size={0.72} order={2} />
          <Gill x={158} y={76} angle={38} size={0.92} order={1.5} />
          <Gill x={174} y={100} angle={68} size={0.86} order={2.5} />
          <Gill x={172} y={126} angle={100} size={0.72} order={3.5} />
          {/* Large rounded head */}
          <path className="ax-body" d={HEAD} fill={clip("s")} />
          <g clipPath={clip("h")}>
            <path className="ax-belly" d="M44 146C70 160 140 160 166 146C160 178 60 180 44 146Z" />
          </g>
          <g className="ax-spots"><circle cx="92" cy="66" r="4" /><circle cx="110" cy="62" r="2.5" /><circle cx="124" cy="70" r="3.5" /><circle cx="106" cy="76" r="2" /></g>
          <g className="ax-grain"><circle cx="100" cy="94" r="1.2" /><circle cx="112" cy="98" r="1.1" /><circle cx="93" cy="104" r="1" /><circle cx="118" cy="106" r="1.1" /><circle cx="42" cy="98" r="1.1" /><circle cx="168" cy="98" r="1.1" /></g>
          <path className="ax-outline" d={HEAD} />
          <ellipse className="ax-cheek" cx="50" cy="134" rx="11" ry="6.5" /><ellipse className="ax-cheek" cx="160" cy="134" rx="11" ry="6.5" />
          <g className="ax-eyes-open"><g className="ax-blink"><circle cx="66" cy="112" r="13" /><circle cx="144" cy="112" r="13" /><g className="ax-glint"><circle cx="70" cy="107" r="4.4" /><circle cx="148" cy="107" r="4.4" /><circle cx="62" cy="117" r="2" /><circle cx="140" cy="117" r="2" /></g></g></g>
          {/* The same eyes, half open: raised from below they smile, lowered from above they look down at something */}
          {[0, 78].map((x) => <g key={x} transform={`translate(${x} 0)`}>
            <g className="ax-eyes-soft"><path className="ax-pupil" d="M55.4 119.5A13 13 0 1 1 76.6 119.5Q66 114 55.4 119.5Z" /><circle className="ax-glint" cx="70" cy="106" r="4.4" /><circle className="ax-glint" cx="61.5" cy="112.5" r="2" /><path className="ax-line ax-thin" d="M56 120.5Q66 115 76 120.5" /></g>
            <g className="ax-eyes-down"><path className="ax-pupil" d="M56.8 103A13 13 0 1 0 75.2 103Q66 99.5 56.8 103Z" /><circle className="ax-glint" cx="69" cy="109" r="4.2" /><circle className="ax-glint" cx="62" cy="117.5" r="1.8" /><path className="ax-line ax-thin" d="M55 104Q66 98.5 77 104" /></g>
          </g>)}
          <path className="ax-line ax-eyes-shut" d="M54 112q12 10 24 0M132 112q12 10 24 0" />
          <path className="ax-line ax-eyes-happy" d="M54 116q12 -14 24 0M132 116q12 -14 24 0" />
          <path className="ax-line ax-wink" d="M132 116q12 -14 24 0" />
          <path className="ax-line ax-brows" d="M56 89q9 -7 18 -3M134 82q10 -7 19 1" /><path className="ax-line ax-brows-soft" d="M55 91q9 -7 18 -6M137 85q10 -1 18 6" />
          <path className="ax-line ax-mouth" d="M95 136q10 8 20 0" />
          <path className="ax-line ax-mouth-wide" d="M89 134q16 13 32 0" />
          <g className="ax-mouth-firm"><path className="ax-tongue ax-tip" d="M105 139.5q0 7 4.5 7q4.5 0 3.5 -8z" /><path className="ax-line" d="M97 137q8 5 18 0" /></g>
          <ellipse className="ax-smile ax-mouth-round" cx="105" cy="140" rx="5" ry="5.5" />
          <g className="ax-smile-open"><path className="ax-smile" d="M92 133q13 5 26 0q-2 15 -13 15q-11 0 -13 -15z" /><path className="ax-tongue" d="M98.5 144q6.5 -5 13 0q-2.5 3 -6.5 3q-4 0 -6.5 -3z" /></g>
        </g></g>
        {/* Front paw, raised beside the head */}
        <g className="ax-arm ax-arm-up"><path className="ax-limb" d="M178 199C198 197 211 178 212 157C213 144 196 141 193 153C190 167 183 172 172 176" /><path className="ax-toes" d="M199 146l1.5 5M206 147.5l-1 5" /></g>
      </g>
    </g>
  );
}

export function Axolotl({ mood = "calm", className = "", children }: { mood?: Mood; className?: string; children?: ReactNode }) {
  const ref = useOffscreenPause<SVGSVGElement>();
  return <svg ref={ref} viewBox="0 0 360 230" className={`axolotl ${className}`} aria-hidden="true"><AxolotlFigure mood={mood} />{children}</svg>;
}
