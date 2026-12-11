import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Build time, inlined into both the client bundle and the server. Every commit triggers a new
  // Vercel build; its server publishes this value to the realtime database (instrumentation.ts),
  // and tabs running an older build offer a reload.
  env: { NEXT_PUBLIC_APP_VERSION: new Date().toISOString() },
  async redirects() {
    return [{ source: "/", destination: "/library", permanent: false }];
  },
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
