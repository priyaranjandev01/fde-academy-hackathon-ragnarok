import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Pill } from "@/components/common/badges";
import type { CalcLine, Calculation } from "@/types";
import { inr } from "@/lib/format";
import { cn } from "@/lib/utils";

const SIGN_LABEL: Record<CalcLine["sign"], string> = { "+": "+", "-": "−", "=": "=" };

function Amount({ line }: { line: CalcLine }) {
  return (
    <span className={cn("num text-sm", line.sign === "-" && "text-destructive", line.sign === "=" && "text-base font-semibold")}>
      {SIGN_LABEL[line.sign]} {inr(line.amount)}
    </span>
  );
}

/** Compact summary used inside an answer. */
export function CalculationSummary({ calc }: { calc: Calculation }) {
  return (
    <div className="overflow-hidden rounded-md border">
      <dl>
        {calc.lines.map((line) => (
          <div
            key={line.key}
            className={cn(
              "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2",
              line.sign === "=" ? "border-t-2 border-foreground/70 bg-secondary" : "border-b last:border-b-0",
            )}
          >
            <dt className={cn("flex min-w-0 flex-wrap items-center gap-2 text-sm", line.sign === "=" && "font-semibold")}>
              {line.label}
              {line.clause ? <Pill tone="evidence" className="num">{line.clause}</Pill> : null}
            </dt>
            <dd>
              <Amount line={line} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Full itemised view with the derivation of every line. */
export function CalculationBreakdown({ calc }: { calc: Calculation }) {
  const openable = calc.lines.filter((l) => l.sign !== "=");
  const total = calc.lines.find((l) => l.sign === "=");
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="num">{calc.claimId}</span>
        <Pill tone="info">Policy wording {calc.policyVersion}</Pill>
        {calc.clauses.map((c) => (
          <Pill key={c} tone="evidence" className="num">
            Clause {c}
          </Pill>
        ))}
      </div>
      <Accordion type="multiple" defaultValue={["depreciation"]} className="rounded-md border">
        {openable.map((line) => (
          <AccordionItem key={line.key} value={line.key} className="px-3">
            <AccordionTrigger className="gap-3 py-3 hover:no-underline">
              <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-left">
                <span className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium">
                  {line.label}
                  {line.clause ? <Pill tone="evidence" className="num">{line.clause}</Pill> : null}
                </span>
                <Amount line={line} />
              </span>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 pb-4">
              <p className="text-sm text-muted-foreground">{line.derivation}</p>
              {line.details.length > 0 ? (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-1.5 pr-2 font-medium">Item</th>
                      {line.details.some((d) => d.rate) ? <th className="px-2 py-1.5 text-right font-medium">Rate</th> : null}
                      <th className="py-1.5 pl-2 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {line.details.map((d) => (
                      <tr key={d.label} className="border-b last:border-b-0">
                        <td className="py-1.5 pr-2">
                          <span className="block">{d.label}</span>
                          <span className="block text-xs text-muted-foreground">{d.basis}</span>
                        </td>
                        {line.details.some((x) => x.rate) ? <td className="num px-2 py-1.5 text-right align-top">{d.rate ?? "—"}</td> : null}
                        <td className="num py-1.5 pl-2 text-right align-top">{inr(d.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      {total ? (
        <div className="rounded-md border-2 border-foreground/70 bg-secondary px-3 py-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <span className="text-sm font-semibold">{total.label}</span>
            <span className="num text-lg font-semibold">{inr(total.amount)}</span>
          </div>
          <p className="num mt-1 text-xs text-muted-foreground">{total.derivation}</p>
        </div>
      ) : null}
    </div>
  );
}
