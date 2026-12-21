/// <reference types="@cloudflare/vitest-plugin/types" />

// Bindings visible to tests through `env` from 'cloudflare:test' (see wrangler.jsonc).
declare namespace Cloudflare {
  interface Env {
    Main: DurableObjectNamespace<import('../game').GameSession>;
  }
}
