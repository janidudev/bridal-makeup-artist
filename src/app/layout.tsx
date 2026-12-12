import type { Metadata } from "next";
import { connection } from "next/server";
import "@fontsource-variable/inter/standard.css";
import { Toaster } from "sonner";
import "./globals.css";
import "./studio.css";
import { neonMode, productionMode } from "@/lib/backend/config";
import { StudioQueryProvider } from "@/lib/query-provider";
export function generateMetadata(): Metadata {
  const name = productionMode ? "Bridal Studio" : "Lumière Bridal";
  return {
    title: { default: name, template: "%s | " + name },
    description: "Bridal hair and makeup appointments.",
  };
}
export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const mode = neonMode ? "neon" : "demo";
  return (
    <html lang="en-AU" data-booking-mode={mode}>
      <body>
        <StudioQueryProvider mode={mode}>{children}</StudioQueryProvider>
        <Toaster position="bottom-right" closeButton />
      </body>
    </html>
  );
}
