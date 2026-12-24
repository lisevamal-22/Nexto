import type { ReactNode } from "react";

/**
 * Everything in the room, drawn by hand with the same line as the axolotl and only five tones, so any mix goes together.
 * Floor things stand on (0,0). Hanging things hang from (0,0).
 */
const frond = (angle: number, length: number, key: number) => (
  <g key={key} transform={`translate(0 -78) rotate(${angle})`}>
    {[0.24, 0.36, 0.48, 0.6, 0.72, 0.83].map((at) => <path key={at} className="rm-leaflet" d={`M1 ${-length * at}l${-19 + at * 9} -9M3 ${-length * at}l${19 - at * 9} -9`} />)}
    <path className="rm-leaf rm-thin" d={`M-3 0C-5 ${-length * 0.4} -3 ${-length * 0.8} 3 ${-length}C8 ${-length * 0.75} 7 ${-length * 0.35} 3 0Z`} />
  </g>
);
const vine = (x: number, length: number, side: number, key: number) => (
  <g key={key} transform={`translate(${x} 118)`}>
    <path className="rm-stem" d={`M0 0C${side * 12} ${length * 0.35} ${side * -6} ${length * 0.65} ${side * 6} ${length}`} />
    {Array.from({ length: Math.floor(length / 22) }, (_, index) => <ellipse key={index} className="rm-leaf rm-thin" cx={(index % 2 ? 9 : -9) + side * 3} cy={16 + index * 22} rx="10" ry="6.5" transform={`rotate(${index % 2 ? 28 : -28} ${(index % 2 ? 9 : -9) + side * 3} ${16 + index * 22})`} />)}
  </g>
);
const pot = <><path className="rm-clay" d="M-40 -74H40L31 -4Q30 0 25 0H-25Q-30 0 -31 -4Z" /><path className="rm-clay" d="M-46 -84H46V-66H-46Z" /></>;

const RIM = "M-190 -78C-198 -22 -150 0 0 0C150 0 198 -22 190 -78C172 -44 92 -32 0 -32C-92 -32 -172 -44 -190 -78Z";
/** Beds have a part behind the axolotl and another in front, so it really is inside. */
export const BEDS: Record<string, { back: ReactNode; front: ReactNode }> = {
  "cama-cojin": {
    back: <><path className="rm-blue-deep" d="M-190 -78C-196 -130 -120 -142 0 -142C120 -142 196 -130 190 -78C172 -44 92 -32 0 -32C-92 -32 -172 -44 -190 -78Z" /><ellipse className="rm-cream" cx="0" cy="-80" rx="160" ry="40" /><path className="rm-seam" d="M-146 -72q22 10 48 12M146 -72q-22 10 -48 12M-30 -112h60" /></>,
    front: <><path className="rm-blue" d={RIM} /><path className="rm-seam" d="M-150 -40C-148 -26 -140 -18 -130 -12M-70 -31C-70 -18 -67 -10 -62 -3M12 -30C13 -18 11 -10 8 -2M92 -33C92 -20 88 -12 82 -4M154 -43C152 -30 146 -22 136 -14" /></>,
  },
  "cama-nido": {
    back: <><path className="rm-wood" d="M-190 -78C-196 -136 -120 -150 0 -150C120 -150 196 -136 190 -78C172 -44 92 -32 0 -32C-92 -32 -172 -44 -190 -78Z" /><path className="rm-seam" d="M-168 -112Q-150 -124 -128 -130M-110 -135Q-60 -144 0 -143M20 -143Q80 -142 118 -133M136 -128Q156 -122 168 -112" /><ellipse className="rm-cream" cx="0" cy="-80" rx="160" ry="42" /></>,
    front: <><path className="rm-wood" d={RIM} /><path className="rm-seam" d="M-176 -50C-150 -24 -80 -16 0 -16C80 -16 150 -24 176 -50M-160 -46L-150 -20M-122 -37L-128 -10M-96 -34L-88 -7M-54 -32L-60 -3M-26 -32L-18 -1M18 -32L10 -1M46 -32L54 -3M86 -34L80 -7M114 -37L122 -10M150 -44L144 -18" /></>,
  },
  "cama-hoja": {
    back: <><path className="rm-sage" d="M-190 -78C-200 -128 -120 -146 0 -146C96 -146 176 -150 224 -186C230 -140 214 -104 190 -78C172 -44 92 -32 0 -32C-92 -32 -172 -44 -190 -78Z" /><path className="rm-seam" d="M224 -186C196 -140 150 -118 110 -108" /><path className="rm-sage-pale" d="M-164 -80C-164 -112 -80 -122 0 -122C80 -122 164 -112 164 -80C164 -52 80 -42 0 -42C-80 -42 -164 -52 -164 -80Z" /></>,
    front: <><path className="rm-sage" d={RIM} /><path className="rm-seam" d="M-182 -58C-150 -26 -84 -14 0 -14C84 -14 150 -26 182 -58M-128 -26L-146 -42M-70 -17L-84 -34M-8 -14L-18 -32M56 -16L52 -33M116 -23L118 -38" /></>,
  },
};

