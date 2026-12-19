import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Calculator, History, Plus, Quote, RotateCcw, ShieldCheck, TriangleAlert } from "lucide-react";
import { AnswerCard } from "@/components/assistant/AnswerCard";
import { Composer } from "@/components/assistant/Composer";
import { ConversationList } from "@/components/assistant/ConversationList";
import { InspectorPanel, type InspectorTab } from "@/components/assistant/InspectorPanel";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useApp } from "@/context/AppContext";
import { ROLE_QUESTIONS } from "@/data/suggestions";
import { useMediaQuery } from "@/hooks/use-media-query";
import type { ChatMessage } from "@/types";

const ACCESS_NOTE = {
  customer: "Customer view: your own policies and claims only.",
  executive: "Claims Executive view: personal data masked, fraud findings hidden.",
  manager: "Claims Manager view: full claim data, fraud indicators and SIU findings.",
} as const;

const PROMISES = [
  { label: "Cited clauses", icon: Quote },
  { label: "Itemised maths", icon: Calculator },
  { label: "Access checked", icon: ShieldCheck },
];

function EmptyState({ onAsk }: { onAsk: (q: string) => void }) {
  const { role, user } = useApp();
  return (
    <div className="mx-auto flex max-w-3xl flex-col px-4 py-10 sm:py-16">
      <div className="orb h-14 w-14" aria-hidden="true" />
      <p className="mt-6 text-sm font-medium tracking-wide text-primary">Hello {user.name.split(" ")[0]},</p>
      <h1 className="mt-2 text-3xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">
        What do you need to check <span className="text-signal">on a claim?</span>
      </h1>
      <ul className="mt-5 flex flex-wrap gap-2 text-sm">
        {PROMISES.map((p) => (
          <li key={p.label} className="flex items-center gap-2 rounded-full border bg-card px-3 py-1.5">
            <p.icon className="h-4 w-4 text-primary" aria-hidden="true" />
            {p.label}
          </li>
        ))}
      </ul>
      <p className="mt-5 flex items-start gap-2.5 rounded-xl border border-primary/25 bg-primary/8 px-3.5 py-2.5 text-sm text-accent-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        {ACCESS_NOTE[role]}
      </p>
      <h2 className="mt-10 text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase">Suggested questions</h2>
      <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {ROLE_QUESTIONS[role].map((q) => (
          <li key={q}>
            <button
              type="button"
              onClick={() => onAsk(q)}
              className="group panel grid h-full w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-card px-4 py-3.5 text-left text-sm transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
            >
              <span className="min-w-0">{q}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LoadingAnswer() {
  return (
    <div className="panel rounded-xl border border-l-4 border-l-primary/60 bg-card p-4" role="status" aria-live="polite">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="flex gap-1" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="typing-dot h-1.5 w-1.5 rounded-full bg-primary" style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </span>
        Checking access and retrieving evidence
      </p>
      <div className="mt-3 space-y-2">
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="h-16 w-full" />
      </div>
    </div>
  );
}

function ErrorAnswer({ message, onRetry, busy }: { message: ChatMessage; onRetry: () => void; busy: boolean }) {
  return (
    <div className="panel rounded-xl border border-l-4 border-l-destructive bg-card p-4" role="alert">
      <p className="flex items-center gap-2 text-sm font-medium">
        <TriangleAlert className="h-4 w-4 text-destructive" aria-hidden="true" />
        The answer could not be retrieved
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{message.error} Your question was not lost.</p>
      <Button variant="outline" size="sm" className="mt-3 gap-2" onClick={onRetry} disabled={busy}>
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        Try again
      </Button>
    </div>
  );
}

export function AssistantWorkspace() {
  const { active, pending, send, retry, newConversation } = useApp();
  const isWide = useMediaQuery("(min-width: 1280px)");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspect, setInspect] = useState<{ messageId: string | null; tab: InspectorTab; source: number | null }>({
    messageId: null,
    tab: "evidence",
    source: null,
  });
  const endRef = useRef<HTMLDivElement | null>(null);

  const answered = useMemo(() => active.messages.filter((m) => m.answer), [active.messages]);
  const latestId = answered.at(-1)?.id ?? null;

  // Follow the newest answer whenever one arrives or the conversation changes.
  useEffect(() => {
    setInspect({ messageId: latestId, tab: "evidence", source: null });
  }, [latestId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [active.id, active.messages.length, pending]);

  const selected = answered.find((m) => m.id === inspect.messageId) ?? answered.at(-1) ?? null;
  const selectedIndex = selected ? active.messages.findIndex((m) => m.id === selected.id) : -1;
  const selectedQuestion = selectedIndex > 0 ? (active.messages[selectedIndex - 1]?.text ?? null) : null;
  const tab: InspectorTab =
    (inspect.tab === "calculation" && !selected?.answer?.calculation) || (inspect.tab === "trace" && !selected?.answer?.trace)
      ? "evidence"
      : inspect.tab;

  function openInspector(messageId: string, nextTab: InspectorTab, source?: number) {
    setInspect({ messageId, tab: nextTab, source: source ?? null });
    if (!isWide) setInspectorOpen(true);
  }

  const inspector = (
    <InspectorPanel
      answer={selected?.answer ?? null}
      question={selectedQuestion}
      tab={tab}
      onTabChange={(t) => setInspect((s) => ({ ...s, tab: t, source: null }))}
      highlightedSource={inspect.source}
    />
  );

  return (
    <div className="flex h-full min-h-0">
      <aside className="hidden w-64 shrink-0 border-r bg-card/50 2xl:block" aria-label="Conversation history">
        <ConversationList />
      </aside>

      <section className="flex min-w-0 flex-1 flex-col" aria-label="Conversation">
        <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b bg-card/50 px-3 py-2 sm:px-5">
          <h2 className="truncate text-sm font-medium">{active.messages.length > 0 ? active.title : "New conversation"}</h2>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" className="gap-2 2xl:hidden" onClick={() => setHistoryOpen(true)}>
              <History className="h-4 w-4" aria-hidden="true" />
              History
            </Button>
            <Button variant="ghost" size="sm" className="gap-2 2xl:hidden" onClick={newConversation} disabled={active.messages.length === 0}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">New conversation</span>
              <span className="sr-only sm:hidden">New conversation</span>
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {active.messages.length === 0 && !pending ? (
            <EmptyState onAsk={(q) => void send(q)} />
          ) : (
            <div className="mx-auto max-w-3xl space-y-4 px-3 py-5 sm:px-5">
              {active.messages.map((m) =>
                m.author === "user" ? (
                  <div key={m.id} className="flex justify-end">
                    <div className="glow max-w-[85%] rounded-2xl rounded-br-md bg-signal px-4 py-2.5 text-sm font-medium text-primary-foreground">
                      <p>{m.text}</p>
                      <p className="mt-0.5 text-right text-[11px] opacity-70">{m.time}</p>
                    </div>
                  </div>
                ) : m.answer ? (
                  <AnswerCard
                    key={m.id}
                    answer={m.answer}
                    selected={selected?.id === m.id}
                    isLatest={m.id === active.messages.at(-1)?.id}
                    busy={pending}
                    onInspect={(t, source) => openInspector(m.id, t, source)}
                    onAsk={(q) => void send(q)}
                  />
                ) : (
                  <ErrorAnswer key={m.id} message={m} onRetry={() => void retry(m.id)} busy={pending} />
                ),
              )}
              {pending ? <LoadingAnswer /> : null}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <Composer onSend={(q) => void send(q)} />
      </section>

      <aside className="hidden w-[400px] shrink-0 border-l bg-card/40 xl:block" aria-label="Evidence and verification">
        {inspector}
      </aside>

      <Sheet open={inspectorOpen && !isWide} onOpenChange={setInspectorOpen}>
        <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md">
          <SheetHeader className="sr-only">
            <SheetTitle>Verify this answer</SheetTitle>
            <SheetDescription>Evidence, calculation and processing details for the selected answer</SheetDescription>
          </SheetHeader>
          {inspector}
        </SheetContent>
      </Sheet>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="left" className="w-80 gap-0 p-0">
          <SheetHeader className="border-b p-4 text-left">
            <SheetTitle className="text-base">Conversations</SheetTitle>
            <SheetDescription>Earlier questions for the current role</SheetDescription>
          </SheetHeader>
          <ConversationList onPick={() => setHistoryOpen(false)} />
        </SheetContent>
      </Sheet>
    </div>
  );
}
