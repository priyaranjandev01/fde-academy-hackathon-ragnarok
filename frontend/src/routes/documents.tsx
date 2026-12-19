import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, FolderSearch, Lock, Search } from "lucide-react";
import { DocStatusPill, SimulatedTag } from "@/components/common/badges";
import { DocTypeIcon } from "@/components/common/DocTypeIcon";
import { PageHeader } from "@/components/common/Section";
import { DocumentViewer } from "@/components/documents/DocumentViewer";
import { Input } from "@/components/ui/input";
import { useApp } from "@/context/AppContext";
import { DOC_TYPE_LABEL, getDocument } from "@/data/documents";
import { fmtDate } from "@/lib/format";
import { listDocuments } from "@/services/api";
import type { DocType } from "@/types";
import { cn } from "@/lib/utils";

interface DocSearch {
  type?: string;
  doc?: string;
  ref?: string;
  q?: string;
}

export const Route = createFileRoute("/documents")({
  validateSearch: (search: Record<string, unknown>): DocSearch => {
    const out: DocSearch = {};
    for (const key of ["type", "doc", "ref", "q"] as const) {
      const v = search[key];
      if (typeof v === "string" && v.length > 0) out[key] = v;
    }
    return out;
  },
  head: () => ({
    meta: [
      { title: "Document Intelligence – LaneSure AI" },
      { name: "description", content: "Inspect policy wordings, manuals, circulars, endorsements, scans, handwritten notes, images, audio transcripts and spreadsheets with their metadata." },
      { property: "og:title", content: "Document Intelligence – LaneSure AI" },
      { property: "og:description", content: "Inspect the documents and evidence behind every claims answer, with versions, effective dates and approval status." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DocumentsPage,
});

function DocumentsPage() {
  const { user } = useApp();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const all = listDocuments(user);
  const types = Array.from(new Set(all.map((d) => d.type)));
  const activeType = types.find((t) => t === search.type) ?? null;
  const term = (search.q ?? "").trim().toLowerCase();
  const list = all.filter(
    (d) =>
      (!activeType || d.type === activeType) &&
      (!term || [d.title, d.id, d.version, d.claimId ?? "", ...d.sections.map((s) => s.text)].some((v) => v.toLowerCase().includes(term))),
  );
  const selected = search.doc ? (all.find((d) => d.id === search.doc) ?? null) : null;
  const restricted = Boolean(search.doc && !selected && getDocument(search.doc));

  const chip = (label: string, type: DocType | null) => (
    <Link
      key={label}
      to="/documents"
      search={(prev) => {
        const { type: _drop, ...rest } = prev;
        return type ? { ...rest, type } : rest;
      }}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs whitespace-nowrap transition-colors hover:bg-accent",
        activeType === type ? "border-primary bg-primary text-primary-foreground hover:bg-primary" : "bg-card",
      )}
    >
      {type ? <DocTypeIcon type={type} className="h-3.5 w-3.5" /> : null}
      {label}
    </Link>
  );

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-3 py-5 sm:px-6">
      <PageHeader title="Document intelligence" description="Every document and piece of claim evidence the assistant can cite, with its version, effective dates, approval status and extracted content.">
        <SimulatedTag label={`${all.length} synthetic documents visible to your role`} />
      </PageHeader>

      <div className="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className={cn("space-y-3", (selected || restricted) && "hidden lg:block")}>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <label htmlFor="doc-search" className="sr-only">
              Search documents
            </label>
            <Input
              id="doc-search"
              value={search.q ?? ""}
              onChange={(e) => {
                const value = e.target.value;
                void navigate({
                  to: ".",
                  search: (prev) => {
                    const { q: _drop, ...rest } = prev;
                    return value ? { ...rest, q: value } : rest;
                  },
                  replace: true,
                });
              }}
              placeholder="Search titles and extracted text"
              className="bg-card pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by document type">
            {chip("All types", null)}
            {types.map((t) => chip(DOC_TYPE_LABEL[t], t))}
          </div>
          {list.length === 0 ? (
            <p className="rounded-lg border border-dashed bg-card px-4 py-8 text-center text-sm text-muted-foreground">No documents match these filters.</p>
          ) : (
            <ul className="overflow-hidden rounded-lg border bg-card">
              {list.map((d) => (
                <li key={d.id} className="border-b last:border-b-0">
                  <Link
                    to="/documents"
                    search={(prev) => {
                      const { ref: _drop, ...rest } = prev;
                      return { ...rest, doc: d.id };
                    }}
                    className={cn(
                      "grid grid-cols-[auto_minmax(0,1fr)] gap-3 px-3 py-2.5 transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-hidden",
                      selected?.id === d.id && "bg-accent",
                    )}
                    aria-current={selected?.id === d.id ? "true" : undefined}
                  >
                    <DocTypeIcon type={d.type} className="mt-0.5 h-4 w-4 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block text-sm leading-snug font-medium">{d.title}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <DocStatusPill status={d.approvalStatus} />
                        <span className="num">from {fmtDate(d.effectiveFrom)}</span>
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={cn("min-w-0", !selected && !restricted && "hidden lg:block")}>
          {selected || restricted ? (
            <Link
              to="/documents"
              search={(prev) => {
                const { doc: _d, ref: _r, ...rest } = prev;
                return rest;
              }}
              className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground lg:hidden"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              All documents
            </Link>
          ) : null}
          {selected ? (
            <DocumentViewer doc={selected} highlightRef={search.ref ?? null} />
          ) : restricted ? (
            <div className="flex flex-col items-center rounded-lg border border-dashed bg-card px-6 py-16 text-center">
              <Lock className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium">This document is not available to your role</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">Internal manuals, circulars and investigation records are limited to staff roles. Switch role in the top bar to compare access.</p>
            </div>
          ) : (
            <div className="flex flex-col items-center rounded-lg border border-dashed bg-card px-6 py-16 text-center">
              <FolderSearch className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium">Select a document to inspect it</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">You will see its metadata, effective dates, approval status and the content extracted from it.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
