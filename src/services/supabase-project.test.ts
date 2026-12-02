import { describe, expect, it } from "vitest";
import { PINNED_SUPABASE } from "./supabase-project";

describe("the pinned Supabase project", () => {
  it("is a project URL and a PUBLISHABLE key, never a privileged one", () => {
    if (!PINNED_SUPABASE) return;
    expect(PINNED_SUPABASE.url).toMatch(/^https:\/\/[a-z0-9]+\.supabase\.co$/);
    // A publishable key is safe in a bundle; a secret or service-role key is not.
    expect(PINNED_SUPABASE.publishableKey).toMatch(/^sb_publishable_/);
    expect(PINNED_SUPABASE.publishableKey).not.toMatch(/service_role|sb_secret_/);
  });
});
