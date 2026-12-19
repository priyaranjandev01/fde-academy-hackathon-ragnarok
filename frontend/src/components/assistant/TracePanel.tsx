import type { ReactNode } from "react";
import { Ban, Check, EyeOff, Lock } from "lucide-react";
import { Pill, SimulatedTag, type Tone } from "@/components/common/badges";
import type { Trace } from "@/types";

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h4>
      <div className="mt-2">{children}</div>
    </section>
  );
}

const OUTCOME: Record<Trace["accessChecks"][number]["outcome"], { tone: Tone; label: string; icon: typeof Check }> = {
  passed: { tone: "success", label: "Passed", icon: Check },
  blocked: { tone: "danger", label: "Blocked", icon: Ban },
  masked: { tone: "warning", label: "Masked", icon: EyeOff },
  withheld: { tone: "warning", label: "Withheld", icon: Lock },
};

export function TracePanel({ trace }: { trace: Trace }) {
  const max = Math.max(...trace.stages.map((s) => s.ms), 1);
  return (
    <div className="space-y-5">
      <p className="rounded-md bg-secondary px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        This view lists what the system did and what it relied on. It does not show model reasoning.
      </p>

      <Block title="Detected intent">
        <p className="text-sm font-medium">{trace.intent}</p>
      </Block>

      <Block title="Applicable policy version">
        {trace.policyVersion ? <Pill tone="info">Policy wording {trace.policyVersion}</Pill> : <p className="text-sm text-muted-foreground">Not claim-specific</p>}
      </Block>

      <Block title="Data sources consulted">
        {trace.dataSources.length > 0 ? (
          <ul className="space-y-1.5">
            {trace.dataSources.map((d) => (
              <li key={d.name + d.detail} className="text-sm">
                <span className="font-medium">{d.name}</span> <span className="text-xs text-muted-foreground">({d.kind})</span>
                <span className="block text-xs text-muted-foreground">{d.detail}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">None. The request was stopped before retrieval.</p>
        )}
      </Block>

      <Block title={`Evidence retrieved (${trace.evidence.length})`}>
        {trace.evidence.length > 0 ? (
          <ul className="space-y-1">
            {trace.evidence.map((e, i) => (
              <li key={`${e.label}-${e.clause}`} className="flex items-start gap-2 text-sm">
                <span className="num mt-0.5 text-xs text-muted-foreground">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  {e.label} <span className="num text-xs text-evidence-foreground">· {e.clause}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No passages were used.</p>
        )}
      </Block>

      <Block title="Business rules applied">
        {trace.rules.length > 0 ? (
          <ul className="space-y-1.5">
            {trace.rules.map((r) => (
              <li key={r.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 text-sm">
                <span className="num rounded bg-secondary px-1.5 py-0.5 text-[11px]">{r.id}</span>
                <span>{r.description}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No calculation or business rule was needed.</p>
        )}
      </Block>

      <Block title="Access checks performed">
        <ul className="space-y-1.5">
          {trace.accessChecks.map((c) => {
            const o = OUTCOME[c.outcome];
            return (
              <li key={c.check} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 text-sm">
                <span>{c.check}</span>
                <Pill tone={o.tone}>
                  <o.icon className="h-3 w-3" aria-hidden="true" />
                  {o.label}
                </Pill>
              </li>
            );
          })}
        </ul>
      </Block>

      <Block title="Response latency">
        <div className="flex items-center gap-2">
          <span className="num text-sm font-medium">{trace.latencyMs} ms</span>
          {trace.simulated ? <SimulatedTag label="Simulated timing" /> : null}
        </div>
        <ul className="mt-2 space-y-1.5">
          {trace.stages.map((s) => (
            <li key={s.name} className="grid grid-cols-[7.5rem_minmax(0,1fr)_3.5rem] items-center gap-2 text-xs">
              <span className="text-muted-foreground">{s.name}</span>
              <span className="h-1.5 overflow-hidden rounded-full bg-secondary">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(4, (s.ms / max) * 100)}%` }} />
              </span>
              <span className="num text-right">{s.ms} ms</span>
            </li>
          ))}
        </ul>
        <p className="num mt-3 text-[11px] text-muted-foreground">Request {trace.requestId}</p>
      </Block>
    </div>
  );
}
