/**
 * Enforces the module boundaries defined in docs/ARCHITECTURE.md.
 * Run via: npm run arch-check
 * Each rule names the boundary it protects so violations are self-documenting.
 */

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      // ARCHITECTURE.md: "Only lib/supabase.ts may import @supabase/supabase-js"
      // lib/supabase.ts is the single Supabase adapter. All other modules import
      // from lib/supabase.ts, never from @supabase/supabase-js directly.
      name: "no-supabase-outside-adapter",
      severity: "error",
      from: { pathNot: "^lib/supabase\\.ts$" },
      to: { path: "^@supabase/supabase-js" },
    },
    {
      // Only lib/supabase-server.ts may import @supabase/ssr.
      // middleware.ts is exempt (not scanned by depcruise).
      // All server components and route handlers use lib/supabase-server.ts.
      name: "no-supabase-ssr-outside-server-adapter",
      severity: "error",
      from: { pathNot: "^lib/supabase-server\\.ts$" },
      to: { path: "^@supabase/ssr" },
    },
    {
      // ARCHITECTURE.md: "Components receive data as props — no lib/logic.ts imports"
      // Domain logic must not run inside UI components.
      name: "no-logic-in-components",
      severity: "error",
      from: { path: "^components/" },
      to: { path: "^lib/logic\\.ts$" },
    },
    {
      // ARCHITECTURE.md: "Components receive data as props — no lib/store.ts imports"
      // Database access must not run inside UI components.
      name: "no-store-in-components",
      severity: "error",
      from: { path: "^components/" },
      to: { path: "^lib/store\\.ts$" },
    },
    {
      // ARCHITECTURE.md: "lib/logic.ts is pure domain logic — no direct Supabase calls"
      // Logic talks to the store adapter, never to Supabase directly.
      name: "no-supabase-in-logic",
      severity: "error",
      from: { path: "^lib/logic\\.ts$" },
      to: { path: "^@supabase/supabase-js" },
    },
  ],

  options: {
    tsConfig: { fileName: "./tsconfig.json" },
    moduleSystems: ["es6"],
  },
};
