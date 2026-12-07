import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** @type {import('next').NextConfig} */
const nextConfig = {
  // keep visited dynamic pages (profiles, games) so going back to one does not wait on the server
  experimental: { staleTimes: { dynamic: 300 } },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    }];
  },
  webpack: (config) => {
    config.resolve.extensionAlias = {
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    };
    config.resolve.alias = {
      ...config.resolve.alias,
      '@schoolchess/shared-types': path.resolve(__dirname, '../../packages/shared-types/src/index.ts'),
      '@schoolchess/chess-core': path.resolve(__dirname, '../../packages/chess-core/src/index.ts'),
      '@schoolchess/tab-sync': path.resolve(__dirname, '../../packages/tab-sync/src/index.ts'),
    };
    return config;
  },
};

export default nextConfig;
