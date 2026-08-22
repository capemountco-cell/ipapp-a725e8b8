/// <reference types="vite/client" />

/**
 * The public env vars, DECLARED AS PROPERTIES rather than left to the index
 * signature — and this file is load-bearing, not boilerplate.
 *
 * THE BUG IT EXISTS TO PREVENT, which shipped once and was invisible: Vite
 * replaces `import.meta.env.VITE_FOO` at build time by STATIC TEXT SUBSTITUTION.
 * It only rewrites dot access. `import.meta.env["VITE_FOO"]` is left alone, and
 * a built client bundle's `import.meta.env` holds only MODE / BASE_URL / DEV /
 * PROD / SSR — so the value silently becomes `undefined` in production while
 * working perfectly in `vite dev`, where the object is real.
 *
 * The code was written with brackets because it had to be:
 * `noPropertyAccessFromIndexSignature` is on, and vite/client types
 * `ImportMetaEnv` with a bare `[key: string]: any`, so dot access failed
 * typechecking. The strict setting pushed the code into the one form the
 * bundler cannot see. Declaring the names here resolves both — the properties
 * are real, so dot access typechecks AND Vite substitutes it.
 *
 * Interface merging keeps vite/client's own members; these simply take
 * precedence for the names below. Anything added here must be genuinely public:
 * every `VITE_` value is inlined into a bundle every visitor can read.
 */
interface ImportMetaEnv {
  /** Supabase project URL. An address, safe in the bundle. */
  readonly VITE_SUPABASE_URL?: string;
  /**
   * Supabase publishable key. Identifies the project and grants nothing on its
   * own — every table it reaches is gated by row level security. The
   * service-role key is a different object and must never appear here.
   */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /**
   * The same key under its older name. Supabase renamed the anon key to the
   * publishable key and hosts still inject either; both are read so a project
   * configured under one spelling is not reported as unconfigured.
   */
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** Public site origin, for absolute og:image URLs. */
  readonly VITE_SITE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
