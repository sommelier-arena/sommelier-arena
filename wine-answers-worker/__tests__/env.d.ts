/// <reference types="@cloudflare/vitest-plugin/types" />

// Bindings visible to tests through `env` from 'cloudflare:test' (see wrangler.toml).
declare namespace Cloudflare {
  interface Env {
    WINE_ANSWERS_KV: KVNamespace;
    ADMIN_SECRET: string;
  }
}