export const RUGS: Record<string, ReactNode> = {
  "alfombra-redonda": <><ellipse className="rm-blue-pale" cx="0" cy="0" rx="272" ry="66" /><ellipse className="rm-blue rm-thin" cx="0" cy="0" rx="222" ry="52" /><ellipse className="rm-cream rm-thin" cx="0" cy="0" rx="150" ry="34" /></>,
  "alfombra-rayas": <><path className="rm-seam" d="M-290 58l-14 5M-280 46l-14 5M-270 34l-14 4M-260 22l-14 4M-250 9l-14 3M-240 -4l-14 3M-231 -17l-13 2M-221 -30l-13 2M-211 -44l-13 2M290 58l14 5M280 46l14 5M270 34l14 4M260 22l14 4M250 9l14 3M240 -4l14 3M231 -17l13 2M221 -30l13 2M211 -44l13 2" /><path className="rm-cream" d="M-208 -52H208L294 62H-294Z" /><path className="rm-sage rm-bare" d="M-150 -51h38L-158 61h-54ZM-26 -51H26L36 61H-36ZM112 -51h38L212 61h-54Z" /><path className="rm-blue rm-bare" d="M-82 -51h24L-82 61h-34ZM58 -51h24L116 61H82Z" /><path className="rm-empty" d="M-208 -52H208L294 62H-294Z" /></>,
  "alfombra-musgo": <><path className="rm-sage" d="M-250 12C-284 -20 -210 -46 -160 -42C-120 -66 -40 -60 0 -54C60 -68 130 -56 164 -42C230 -46 288 -14 256 16C262 50 180 60 130 54C80 70 -20 68 -60 58C-130 70 -240 56 -250 12Z" /><path className="rm-moss" d="M-196 -6q5 -14 10 0q5 -14 10 0M-120 24q5 -14 10 0q5 -14 10 0M-30 40q5 -14 10 0q5 -14 10 0M110 30q5 -14 10 0q5 -14 10 0M186 0q5 -14 10 0q5 -14 10 0M-88 -30q5 -12 10 0q5 -12 10 0M60 -34q5 -12 10 0q5 -12 10 0" /></>,
};

