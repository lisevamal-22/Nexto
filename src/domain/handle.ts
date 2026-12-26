/** The user name: @ana. Lower case, so there are never two that only differ in that. */
export const handleOf = (text: string) => text.trim().replace(/^@/, "").toLowerCase();
export const isHandle = (value: unknown): value is string => typeof value === "string" && /^[a-z][a-z0-9._]{2,19}$/.test(value);
/** They would pass for whoever looks after Nexto. */
const HELD = new Set(["nexto", "admin", "administrador", "administradora", "soporte", "ayuda", "ajolote", "root", "oficial", "sistema"]);
export const isHeld = (handle: string) => HELD.has(handle);
