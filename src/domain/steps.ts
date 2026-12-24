import { plain } from "./text";
import type { Category, Energy, Level, Microaction, Task } from "./types";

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

/** Puts a new step right before the current one. */
export function insertStep(task: Task, step: { title: string; minutes: number }, id: string): Task {
  const at = task.microactions.findIndex((micro) => !micro.doneAt);
  const index = at === -1 ? task.microactions.length : at;
  const microactions: Microaction[] = [...task.microactions];
  microactions.splice(index, 0, { id, ...step, doneAt: null });
  return { ...task, microactions };
}
