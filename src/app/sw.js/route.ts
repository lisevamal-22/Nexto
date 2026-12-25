import art from "@/components/art.json";
import { OFFLINE_WORKER } from "@/data/offline-worker";

export const dynamic = "force-static";
export const GET = () => new Response(OFFLINE_WORKER(process.env.NEXTO_BUILD ?? "dev", art.version), { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
