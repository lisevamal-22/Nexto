import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource-variable/atkinson-hyperlegible-next";
import "./themes.css";
import "./globals.css";
import "./companion.css";
import "./analysis.css";
import "./settings.css";
import type { Metadata, Viewport } from "next";
import { Shell } from "@/components/Shell";
import { LOOK_SCRIPT } from "@/domain/look";

export const metadata: Metadata = { title: "Siguiente paso", description: "Organiza tu día a día empezando por algo pequeño." };
export const viewport: Viewport = { themeColor: "#e9f0f4", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="es-ES" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} /></head><body><Shell>{children}</Shell></body></html>;
}
