/**
 * Trademark application PREPARATION helpers.
 *
 * prop prepares material a person reviews, signs and files themselves. Nothing
 * here files, signs, pays for or submits anything, and none of it is legal
 * advice or a clearance opinion.
 */
import type { IpAsset, RegistrationDraft } from "@/domain/types";

/** Keyword -> Nice class hints. Suggestions only; the applicant decides. */
const CLASS_HINTS: Array<{ code: string; title: string; keywords: string[] }> = [
  {
    code: "009",
    title: "Computer software and electronics",
    keywords: [
      "software",
      "app",
      "application",
      "downloadable",
      "computer",
      "device",
      "hardware",
      "sensor",
      "electronic",
    ],
  },
  {
    code: "042",
    title: "Software as a service, research and design",
    keywords: [
      "saas",
      "service",
      "platform",
      "hosting",
      "research",
      "engineering",
      "development",
      "design",
      "analytics",
      "cloud",
    ],
  },
  {
    code: "035",
    title: "Advertising and business services",
    keywords: ["advertising", "marketing", "retail", "business", "consulting", "recruitment"],
  },
  {
    code: "041",
    title: "Education and entertainment",
    keywords: [
      "education",
      "training",
      "course",
      "entertainment",
      "publishing",
      "media",
      "podcast",
    ],
  },
  {
    code: "025",
    title: "Clothing, footwear and headwear",
    keywords: ["clothing", "apparel", "footwear", "shoe", "shirt", "hat", "eyewear", "garment"],
  },
  {
    code: "032",
    title: "Beers and non-alcoholic beverages",
    keywords: ["beer", "ale", "lager", "brewery", "beverage", "soda", "juice", "drink"],
  },
  {
    code: "030",
    title: "Coffee, tea and prepared foods",
    keywords: ["coffee", "tea", "snack", "bakery", "sauce", "food"],
  },
];

export interface ClassSuggestion {
  code: string;
  title: string;
  matchedOn: string[];
}

/** Suggests Nice classes from the goods/services text. Never authoritative. */
export function suggestClasses(goodsAndServices: string): ClassSuggestion[] {
  const text = goodsAndServices.toLowerCase();
  if (text.trim().length < 3) return [];
  return CLASS_HINTS.map((hint) => ({
    code: hint.code,
    title: hint.title,
    matchedOn: hint.keywords.filter((keyword) => text.includes(keyword)),
  }))
    .filter((hint) => hint.matchedOn.length > 0)
    .sort((a, b) => b.matchedOn.length - a.matchedOn.length)
    .slice(0, 3);
}

/**
 * Composes a conventional goods/services phrasing from what the applicant
 * typed. It is a starting draft to edit, not a filing-ready identification.
 */
export function draftGoodsAndServices(draft: RegistrationDraft): string {
  const raw = draft.goodsServices.trim().replace(/\.$/, "");
  if (!raw) return "";
  const lead = draft.basis === "use" ? "Providing" : "Intended for use in providing";
  const alreadyLeads = /^(downloadable|providing|software|computer|clothing|beers?)/i.test(raw);
  const body = alreadyLeads ? raw : `${lead.toLowerCase()} ${raw}`;
  return `${body.charAt(0).toUpperCase()}${body.slice(1)}, namely, ${raw.toLowerCase()}.`;
}

export interface MissingField {
  field: string;
  label: string;
  why: string;
}

/** Fields USPTO requires that the draft has not yet answered. */
export function missingFields(draft: RegistrationDraft): MissingField[] {
  const missing: MissingField[] = [];
  const need = (field: string, label: string, why: string, ok: boolean) => {
    if (!ok) missing.push({ field, label, why });
  };

  need("mark", "Mark", "An application must state the mark being registered.", !!draft.mark.trim());
  need(
    "designDescription",
    "Design description",
    "A design or trade-dress mark needs a written description of what the drawing shows.",
    draft.markType === "standard-character" || !!draft.designDescription.trim(),
  );
  need(
    "ownerName",
    "Legal owner",
    "The applicant must be the legal person or entity that owns the mark.",
    !!draft.ownerName.trim(),
  );
  need(
    "ownerDomicile",
    "Owner domicile",
    "USPTO requires the owner's domicile address, and it determines whether US counsel is required.",
    !!draft.ownerDomicile.trim(),
  );
  need("email", "Contact email", "USPTO correspondence is by email.", !!draft.email.trim());
  need(
    "goodsServices",
    "Goods and services",
    "The application must identify the goods or services the mark is used with.",
    !!draft.goodsServices.trim(),
  );
  need(
    "niceClass",
    "Class",
    "Each identification is filed in at least one international class.",
    !!draft.niceClass.trim(),
  );
  need(
    "firstUseAnywhere",
    "Date of first use anywhere",
    "A use-based (Section 1(a)) application must state when the mark was first used.",
    draft.basis === "intent" || !!draft.firstUseAnywhere,
  );
  need(
    "firstUseInCommerce",
    "Date of first use in commerce",
    "A use-based application must state when use in commerce regulable by Congress began.",
    draft.basis === "intent" || !!draft.firstUseInCommerce,
  );
  need(
    "specimenDescription",
    "Specimen",
    "A use-based application must include a specimen showing the mark as actually used.",
    draft.basis === "intent" || !!draft.specimenDescription.trim(),
  );
  need(
    "foreignApplicationNumber",
    "Foreign application number",
    "A claimed foreign priority or registration basis must identify the foreign filing.",
    !draft.hasForeignFiling || !!draft.foreignApplicationNumber.trim(),
  );
  need(
    "attorneyName",
    "Attorney of record",
    "You indicated you are represented, so the attorney must be identified.",
    !draft.isRepresented || !!draft.attorneyName.trim(),
  );

  return missing;
}

