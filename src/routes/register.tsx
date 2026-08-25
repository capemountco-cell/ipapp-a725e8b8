import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/prop/AppShell";
import { BackLink, Panel, SectionHeading } from "@/components/prop/primitives";
import { LogoSearch } from "@/components/prop/LogoSearch";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { RegistrationDraft } from "@/domain/types";
import { emptyRegistrationDraft } from "@/domain/types";
import { useSimilarMarks } from "@/hooks/use-ip-data";
import { downloadFile } from "@/services/export";
import {
  buildPacket,
  draftGoodsAndServices,
  missingFields,
  suggestClasses,
} from "@/services/registration";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Register a trademark — prop" },
      {
        name: "description",
        content:
          "Prepare a trademark application packet with prop: mark, owner, goods and services, basis of use, specimen, foreign filings and representation. You file, sign and pay manually.",
      },
      { property: "og:title", content: "Register a trademark — prop" },
      {
        property: "og:description",
        content:
          "An assisted preparation flow ending with a packet you take to USPTO or an attorney.",
      },
    ],
  }),
  component: RegisterPage,
});

const STEPS = [
  { id: "mark", label: "Mark" },
  { id: "owner", label: "Owner & contact" },
  { id: "goods", label: "Goods & use" },
  { id: "context", label: "Foreign & counsel" },
  { id: "research", label: "Preliminary research" },
  { id: "packet", label: "Packet" },
] as const;

function Field({
  id,
  label,
  hint,
  children,
}: {
  id?: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      <div className="mt-1">{children}</div>
    </div>
  );
}

