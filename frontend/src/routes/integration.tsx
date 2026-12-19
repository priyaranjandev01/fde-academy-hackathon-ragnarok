import { createFileRoute } from "@tanstack/react-router";
import { Pill } from "@/components/common/badges";
import { PageHeader, Section } from "@/components/common/Section";
import { REFERENCE_CLAIM_ID } from "@/data/claims";
import { USERS } from "@/data/users";
import { apiConfig, toWireRequest } from "@/services/api";
import { mockAsk } from "@/services/mockEngine";
import type { AskRequest } from "@/types";

export const Route = createFileRoute("/integration")({
  head: () => ({
    meta: [
      { title: "API Contract – LaneSure AI" },
      { name: "description", content: "The POST /ask request and response contract this prototype expects from the FastAPI backend, and where to switch from mock to live." },
      { property: "og:title", content: "API Contract – LaneSure AI" },
      { property: "og:description", content: "POST /ask request and response contract for connecting the LaneSure AI interface to a FastAPI backend." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: IntegrationPage,
});

const EXAMPLE: AskRequest = {
  question: `Calculate the payable amount for claim ${REFERENCE_CLAIM_ID}.`,
  role: "executive",
  userId: USERS.executive.id,
  claimId: REFERENCE_CLAIM_ID,
  conversationId: "conv-1",
};

const EXTENSIONS = [
  ["kind", "answer | refusal | clarification | insufficient"],
  ["explanation", "Supporting explanation shown under the direct answer"],
  ["policyVersion", "Governing policy wording version, e.g. V4"],
  ["calculation", "Itemised lines with clause, derivation and per-item details"],
  ["refusal", "category, reason and nextSteps when refused is true"],
  ["missingEvidence", "List of documents or facts that were not found"],
  ["clarificationOptions", "Suggested rephrasings for ambiguous questions"],
  ["conflict", "Conflicting passages, which one prevails and why"],
  ["maskedFields", "Names of personal data fields masked for the role"],
  ["followUps", "Suggested follow-up questions"],
  ["trace", "Intent, data sources, rules, access checks, stage timings"],
] as const;

const STEPS = [
  { title: "One service file", detail: "src/services/api.ts" },
  { title: "Set the backend address", detail: "VITE_API_BASE_URL" },
  { title: "Four required fields", detail: "answer · value · sources · refused" },
  { title: "Secure it on the server", detail: "CORS + role and claim checks" },
];

function Code({ children }: { children: string }) {
  return <pre className="num overflow-x-auto rounded-md bg-sidebar p-3 text-xs leading-relaxed text-sidebar-foreground">{children}</pre>;
}

function IntegrationPage() {
  const answer = mockAsk(EXAMPLE);
  const core = {
    answer: answer.answer,
    value: answer.value,
    sources: answer.sources.slice(0, 2).map((s) => ({ docId: s.docId, title: s.title, clause: s.clause, section: s.section, excerpt: `${s.excerpt.slice(0, 70)}…` })),
    refused: answer.refused,
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-3 py-5 sm:px-6">
      <PageHeader title="API contract" description="What this interface sends to, and expects from, the FastAPI backend.">
      <Pill tone={apiConfig.mode === "live" ? "success" : "warning"}>{apiConfig.mode === "live" ? `Live: ${apiConfig.baseUrl}` : "Backend not configured"}</Pill>
      </PageHeader>

      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Switching from mock to live">
        {STEPS.map((s, i) => (
          <li key={s.title} className="panel rounded-xl border bg-card p-4">
            <span className="num text-signal text-2xl font-semibold">{String(i + 1).padStart(2, "0")}</span>
            <h2 className="mt-2 text-sm font-semibold">{s.title}</h2>
            <p className="num mt-1 text-xs break-words text-muted-foreground">{s.detail}</p>
          </li>
        ))}
      </ol>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Request: POST /ask">
          <Code>{JSON.stringify(toWireRequest(EXAMPLE), null, 2)}</Code>
        </Section>
        <Section title="Response: required fields">
          <Code>{JSON.stringify(core, null, 2)}</Code>
        </Section>
      </div>

      <Section title="Optional response fields the interface understands">
        <dl className="divide-y text-sm">
          {EXTENSIONS.map(([name, description]) => (
            <div key={name} className="grid grid-cols-1 gap-1 py-2 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4">
              <dt className="num font-medium">{name}</dt>
              <dd className="text-muted-foreground">{description}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          Type definitions are in <span className="num">src/types/index.ts</span> (AssistantAnswer). Sources may be plain strings or objects; both are accepted.
        </p>
      </Section>
    </div>
  );
}
