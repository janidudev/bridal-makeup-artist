import { Albert_Sans, Bodoni_Moda, Cormorant_Garamond } from "next/font/google";
export const albert = Albert_Sans({
  subsets: ["latin"],
  variable: "--editorial-body",
});
export const bodoni = Bodoni_Moda({
  subsets: ["latin"],
  variable: "--editorial-display",
  weight: ["400", "500"],
});
export const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--editorial-italic",
  style: "italic",
  weight: "400",
});
export const editorialFonts = [
  albert.variable,
  bodoni.variable,
  cormorant.variable,
].join(" ");
