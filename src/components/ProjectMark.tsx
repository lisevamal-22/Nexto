import type { Project, Shape } from "@/domain/types";

const PATHS: Record<Shape, string> = {
  circle: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z", square: "M4 4h16v16H4z", triangle: "M12 3.5L21.5 20.5h-19z",
  diamond: "M12 2L22 12L12 22L2 12z", arch: "M4 21V11a8 8 0 0 1 16 0v10z", cross: "M8.5 3h7v5.5H21v7h-5.5V21h-7v-5.5H3v-7h5.5z",
};
export const SHAPE_NAME: Record<Shape, string> = { circle: "Círculo", square: "Cuadrado", triangle: "Triángulo", diamond: "Rombo", arch: "Arco", cross: "Cruz" };
export const TONE_NAME = { blue: "Azul", sage: "Salvia", cream: "Claro", ink: "Tinta" } as const;

/** Always next to the name: it helps to recognize a project, never replaces what it is called. */
export function ProjectMark({ project, size = 18 }: { project: Pick<Project, "shape" | "tone">; size?: number }) {
  return <svg className={`project-mark tone-${project.tone}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[project.shape]} /></svg>;
}
