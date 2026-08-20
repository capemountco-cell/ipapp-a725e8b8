/**
 * Entity-resolution adapter. Live implementation would query register owner
 * strings + a company registry; the Candidate contract stays identical.
 */
import type { Candidate } from "@/domain/types";
import { assetService, listEntities } from "./registers";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

const HINTS: Record<string, string[]> = {
  "openai-opco": ["openai", "open ai", "chatgpt", "gpt", "gpt 4", "sora", "dall e", "dalle", "whisper", "sam altman"],
  "openai-inc": ["openai", "open ai", "openai nonprofit"],
  "openai-ireland": ["openai", "openai ireland", "chatgpt eu"],
  "openai-ecosystem": ["openai", "open ai", "chatgpt", "sora", "dall e", "gpt"],
  nike: ["nike", "swoosh", "air jordan", "jordan", "nike inc"],
  zune: ["zune", "zune pass", "microsoft", "microsoft zune"],
};

export function resolveCandidates(query: string): Candidate[] {
  const q = norm(query);
  if (!q) return [];

  const scored = listEntities()
    .map((entity) => {
      const hints = HINTS[entity.id] ?? [];
      const strings = [norm(entity.displayName), norm(entity.canonicalName), ...entity.aliases.map((a) => norm(a.value)), ...hints];
      let score = 0;
      for (const s of strings) {
        if (s === q) score = Math.max(score, 3);
        else if (s.startsWith(q) || q.startsWith(s)) score = Math.max(score, 2);
        else if (s.includes(q) || q.includes(s)) score = Math.max(score, 1);
      }
      return { entity, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || Number(b.entity.isEcosystem) - Number(a.entity.isEcosystem));

  return scored.map(({ entity, score }) => {
    const assets = assetService.forEntity(entity.id);
    return {
      entityId: entity.id,
      title: entity.displayName,
      subtitle: entity.isEcosystem
        ? "Research the broader brand ecosystem across every matched owner string"
        : [entity.legalForm, entity.jurisdictionOfFormation].filter(Boolean).join(" · "),
      aliasPreview: entity.aliases.slice(0, 3).map((a) => a.value),
      recordHint: `${assets.length} demo records · ${new Set(assets.map((a) => a.jurisdiction)).size} jurisdictions`,
      matchStrength: score >= 3 ? "high" : score === 2 ? "medium" : "low",
      kind: entity.isEcosystem ? "ecosystem" : "legal-entity",
    } satisfies Candidate;
  });
}

export const exampleSearches = ["OpenAI", "Nike", "Zune"];
