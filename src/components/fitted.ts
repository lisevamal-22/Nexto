import type { CSSProperties } from "react";
/** On a phone, a title that changes gets smaller to stay on one line. How much, in globals.css. */
export const fitted = (title: string) => ({ "--chars": Math.max(title.length, 1) }) as CSSProperties;
