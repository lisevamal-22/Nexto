import { clock, dayOf, relativeDay, shortDay, timeOf } from "./dates";
import { zoneOf } from "./preferences";
import { plain } from "./text";
import type { Preferences } from "./types";

/**
 * Every setting, once: where it lives, what it changes in one sentence, the preferences behind it and the everyday words
 * people look for it with. The pages, the search, the links and "Volver a lo recomendado" all read from here.
 */
export const SECTIONS = [
  { slug: "sobre-ti", title: "Sobre ti" }, { slug: "tiempo", title: "Tu tiempo" }, { slug: "asistente", title: "Asistente" }, { slug: "habitos", title: "Hábitos y rutinas" },
  { slug: "avisos", title: "Avisos y repasos" }, { slug: "ajolote", title: "Ajolote y reconocimientos" }, { slug: "apariencia", title: "Apariencia y comodidad" }, { slug: "datos", title: "Privacidad y datos" },
] as const;
export type Section = (typeof SECTIONS)[number]["slug"];
export interface Setting { section: Section; title: string; text: string; keys: (keyof Preferences)[]; words: string; /** Under "Más opciones". */ more?: boolean }

const at = (section: Section, title: string, text: string, keys: (keyof Preferences)[], words = "", more = false): Setting => ({ section, title, text, keys, words, more });
export const SETTINGS = {
  nombre: at("sobre-ti", "Tu nombre", "Para la inicial de tu imagen. La IA no lo recibe.", ["name"], "llamarme apodo inicial"),
  imagen: at("sobre-ti", "Tu imagen", "Es la entrada a Configuración. La foto se reduce aquí mismo y pierde los datos del lugar donde se hizo.", ["picture", "photo"], "foto avatar inicial perfil"),
  zona: at("sobre-ti", "Zona horaria", "Los días y las horas siguen esta zona desde que la eliges. Lo anterior se queda en su día.", ["zones", "zoneRefused"], "pais viaje hora local reloj canarias mexico"),
  hora: at("sobre-ti", "Cómo escribo la hora", "Con 24 horas o con mañana y tarde.", ["hour12"], "formato am pm 12 24 reloj"),
  fecha: at("sobre-ti", "Cómo escribo las fechas", "Con el nombre del mes o solo con números.", ["shortDates"], "formato numeros dia mes"),
  semana: at("sobre-ti", "La semana empieza en", "Cambia cómo se dibuja el calendario. Las cuentas de cada semana siguen yendo de lunes a domingo.", ["weekFromSunday"], "lunes domingo calendario"),
  abrir: at("sobre-ti", "Al abrir Nexto", "La página que ves primero.", ["openAt"], "inicio pagina principal empezar portada"),

  "estos-dias": at("tiempo", "Solo por estos días", "Algo que ahora es así y se quita solo. No cambia lo que ya has elegido.", [], "cansancio energia temporal examenes vacaciones poco tiempo semana"),
  dias: at("tiempo", "Días en los que trabajas", "Los demás días propongo menos cosas de trabajo, salvo que tengan la fecha encima.", ["workDays"], "laborables fin de semana festivo libre descanso trabajo"),
  horas: at("tiempo", "Horas del día", "De qué hora a qué hora cuento huecos libres.", ["dayStart", "dayEnd"], "horario levantarme acostarme disponible libre"),
  planificar: at("tiempo", "Cómo te gusta planificar", "Si al planificar te propongo solo un día o también una hora libre.", ["planWith"], "flexible hueco agenda"),
  energia: at("tiempo", "Cuánto cuenta la energía", "Lo que pesa la energía que dices tener al elegir el siguiente paso.", ["energyWeight"], "cansancio cansado animo"),
  tareas: at("tiempo", "Tareas se abre en", "La vista que ves al entrar en Tareas.", ["taskView"], "vista hoy bandeja proyectos"),
  calendario: at("tiempo", "Calendario se abre en", "Automático es el día en el móvil y la semana en el ordenador.", ["calendarView"], "vista mes semana dia", true),
  pequenas: at("tiempo", "Tareas más pequeñas", "Al dividir una tarea, el primer paso es de diez minutos o menos.", ["smallSteps"], "pasos dividir cortos empezar"),
  "horas-distintas": at("tiempo", "Un día con otras horas", "Para el día de la semana que empieza o acaba distinto.", ["dayHours"], "horario sabado domingo excepcion", true),
  trabajo: at("tiempo", "Horario de trabajo", "Dentro de él encajan mejor las tareas de Trabajo, y fuera el resto.", ["workStart", "workEnd"], "oficina jornada laboral", true),
  respiro: at("tiempo", "Respiro entre cosas", "El rato que dejo libre antes y después de lo que ya tienes, al proponerte una hora.", ["buffer"], "descanso margen pausa", true),
  carga: at("tiempo", "Cuánto cabe en un día", "A partir de ahí te propongo otro día. Nunca te impide poner más.", ["dayLoad"], "limite maximo lleno saturado", true),
  duracion: at("tiempo", "Duración si no se sabe", "La que pongo a una tarea nueva cuando no tengo ninguna pista.", ["defaultMinutes"], "minutos estimacion tiempo", true),
  orden: at("tiempo", "Orden de las tareas", "Cómo se ordenan las listas de Tareas.", ["taskSort"], "ordenar recientes fecha recomendado", true),
  agrupar: at("tiempo", "Agrupar las tareas", "Junta en «Todas» las del mismo proyecto o la misma área.", ["taskGroup"], "proyecto area separar", true),
  pasos: at("tiempo", "Pasos a la vista", "En la ficha de una tarea, los pasos salen abiertos o plegados.", ["stepsOpen"], "plegar desplegar subtareas", true),
  archivadas: at("tiempo", "Buscar también en lo archivado", "Las archivadas y terminadas aparecen al buscar en «Todas».", ["searchArchived"], "encontrar busqueda antiguas", true),
  ligero: at("tiempo", "Momentos para algo ligero", "A esas horas propongo antes lo que pide poco, aunque no digas nada.", ["lightParts"], "manana tarde noche cansancio energia siesta", true),

  tono: at("asistente", "Cómo te habla", "Si en una conversación pides otro tono, vale solo para esa conversación.", ["tone"], "tono cercano directo amable"),
  alternativas: at("asistente", "Dos opciones más a la vista", "Debajo del siguiente paso enseño otras dos, en pequeño.", ["othersInView"], "alternativas sugerencias elegir"),
  minutos: at("asistente", "Enseñar cuánto dura", "Los minutos junto al siguiente paso.", ["showMinutes"], "duracion tiempo reloj"),
  limites: at("asistente", "Contar con las fechas límite", "Lo que tiene la fecha cerca sale antes. Si lo apagas, lo de hoy y mañana se dice aparte.", ["useDeadlines"], "fecha limite urgente presion"),
  hilo: at("asistente", "Seguir con el mismo proyecto", "Después de una tarea, propongo antes otra del mismo proyecto.", ["useProject"], "concentracion hilo cambiar"),
  permisos: at("asistente", "Lo que hace sin preguntar", "Puedes pedir que te pregunte antes. Lo que ya te pregunta siempre no se puede soltar.", ["askFirst"], "autonomia permiso confirmar automatico solo"),
  memoria: at("asistente", "Lo que recuerdo de ti", "Lo que uso para proponerte cosas, de dónde sale y cuándo lo recibe la IA.", ["detectPatterns", "keptPrivate"], "memoria patrones olvidar aprende privado"),
  comentarios: at("asistente", "Que la IA comente tus datos", "Si le preguntas por tu progreso, recibe los totales de esa respuesta, sin nombres, y añade una frase.", ["aiComments"], "inteligencia artificial analisis estadisticas", true),
  acceso: at("asistente", "Código de la IA", "Solo si quien instaló Nexto ha puesto uno.", [], "clave contraseña entrar acceso conectar", true),

  "habitos-calendario": at("habitos", "En el calendario", "Los hábitos y rutinas salen también en el calendario.", ["habitsInCalendar"], "ver mostrar"),
  "habitos-vista": at("habitos", "Hábitos se abre en", "La vista que ves al entrar en Hábitos.", ["habitView"], "vista rutinas ritmo todos"),
  "habitos-paso": at("habitos", "Como siguiente paso", "Un hábito puede salir como siguiente paso cuando es buen momento.", ["suggestHabits"], "sugerir proponer recomendar"),

  avisar: at("avisos", "Avisos", "Solo pueden llegarte mientras Nexto esté abierto en alguna pestaña. Con todo cerrado no suena nada.", ["reminders", "noticeLevel"], "notificaciones alarma recordatorios apagar desactivar"),
  silencio: at("avisos", "Silenciar un rato", "Lo que llegue mientras tanto te espera en la campana. Los tratamientos avisan igual.", ["silence"], "ruido no molestar callar pausa"),
  clases: at("avisos", "De qué te aviso", "Puedes apagar cada clase por separado.", ["noticeMine", "noticeAppointments", "appointmentLead", "noticeDeadlines", "noticePlans", "noticeAwards"], "citas fecha limite antelacion recordatorio logros planes"),
  tranquilo: at("avisos", "Horario tranquilo", "En esas horas no sale nada, salvo los tratamientos y las horas que hayas puesto tú.", ["quiet", "quietStart", "quietEnd"], "noche dormir ruido no molestar silencio"),
  sistema: at("avisos", "Fuera de la pestaña", "Usa las notificaciones de tu dispositivo cuando estás en otra cosa. Nexto tiene que seguir abierto.", ["systemNotices", "noticeNames"], "sistema escritorio movil permiso push"),
  "repaso-dia": at("avisos", "Repaso del día", "Uno o dos minutos para ver qué avanzó y qué haces con lo que sigue abierto.", ["dailyReview", "dailyAt"], "cierre noche revision diario"),
  "repaso-semana": at("avisos", "Repaso de la semana", "Qué salió, qué necesita una decisión y qué importa la semana que viene.", ["weeklyReview", "weeklyDay", "weeklyAt"], "domingo planificacion revision semanal"),
  maximo: at("avisos", "Cuántos al día", "Al llegar, los demás esperan en la campana. Lo que pones tú y los tratamientos no cuentan.", ["noticeMax"], "limite demasiados cantidad", true),
  despues: at("avisos", "Después del horario tranquilo", "Qué hago con lo que habría salido en esas horas.", ["quietAfter"], "manana resumen juntos", true),

  puntos: at("ajolote", "Puntos, niveles y logros", "Si los apagas no verás ninguna cifra y todo lo del cuarto estará disponible.", ["points"], "gamificacion premios recompensas nivel"),
  celebrar: at("ajolote", "Celebrar lo que terminas", "Un panel pequeño y un ajolote contento cuando acabas algo grande.", ["celebrations"], "fiesta animacion"),
  sonido: at("ajolote", "Sonido al terminar", "Tres notas suaves.", ["sound"], "ruido musica volumen silencio"),
  lugares: at("ajolote", "Dónde ves al ajolote", "Su cuarto sigue siempre en «Ajolote».", ["petHome", "petDone", "petReturn"], "mascota esconder quitar"),

  tema: at("apariencia", "Tema", "Al imprimir y en los informes siempre es claro.", ["theme"], "oscuro claro noche negro modo"),
  color: at("apariencia", "Color principal", "El del siguiente paso y lo que está elegido. Los colores que significan algo no cambian.", ["accent"], "azul verde gris"),
  letra: at("apariencia", "Tamaño de letra", "Se suma al zoom del navegador.", ["textSize"], "texto grande leer vista gafas"),
  movimiento: at("apariencia", "Animaciones", "Si tu dispositivo pide menos movimiento, no se mueve nada elijas lo que elijas.", ["motion"], "movimiento mareo quieto"),
  calma: at("apariencia", "Menos cosas en pantalla", "Esconde textos y secciones secundarias y deja una sola acción principal.", ["calm"], "simple minimalista distraccion agobio ruido"),
  inicio: at("apariencia", "Qué ves en Inicio", "El siguiente paso, tu energía y el modo rescate están siempre. Lo demás lo eliges y lo ordenas tú.", ["home"], "secciones modulos ordenar personalizar"),
  contraste: at("apariencia", "Más contraste", "Textos secundarios y líneas más marcados.", ["contrast"], "ver leer vista accesibilidad", true),
  espacio: at("apariencia", "Más junto", "Menos aire entre las cosas, sin botones más pequeños.", ["compact"], "compacto densidad espacio", true),

  cuenta: at("datos", "Dónde están tus datos", "Solo en este navegador, o también en tu cuenta.", [], "cuenta entrar salir sesion contraseña correo sincronizar movil ordenador servidor"),
  "lo-que-hay": at("datos", "Lo que hay guardado", "Lo que tienes en este navegador.", [], "registros cuanto"),
  "lo-que-sale": at("datos", "Lo que sale de aquí", "Exactamente lo que recibe la IA en cada caso.", [], "privacidad ia enviar internet compartir"),
  copia: at("datos", "Copia de seguridad", "Un archivo con todo lo tuyo, para guardarlo o llevarlo a otro navegador.", ["lastCopy"], "exportar importar descargar restaurar recuperar movil ordenador"),
  proteger: at("datos", "Que el navegador no lo borre", "Algunos navegadores limpian los datos de las páginas que se usan poco.", [], "perder almacenamiento persistente"),
  permisosnavegador: at("datos", "Permisos del navegador", "Notificaciones y micrófono, tal como están ahora.", [], "microfono dictado voz", true),
  contar: at("datos", "Contar algo de Nexto", "Lo que falla, lo que sobra, lo que echas en falta o lo que te ayuda.", [], "problema ayuda soporte error sugerencia opinion comentario"),
  borrar: at("datos", "Borrar", "Por partes o todo de una vez.", [], "eliminar conversacion ejemplos empezar de cero reiniciar"),
  uso: at("datos", "Cómo te está sirviendo", "Una cuenta sobre Nexto, no sobre ti. Se hace aquí y no sale de este navegador.", [], "metricas uso estadisticas medir correcciones", true),
  registro: at("datos", "Registro de cambios", "Cada cambio, por qué se hizo y cómo deshacerlo.", [], "historial deshacer", true),
  fallos: at("datos", "Fallos técnicos", "Los últimos cincuenta de este navegador. Sin títulos ni textos tuyos.", [], "error problema dañado tal como estan", true),
} satisfies Record<string, Setting>;
export type SettingId = keyof typeof SETTINGS;
export const settingsIn = (section: Section) => (Object.entries(SETTINGS) as [SettingId, Setting][]).filter(([, setting]) => setting.section === section);
export const hrefOf = (id: SettingId) => `/configuracion/${SETTINGS[id].section}#${id}`;

