import { defineConfig } from 'vitest/config';
import { cloudflareTest } from '@cloudflare/vitest-plugin';

// Runs the backend Worker + Durable Object inside workerd (Miniflare),
// using the same wrangler.jsonc as `wrangler dev` / `wrangler deploy`.
export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: '../wrangler.jsonc' } })],
  test: {
    include: ['__tests__/**/*.test.ts'],
  },
});
