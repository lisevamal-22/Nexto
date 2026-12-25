import { lowerFirst, plain } from "./text";
import type { Category, Energy, Level, Microaction, StepDraft, Task } from "./types";

interface Recipe {
  match: RegExp;
  category?: Category;
  minutes: number;
  energy: Energy;
  difficulty: Level;
  /** From the first real step to the tiniest one. Minutes always go down. */
  ladder: [string, number][];
}

/** Local recipes used in demo mode and whenever the AI cannot answer. */
const RECIPES: Recipe[] = [
  { match: /\b(pedir|coger|reservar|cambiar) (una )?(cita|hora|mesa)|\bllamar|\btelefonear/, minutes: 10, energy: "medium", difficulty: 3,
    ladder: [["Marca el número y di solo para qué llamas", 5], ["Busca el número y déjalo en pantalla", 2], ["Ten el móvil en la mano", 1]] },
  { match: /\b(correo|email|mail|mensaje|responder|contestar|escribir a)\b/, minutes: 15, energy: "medium", difficulty: 2,
    ladder: [["Escribe un borrador de dos frases", 5], ["Abre el mensaje y pon solo el saludo", 2], ["Abre la conversación", 1]] },
  { match: /\b(comprar|compra|supermercado|farmacia)\b/, category: "Casa", minutes: 30, energy: "medium", difficulty: 1,
    ladder: [["Haz la lista de lo que falta", 5], ["Apunta las tres primeras cosas", 2], ["Apunta una sola cosa", 1]] },
  { match: /\b(limpiar|recoger|ordenar|fregar|barrer|aspirar)\b/, category: "Casa", minutes: 30, energy: "medium", difficulty: 2,
    ladder: [["Elige una sola superficie y despéjala", 10], ["Recoge cinco cosas", 3], ["Lleva una cosa a su sitio", 1]] },
  { match: /\b(lavadora|colada|tender|planchar|lavavajillas)\b/, category: "Casa", minutes: 15, energy: "low", difficulty: 1,
    ladder: [["Junta la ropa y ponla en marcha", 5], ["Lleva la ropa hasta la lavadora", 2], ["Coge las tres prendas más a mano", 1]] },
  { match: /\b(estudiar|repasar|examen|leer|curso|ingles|leccion)\b/, category: "Estudio", minutes: 45, energy: "high", difficulty: 3,
    ladder: [["Repasa una página o cinco palabras", 10], ["Abre el material por donde lo dejaste", 2], ["Pon el material encima de la mesa", 1]] },
  { match: /\b(informe|presentacion|documento|redactar|escribir|preparar|propuesta|memoria)\b/, minutes: 60, energy: "high", difficulty: 3,
    ladder: [["Escribe los tres puntos que no pueden faltar", 10], ["Abre el documento y escribe una frase, aunque sea mala", 3], ["Abre el documento", 1]] },
  { match: /\b(pagar|factura|recibo|impuesto|renta|seguro|banco|transferencia)\b/, category: "Gestiones", minutes: 15, energy: "medium", difficulty: 2,
    ladder: [["Entra en la web y localiza el pago", 5], ["Ten la factura a la vista", 2], ["Mira dónde está la factura", 1]] },
  { match: /\b(renovar|solicitar|tramite|dni|pasaporte|ayuntamiento|papeles|devolver)\b/, category: "Gestiones", minutes: 30, energy: "medium", difficulty: 3,
    ladder: [["Mira qué te piden y apúntalo", 10], ["Abre la página donde se hace", 2], ["Escribe el nombre del trámite en el buscador", 1]] },
  { match: /\b(caminar|andar|correr|gimnasio|yoga|deporte|entrenar|pasear|estirar)\b/, category: "Salud", minutes: 30, energy: "medium", difficulty: 2,
    ladder: [["Sal y camina hasta la esquina", 10], ["Ponte las zapatillas", 2], ["Levántate y estira los brazos", 1]] },
];

