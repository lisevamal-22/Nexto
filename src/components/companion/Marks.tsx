/** Small engravings, all from the same hand: one line of ink and one stain of tone. */
const MARKS: Record<string, [tone: string, line: string]> = {
  "primer-paso": ["M14 34c0-8 4-14 9-14s8 6 8 13-3 9-8 9-9-2-9-8Z", "M14 34c0-8 4-14 9-14s8 6 8 13-3 9-8 9-9-2-9-8ZM17 15v-3M23 13v-4M29 15v-3"],
  "romper-barrera": ["M6 24h36v16H6Z", "M6 40V24h12M30 24h12v16M18 24l3 6-4 4 3 6M30 24l-4 5 4 5-3 6M24 18V8M17 19l-5-7M31 19l5-7"],
  "pequenas-victorias": ["M10 40a6 6 0 1 1 .1 0ZM24 40a8 8 0 1 1 .1 0Z", "M10 40a6 6 0 1 1 .1 0ZM24 40a8 8 0 1 1 .1 0ZM39 40a5 5 0 1 1 .1 0ZM16 23a5 5 0 1 1 .1 0ZM31 21a6 6 0 1 1 .1 0Z"],
  "primer-habito": ["M24 24c-8-1-12-6-12-13 8 0 12 5 12 13Z", "M24 42V22M24 24c-8-1-12-6-12-13 8 0 12 5 12 13ZM24 30c7 0 11-4 11-11-7 0-11 4-11 11ZM14 42h20"],
  "a-tu-manera": ["M8 24a16 16 0 0 1 16-16v32A16 16 0 0 1 8 24Z", "M24 8a16 16 0 1 0 .1 0ZM24 8v32"],
  "rutina-completa": ["M24 8a16 16 0 1 0 .1 0Z", "M24 8a16 16 0 1 0 .1 0ZM24 16a8 8 0 1 0 .1 0ZM24 4v4M24 40v4M4 24h4M40 24h4"],
  "ritmo-propio": ["M4 28c5-14 10-14 15 0s10 14 15 0 7-9 10-7v19H4Z", "M4 28c5-14 10-14 15 0s10 14 15 0 7-9 10-7"],
  "organizar-caos": ["M26 14h16v26H26Z", "M6 14c10 4-2 8 8 10s-8 6 4 8-6 6 2 8M26 14h16M26 23h16M26 32h16M26 40h10"],
  "en-marcha": ["M10 40l8-24h12l8 24Z", "M10 40l8-24h12l8 24M24 20v4M24 29v5M18 10a6 6 0 0 1 12 0"],
  "paso-a-paso": ["M6 40v-8h12v-8h12v16Z", "M6 40v-8h12v-8h12v-8h12v24Z"],
  "objetivo-alcanzado": ["M12 10h22l-6 7 6 7H12Z", "M12 42V8M12 10h22l-6 7 6 7H12M6 42h14"],
  "volver-a-empezar": ["M24 14a12 12 0 1 0 .1 0Z", "M36 14a16 16 0 1 0 4 12M36 6v9h-9"],
  "sin-presion": ["M10 32c0-8 6-12 14-12s14 4 14 12c-8 4-20 4-28 0Z", "M10 32c0-8 6-12 14-12s14 4 14 12c-8 4-20 4-28 0ZM18 14c2-3 0-4 1-7M27 14c2-3 0-4 1-7M6 40h36"],
  "un-paso-basta": ["M24 32a6 6 0 1 0 .1 0Z", "M24 32a6 6 0 1 0 .1 0ZM24 6v4M24 14v4M24 22v4M8 44h6M34 44h6"],
  adaptarse: ["M8 40c0-16 8-18 16-20s14-4 14-12v32Z", "M10 42C10 26 17 24 24 21s14-5 14-13M30 14l8-6 6 8M10 32v10"],
  "primer-descubrimiento": ["M20 8a12 12 0 1 0 .1 0Z", "M20 8a12 12 0 1 0 .1 0ZM29 29l12 12M14 21l4-4 3 3 5-5"],
  "conocerte-mejor": ["M4 24c6-9 12-13 20-13s14 4 20 13c-6 9-12 13-20 13S10 33 4 24Z", "M4 24c6-9 12-13 20-13s14 4 20 13c-6 9-12 13-20 13S10 33 4 24ZM24 17a7 7 0 1 0 .1 0Z"],
  "mi-propio-ritmo": ["M14 42l5-32h10l5 32Z", "M14 42l5-32h10l5 32ZM24 34l9-18M17 30h14"],
  hola: ["M14 26c0-3 4-3 5 0l-1-11c0-3 5-3 5 0l1 8 1-10c0-3 5-3 5 0l-1 11 3-7c2-3 6-1 5 2l-4 13c-2 7-6 10-11 10-6 0-10-6-8-16Z", "M14 26c0-3 4-3 5 0l-1-11c0-3 5-3 5 0l1 8 1-10c0-3 5-3 5 0l-1 11 3-7c2-3 6-1 5 2l-4 13c-2 7-6 10-11 10-6 0-10-6-8-16ZM8 14l3 3M12 7l2 4"],
  "cambio-de-planes": ["M8 12h22v22H8Z", "M8 12h22v22H8ZM8 19h22M14 8v6M24 8v6M34 26h8l-4-4M42 26l-4 4M34 38H18"],
};
export function Mark({ id }: { id: string }) {
  const [tone, line] = MARKS[id] ?? MARKS["primer-paso"]!;
  return <svg viewBox="0 0 48 48" className="engraving" aria-hidden="true"><path className="engraving-tone" d={tone} /><path className="engraving-line" d={line} /></svg>;
}