/** Kept by the app for itself: they are not settings and nobody resets them. */
export const INTERNAL: (keyof Preferences)[] = ["id", "rev", "createdAt", "example", "seeded", "lastActiveDay", "pastCounted", "energy", "period", "weekFocus", "setup", "noticesTold", "offers", "lastOffer", "lastCopy"];
/** What the user has made, chosen or refused is not undone by "Volver a lo recomendado". */
const OWN = new Set<keyof Preferences>(["name", "picture", "photo", "zones", "zoneRefused", "keptPrivate", "silence", "lastCopy"]);
export const keysToReset = (section: Section) => settingsIn(section).flatMap(([, { keys }]) => keys).filter((key) => !OWN.has(key));

export function findSettings(query: string): [SettingId, Setting][] {
  const words = plain(query).split(/\s+/).filter((word) => word.length > 1);
  if (!words.length) return [];
  return (Object.entries(SETTINGS) as [SettingId, Setting][]).map((entry) => {
    const [, { title, text, words: more }] = entry, name = plain(title), rest = plain(`${more} ${text}`);
    const score = words.every((word) => `${name} ${rest}`.split(/[^a-z0-9]+/).some((other) => other.startsWith(word) || (word.length > 4 && other.startsWith(word.replace(/e?s$/, ""))))) ? (words.some((word) => name.includes(word)) ? 2 : 1) : 0;
    return { entry, score };
  }).filter(({ score }) => score).sort((a, b) => b.score - a.score).map(({ entry }) => entry);
}