export const PLANTS: Record<string, ReactNode> = {
  helecho: <>{[-68, -46, -24, 0, 22, 46, 70].map((angle, index) => frond(angle, [84, 112, 134, 146, 136, 110, 82][index]!, index))}{pot}</>,
  cactus: <><path className="rm-sage" d="M-26 -78V-176C-26 -212 26 -212 26 -176V-78Z" /><path className="rm-sage" d="M26 -118H46C54 -118 56 -124 56 -132V-150C56 -166 78 -166 78 -150V-126C78 -104 66 -94 48 -94H26Z" /><path className="rm-sage" d="M-26 -136H-42C-48 -136 -50 -140 -50 -148V-162C-50 -176 -70 -176 -70 -162V-142C-70 -122 -60 -114 -44 -114H-26Z" /><path className="rm-vein" d="M-10 -190V-92M10 -190V-92M-22 -160h-6M0 -150h6M0 -110h-6M66 -140v6M-60 -150v6" /><path className="rm-clay-pale" d="M-14 -200C-22 -214 -10 -222 0 -212C10 -222 22 -214 14 -200Z" /><path className="rm-cream" d="M-46 -78H46L38 -4Q37 0 32 0H-32Q-37 0 -38 -4Z" /><path className="rm-seam" d="M-42 -44L-20 -58L0 -44L20 -58L42 -44" /></>,
  nenufar: <><path className="rm-blue" d="M-88 -52C-86 -16 -56 0 0 0C56 0 86 -16 88 -52Z" /><ellipse className="rm-blue-pale" cx="0" cy="-52" rx="88" ry="20" /><path className="rm-sage rm-thin" d="M-62 -52C-62 -62 -20 -64 -14 -54L-36 -52L-16 -47C-26 -42 -62 -42 -62 -52Z" /><path className="rm-sage rm-thin" d="M20 -44C22 -52 66 -52 66 -45C66 -38 24 -36 20 -44Z" /><path className="rm-clay-pale" d="M2 -56C-22 -62 -30 -78 -26 -90C-14 -88 -6 -80 -2 -72C-6 -88 0 -102 8 -108C16 -102 22 -88 18 -72C22 -80 30 -88 42 -90C46 -78 38 -62 14 -56C10 -54 6 -54 2 -56Z" /><path className="rm-cream rm-thin" d="M8 -58C-2 -66 0 -80 8 -88C16 -80 18 -66 8 -58Z" /></>,
};
export const HANGING_PLANT = <><path className="rm-seam" d="M0 0L-38 84M0 0L38 84M0 0V74" />{vine(-32, 118, -1, 1)}{vine(30, 142, 1, 2)}{vine(-8, 84, -1, 3)}<path className="rm-clay" d="M-46 80H46C46 112 28 128 0 128C-28 128 -46 112 -46 80Z" /><path className="rm-leaf" d="M-44 82C-60 66 -52 52 -36 60C-34 42 -14 42 -8 58C0 40 20 44 20 60C36 48 56 60 44 82Z" /></>;

export const OBJECTS: Record<string, ReactNode> = {
  concha: <><path className="rm-clay-pale" d="M0 -4C-34 -8 -54 -34 -50 -56C-44 -80 -20 -88 0 -88C20 -88 44 -80 50 -56C54 -34 34 -8 0 -4Z" /><path className="rm-seam" d="M0 -8L-34 -76M0 -8L-14 -86M0 -8L12 -86M0 -8L33 -77M0 -8L-49 -56M0 -8L49 -56" /><path className="rm-cream" d="M-16 -14H16L20 0H-20Z" /></>,
  libros: <><path className="rm-blue" d="M-62 -22H58V0H-62Z" /><path className="rm-cream" d="M-50 -44H64V-22H-50Z" /><path className="rm-sage" d="M-58 -64H48V-44H-58Z" /><path className="rm-clay" d="M-40 -82H40V-64H-40Z" /><path className="rm-seam" d="M-46 -22V0M42 -22V0M48 -44V-22M-42 -64V-44M26 -82V-64" /></>,
  lamina: <><path className="rm-wood" d="M-54 -132H54V0H-54Z" /><path className="rm-cream rm-thin" d="M-42 -120H42V-12H-42Z" /><circle className="rm-clay-pale rm-bare" cx="14" cy="-88" r="13" /><path className="rm-sage rm-bare" d="M-41 -56C-24 -82 -10 -78 2 -60C14 -74 28 -72 41 -56V-40H-41Z" /><path className="rm-blue rm-bare" d="M-41 -42H41V-13H-41Z" /><path className="rm-seam" d="M-28 -32H-6M4 -24H28" /></>,
  tarro: <><path className="rm-blue-pale" d="M-34 -84C-46 -78 -46 -70 -46 -58V-12C-46 -4 -42 0 -34 0H34C42 0 46 -4 46 -12V-58C46 -70 46 -78 34 -84Z" /><g className="rm-thin"><ellipse className="rm-sage" cx="-24" cy="-12" rx="17" ry="10" /><ellipse className="rm-clay-pale" cx="10" cy="-11" rx="15" ry="9" /><ellipse className="rm-cream" cx="32" cy="-14" rx="11" ry="11" /><ellipse className="rm-wood" cx="-6" cy="-29" rx="17" ry="10" /><ellipse className="rm-blue" cx="24" cy="-32" rx="14" ry="9" /><ellipse className="rm-cream" cx="-30" cy="-34" rx="11" ry="9" /><ellipse className="rm-sage" cx="8" cy="-47" rx="13" ry="8" /></g><path className="rm-wood" d="M-36 -98H36V-82H-36Z" /></>,
};

