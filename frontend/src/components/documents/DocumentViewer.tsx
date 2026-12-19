import { useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { DocStatusPill, Pill, SimulatedTag } from "@/components/common/badges";
import { DocTypeIcon } from "@/components/common/DocTypeIcon";
import { Field } from "@/components/common/Section";
import { DamageMap } from "@/components/documents/DamageMap";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { DOC_TYPE_LABEL } from "@/data/documents";
import { fmtDate } from "@/lib/format";
import type { DocumentRecord } from "@/types";
import { cn } from "@/lib/utils";

const SECTION_LABEL: Partial<Record<DocumentRecord["type"], string>> = {
  audio: "Transcript",
  image: "Detected in images",
  handwritten: "Recognised handwriting",
  scan: "Extracted text",
  spreadsheet: "Sheets",
};

export function DocumentViewer({ doc, highlightRef }: { doc: DocumentRecord; highlightRef: string | null }) {
  const target = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    target.current?.scrollIntoView({ block: "center" });
  }, [doc.id, highlightRef]);

  const conf = doc.extraction.confidence;

  return (
    <article className="space-y-5">
      <header>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <DocTypeIcon type={doc.type} />
            {DOC_TYPE_LABEL[doc.type]}
          </span>
          <DocStatusPill status={doc.approvalStatus} />
          <SimulatedTag label="Synthetic document" />
        </div>
        <h2 className="mt-2 text-lg font-semibold tracking-tight sm:text-xl">{doc.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{doc.summary}</p>
      </header>

      {doc.approvalStatus !== "Approved" ? (
        <p className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {doc.approvalStatus === "Superseded"
            ? "Superseded. It still governs policies that started while it was in force, but not newer ones."
            : "Not yet approved. The assistant treats this as supporting evidence only, not as an authority."}
        </p>
      ) : null}

      <section className="rounded-lg border bg-card p-4">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Document metadata</h3>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-3">
          <Field label="Version" mono>{doc.version}</Field>
          <Field label="Effective from" mono>{fmtDate(doc.effectiveFrom)}</Field>
          <Field label="Effective to" mono>{doc.effectiveTo ? fmtDate(doc.effectiveTo) : "No end date"}</Field>
          <Field label="Approval status">{doc.approvalStatus}</Field>
          <Field label="Approved by">{doc.approvedBy}</Field>
          <Field label="Owner">{doc.owner}</Field>
          <Field label="Length" mono>{doc.pages ? `${doc.pages} page${doc.pages > 1 ? "s" : ""}` : "—"}</Field>
          <Field label="Linked claim" mono>
            {doc.claimId ? (
              <Link to="/claims/$claimId" params={{ claimId: doc.claimId }} className="text-primary hover:underline">
                {doc.claimId}
              </Link>
            ) : (
              "Not claim-specific"
            )}
          </Field>
          <Field label="Document ID" mono>{doc.id}</Field>
          <Field label="Extraction method">{doc.extraction.method}</Field>
          <Field label="Extraction confidence" mono>
            {conf === null ? "Not applicable" : `${Math.round(conf * 100)}%`}
            {conf !== null && conf < 0.85 ? <Pill tone="warning" className="ml-2 font-sans">Review advised</Pill> : null}
          </Field>
          <Field label="Language">{doc.extraction.language}</Field>
        </dl>
      </section>

      {doc.regions.length > 0 ? (
        <section className="rounded-lg border bg-card p-4">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Damage zones detected</h3>
          <p className="mt-1 mb-3 text-xs text-muted-foreground">The photos themselves are not included in this prototype; the schematic shows what was detected in them.</p>
          <DamageMap regions={doc.regions} />
        </section>
      ) : null}

      <section>
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{SECTION_LABEL[doc.type] ?? "Clauses and sections"}</h3>
          <Pill className="num">{doc.sections.length} sections</Pill>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Select a section to read the full wording.</p>
        <Accordion key={`${doc.id}-${highlightRef ?? ""}`} type="single" collapsible defaultValue={highlightRef ?? ""}>
        <ol className="mt-3 space-y-2">
          {doc.sections.map((s) => {
            const hit = s.ref === highlightRef;
            return (
              <li
                key={`${doc.id}-${s.ref}`}
                ref={hit ? target : null}
                className={cn("overflow-hidden rounded-lg border bg-card", hit && "border-evidence-border bg-evidence")}
              >
                <AccordionItem value={s.ref} className="border-0">
                  <AccordionTrigger className="gap-3 px-3 py-3 hover:bg-accent/50 hover:no-underline focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px]">
                    <span className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
                      <Pill tone={hit ? "evidence" : "neutral"} className="num">{s.ref}</Pill>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{s.heading}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-2">
                          {s.page ? <span className="num text-xs text-muted-foreground">p. {s.page}</span> : null}
                          {s.lowConfidence ? <Pill tone="warning">Low-confidence reading</Pill> : null}
                          {hit ? <span className="text-xs font-medium text-evidence-foreground">Cited passage</span> : null}
                        </span>
                      </span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="border-t px-4 pt-3 pb-4">
                    <p className={cn("text-sm leading-relaxed", hit ? "text-evidence-foreground" : "text-foreground/90", doc.type === "handwritten" && "italic")}>
                      {s.text}
                    </p>
                  </AccordionContent>
                </AccordionItem>
              </li>
            );
          })}
        </ol>
        </Accordion>
      </section>

      {doc.table ? (
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Extracted table</h3>
          <div className="mt-2 overflow-x-auto rounded-lg border bg-card">
            <table className="w-full min-w-[32rem] text-sm">
              <thead>
                <tr className="border-b bg-secondary text-left text-xs text-muted-foreground">
                  {doc.table.columns.map((c) => (
                    <th key={c} className="px-3 py-2 font-medium">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {doc.table.rows.map((row, r) => (
                  <tr key={r} className="border-b last:border-b-0">
                    {row.map((cell, c) => (
                      <td key={c} className={cn("px-3 py-1.5", c === 0 || /^[₹\d]/.test(cell) ? "num" : "")}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </article>
  );
}
