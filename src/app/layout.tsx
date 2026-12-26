import "@fontsource-variable/atkinson-hyperlegible-next";
import "./fonts.css";
import "./themes.css";
import "./globals.css";
import "./companion.css";
import "./analysis.css";
import "./settings.css";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Shell } from "@/components/Shell";
import { LOOK_SCRIPT } from "@/domain/look";
import { accountsOn } from "@/server/accounts";

export const metadata: Metadata = { title: "Siguiente paso", description: "Organiza tu día a día empezando por algo pequeño." };
export const viewport: Viewport = { themeColor: "#edf4f9", viewportFit: "cover" };

/** Made for each visit, because the policy marks the scripts of each reply with a different word. */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <html lang="es-ES" suppressHydrationWarning><head><script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} /></head><body><Shell accounts={accountsOn()}>{children}</Shell></body></html>;
}