export const TOYS: Record<string, ReactNode> = {
  pelota: <><circle className="rm-cream" cx="0" cy="-42" r="42" /><path className="rm-clay rm-thin" d="M-41 -52C-24 -36 24 -36 41 -52C44 -40 42 -30 38 -24C20 -10 -20 -10 -38 -24C-42 -30 -44 -40 -41 -52Z" /><circle className="rm-empty" cx="0" cy="-42" r="42" /><path className="rm-seam" d="M-14 -80C-4 -72 8 -72 16 -80" /></>,
  aro: <><path className="rm-sage rm-hole" d="M0 -118C34 -118 52 -92 52 -59C52 -26 34 0 0 0C-34 0 -52 -26 -52 -59C-52 -92 -34 -118 0 -118ZM0 -100C-22 -100 -34 -82 -34 -59C-34 -36 -22 -18 0 -18C22 -18 34 -36 34 -59C34 -82 22 -100 0 -100Z" /><path className="rm-seam" d="M-46 -84L-30 -76M46 -84L30 -76M-46 -34L-30 -42M46 -34L30 -42" /></>,
  barco: <><path className="rm-cream" d="M-10 -34L4 -98L50 -34Z" /><path className="rm-blue-pale" d="M4 -98L22 -34H50Z" /><path className="rm-cream" d="M-72 -44L-44 0H52L82 -44L20 -30H-12Z" /><path className="rm-blue-pale" d="M-12 -30H20L52 0H-44Z" /></>,
  cometa: <><path className="rm-string" d="M22 -4C60 -4 74 -30 100 -14C116 -4 122 -12 130 -18" /><path className="rm-clay-pale rm-thin" d="M62 -18l10 -9l2 15ZM104 -20l9 -7l1 14Z" /><path className="rm-blue" d="M-52 -96L18 -128L46 -58L22 -4Z" /><path className="rm-cream rm-bare" d="M-50 -95L17 -126L20 -82Z" /><path className="rm-clay rm-bare" d="M20 -82L45 -58L23 -7Z" /><path className="rm-empty" d="M-52 -96L18 -128L46 -58L22 -4ZM18 -128L22 -4M-52 -96L46 -58" /></>,
};

/** Hanging from the ceiling. Its glow is drawn apart, over the night. */
export const LANTERN = <><path className="rm-seam" d="M0 -60V40" /><path className="rm-wood" d="M-16 38H16V50H-16Z" /><path className="rm-lamp" d="M-18 50C-62 60 -66 126 -18 138H18C66 126 62 60 18 50Z" /><path className="rm-seam" d="M-46 74H46M-52 94H52M-46 114H46" /><path className="rm-wood" d="M-16 138H16V148H-16Z" /><path className="rm-seam" d="M0 148V166" /></>;
/** Bulbs along two gentle curves, from one side to the other. */
export function garland(width: number) {
  const half = width / 2, dip = 46, point = (index: number) => { const side = index < 7 ? 0 : 1, u = ((index % 7) + 0.5) / 7; return { x: side * half + u * half, y: 4 * dip * u * (1 - u) }; };
  return { bulbs: Array.from({ length: 14 }, (_, index) => point(index)), path: `M0 0Q${half / 2} ${dip * 2} ${half} 0Q${half * 1.5} ${dip * 2} ${width} 0` };
}
