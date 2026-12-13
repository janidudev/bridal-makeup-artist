import { Albert_Sans, Bodoni_Moda } from "next/font/google";
export const albert = Albert_Sans({
  subsets: ["latin"],
  variable: "--editorial-body",
});
export const bodoni = Bodoni_Moda({
  subsets: ["latin"],
  variable: "--editorial-display-fallback",
  weight: ["400", "500"],
});
export const editorialFonts = [albert.variable, bodoni.variable].join(" ");