function RegisterPage() {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<RegistrationDraft>(emptyRegistrationDraft);
  const set = (patch: Partial<RegistrationDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const { data: similar = [] } = useSimilarMarks(draft.mark);
  const suggestions = suggestClasses(draft.goodsServices);
  const missing = missingFields(draft);

  function downloadPacket() {
    downloadFile(
      "prop-trademark-preparation-packet.txt",
      buildPacket(draft, similar),
      "text/plain;charset=utf-8",
    );
    toast.success("Packet downloaded", {
      description: "Review every entry before anyone files it.",
    });
  }

  return (
    <AppShell>
      <BackLink to="/" label="Back to research" />

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="display text-2xl text-foreground sm:text-3xl">Register a trademark</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            An assisted preparation flow. prop collects the application details, flags what is
            missing, suggests classes and drafts an identification. You or your attorney then log in
            to USPTO, review, sign, pay the government fee and submit.
          </p>
        </div>
      </div>

      <p className="mt-3 rounded-md border border-border bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
        prop does not log in to USPTO, automate any official form, sign anything, collect payment or
        submit an application. It is not a law firm and this flow is not legal advice.
      </p>

      <ol className="mt-5 flex flex-wrap gap-1.5" aria-label="Preparation steps">
        {STEPS.map((entry, index) => (
          <li key={entry.id}>
            <button
              type="button"
              onClick={() => setStep(index)}
              aria-current={index === step ? "step" : undefined}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                index === step
                  ? "border-primary bg-accent text-accent-foreground"
                  : index < step
                    ? "border-border bg-card text-foreground"
                    : "border-border bg-surface text-muted-foreground"
              }`}
            >
              {index + 1}. {entry.label}
            </button>
          </li>
        ))}
      </ol>

      <Panel className="mt-4">
        {step === 0 ? (
          <div className="space-y-4">
            <SectionHeading
              title="Proposed mark"
              hint="Exactly as you intend to use it in commerce."
            />
            <Field id="mark" label="Trademark name or design title">
              <Input
                id="mark"
                value={draft.mark}
                onChange={(e) => set({ mark: e.target.value })}
                placeholder="e.g. NORTHBOUND"
              />
            </Field>
            <Field label="Mark type">
              <Select
                value={draft.markType}
                onValueChange={(v) => set({ markType: v as RegistrationDraft["markType"] })}
              >
                <SelectTrigger aria-label="Mark type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="standard-character">Standard character (word only)</SelectItem>
                  <SelectItem value="design">Design / logo</SelectItem>
                  <SelectItem value="sound">Sound mark</SelectItem>
                  <SelectItem value="trade-dress">Trade dress</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            {draft.markType !== "standard-character" ? (
              <Field
                id="design"
                label="Design description"
                hint="Describe what the drawing shows — required for anything other than a word-only mark."
              >
                <Textarea
                  id="design"
                  value={draft.designDescription}
                  onChange={(e) => set({ designDescription: e.target.value })}
                  placeholder="A stylised compass rose above the word NORTHBOUND in block letters."
                  className="min-h-20"
                />
              </Field>
            ) : null}
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-4">
            <SectionHeading
              title="Legal owner and contact"
              hint="The application must be filed by the legal person or entity that owns the mark."
            />
            <Field id="owner" label="Legal owner name">
              <Input
                id="owner"
                value={draft.ownerName}
                onChange={(e) => set({ ownerName: e.target.value })}
                placeholder="Exact legal name"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Entity type">
                <Select
                  value={draft.ownerType}
                  onValueChange={(v) => set({ ownerType: v as RegistrationDraft["ownerType"] })}
                >
                  <SelectTrigger aria-label="Entity type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="individual">Individual</SelectItem>
                    <SelectItem value="llc">LLC</SelectItem>
                    <SelectItem value="corporation">Corporation</SelectItem>
                    <SelectItem value="partnership">Partnership</SelectItem>
                    <SelectItem value="nonprofit">Nonprofit</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field
                id="domicile"
                label="Domicile"
                hint="USPTO requires this, and a non-US domicile requires a US-licensed attorney."
              >
                <Input
                  id="domicile"
                  value={draft.ownerDomicile}
                  onChange={(e) => set({ ownerDomicile: e.target.value })}
                  placeholder="Portland, Oregon, US"
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field id="contact" label="Contact name">
                <Input
                  id="contact"
                  value={draft.contactName}
                  onChange={(e) => set({ contactName: e.target.value })}
                  placeholder="Full name"
                />
              </Field>
              <Field id="email" label="Contact email">
                <Input
                  id="email"
                  type="email"
                  value={draft.email}
                  onChange={(e) => set({ email: e.target.value })}
                  placeholder="you@company.com"
                />
              </Field>
              <Field id="phone" label="Contact phone">
                <Input
                  id="phone"
                  type="tel"
                  value={draft.phone}
                  onChange={(e) => set({ phone: e.target.value })}
                  placeholder="+1 555 0100"
                />
              </Field>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <SectionHeading
              title="Goods, services and use"
              hint="What the mark is used on, and whether you are using it yet."
            />
            <Field id="goods" label="Goods & services">
              <Textarea
                id="goods"
                value={draft.goodsServices}
                onChange={(e) => set({ goodsServices: e.target.value })}
                placeholder="e.g. downloadable mobile application software for tracking shipments"
                className="min-h-24"
              />
            </Field>

            {draft.goodsServices.trim().length > 2 ? (
              <div className="rounded-md border border-border bg-surface p-3">
                <p className="label-eyebrow">Drafted identification</p>
                <p className="mt-1 text-sm text-foreground">{draftGoodsAndServices(draft)}</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() => set({ goodsServices: draftGoodsAndServices(draft) })}
                >
                  Use this wording
                </Button>
                <p className="mt-2 text-xs text-muted-foreground">
                  A starting draft to edit — not a filing-ready identification. USPTO may require
                  different wording.
                </p>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="class" label="Class">
                <Input
                  id="class"
                  value={draft.niceClass}
                  onChange={(e) => set({ niceClass: e.target.value })}
                  placeholder="009"
                />
              </Field>
              <Field label="Filing basis">
                <Select
                  value={draft.basis}
                  onValueChange={(v) => set({ basis: v as RegistrationDraft["basis"] })}
                >
                  <SelectTrigger aria-label="Filing basis">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="use">Currently in use in commerce — §1(a)</SelectItem>
                    <SelectItem value="intent">Intent to use — §1(b)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            {suggestions.length ? (
              <div className="rounded-md border border-border bg-surface p-3">
                <p className="label-eyebrow">Possible classes</p>
                <ul className="mt-1.5 space-y-1.5">
                  {suggestions.map((suggestion) => (
                    <li key={suggestion.code} className="flex flex-wrap items-center gap-2 text-sm">
                      <button
                        type="button"
                        onClick={() => set({ niceClass: suggestion.code })}
                        className="rounded border border-border bg-card px-1.5 py-0.5 text-xs font-medium text-foreground hover:border-border-strong hover:bg-muted"
                      >
                        Class {suggestion.code}
                      </button>
                      <span className="text-muted-foreground">{suggestion.title}</span>
                      <span className="text-xs text-muted-foreground">
                        (matched: {suggestion.matchedOn.join(", ")})
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted-foreground">
                  Keyword suggestions only. Classification is a legal determination — confirm it
                  before filing.
                </p>
              </div>
            ) : null}

            {draft.basis === "use" ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="firstuse" label="Date of first use anywhere">
                    <Input
                      id="firstuse"
                      type="date"
                      value={draft.firstUseAnywhere}
                      onChange={(e) => set({ firstUseAnywhere: e.target.value })}
                    />
                  </Field>
                  <Field id="firstcommerce" label="Date of first use in commerce">
                    <Input
                      id="firstcommerce"
                      type="date"
                      value={draft.firstUseInCommerce}
                      onChange={(e) => set({ firstUseInCommerce: e.target.value })}
                    />
                  </Field>
                </div>
                <Field
                  id="specimen"
                  label="Specimen"
                  hint="Evidence of the mark as actually used — a product page, label or packaging."
                >
                  <Input
                    id="specimen"
                    value={draft.specimenDescription}
                    onChange={(e) => set({ specimenDescription: e.target.value })}
                    placeholder="Screenshot of the product page showing the mark next to a buy button"
                  />
                </Field>
              </>
            ) : (
              <p className="rounded-md bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
                On an intent-to-use basis you file a specimen and first-use dates later, in a
                Statement of Use after the mark is in commerce.
              </p>
            )}
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-5">
            <SectionHeading
              title="Foreign filings and representation"
              hint="Only fill these in where they apply."
            />

            <div className="rounded-md border border-border p-3">
              <label className="flex items-start gap-2.5">
                <Checkbox
                  checked={draft.hasForeignFiling}
                  onCheckedChange={(checked) => set({ hasForeignFiling: checked === true })}
                  className="mt-0.5"
                />
                <span className="text-sm text-foreground">
                  I am claiming a foreign application or registration
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    A §44(d) priority claim or §44(e) registration basis must identify the foreign
                    filing.
                  </span>
                </span>
              </label>

              {draft.hasForeignFiling ? (
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <Field id="fj" label="Jurisdiction">
                    <Input
                      id="fj"
                      value={draft.foreignJurisdiction}
                      onChange={(e) => set({ foreignJurisdiction: e.target.value })}
                      placeholder="European Union"
                    />
                  </Field>
                  <Field id="fa" label="Application / registration number">
                    <Input
                      id="fa"
                      value={draft.foreignApplicationNumber}
                      onChange={(e) => set({ foreignApplicationNumber: e.target.value })}
                    />
                  </Field>
                  <Field id="fd" label="Filed on">
                    <Input
                      id="fd"
                      type="date"
                      value={draft.foreignFilingDate}
                      onChange={(e) => set({ foreignFilingDate: e.target.value })}
                    />
                  </Field>
                </div>
              ) : null}
            </div>

            <div className="rounded-md border border-border p-3">
              <label className="flex items-start gap-2.5">
                <Checkbox
                  checked={draft.isRepresented}
                  onCheckedChange={(checked) => set({ isRepresented: checked === true })}
                  className="mt-0.5"
                />
                <span className="text-sm text-foreground">
                  I am represented by an attorney
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Required for applicants domiciled outside the United States.
                  </span>
                </span>
              </label>

              {draft.isRepresented ? (
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <Field id="an" label="Attorney name">
                    <Input
                      id="an"
                      value={draft.attorneyName}
                      onChange={(e) => set({ attorneyName: e.target.value })}
                    />
                  </Field>
                  <Field id="af" label="Firm">
                    <Input
                      id="af"
                      value={draft.attorneyFirm}
                      onChange={(e) => set({ attorneyFirm: e.target.value })}
                    />
                  </Field>
                  <Field id="ae" label="Attorney email">
                    <Input
                      id="ae"
                      type="email"
                      value={draft.attorneyEmail}
                      onChange={(e) => set({ attorneyEmail: e.target.value })}
                    />
                  </Field>
                  <Field id="ab" label="Bar / licensing state">
                    <Input
                      id="ab"
                      value={draft.attorneyBarState}
                      onChange={(e) => set({ attorneyBarState: e.target.value })}
                    />
                  </Field>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-4">
            <SectionHeading
              title="Preliminary research summary"
              hint="Marks resembling yours in the US trademark register. Not a clearance search."
            />
            {draft.mark.trim().length < 2 ? (
              <p className="text-sm text-muted-foreground">
                Enter a proposed mark in step 1 to search the register.
              </p>
            ) : similar.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No mark matching “{draft.mark}” is recorded in the US trademark index. That is not a
                clearance result — the index covers US registrations only, matches on mark text
                rather than on the similarity standards an examiner applies, and cannot see
                common-law rights at all.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {similar.map((asset) => (
                  <li
                    key={asset.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    {/*
                      THE RECORD OPENS HERE. This sent the reader to USPTO's own
                      status search — the control `RecordSheet` already removed
                      for the same reason, and the only thing on this screen
                      that told anybody to go and search somewhere else.
                      `/mark/{serial}` resolves a mark from the serial alone.
                    */}
                    {asset.applicationNumber ? (
                      <Link
                        to="/mark/$serial"
                        params={{ serial: asset.applicationNumber }}
                        className="text-foreground underline-offset-4 hover:underline"
                      >
                        {asset.title}
                      </Link>
                    ) : (
                      <span className="text-foreground">{asset.title}</span>
                    )}
                    <span className="num text-xs text-muted-foreground">
                      {asset.status} · {asset.jurisdiction} · class{" "}
                      {(asset.niceClasses ?? []).join(", ") || "—"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="rounded-md border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed text-warning-foreground">
              prop does not assess legal risk, registrability or likelihood of confusion. Have an
              attorney review potential conflicts before filing.
            </p>

            {/*
              The design side of the same question. The text search above finds
              marks with similar WORDING; this finds marks drawn with the same
              elements, which is the half a filer with a logo cannot check any
              other way — no register can be searched by design code.
            */}
            <LogoSearch />
          </div>
        ) : null}

        {step === 5 ? (
          <div className="space-y-4">
            <SectionHeading
              title="Application preparation packet"
              hint="Review, download, then file manually."
            />

            {missing.length ? (
              <div className="rounded-md border border-warning/40 bg-warning/10 p-3">
                <p className="text-sm font-medium text-warning-foreground">
                  {missing.length} item{missing.length === 1 ? "" : "s"} still missing
                </p>
                <ul className="mt-2 space-y-1.5">
                  {missing.map((item) => (
                    <li
                      key={item.field}
                      className="text-xs leading-relaxed text-warning-foreground"
                    >
                      <span className="font-medium">{item.label}</span> — {item.why}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="rounded-md border border-positive/30 bg-positive/10 p-3 text-sm text-positive-foreground">
                Every field this flow checks has an answer. An attorney should still review before
                anything is filed.
              </p>
            )}

            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {(
                [
                  ["Mark", draft.mark],
                  ["Mark type", draft.markType],
                  ["Design description", draft.designDescription],
                  ["Legal owner", draft.ownerName],
                  ["Entity type", draft.ownerType],
                  ["Domicile", draft.ownerDomicile],
                  [
                    "Contact",
                    [draft.contactName, draft.email, draft.phone].filter(Boolean).join(" · "),
                  ],
                  ["Goods & services", draft.goodsServices],
                  ["Class", draft.niceClass],
                  ["Basis", draft.basis === "use" ? "In use — §1(a)" : "Intent to use — §1(b)"],
                  ["First use anywhere", draft.firstUseAnywhere],
                  ["First use in commerce", draft.firstUseInCommerce],
                  ["Specimen", draft.specimenDescription],
                  [
                    "Foreign filing",
                    draft.hasForeignFiling
                      ? [
                          draft.foreignJurisdiction,
                          draft.foreignApplicationNumber,
                          draft.foreignFilingDate,
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : "None claimed",
                  ],
                  [
                    "Representation",
                    draft.isRepresented
                      ? [draft.attorneyName, draft.attorneyFirm, draft.attorneyBarState]
                          .filter(Boolean)
                          .join(" · ")
                      : "Not represented",
                  ],
                ] as const
              ).map(([key, value]) => (
                <div key={key} className="border-b border-border py-1.5">
                  <dt className="label-eyebrow">{key}</dt>
                  <dd className="mt-0.5 break-words text-sm text-foreground">{value || "—"}</dd>
                </div>
              ))}
            </dl>

            <p className="rounded-md border border-border bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
              <strong className="font-semibold text-foreground">
                How filing actually happens.
              </strong>{" "}
              You or your attorney log in to the USPTO Trademark Center yourselves, re-enter and
              review every value, sign the declaration under penalty of perjury, pay the government
              filing fee and submit. prop has no USPTO account, no form automation, no signature
              capability and no payment handling, and it does not refer you to attorneys.
            </p>

            <div className="flex flex-wrap gap-2">
              <Button onClick={downloadPacket}>Download packet</Button>
              <Button asChild variant="outline">
                <a href="https://www.uspto.gov/trademarks/apply" target="_blank" rel="noreferrer">
                  Continue to USPTO
                </a>
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  toast("Ready for your attorney", {
                    description:
                      "Download the packet and send it to an attorney you choose. prop does not submit anything and does not maintain an attorney marketplace.",
                  })
                }
              >
                Continue with an attorney
              </Button>
            </div>
          </div>
        ) : null}

        <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
          >
            Back
          </Button>
          <Button
            size="sm"
            onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            disabled={step === STEPS.length - 1}
          >
            Continue
          </Button>
        </div>
      </Panel>
    </AppShell>
  );
}
