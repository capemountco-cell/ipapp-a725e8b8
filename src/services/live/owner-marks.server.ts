/**
 * The request behind `getOwnerMarks`. Server-only: it reads the publishable
 * Supabase configuration, which only `credentials.server.ts` may assemble.
 */
import { createClient } from "@supabase/supabase-js";
import { supabasePublicConfig } from "./credentials.server";
import { resolveTrademarkStatusCode } from "./tm-status-codes";
import { ownerPattern, ownerSlug } from "@/services/seo/policy";
import type { OwnerMark, OwnerMarksResult } from "./owner-marks";

/*
  ONE REQUEST, CAPPED, AND THE CAP IS STATED. The match is a trigram lookup on
  the owner column with no ORDER BY — ordering by serial would let the planner
  walk the primary key and filter twelve million rows for a rare owner, which
  is past an anonymous caller's statement timeout. Rows are sorted here instead.
  A portfolio larger than the cap says so on the page rather than presenting a
  thousand marks as all of them.
*/
const CAP = 1000;

interface Row {
  serial_number: string;
  word_mark: string | null;
  owner_name: string | null;
  status_code: string | null;
  filing_date: string | null;
  nice_classes: string[] | null;
  retrieved_at: string | null;
}

export async function readOwnerMarks(slugInput: string): Promise<OwnerMarksResult> {
  const slug = slugInput.trim().toLowerCase();
  const empty = { slug, marks: [], truncated: false };
  const pattern = ownerPattern(slug);
  if (!pattern || slug !== ownerSlug(slug)) return { outcome: "absent", ...empty };

  const config = supabasePublicConfig();
  if (!config) return { outcome: "unavailable", ...empty };
  const supabase = createClient(config.url, config.publishableKey, {
    auth: { persistSession: false },
  });

  try {
    const { data, error } = await supabase
      .from("prop_marks")
      .select(
        "serial_number, word_mark, owner_name, status_code, filing_date, nice_classes, retrieved_at",
      )
      .ilike("owner_name", pattern)
      .limit(CAP);
    if (error) return { outcome: "unavailable", ...empty };

    const rows = (data ?? []) as Row[];
    // The pattern is a superset; the slug decides — the division every
    // retrieval in Bird follows.
    const kept = rows.filter((r) => r.owner_name && ownerSlug(r.owner_name) === slug);
    if (kept.length === 0) return { outcome: "absent", ...empty };

    const spellings = new Map<string, number>();
    for (const r of kept) spellings.set(r.owner_name!, (spellings.get(r.owner_name!) ?? 0) + 1);
    const owner = [...spellings.entries()].sort((a, b) => b[1] - a[1])[0]![0];

    const marks: OwnerMark[] = kept
      .filter((r) => r.word_mark?.trim())
      .map((r) => ({
        serial: r.serial_number,
        words: r.word_mark!.trim(),
        status: resolveTrademarkStatusCode(r.status_code ?? undefined).status,
        filingDate: r.filing_date ?? undefined,
        classes: r.nice_classes ?? [],
      }))
      // Newest filing first; a mark with no filing date is unplaced, so last.
      .sort((a, b) => (b.filingDate ?? "").localeCompare(a.filingDate ?? ""));

    const retrievedAt = kept
      .map((r) => r.retrieved_at)
      .filter((t): t is string => Boolean(t))
      .sort()[0];

    return {
      outcome: marks.length ? "found" : "absent",
      slug,
      owner,
      marks,
      truncated: rows.length >= CAP,
      retrievedAt,
    };
  } catch {
    return { outcome: "unavailable", ...empty };
  }
}
