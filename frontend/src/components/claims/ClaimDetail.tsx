import { Link } from "@tanstack/react-router";
import { ArrowLeft, Check, EyeOff, Lock, MessagesSquare } from "lucide-react";
import { CalculationBreakdown } from "@/components/assistant/CalculationBreakdown";
import { ClaimStatusPill, DocStatusPill, Pill, SimulatedTag, type Tone } from "@/components/common/badges";
import { DocTypeIcon } from "@/components/common/DocTypeIcon";
import { Field, Fields, Section } from "@/components/common/Section";
import { Button } from "@/components/ui/button";
import { useApp } from "@/context/AppContext";
import { canViewFraud, maskAddress, maskEmail, maskId, maskPhone, seesMaskedPii } from "@/lib/access";
import { AUTHORITY_LIMITS, MATERIAL_LABEL, calculateSettlement, requiredApprover } from "@/lib/claimCalc";
import { fmtDate, fmtDateTime, inr } from "@/lib/format";
import { listDocuments } from "@/services/api";
import type { Claim } from "@/types";
import { cn } from "@/lib/utils";

const ADDON_TONE: Record<Claim["policy"]["addOns"][number]["status"], Tone> = { Active: "success", "Not opted": "neutral", Exhausted: "warning" };
const SEVERITY_TONE: Record<Claim["fraud"]["indicators"][number]["severity"], Tone> = { info: "neutral", watch: "warning", alert: "danger" };

