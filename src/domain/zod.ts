import { z } from "zod";

// Without this it writes code while running, which the content policy forbids.
z.config({ jitless: true });
export { z };
