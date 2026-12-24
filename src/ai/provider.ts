import type { AssistantRequest, Organized } from "./contract";

type Organize = Extract<AssistantRequest, { action: "organize" }>;
type Smaller = Extract<AssistantRequest, { action: "smaller" }>;

/** Any AI vendor fits behind this. Server only. */
export interface AssistantProvider {
  organize(input: Organize): Promise<Organized>;
  smaller(input: Smaller): Promise<{ title: string; minutes: number }>;
}
