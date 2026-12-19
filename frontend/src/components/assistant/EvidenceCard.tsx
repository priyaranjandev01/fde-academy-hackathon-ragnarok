import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { DocStatusPill, Pill } from "@/components/common/badges";
import { DocTypeIcon } from "@/components/common/DocTypeIcon";
import { DOC_TYPE_LABEL } from "@/data/documents";
import type { SourceRef } from "@/types";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export function EvidenceCard({ source, index, highlighted = false }: { source: SourceRef; index: number; highlighted?: boolean }) {
  return (
    <article
      id={`evidence-${index}`}
      className={cn("panel rounded-xl border bg-card p-3 transition-shadow", highlighted && "border-primary/70 glow")}
    >
      <header className="flex items-start gap-2">
        <span className="num mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-primary text-[11px] font-medium text-primary-foreground">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm leading-snug font-medium">{source.title}</h4>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <DocTypeIcon type={source.docType} className="h-3.5 w-3.5" />
              {DOC_TYPE_LABEL[source.docType]}
            </span>
            {source.version ? <span className="num">{source.version}</span> : null}
          </p>
        </div>
      </header>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Pill tone="evidence" className="num">
          {source.clause}
        </Pill>
        <span className="text-xs font-medium">{source.section}</span>
        {source.page ? <span className="num text-xs text-muted-foreground">p. {source.page}</span> : null}
      </div>

      <blockquote className="mt-2 rounded-r border-l-2 border-evidence-border bg-evidence px-3 py-2 text-sm leading-relaxed text-evidence-foreground">
        {source.excerpt}
      </blockquote>

      <footer className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="flex flex-wrap items-center gap-2">
          <DocStatusPill status={source.approvalStatus} />
          {source.effectiveFrom ? <span>Effective {fmtDate(source.effectiveFrom)}</span> : null}
        </span>
        {source.docId ? (
          <Link
            to="/documents"
            search={{ doc: source.docId, ref: source.clause }}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            Open document
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </footer>
    </article>
  );
}
