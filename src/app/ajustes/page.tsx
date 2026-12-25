"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const MOVED: Record<string, string> = { memoria: "/configuracion/asistente#memoria", ajolote: "/configuracion/ajolote" };
/** The old address. Saved links keep working, also the ones that pointed inside the page. */
export default function OldSettings() {
  const router = useRouter();
  useEffect(() => router.replace(MOVED[location.hash.slice(1)] ?? "/configuracion"), [router]);
  return <p className="loading" role="status">Abriendo…</p>;
}