const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"], ORDER = [1, 2, 3, 4, 5, 6, 0];
const and = new Intl.ListFormat("es-ES");
export function daysText(days: number[]): string {
  if (!days.length) return "ningún día";
  if (days.length === 7) return "todos los días";
  const place = ORDER.flatMap((day, index) => (days.includes(day) ? [index] : []));
  return place.length > 2 && place.at(-1)! - place[0]! === place.length - 1 ? `de ${DAYS[ORDER[place[0]!]!]} a ${DAYS[ORDER[place.at(-1)!]!]}` : and.format(place.map((index) => DAYS[ORDER[index]!]!));
}
/** "Europe/Madrid" as people say it. */
export function zoneName(zone: string, now = new Date()): string {
  const name = (style: "longGeneric" | "shortOffset") => new Intl.DateTimeFormat("es-ES", { timeZone: zone, timeZoneName: style }).formatToParts(now).find((part) => part.type === "timeZoneName")?.value ?? "";
  const city = zone.split("/").at(-1)!.replaceAll("_", " ");
  return `${CITIES[zone] ?? city} (${name("shortOffset")})`;
}
export const CITIES: Record<string, string> = {
  "Europe/Madrid": "Madrid, península y Baleares", "Atlantic/Canary": "Canarias", "Africa/Ceuta": "Ceuta y Melilla", "Europe/London": "Londres", "Europe/Lisbon": "Lisboa", "Europe/Paris": "París", "Europe/Berlin": "Berlín", "Europe/Rome": "Roma", "Europe/Dublin": "Dublín",
  "America/Mexico_City": "Ciudad de México", "America/Bogota": "Bogotá", "America/Lima": "Lima", "America/Santiago": "Santiago de Chile", "America/Argentina/Buenos_Aires": "Buenos Aires", "America/Caracas": "Caracas", "America/Montevideo": "Montevideo", "America/Guayaquil": "Guayaquil", "America/New_York": "Nueva York", "America/Los_Angeles": "Los Ángeles", "Asia/Tokyo": "Tokio",
};

