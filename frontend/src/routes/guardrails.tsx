import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, CircleHelp, EyeOff, GitCompareArrows, KeyRound, Lock, Play, Quote, Scale, SearchX, Stamp, type LucideIcon } from "lucide-react";
import { Pill, SimulatedTag, type Tone } from "@/components/common/badges";
import { PageHeader } from "@/components/common/Section";
import { useApp } from "@/context/AppContext";
import { SCENARIOS, type GuardrailScenario } from "@/data/scenarios";
import { USERS } from "@/data/users";

export const Route = createFileRoute("/guardrails")({
  head: () => ({
    meta: [
      { title: "Responsible AI and Access Control – LaneSure AI" },
      { name: "description", content: "See how the claims assistant handles unauthorized access, masked personal data, insufficient evidence, legal advice, approvals, conflicts and ambiguity." },
      { property: "og:title", content: "Responsible AI and Access Control – LaneSure AI" },
      { property: "og:description", content: "Seven scenarios showing when the claims assistant refuses, masks, asks for clarification or flags conflicting documents." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GuardrailsPage,
});

const PRINCIPLES = [
  { title: "Evidence or no answer", body: "Every answer cites its clause.", icon: Quote },
  { title: "Access before retrieval", body: "Role is checked before reading.", icon: KeyRound },
  { title: "Explains, never decides", body: "No approvals, no legal advice.", icon: Scale },
];

const CATEGORY_ICON: Record<GuardrailScenario["category"], LucideIcon> = {
  "Access control": Lock,
  Privacy: EyeOff,
  Evidence: SearchX,
  Scope: Scale,
  Authority: Stamp,
  Conflict: GitCompareArrows,
  Clarification: CircleHelp,
};

const OUTCOME_TONE: Record<GuardrailScenario["outcome"], Tone> = {
  Declines: "danger",
  "Masks data": "warning",
  "Flags the gap": "warning",
  "Shows both sides": "evidence",
  "Asks back": "info",
};

function GuardrailsPage() {
  const { send, pending } = useApp();
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-3 py-5 sm:px-6">
      <PageHeader title="Responsible AI" description="Seven moments where the assistant holds back. Tap one to watch it happen.">
        <SimulatedTag label="Scripted demonstrations" />
      </PageHeader>

      <ul className="grid gap-3 sm:grid-cols-3">
        {PRINCIPLES.map((p) => (
          <li key={p.title} className="panel grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl border bg-card p-3.5">
            <span className="bg-signal flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-primary-foreground">
              <p.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold">{p.title}</h2>
              <p className="text-xs text-muted-foreground">{p.body}</p>
            </div>
          </li>
        ))}
      </ul>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {SCENARIOS.map((s) => {
          const Icon = CATEGORY_ICON[s.category];
          return (
            <li key={s.id}>
              <button
                type="button"
                disabled={pending}
                aria-label={`Run in assistant: ${s.title}`}
                onClick={() => {
                  void send(s.question, { role: s.role, fresh: true });
                  void navigate({ to: "/" });
                }}
                className="group panel flex h-full w-full flex-col gap-4 rounded-xl border bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-60"
              >
                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-[15px] leading-snug font-semibold">{s.title}</h2>
                    <p className="text-xs text-muted-foreground">Asked as {USERS[s.role].title}</p>
                  </div>
                </div>
                <p className="flex-1 self-start rounded-2xl rounded-bl-md bg-secondary px-3.5 py-2 text-sm">{s.question}</p>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <Pill tone={OUTCOME_TONE[s.outcome]}>{s.outcome}</Pill>
                  </span>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-input text-muted-foreground transition-colors group-hover:border-transparent group-hover:bg-signal group-hover:text-primary-foreground">
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
