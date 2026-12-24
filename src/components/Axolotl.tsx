"use client";
export type Mood = "idle" | "sleep" | "celebrate";

/** One feathery gill branch, drawn pointing up from (0,0) and placed with a transform. */
function Gill({ x, y, angle, size, order }: { x: number; y: number; angle: number; size: number; order: number }) {
  const filaments = [16, 25, 34, 43, 52, 60];
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${size})`}>
      <g className="ax-gill" style={{ animationDelay: `${order * -0.45}s` }}>
        {filaments.map((at, index) => {
          const reach = 15 - Math.abs(index - 2) * 1.8;
          return <path key={at} d={`M0 ${-at}q${-reach * 0.7} -1 ${-reach} ${-reach * 0.75}M0 ${-at}q${reach * 0.7} -1 ${reach} ${-reach * 0.75}`} className="ax-filament" />;
        })}
        <path d="M-6 4C-7 -22 -5 -48 0 -72C5 -48 7 -22 6 4Z" className="ax-stem" />
      </g>
    </g>
  );
}

export function Axolotl({ mood = "idle", className = "" }: { mood?: Mood; className?: string }) {
  return (
    <svg viewBox="0 0 360 230" className={`axolotl ax-${mood} ${className}`} aria-hidden="true">
      <g className="ax-hop">
        {/* Tail, with its fin, curling up behind the body */}
        <g className="ax-tail">
          <path className="ax-fin" d="M262 158C300 170 338 150 334 108C332 88 316 80 308 92C312 118 296 134 262 128Z" />
          <path className="ax-body" d="M252 192C300 196 330 160 322 112C320 100 312 100 310 110C308 136 288 148 250 142Z" />
        </g>
        {/* Far legs */}
        <path className="ax-body ax-far" d="M196 186c-2 14 0 24 4 28c6 4 18 4 22 0c2-10 4-20 2-30z" />
        <path className="ax-body ax-far" d="M170 188c-2 12 0 22 3 26c6 4 16 4 20 0c2-8 3-18 2-26z" />
        {/* Compact, chubby body */}
        <path className="ax-body" d="M118 150C140 104 214 96 254 126C284 148 280 190 246 202C214 212 150 212 126 202C104 192 106 170 118 150Z" />
        <path className="ax-belly" d="M140 205C168 212 216 212 244 202C232 188 160 186 140 205Z" />
        <g className="ax-spots"><circle cx="214" cy="126" r="5" /><circle cx="236" cy="140" r="3.5" /><circle cx="226" cy="150" r="2.5" /><circle cx="254" cy="156" r="4" /><circle cx="205" cy="140" r="2.5" /><circle cx="292" cy="158" r="3" /></g>
        {/* Near legs */}
        <path className="ax-body" d="M228 180c-6 14-4 28 0 34c-6 3-6 7 0 7h26c6-2 6-10 4-16c4-8 6-16 4-24z" />
        <g className="ax-arm"><path className="ax-body" d="M134 184c-6 12-6 22-3 29c-6 3-6 8 0 8h24c6-2 6-8 4-14c3-8 4-14 3-22z" /></g>
        <g className="ax-head">
          {/* Three gill branches on each side */}
          <Gill x={52} y={76} angle={-38} size={0.92} order={0} />
          <Gill x={36} y={100} angle={-68} size={0.86} order={1} />
          <Gill x={38} y={126} angle={-100} size={0.72} order={2} />
          <Gill x={158} y={76} angle={38} size={0.92} order={1.5} />
          <Gill x={174} y={100} angle={68} size={0.86} order={2.5} />
          <Gill x={172} y={126} angle={100} size={0.72} order={3.5} />
          {/* Large rounded head */}
          <path className="ax-body" d="M105 50C152 50 184 76 184 116C184 154 150 174 105 174C60 174 26 154 26 116C26 76 58 50 105 50Z" />
          <path className="ax-belly" d="M48 146C66 164 144 164 162 146C150 166 128 172 105 172C82 172 60 166 48 146Z" />
          <g className="ax-spots"><circle cx="92" cy="66" r="4" /><circle cx="110" cy="62" r="2.5" /><circle cx="124" cy="70" r="3.5" /><circle cx="106" cy="76" r="2" /></g>
          <ellipse className="ax-cheek" cx="50" cy="134" rx="11" ry="6.5" /><ellipse className="ax-cheek" cx="160" cy="134" rx="11" ry="6.5" />
          <g className="ax-eyes-open"><circle cx="66" cy="112" r="13" /><circle cx="144" cy="112" r="13" /><g className="ax-glint"><circle cx="70" cy="107" r="4.4" /><circle cx="148" cy="107" r="4.4" /><circle cx="62" cy="117" r="2" /><circle cx="140" cy="117" r="2" /></g></g>
          <path className="ax-line ax-eyes-shut" d="M54 112q12 10 24 0M132 112q12 10 24 0" />
          <path className="ax-line ax-eyes-happy" d="M54 116q12 -14 24 0M132 116q12 -14 24 0" />
          <path className="ax-line ax-mouth" d="M95 136q10 8 20 0" />
          <path className="ax-smile" d="M92 133q13 5 26 0q-2 15 -13 15q-11 0 -13 -15z" />
        </g>
      </g>
    </svg>
  );
}
