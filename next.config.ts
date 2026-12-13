import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Affiliate ids are public (they end up in outbound links anyway); exposing
  // them here lets buildAffiliateUrl read them inside client components.
  env: {
    TRAVELPAYOUTS_MARKER: process.env.TRAVELPAYOUTS_MARKER ?? "",
    TRAVELPAYOUTS_FLIGHT_PROGRAM_ID: process.env.TRAVELPAYOUTS_FLIGHT_PROGRAM_ID ?? "",
    TRAVELPAYOUTS_STAY_PROGRAM_ID: process.env.TRAVELPAYOUTS_STAY_PROGRAM_ID ?? "",
  },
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
