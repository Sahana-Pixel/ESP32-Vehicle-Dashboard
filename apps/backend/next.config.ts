import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source; let Next transpile them.
  transpilePackages: [
    "@cluster/shared",
    "@cluster/ble-protocol",
    "@cluster/vehicle-core",
    "@cluster/navigation",
    "@cluster/ai-assistant",
  ],
};

export default nextConfig;
