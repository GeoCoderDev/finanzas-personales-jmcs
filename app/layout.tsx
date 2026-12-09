import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Mis Finanzas", manifest: "/manifest.webmanifest", icons: { icon: "/icon.svg" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#14663a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="es"><body>{children}</body></html>;
}
