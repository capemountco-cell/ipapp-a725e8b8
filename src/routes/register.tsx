import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/prop/AppShell";
import { BackLink, DemoBadge, Panel, SectionHeading } from "@/components/prop/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { emptyRegistrationDraft, type RegistrationDraft } from "@/domain/types";
import { demoAssets } from "@/domain/demo-data";
import { downloadFile } from "@/services/export";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Register a trademark — prop" },
      {
        name: "description",
        content:
          "Prepare a trademark application packet with prop: mark, owner, goods and services, basis of use, specimen and preliminary research. You file and sign manually.",
      },
      { property: "og:title", content: "Register a trademark — prop" },
      { property: "og:description", content: "An assisted preparation flow that ends with a packet you take to USPTO or an attorney." },
    ],
  }),
  component: RegisterPage,
});

const STEPS = ["Mark", "Owner", "Goods & use", "Preliminary research", "Packet"] as const;

function RegisterPage() {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<RegistrationDraft>(emptyRegistrationDraft);
  const set = (patch: Partial<RegistrationDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const similar = useMemo(() => {
    const q = draft.mark.trim().toLowerCase();
    if (q.length < 2) return [];
    return demoAssets
      .filter((a) => a.type === "trademark")
      .filter((a) => a.title.toLowerCase().includes(q) || q.includes(a.title.toLowerCase()))
      .slice(0, 5);
  }, [draft.mark]);

  const canAdvance =
    (step === 0 && draft.mark.trim().length > 0) ||
    (step === 1 && draft.ownerName.trim().length > 0) ||
    (step === 2 && draft.goodsServices.trim().length > 0) ||
    step >= 3;

  function downloadPacket() {
    const lines = [
      "prop — TRADEMARK APPLICATION PREPARATION PACKET (DEMO)",
      "",
      "This packet is preparation material only. prop does not file, sign, pay for,",
      "or submit anything on your behalf. You or your attorney must log in to USPTO,",
      "sign, pay the government fee and submit the application manually.",
      "",
      `Proposed mark: ${draft.mark}`,
      `Mark type: ${draft.markType}`,
      `Owner: ${draft.ownerName} (${draft.ownerType})`,
      `Owner state / country: ${draft.ownerState || "—"}`,
      `Goods & services: ${draft.goodsServices}`,
      `Suggested class: ${draft.niceClass || "—"}`,
      `Filing basis: ${draft.basis === "use" ? "Current use in commerce (1(a))" : "Intent to use (1(b))"}`,
      `First use date: ${draft.firstUseDate || "n/a"}`,
      `Specimen: ${draft.specimenDescription || "—"}`,
      `Contact email: ${draft.email || "—"}`,
      "",
      "Preliminary research summary (demo dataset):",
      similar.length
        ? similar.map((a) => `  · ${a.title} — ${a.status}, ${a.jurisdiction}, filed ${a.filingDate}`).join("\n")
        : "  · No similar demo records found. This is not a clearance search.",
      "",
      `Prepared ${new Date().toISOString()}`,
    ];
    downloadFile("prop-trademark-packet-demo.txt", lines.join("\n"), "text/plain;charset=utf-8");
    toast.success("Packet downloaded");
  }

  return (
    <AppShell>
      <BackLink to="/" label="Back to research" />
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">Register a trademark</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            A concise assisted preparation flow. prop prepares the packet; you or your attorney manually log in, sign, pay
            the government fee and submit. No payment, signature or filing automation.
          </p>
        </div>
        <DemoBadge />
      </div>

      <ol className="mt-5 flex flex-wrap gap-1.5">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => setStep(i)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                i === step
                  ? "border-primary bg-accent text-accent-foreground"
                  : i < step
                    ? "border-border bg-card text-foreground"
                    : "border-border bg-surface text-muted-foreground"
              }`}
            >
              {i + 1}. {label}
            </button>
          </li>
        ))}
      </ol>

      <Panel className="mt-4">
        {step === 0 ? (
          <div className="space-y-4">
            <SectionHeading title="Proposed mark" hint="Exactly as you intend to use it in commerce." />
            <div>
              <Label htmlFor="mark">Mark</Label>
              <Input id="mark" value={draft.mark} onChange={(e) => set({ mark: e.target.value })} placeholder="e.g. NORTHBOUND" className="mt-1" />
            </div>
            <div>
              <Label>Mark type</Label>
              <Select value={draft.markType} onValueChange={(v) => set({ markType: v as RegistrationDraft["markType"] })}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="standard-character">Standard character (word only)</SelectItem>
                  <SelectItem value="design">Design / logo</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-4">
            <SectionHeading title="Owner" hint="The legal person or entity that will own the registration." />
            <div>
              <Label htmlFor="owner">Owner name</Label>
              <Input id="owner" value={draft.ownerName} onChange={(e) => set({ ownerName: e.target.value })} placeholder="Legal name" className="mt-1" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Owner type</Label>
                <Select value={draft.ownerType} onValueChange={(v) => set({ ownerType: v as RegistrationDraft["ownerType"] })}>
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="individual">Individual</SelectItem>
                    <SelectItem value="llc">LLC</SelectItem>
                    <SelectItem value="corporation">Corporation</SelectItem>
                    <SelectItem value="partnership">Partnership</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="state">State / country of formation</Label>
                <Input id="state" value={draft.ownerState} onChange={(e) => set({ ownerState: e.target.value })} placeholder="Delaware, US" className="mt-1" />
              </div>
            </div>
            <div>
              <Label htmlFor="email">Contact email</Label>
              <Input id="email" type="email" value={draft.email} onChange={(e) => set({ email: e.target.value })} placeholder="you@company.com" className="mt-1" />
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <SectionHeading title="Goods, services and use" hint="Describe what the mark is used on, and whether you are using it yet." />
            <div>
              <Label htmlFor="goods">Goods &amp; services</Label>
              <Textarea
                id="goods"
                value={draft.goodsServices}
                onChange={(e) => set({ goodsServices: e.target.value })}
                placeholder="e.g. Downloadable mobile application software for tracking shipments"
                className="mt-1 min-h-24"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="class">Suggested class (optional)</Label>
                <Input id="class" value={draft.niceClass} onChange={(e) => set({ niceClass: e.target.value })} placeholder="009" className="mt-1" />
              </div>
              <div>
                <Label>Filing basis</Label>
                <Select value={draft.basis} onValueChange={(v) => set({ basis: v as RegistrationDraft["basis"] })}>
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="use">Currently in use in commerce</SelectItem>
                    <SelectItem value="intent">Intent to use</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {draft.basis === "use" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="firstuse">Date of first use</Label>
                  <Input id="firstuse" type="date" value={draft.firstUseDate} onChange={(e) => set({ firstUseDate: e.target.value })} className="mt-1" />
                </div>
                <div>
                  <Label htmlFor="specimen">Specimen description</Label>
                  <Input
                    id="specimen"
                    value={draft.specimenDescription}
                    onChange={(e) => set({ specimenDescription: e.target.value })}
                    placeholder="Screenshot of product page showing the mark"
                    className="mt-1"
                  />
                </div>
              </div>
            ) : (
              <p className="rounded-md bg-surface p-3 text-xs text-muted-foreground">
                With an intent-to-use basis you file a specimen later, after the mark is in use.
              </p>
            )}
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <SectionHeading
              title="Preliminary research summary"
              hint="Prepared from the seeded demo dataset. This is not a legal clearance search or an opinion."
            />
            {draft.mark.trim().length < 2 ? (
              <p className="text-sm text-muted-foreground">Enter a proposed mark in step 1 to see similar demo records.</p>
            ) : similar.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No similar records found for “{draft.mark}” in the demo dataset. A live search would cover the full register.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {similar.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <Link to="/asset/$assetId" params={{ assetId: a.id }} className="truncate text-foreground hover:text-primary hover:underline">
                      {a.title}
                    </Link>
                    <span className="num shrink-0 text-xs text-muted-foreground">
                      {a.status} · {a.jurisdiction}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-warning-foreground">
              prop does not assess legal risk or likelihood of confusion. Have an attorney review conflicts before filing.
            </p>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-4">
            <SectionHeading title="Application preparation packet" hint="Review, download, then file manually." />
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {[
                ["Mark", draft.mark || "—"],
                ["Mark type", draft.markType],
                ["Owner", draft.ownerName || "—"],
                ["Owner type", draft.ownerType],
                ["Formation", draft.ownerState || "—"],
                ["Goods & services", draft.goodsServices || "—"],
                ["Class", draft.niceClass || "—"],
                ["Basis", draft.basis === "use" ? "In use (1(a))" : "Intent to use (1(b))"],
                ["First use", draft.firstUseDate || "n/a"],
                ["Specimen", draft.specimenDescription || "—"],
                ["Contact", draft.email || "—"],
              ].map(([k, v]) => (
                <div key={k} className="border-b border-border py-1.5">
                  <dt className="label-eyebrow">{k}</dt>
                  <dd className="mt-0.5 text-sm text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="rounded-md border border-border bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
              You or your attorney manually log in to USPTO, sign the declaration, pay the government filing fee and submit
              the application. prop does not handle payment, signatures, or submission, and this packet is not legal advice.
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
                  toast("Attorney handoff prepared", {
                    description: "Download the packet and send it to your attorney — prop does not submit anything for you.",
                  })
                }
              >
                Continue with an attorney
              </Button>
            </div>
          </div>
        ) : null}

        <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
          <Button variant="ghost" size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
            Back
          </Button>
          <Button
            size="sm"
            onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            disabled={step === STEPS.length - 1 || !canAdvance}
          >
            Continue
          </Button>
        </div>
      </Panel>
    </AppShell>
  );
}
