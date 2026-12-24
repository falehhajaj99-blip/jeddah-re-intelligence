import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // a page opened in the last five minutes comes back at once; the figures change once a day at most
  experimental: { staleTimes: { dynamic: 300 } },
};

export default nextConfig;
