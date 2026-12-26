import { config } from "zod";

// Without this it writes code while running, which the content policy forbids.
config({ jitless: true });
/** Only what is used, by name: taken whole, it brings its messages in fifty languages to every page (360 kB of 430). Used as `import * as z`. */
export { array, boolean, discriminatedUnion, enum, literal, looseObject, number, object, partialRecord, preprocess, record, string, union } from "zod";
export type { infer, ZodType } from "zod";
