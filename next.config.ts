import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // a page opened in the last five minutes comes back at once; the figures change once a day at most
  // read at run time by lib/atlasGrid.ts
  outputFileTracingIncludes: { '/**': ['./lib/atlas-grid.bin'] },
  experimental: { staleTimes: { dynamic: 300 } },
};

export default nextConfig;