const WORDS = { tone: { adaptive: "Tono adaptativo", supportive: "Tono cercano", direct: "Tono directo" }, theme: { light: "Tema claro", dark: "Tema oscuro", system: "Tema del dispositivo" }, accent: { blue: "azul", sage: "verde", neutral: "neutro" }, size: { normal: "letra normal", large: "letra grande", larger: "letra muy grande" }, view: { hoy: "Se abren en Hoy", todos: "Se abren en Todos", rutinas: "Se abren en Rutinas", ritmo: "Se abren en Mi ritmo" } };
/** The present values of a section, in one line. */
export function summaryOf(section: Section, p: Preferences, now = new Date()): string {
  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  switch (section) {
    case "sobre-ti": return [p.name || "Sin nombre", (CITIES[zoneOf(p)] ?? zoneName(zoneOf(p), now)).split(",")[0], p.hour12 ? "12 horas" : "24 horas"].join(", ");
    case "tiempo": return `${capital(daysText(p.workDays))}, de ${clock(p.dayStart)} a ${clock(p.dayEnd)}`;
    case "asistente": return `${WORDS.tone[p.tone]}${p.askFirst.length ? `, te pregunta antes en ${p.askFirst.length === 1 ? "una cosa más" : `${p.askFirst.length} cosas más`}` : ""}`;
    case "habitos": return `${WORDS.view[p.habitView]}, ${p.habitsInCalendar ? "también en el calendario" : "fuera del calendario"}`;
    case "avisos": {
      if (!p.reminders) return "Avisos apagados";
      if (p.silence && (!p.silence.until || Date.parse(p.silence.until) > now.getTime())) return silenceText(p.silence.until, now);
      return `${{ all: "Todos", important: "Solo lo importante", choose: "Los que has elegido" }[p.noticeLevel]}${p.quiet ? `, tranquilo de ${clock(p.quietStart)} a ${clock(p.quietEnd)}` : ""}`;
    }
    case "ajolote": return `${p.points ? "Con puntos" : "Sin puntos"}, ${p.sound ? "con sonido" : "sin sonido"}`;
    case "apariencia": return `${WORDS.theme[p.theme]}, ${WORDS.accent[p.accent]}, ${WORDS.size[p.textSize]}`;
    case "datos": return p.lastCopy ? `Última copia: ${shortDay(dayOf(new Date(p.lastCopy)))}` : "En este navegador, sin copia todavía";
  }
}
export const silenceText = (until: string | null, now: Date) => (until ? `En silencio hasta ${relativeDay(dayOf(new Date(until)), dayOf(now))} a las ${clock(timeOf(new Date(until)))}` : "En silencio hasta que lo cambies");