const line = (label: string, value: string) => `${label.padEnd(32, " ")}${value || "—"}`;

/** The reviewable preparation packet. Plain text so it is easy to check. */
export function buildPacket(draft: RegistrationDraft, similar: IpAsset[]): string {
  const missing = missingFields(draft);
  const suggestions = suggestClasses(draft.goodsServices);

  return [
    "Bird — TRADEMARK APPLICATION PREPARATION PACKET",
    "=".repeat(60),
    "",
    "Bird does not file, sign, pay for or submit anything on your behalf.",
    "You or your attorney must log in to USPTO, review every entry, sign the",
    "declaration, pay the government filing fee and submit the application.",
    "This packet is preparation material, not legal advice, and the preliminary",
    "summary below is not a clearance search or an opinion on registrability.",
    "",
    "MARK",
    "-".repeat(60),
    line("Mark", draft.mark),
    line("Mark type", draft.markType),
    line("Design description", draft.designDescription),
    "",
    "OWNER",
    "-".repeat(60),
    line("Legal owner", draft.ownerName),
    line("Entity type", draft.ownerType),
    line("Domicile", draft.ownerDomicile),
    line("Contact name", draft.contactName),
    line("Contact email", draft.email),
    line("Contact phone", draft.phone),
    "",
    "GOODS, SERVICES AND USE",
    "-".repeat(60),
    line("Goods & services", draft.goodsServices),
    line("Class", draft.niceClass),
    line(
      "Filing basis",
      draft.basis === "use" ? "Section 1(a) — in use" : "Section 1(b) — intent to use",
    ),
    line("First use anywhere", draft.firstUseAnywhere),
    line("First use in commerce", draft.firstUseInCommerce),
    line("Specimen", draft.specimenDescription),
    "",
    "FOREIGN FILING",
    "-".repeat(60),
    draft.hasForeignFiling
      ? [
          line("Jurisdiction", draft.foreignJurisdiction),
          line("Application / registration", draft.foreignApplicationNumber),
          line("Filed on", draft.foreignFilingDate),
        ].join("\n")
      : "None claimed.",
    "",
    "REPRESENTATION",
    "-".repeat(60),
    draft.isRepresented
      ? [
          line("Attorney", draft.attorneyName),
          line("Firm", draft.attorneyFirm),
          line("Email", draft.attorneyEmail),
          line("Bar / licensing state", draft.attorneyBarState),
        ].join("\n")
      : "Applicant is not represented by an attorney at this time.",
    "",
    "SUGGESTED CLASSES (not authoritative)",
    "-".repeat(60),
    suggestions.length
      ? suggestions
          .map((s) => `  ${s.code} — ${s.title} (matched: ${s.matchedOn.join(", ")})`)
          .join("\n")
      : "  No class suggestion — describe the goods or services in more detail.",
    "",
    "PRELIMINARY SUMMARY — NOT A CLEARANCE SEARCH",
    "-".repeat(60),
    similar.length
      ? similar
          .map((a) => `  · ${a.title} — ${a.status}, ${a.jurisdiction}, filed ${a.filingDate}`)
          .join("\n")
      : "  No similar mark found in the US trademark index. This is NOT a clearance search.",
    "",
    "OUTSTANDING ITEMS",
    "-".repeat(60),
    missing.length
      ? missing.map((m) => `  · ${m.label} — ${m.why}`).join("\n")
      : "  Every field this flow checks has an answer. An attorney should still review.",
    "",
    "-".repeat(60),
    "Prepared by Bird. Comparison records come from a third-party index of the US trademark register and cover US registrations only.",
  ].join("\n");
}
