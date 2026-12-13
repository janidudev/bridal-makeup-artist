import type { NextConfig } from "next";
const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  ...(process.env.STUDIO_PROFILE_BUILD === "1"
    ? { distDir: ".next-profile" }
    : process.env.STUDIO_RENDER_BUILD === "1"
      ? { distDir: ".next-rendering" }
      : {}),
};
export default config;
