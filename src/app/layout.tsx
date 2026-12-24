import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource-variable/atkinson-hyperlegible-next";
import "./globals.css";
import "./companion.css";
import "./analysis.css";
import type { Metadata, Viewport } from "next";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = { title: "Siguiente paso", description: "Organiza tu día a día empezando por algo pequeño." };
export const viewport: Viewport = { themeColor: "#e9f0f4", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="es-ES"><body><Shell>{children}</Shell></body></html>;
}
