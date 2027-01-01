import { defineConfig } from 'vitest/config';
import { cloudflareTest } from '@cloudflare/vitest-plugin';

// Runs the Worker inside workerd (Miniflare) with a local KV namespace,
// using the same wrangler.toml as `wrangler dev` / `wrangler deploy`.
export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: './wrangler.toml' } })],
  test: {
    include: ['__tests__/**/*.test.ts'],
  },
});