const CATEGORY_HINTS: [Category, RegExp][] = [
  ["Salud", /\b(medic\w*|dentista|fisio\w*|psicolog\w*|farmacia|analisis|receta|vacuna|terapia)\b/],
  ["Trabajo", /\b(trabajo|jef[ea]|client[ea]s?|reunion|informe|oficina|proyecto|equipo|curro|presentacion|nomina)\b/],
  ["Estudio", /\b(estudiar|examen|clase|curso|universidad|ingles|apuntes)\b/],
  ["Gestiones", /\b(banco|seguro|factura|recibo|dni|pasaporte|hacienda|ayuntamiento|renta|itv|cita previa|devolver)\b/],
  ["Casa", /\b(casa|cocina|bano|ropa|compra\w*|lavadora|plantas|basura|nevera|limpiar|cena)\b/],
];

export function guessCategory(title: string): Category {
  const text = plain(title);
  return CATEGORY_HINTS.find(([, re]) => re.test(text))?.[0] ?? recipeFor(title)?.category ?? "Personal";
}
function recipeFor(title: string): Recipe | undefined {
  const text = plain(title);
  return RECIPES.find((recipe) => recipe.match.test(text));
}
function ladderFor(title: string): [string, number][] {
  return recipeFor(title)?.ladder ?? [
    ["Dedícale cinco minutos y para donde estés", 5],
    ["Deja a mano lo que necesitas para empezar", 2],
    ["Escribe en una línea qué sería lo primero", 1],
  ];
}
/** Whether something is known about this kind of task. Without it, its length is only a guess. */
export const hasRecipe = (title: string) => !!recipeFor(title);
export function estimate(title: string): { minutes: number; energy: Energy; difficulty: Level; first: { title: string; minutes: number } } {
  const recipe = recipeFor(title);
  const [first] = ladderFor(title);
  return { minutes: recipe?.minutes ?? 20, energy: recipe?.energy ?? "medium", difficulty: recipe?.difficulty ?? 2, first: { title: first![0], minutes: first![1] } };
}

/** The step in front of the user: the first pending microaction, or the rest of the task. */
export function currentStep(task: Task): { microId: string | null; title: string; minutes: number } {
  const pending = task.microactions.find((micro) => !micro.doneAt);
  if (pending) return { microId: pending.id, title: pending.title, minutes: pending.minutes };
  const done = task.microactions.reduce((sum, micro) => sum + micro.minutes, 0);
  return { microId: null, title: task.title, minutes: Math.max(5, task.estimateMin - done) };
}

/** A strictly shorter step than the current one, or null when it cannot get any smaller. */
export function smallerStep(task: Task): { title: string; minutes: number } | null {
  const now = currentStep(task);
  const used = new Set(task.microactions.map((micro) => plain(micro.title)));
  const next = ladderFor(task.title).find(([title, minutes]) => minutes < now.minutes && !used.has(plain(title)));
  return next ? { title: next[0], minutes: next[1] } : null;
}
/** A shorter go at one specific step, for steps that are not the current one. */
export function shorterStep(step: { title: string; minutes: number }): { title: string; minutes: number } | null {
  if (step.minutes < 2) return null;
  const minutes = Math.max(1, Math.floor(step.minutes / 2));
  return { title: `Solo ${minutes} min: ${lowerFirst(step.title.replace(/^Solo \d+ min: /, ""))}`, minutes };
}

/** Effort in words. A five-minute step is little effort even inside a demanding task. */
export function effortOf(task: Task): string {
  if (currentStep(task).minutes <= 5) return "Poco esfuerzo";
  return { low: "Poco esfuerzo", medium: "Esfuerzo medio", high: "Mucho esfuerzo" }[task.energy];
}

