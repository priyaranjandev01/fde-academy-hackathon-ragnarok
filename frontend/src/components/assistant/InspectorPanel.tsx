import { FileSearch, SearchX } from "lucide-react";
import { CalculationBreakdown } from "@/components/assistant/CalculationBreakdown";
import { EvidenceCard } from "@/components/assistant/EvidenceCard";
import { TracePanel } from "@/components/assistant/TracePanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AssistantAnswer } from "@/types";

export type InspectorTab = "evidence" | "calculation" | "trace";

interface Props {
  answer: AssistantAnswer | null;
  question: string | null;
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  highlightedSource: number | null;
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <FileSearch className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      <p className="mt-3 text-sm font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
    </div>
  );
}

export function InspectorPanel({ answer, question, tab, onTabChange, highlightedSource }: Props) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b py-3 pr-12 pl-4 xl:pr-4">
        <h2 className="text-sm font-semibold">Verify this answer</h2>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{question ?? "Nothing selected yet"}</p>
      </div>
      {!answer ? (
        <Empty title="No answer to inspect" body="Ask a question. The supporting passages, calculation and processing details will appear here." />
      ) : (
        <Tabs value={tab} onValueChange={(v) => onTabChange(v as InspectorTab)} className="flex min-h-0 flex-1 flex-col">
          <TabsList className="mx-4 mt-3 grid shrink-0 grid-cols-3">
            <TabsTrigger value="evidence">Evidence ({answer.sources.length})</TabsTrigger>
            <TabsTrigger value="calculation" disabled={!answer.calculation}>
              Calculation
            </TabsTrigger>
            <TabsTrigger value="trace" disabled={!answer.trace}>
              How it ran
            </TabsTrigger>
          </TabsList>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            <TabsContent value="evidence" className="mt-0 space-y-3">
              {answer.sources.length === 0 ? (
                <Empty
                  title="No supporting passages"
                  body={answer.refused ? "The request was declined before any document was retrieved." : "This response did not rely on document evidence."}
                />
              ) : (
                answer.sources.map((s, i) => (
                  <EvidenceCard key={`${s.docId}-${s.clause}`} source={s} index={i} highlighted={highlightedSource === i} />
                ))
              )}
              {answer.missingEvidence.length > 0 ? (
                <section className="rounded-md border border-dashed border-input bg-warning-soft/50 p-3">
                  <h4 className="flex items-center gap-2 text-sm font-medium">
                    <SearchX className="h-4 w-4 text-warning" aria-hidden="true" />
                    Missing or insufficient evidence
                  </h4>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                    {answer.missingEvidence.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </TabsContent>
            <TabsContent value="calculation" className="mt-0">
              {answer.calculation ? <CalculationBreakdown calc={answer.calculation} /> : null}
            </TabsContent>
            <TabsContent value="trace" className="mt-0">
              {answer.trace ? <TracePanel trace={answer.trace} /> : null}
            </TabsContent>
          </div>
        </Tabs>
      )}
    </div>
  );
}
