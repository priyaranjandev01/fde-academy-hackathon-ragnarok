import { createFileRoute, Link } from "@tanstack/react-router";
import { Lock, Search, SearchX } from "lucide-react";
import { ClaimStatusPill, SimulatedTag } from "@/components/common/badges";
import { PageHeader } from "@/components/common/Section";
import { Input } from "@/components/ui/input";
import { useApp } from "@/context/AppContext";
import { calculateSettlement } from "@/lib/claimCalc";
import { fmtDate, inr } from "@/lib/format";
import { listClaims, lookupClaim } from "@/services/api";

export const Route = createFileRoute("/claims/")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const q = search["q"];
    return typeof q === "string" && q.length > 0 ? { q } : {};
  },
  head: () => ({
    meta: [
      { title: "Claim Investigation – LaneSure AI" },
      { name: "description", content: "Search motor claims by claim ID and inspect policy, vehicle, accident, settlement and approval details." },
      { property: "og:title", content: "Claim Investigation – LaneSure AI" },
      { property: "og:description", content: "Search motor claims by claim ID and inspect policy, vehicle, accident, settlement and approval details." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ClaimsPage,
});

function ClaimsPage() {
  const { user, role } = useApp();
  const { q } = Route.useSearch();
  const navigate = Route.useNavigate();
  const term = (q ?? "").trim().toLowerCase();
  const all = listClaims(user);
  const results = term
    ? all.filter((c) => [c.id, c.vehicle.regNo, c.insured.name, c.city].some((v) => v.toLowerCase().includes(term)))
    : all;
  const exact = term ? lookupClaim(term, user) : null;

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-3 py-5 sm:px-6">
      <PageHeader
        title="Claim investigation"
        description={
          role === "customer"
            ? "Your claims with LaneSure. Open one to see its status, items and how the payable amount was worked out."
            : "Search by claim ID to inspect the policy, vehicle, accident, items, settlement and approval requirements."
        }
      >
        <SimulatedTag label={`${all.length} synthetic claims`} />
      </PageHeader>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <label htmlFor="claim-search" className="sr-only">
          Search by claim ID
        </label>
        <Input
          id="claim-search"
          value={q ?? ""}
          onChange={(e) => {
            const value = e.target.value;
            void navigate({ to: ".", search: value ? { q: value } : {}, replace: true });
          }}
          placeholder="Search by claim ID, e.g. CL-26-0004802"
          className="num bg-card pl-9"
        />
      </div>

      {exact?.state === "forbidden" ? (
        <div className="flex items-start gap-3 rounded-lg border border-l-4 border-l-destructive bg-card p-4" role="alert">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-medium">You don't have access to this claim</p>
            <p className="mt-1 text-muted-foreground">It is not linked to your customer account. You can only view your own policies and claims.</p>
          </div>
        </div>
      ) : results.length === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed bg-card px-6 py-12 text-center">
          <SearchX className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium">No claim matches “{q}”</p>
          <p className="mt-1 text-sm text-muted-foreground">Check the ID format: CL-YY-NNNNNNN.</p>
        </div>
      ) : (
        <ul className="overflow-hidden rounded-lg border bg-card">
          <li className="hidden grid-cols-[11rem_minmax(0,1.4fr)_minmax(0,1fr)_7rem_9.5rem_7rem] gap-4 border-b bg-secondary px-4 py-2 text-xs font-medium text-muted-foreground lg:grid" aria-hidden="true">
            <span>Claim ID</span>
            <span>Policyholder and vehicle</span>
            <span>City</span>
            <span>Loss date</span>
            <span>Status</span>
            <span className="text-right">Payable</span>
          </li>
          {results.map((c) => (
            <li key={c.id} className="border-b last:border-b-0">
              <Link
                to="/claims/$claimId"
                params={{ claimId: c.id }}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 px-4 py-3 text-sm transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-hidden lg:grid-cols-[11rem_minmax(0,1.4fr)_minmax(0,1fr)_7rem_9.5rem_7rem] lg:items-center"
              >
                <span className="num font-medium text-primary">{c.id}</span>
                <span className="justify-self-end lg:order-5 lg:justify-self-start">
                  <ClaimStatusPill status={c.status} />
                </span>
                <span className="col-span-2 min-w-0 lg:col-span-1">
                  <span className="block truncate">{c.insured.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {c.vehicle.make} {c.vehicle.model} · <span className="num">{c.vehicle.regNo}</span>
                  </span>
                </span>
                <span className="text-xs text-muted-foreground lg:text-sm lg:text-foreground">{c.city}</span>
                <span className="num hidden text-sm lg:block">{fmtDate(c.accident.date)}</span>
                <span className="num justify-self-end lg:order-6">{inr(calculateSettlement(c).payable)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
