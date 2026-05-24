/**
 * Enforces the module boundaries defined in ARCHITECTURE.md.
 * Run via: npm run arch-check
 * Each rule names the boundary it protects so violations are self-documenting.
 */

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      // ARCHITECTURE.md: "Only lib/store.ts may import @supabase/supabase-js"
      // Prevents routes and logic from bypassing the store adapter.
      name: "no-supabase-outside-store",
      severity: "error",
      from: { pathNot: "^lib/store\\.ts$" },
      to: { path: "^@supabase/supabase-js" },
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