const PLANS: [RegExp, [string, number][]][] = [
  [/\b(presentacion|diapositivas)\b/, [["Abre el archivo de la presentación", 1], ["Escribe en una frase qué quieres conseguir", 5], ["Haz el guion, una línea por diapositiva", 15], ["Reúne los datos que falten", 20], ["Rellena las diapositivas, sin pulir", 40], ["Repásala de principio a fin", 15]]],
  [/\b(informe|documento|propuesta|memoria|trabajo|redactar|escribir)\b/, [["Abre el documento", 1], ["Escribe los puntos que no pueden faltar", 10], ["Redacta el primer punto, sin pulir", 20], ["Completa el resto", 40], ["Relee y corrige", 15]]],
  [/\b(limpiar|recoger|ordenar|habitacion|cuarto|cocina|casa)\b/, [["Recoge lo que hay por el suelo", 5], ["Lleva cada cosa a su sitio", 10], ["Despeja una superficie", 10], ["Pasa un trapo y barre", 15]]],
  [/\b(renovar|solicitar|tramite|dni|pasaporte|tarjeta|cita)\b/, [["Mira qué te piden", 5], ["Reúne los papeles", 10], ["Pide la cita o rellena la solicitud", 10], ["Apunta el día y lo que tienes que llevar", 2]]],
  [/\b(viaje|vacaciones)\b/, [["Decide unas fechas aproximadas", 10], ["Pon un presupuesto máximo", 5], ["Compara dos opciones de transporte", 15], ["Compara dos alojamientos", 15], ["Reserva lo primero", 15]]],
];
const VERSIONS: [RegExp, [string, number][]][] = [
  [/\b(ingles|frances|aleman|italiano|idioma)\b/, [["Abre la app o el cuaderno", 1], ["Aprende cinco palabras", 5], ["Haz una lección completa", 20]]],
  [/\b(estudiar|repasar|examen|apuntes)\b/, [["Abre los apuntes por donde lo dejaste", 1], ["Repasa una página", 10], ["Estudia un tema completo", 45]]],
  [/\b(leer|libro)\b/, [["Abre el libro", 1], ["Lee dos páginas", 5], ["Lee un capítulo", 30]]],
  [/\b(caminar|andar|correr|gimnasio|yoga|deporte|entrenar|pasear|piscina|nadar)\b/, [["Ponte la ropa y las zapatillas", 3], ["Muévete diez minutos", 10], ["Haz la sesión completa", 40]]],
];
/** Local breakdown for demo mode: effort versions when they fit, steps in order otherwise. */
export function decomposeLocally(title: string): StepDraft[] {
  const text = plain(title);
  const versions = VERSIONS.find(([re]) => re.test(text))?.[1];
  if (versions) return versions.map(([step, minutes], index) => ({ title: step, minutes, level: (["min", "mid", "full"] as const)[index]! }));
  const plan = PLANS.find(([re]) => re.test(text))?.[1] ?? [["Escribe qué tendría que pasar para darlo por hecho", 3], ["Deja a mano lo que necesitas", 5], ["Haz la parte más fácil", 15], ["Haz el resto", 30], ["Dale un repaso", 5]] as [string, number][];
  return plan.map(([step, minutes]) => ({ title: step, minutes, level: null }));
}

/** A first step of ten minutes at most, for whoever prefers to start small. */
export function startSmall(title: string, steps: StepDraft[]): StepDraft[] {
  const [first] = steps;
  if (!first || first.level || first.minutes <= 10) return steps;
  const [easy] = ladderFor(title).filter(([step, minutes]) => minutes <= 10 && plain(step) !== plain(first.title));
  return easy ? [{ title: easy[0], minutes: easy[1], level: null }, ...steps] : steps;
}

/** Puts a new step right before the current one. */
export function insertStep(task: Task, step: { title: string; minutes: number }, id: string): Task {
  const at = task.microactions.findIndex((micro) => !micro.doneAt);
  const index = at === -1 ? task.microactions.length : at;
  const microactions: Microaction[] = [...task.microactions];
  const current = task.microactions[at];
  const pieceOf = current ? current.pieceOf ?? current.id : null;
  microactions.splice(index, 0, { id, ...step, doneAt: null, pieceOf });
  return { ...task, microactions };
}
/** Marks a step, and any smaller piece of it, as done. */
export function finishStep(steps: Microaction[], stepId: string, at: string): Microaction[] {
  return steps.map((step) => (step.id === stepId || (step.pieceOf === stepId && !step.doneAt) ? { ...step, doneAt: at, half: false } : step));
}
/** The user's own steps replace the one the app suggested, unless it was already used. */
export const ownSteps = (steps: Microaction[]) => steps.filter((step) => !step.auto || step.doneAt || step.half);