export function ClaimDetail({ claim }: { claim: Claim }) {
  const { user, role, setFocusClaim } = useApp();
  const calc = calculateSettlement(claim);
  const masked = seesMaskedPii(role);
  const approver = requiredApprover(calc.payable);
  const i = claim.insured;
  const docs = listDocuments(user).filter((d) => d.claimId === claim.id || d.id === `DOC-PW-${claim.policy.wordingVersion}`);

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 py-5 sm:px-6">
      <Link to="/claims" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All claims
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="num text-xl font-semibold tracking-tight sm:text-2xl">{claim.id}</h1>
            <ClaimStatusPill status={claim.status} />
            <SimulatedTag label="Synthetic record" />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {claim.vehicle.make} {claim.vehicle.model} · <span className="num">{claim.vehicle.regNo}</span> · {claim.city} · handled by {claim.handler}
          </p>
        </div>
        <Button asChild className="gap-2 self-start">
          <Link to="/" onClick={() => setFocusClaim(claim.id)}>
            <MessagesSquare className="h-4 w-4" aria-hidden="true" />
            Ask about this claim
          </Link>
        </Button>
      </div>

      <Section title="Claim status">
        <ol className="grid gap-3 sm:grid-cols-5">
          {claim.timeline.map((t, idx) => (
            <li key={t.label} className="flex items-start gap-2 sm:flex-col">
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs",
                  t.done ? "border-transparent bg-success text-primary-foreground" : "num border-input text-muted-foreground",
                )}
              >
                {t.done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : idx + 1}
              </span>
              <span className="min-w-0">
                <span className={cn("block text-sm", t.done ? "font-medium" : "text-muted-foreground")}>{t.label}</span>
                <span className="num block text-xs text-muted-foreground">{t.done ? fmtDate(t.date) : "Pending"}</span>
              </span>
            </li>
          ))}
        </ol>
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Claim and accident details">
          <Fields>
            <Field label="Reported on" mono>{fmtDateTime(claim.reportedAt)}</Field>
            <Field label="Date and time of loss" mono>{fmtDate(claim.accident.date)}, {claim.accident.time}</Field>
            <Field label="Location" wide>{claim.accident.location}</Field>
            <Field label="Description" wide>{claim.accident.description}</Field>
            <Field label="Driver">{claim.accident.driver}</Field>
            <Field label="Third party involved">{claim.accident.thirdPartyInvolved ? "Yes" : "No"}</Field>
            <Field label="Police report">{claim.accident.firNo ?? "None filed"}</Field>
            <Field label="Surveyor">{claim.accident.surveyor}</Field>
            <Field label="Repairer" wide>{claim.accident.garage}</Field>
          </Fields>
        </Section>

        <div className="space-y-4">
          <Section title="Policy information" aside={<Pill tone="info">Wording {claim.policy.wordingVersion}</Pill>}>
            <Fields>
              <Field label="Policy number" mono>{claim.policy.number}</Field>
              <Field label="Product">{claim.policy.product}</Field>
              <Field label="Period of insurance" mono>{fmtDate(claim.policy.periodFrom)} – {fmtDate(claim.policy.periodTo)}</Field>
              <Field label="Insured declared value" mono>{inr(claim.policy.idv)}</Field>
              <Field label="No-claim bonus" mono>{claim.policy.ncbPercent}%</Field>
              <Field label="Compulsory deductible" mono>{inr(claim.policy.compulsoryDeductible)}</Field>
            </Fields>
          </Section>

          <Section title="Vehicle details">
            <Fields>
              <Field label="Make and model">{claim.vehicle.make} {claim.vehicle.model} {claim.vehicle.variant}</Field>
              <Field label="Registration" mono>{claim.vehicle.regNo}</Field>
              <Field label="Registered on" mono>{fmtDate(claim.vehicle.registeredOn)}</Field>
              <Field label="Age at loss" mono>{calc.vehicleAgeMonths} months</Field>
              <Field label="Engine" mono>{claim.vehicle.engineCc} cc · {claim.vehicle.fuel}</Field>
              <Field label="Chassis number" mono>{claim.vehicle.chassisNo}</Field>
            </Fields>
          </Section>
        </div>
      </div>

      <Section
        title="Policyholder"
        aside={
          masked ? (
            <Pill tone="warning">
              <EyeOff className="h-3 w-3" aria-hidden="true" />
              Masked for your role
            </Pill>
          ) : null
        }
      >
        <Fields>
          <Field label="Name">{i.name}</Field>
          <Field label="Mobile" mono>{masked ? maskPhone(i.phone) : i.phone}</Field>
          <Field label="Email" mono>{masked ? maskEmail(i.email) : i.email}</Field>
          <Field label="PAN" mono>{masked ? maskId(i.pan) : i.pan}</Field>
          <Field label="Bank account" mono>{masked ? maskId(i.bankAccount) : i.bankAccount}</Field>
          <Field label="Address">{masked ? maskAddress(i.address) : i.address}</Field>
        </Fields>
        {masked ? <p className="mt-3 text-xs text-muted-foreground">Full values are available to Claims Managers for verification and payment only.</p> : null}
      </Section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Section title="Claim items">
          <div className="-mx-4 overflow-x-auto px-4">
            <table className="w-full min-w-[30rem] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Part</th>
                  <th className="px-3 py-2 font-medium">Material</th>
                  <th className="px-3 py-2 text-right font-medium">Amount</th>
                  <th className="px-3 py-2 text-right font-medium">Dep.</th>
                  <th className="py-2 pl-3 text-right font-medium">Net</th>
                </tr>
              </thead>
              <tbody>
                {claim.items.map((it, idx) => {
                  const dep = calc.lines.find((l) => l.key === "depreciation")?.details[idx];
                  return (
                    <tr key={it.id} className="border-b align-top last:border-b-0">
                      <td className="py-2 pr-3">
                        {it.description}
                        <span className="num block text-xs text-muted-foreground">{it.partNo}</span>
                        {it.note ? <span className="mt-0.5 block text-xs text-evidence-foreground">{it.note}</span> : null}
                      </td>
                      <td className="px-3 py-2">{MATERIAL_LABEL[it.material]}</td>
                      <td className="num px-3 py-2 text-right">{inr(it.amount)}</td>
                      <td className="num px-3 py-2 text-right">
                        {dep?.rate ?? "0%"}
                        <span className="block text-xs text-muted-foreground">{inr(dep?.amount ?? 0)}</span>
                      </td>
                      <td className="num py-2 pl-3 text-right">{inr(it.amount - (dep?.amount ?? 0))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <h3 className="mt-4 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Labour</h3>
          <ul className="mt-1 divide-y text-sm">
            {claim.labour.map((l) => (
              <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-1.5">
                <span>{l.description}</span>
                <span className="num">{inr(l.amount)}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Applicable add-ons">
          <ul className="space-y-3">
            {claim.policy.addOns.map((a) => (
              <li key={a.code}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <span className="text-sm font-medium">
                    {a.name} <span className="num text-xs font-normal text-muted-foreground">{a.code}</span>
                  </span>
                  <Pill tone={ADDON_TONE[a.status]}>{a.status}</Pill>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{a.note}</p>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Section title="Settlement calculation" aside={<Pill tone={claim.settlement.status === "Paid" ? "success" : "neutral"}>{claim.settlement.status}</Pill>}>
          {claim.settlement.status === "Not started" ? (
            <p className="mb-3 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
              Indicative only: the survey is not complete, so these amounts come from the garage estimate.
            </p>
          ) : null}
          <CalculationBreakdown calc={calc} />
          <div className="mt-4">
            <Fields>
              <Field label="Settlement mode">{claim.settlement.mode}</Field>
              <Field label="Paid on" mono>{fmtDate(claim.settlement.paidOn)}</Field>
              <Field label="Payment reference" mono>{claim.settlement.reference ?? "—"}</Field>
            </Fields>
          </div>
        </Section>

        <div className="space-y-4">
          <Section title="Approval requirements" aside={<Pill tone={claim.approval.status === "Approved" ? "success" : claim.approval.status === "Pending" ? "warning" : "neutral"}>{claim.approval.status}</Pill>}>
            <p className="text-sm">
              A payable amount of <span className="num font-medium">{inr(calc.payable)}</span> needs approval by a <span className="font-medium">{approver}</span>.
            </p>
            {role !== "customer" ? (
              <ul className="mt-3 space-y-1.5">
                {AUTHORITY_LIMITS.map((l, idx) => {
                  const prev = idx > 0 ? (AUTHORITY_LIMITS[idx - 1]?.upTo ?? 0) : 0;
                  const isRequired = l.role === approver;
                  return (
                    <li
                      key={l.role}
                      className={cn("grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-md border px-3 py-2 text-sm", isRequired && "border-primary bg-accent")}
                    >
                      <span className={cn(isRequired && "font-medium")}>{l.role}</span>
                      <span className="num text-xs text-muted-foreground">
                        {Number.isFinite(l.upTo) ? `${prev > 0 ? `above ${inr(prev)}, ` : ""}up to ${inr(l.upTo)}` : `above ${inr(prev)}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <div className="mt-3">
              <Fields>
                <Field label="Approver">{claim.approval.approver ?? "Not yet decided"}</Field>
                <Field label="Decided on" mono>{fmtDate(claim.approval.decidedOn)}</Field>
                <Field label="Note" wide>{claim.approval.note}</Field>
              </Fields>
            </div>
          </Section>

          {role !== "customer" ? (
            <Section title="Fraud indicators and SIU findings" aside={canViewFraud(role) ? <Pill tone={claim.fraud.band === "High" ? "danger" : claim.fraud.band === "Medium" ? "warning" : "success"}>{claim.fraud.band} risk</Pill> : null}>
              {canViewFraud(role) ? (
                <div className="space-y-3">
                  <p className="flex flex-wrap items-baseline gap-2">
                    <span className="num text-2xl font-semibold">{claim.fraud.score}</span>
                    <span className="text-xs text-muted-foreground">/ 100 rule-based score</span>
                    <SimulatedTag label="Simulated score" />
                  </p>
                  <ul className="space-y-1.5">
                    {claim.fraud.indicators.map((ind) => (
                      <li key={ind.label} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 text-sm">
                        <Pill tone={SEVERITY_TONE[ind.severity]} className="capitalize">{ind.severity}</Pill>
                        <span>{ind.label}</span>
                      </li>
                    ))}
                  </ul>
                  <Fields>
                    <Field label="SIU status">{claim.fraud.siu.status}</Field>
                    <Field label="SIU officer">{claim.fraud.siu.officer ?? "—"}</Field>
                    <Field label="Finding" wide>{claim.fraud.siu.finding ?? "No SIU finding recorded."}</Field>
                  </Fields>
                </div>
              ) : (
                <div className="flex items-start gap-3 rounded-md bg-secondary p-3">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm text-muted-foreground">
                    Restricted to Claims Managers. Fraud scores and SIU findings are not shown to Claims Executives. Ask your Claims Manager to review this claim.
                  </p>
                </div>
              )}
            </Section>
          ) : null}

          <Section title="Linked evidence">
            {docs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No documents are linked to this claim in the prototype data.</p>
            ) : (
              <ul className="divide-y">
                {docs.map((d) => (
                  <li key={d.id}>
                    <Link to="/documents" search={{ doc: d.id }} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 py-2 text-sm hover:text-primary">
                      <DocTypeIcon type={d.type} className="h-4 w-4 text-muted-foreground" />
                      <span className="truncate">{d.title}</span>
                      <DocStatusPill status={d.approvalStatus} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
