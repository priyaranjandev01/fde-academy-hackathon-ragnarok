import { useEffect, useId, useState } from "react";
import { Activity, Calculator, Check, ChevronDown, CircleCheck, CircleHelp, Copy, EyeOff, FileSearch, GitCompareArrows, SearchX, ShieldAlert, Square, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { CalculationSummary } from "@/components/assistant/CalculationBreakdown";
import type { InspectorTab } from "@/components/assistant/InspectorPanel";
import { Pill, type Tone } from "@/components/common/badges";
import { Button } from "@/components/ui/button";
import type { AnswerKind, AssistantAnswer } from "@/types";
import { inr } from "@/lib/format";
import { cn } from "@/lib/utils";

const KIND: Record<AnswerKind, { label: string; icon: typeof Check; tone: Tone; bar: string }> = {
  answer: { label: "Answer", icon: CircleCheck, tone: "success", bar: "border-l-success" },
  refusal: { label: "Request declined", icon: ShieldAlert, tone: "danger", bar: "border-l-destructive" },
  clarification: { label: "Clarification needed", icon: CircleHelp, tone: "info", bar: "border-l-primary" },
  insufficient: { label: "Insufficient evidence", icon: SearchX, tone: "warning", bar: "border-l-warning" },
};

interface Props {
  answer: AssistantAnswer;
  selected: boolean;
  isLatest: boolean;
  busy: boolean;
  onInspect: (tab: InspectorTab, sourceIndex?: number) => void;
  onAsk: (question: string) => void;
}

export function AnswerCard({ answer, selected, isLatest, busy, onInspect, onAsk }: Props) {
  const kind = KIND[answer.kind];
  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();
  const foldable = (answer.explanation?.length ?? 0) > 150;

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const spoken = [answer.answer, answer.refusal?.reason, answer.explanation].filter(Boolean).join(" ");

  function toggleSpeech() {
    const synth = window.speechSynthesis;
    if (!synth) {
      toast.error("Audio playback is not available in this browser.");
      return;
    }
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(spoken.replace(/₹/g, "rupees "));
    utterance.lang = "en-IN";
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(utterance);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(spoken);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy the answer.");
    }
  }

  return (
    <article className={cn("panel rounded-xl border border-l-4 bg-card transition-shadow", kind.bar, selected && "ring-1 ring-ring/50")}>
      <div className="space-y-3 p-4">
        <header className="flex flex-wrap items-center gap-2">
          <Pill tone={kind.tone}>
            <kind.icon className="h-3.5 w-3.5" aria-hidden="true" />
            {kind.label}
          </Pill>
          {answer.refusal ? <span className="text-xs font-medium text-muted-foreground">{answer.refusal.category}</span> : null}
          {answer.policyVersion ? <Pill tone="info">Policy wording {answer.policyVersion}</Pill> : null}
          {answer.maskedFields.length > 0 ? (
            <Pill tone="warning">
              <EyeOff className="h-3 w-3" aria-hidden="true" />
              Personal data masked
            </Pill>
          ) : null}
        </header>

        <p className="text-[15px] leading-relaxed font-medium">{answer.answer}</p>

        {answer.calculation && typeof answer.value === "number" ? (
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="num text-signal text-4xl font-semibold tracking-tight">{inr(answer.value)}</span>
            <span className="text-xs text-muted-foreground">final payable amount</span>
          </p>
        ) : null}

        {answer.refusal ? (
          <div className="space-y-2 rounded-md bg-danger-soft/60 p-3 text-sm">
            <p>{answer.refusal.reason}</p>
            {answer.refusal.nextSteps.length > 0 ? (
              <div>
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">What you can do next</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {answer.refusal.nextSteps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {answer.explanation ? (
          <div>
            <p id={detailId} className={cn("text-sm leading-relaxed whitespace-pre-line text-muted-foreground", foldable && !expanded && "line-clamp-2")}>{answer.explanation}</p>
            {foldable ? (
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={detailId}
                onClick={() => setExpanded((v) => !v)}
                className="mt-1 inline-flex items-center gap-1 rounded text-xs font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
              >
                {expanded ? "Show less" : "Show full explanation"}
                <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : null}

        {answer.maskedFields.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            Masked for your role: {answer.maskedFields.join(", ")}. A Claims Manager can view the full values.
          </p>
        ) : null}

        {answer.calculation ? (
          <div className="space-y-2">
            <CalculationSummary calc={answer.calculation} />
            <Button variant="outline" size="sm" className="gap-2" onClick={() => onInspect("calculation")}>
              <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
              See how each line was derived
            </Button>
          </div>
        ) : null}

        {answer.conflict ? (
          <section className="rounded-md border border-evidence-border bg-evidence/40 p-3">
            <h4 className="flex items-center gap-2 text-sm font-medium">
              <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
              Conflicting documents
            </h4>
            <p className="mt-1 text-sm text-muted-foreground">{answer.conflict.summary}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {answer.conflict.positions.map((p) => (
                <div key={p.source.docId + p.source.clause} className="rounded border bg-card p-2.5 text-sm">
                  <Pill tone={p.prevails ? "success" : "neutral"}>{p.prevails ? "Prevails" : "Overridden"}</Pill>
                  <p className="mt-1.5 font-medium">{p.statement}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {p.source.title} · <span className="num">{p.source.clause}</span>
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-sm">{answer.conflict.resolution}</p>
          </section>
        ) : null}

        {answer.missingEvidence.length > 0 ? (
          <section className="rounded-md border border-dashed border-input p-3">
            <h4 className="text-sm font-medium">Missing or insufficient evidence</h4>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {answer.missingEvidence.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {answer.clarificationOptions.length > 0 ? (
          <div className="flex flex-col items-start gap-2">
            {answer.clarificationOptions.map((o) => (
              <Button key={o} variant="outline" size="sm" className="h-auto justify-start py-2 text-left whitespace-normal" disabled={busy || !isLatest} onClick={() => onAsk(o)}>
                {o}
              </Button>
            ))}
          </div>
        ) : null}

        {answer.sources.length > 0 ? (
          <div>
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Sources</p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {answer.sources.map((s, i) => (
                <li key={`${s.docId}-${s.clause}`} className="max-w-full min-w-0">
                  <button
                    type="button"
                    onClick={() => onInspect("evidence", i)}
                    className="inline-flex max-w-full items-center gap-1.5 rounded border bg-secondary px-2 py-1 text-left text-xs transition-colors hover:border-evidence-border hover:bg-evidence focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                  >
                    <span className="num font-medium text-primary">{i + 1}</span>
                    <span className="truncate">{s.title}</span>
                    <span className="num shrink-0 text-evidence-foreground">{s.clause}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <footer className="flex flex-wrap items-center gap-1 border-t px-2 py-1.5">
        <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => onInspect("evidence")}>
          <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
          Inspect evidence
        </Button>
        {answer.trace ? (
          <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => onInspect("trace")}>
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            How it ran
          </Button>
        ) : null}
        <Button variant="ghost" size="sm" className="gap-1.5" onClick={toggleSpeech} aria-pressed={speaking}>
          {speaking ? <Square className="h-3.5 w-3.5" aria-hidden="true" /> : <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />}
          {speaking ? "Stop" : "Listen"}
        </Button>
        <Button variant="ghost" size="sm" className="gap-1.5" onClick={copy}>
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          {copied ? "Copied" : "Copy"}
        </Button>
        {answer.trace ? <span className="num ml-auto px-2 text-[11px] text-muted-foreground">{answer.trace.latencyMs} ms</span> : null}
      </footer>

      {isLatest && answer.followUps.length > 0 ? (
        <div className="border-t px-4 py-3">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Follow-up questions</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {answer.followUps.map((f) => (
              <button
                key={f}
                type="button"
                disabled={busy}
                onClick={() => onAsk(f)}
                className="rounded-full border border-input bg-secondary/40 px-3 py-1 text-left text-xs transition-colors hover:border-primary/50 hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-50"
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </article>
  );
}
