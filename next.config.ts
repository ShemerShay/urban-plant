import path from "node:path";
import { fileURLToPath } from "node:url";

import type { NextConfig } from "next";

/** Pin the app root so a parent-directory package-lock.json cannot steal Next's workspace root. */
const projectRoot = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  outputFileTracingRoot: projectRoot,
  turbopack: {
    root: projectRoot,
  },
  outputFileTracingIncludes: {
    "/plant-library/[filename]": ["./data/plant-library/**"],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  async redirects() {
    return [
      {
        source: "/pos/:spotSlug",
        destination: "/checkout/pos/:spotSlug",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
