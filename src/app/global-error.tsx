"use client";
import { useEffect } from "react";
import { ScreenFailed } from "@/components/Failed";
import { recordError } from "@/data/errors";
import "./themes.css";
import "./globals.css";

/** Only when what surrounds every screen fails. */
export default function AppError({ error }: { error: Error }) {
  useEffect(() => recordError(error), [error]);
  return <html lang="es"><body><main><ScreenFailed retry={() => location.reload()} /></main></body></html>;
}
