import type { z } from "zod";
import type { AssistantRequest, StepsSchema, Understood } from "./contract";

type Input<Name extends AssistantRequest["action"]> = Extract<AssistantRequest, { action: Name }>;

/** Any AI vendor fits behind this. Server only. */
export interface AssistantProvider {
  converse(input: Input<"converse">): Promise<Understood>;
  smaller(input: Input<"smaller">): Promise<{ title: string; minutes: number }>;
  /** Receives totals only, without titles or names. */
  comment(input: Input<"comment">): Promise<{ comment: string }>;
  decompose(input: Input<"decompose">): Promise<z.infer<typeof StepsSchema>>;
}
