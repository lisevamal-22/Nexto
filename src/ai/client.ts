import type { z } from "zod";
import type { AssistantRequest } from "./contract";

/** Browser side of the assistant. Throws when the reply is missing or invalid. */
export async function askAssistant<Schema extends z.ZodType>(request: AssistantRequest, schema: Schema, signal?: AbortSignal): Promise<z.infer<Schema>> {
  const response = await fetch("/api/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request), signal });
  if (!response.ok) throw new Error(`assistant: ${response.status}`);
  return schema.parse(await response.json());
}
