import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite só é usado em desenvolvimento local (sem DATABASE_URL).
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
