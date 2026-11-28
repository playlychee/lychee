import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets an isolated build (e.g. the local onchain e2e stack) coexist with `next dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
