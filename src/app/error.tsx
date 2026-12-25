"use client";
import { useEffect } from "react";
import { ScreenFailed } from "@/components/Failed";
import { recordError } from "@/data/errors";

export default function ScreenError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => recordError(error), [error]);
  return <ScreenFailed retry={reset} />;
}
