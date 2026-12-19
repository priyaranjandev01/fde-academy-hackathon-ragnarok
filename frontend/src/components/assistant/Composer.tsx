import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Mic, SendHorizontal, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useApp } from "@/context/AppContext";
import { VOICE_SAMPLES } from "@/data/suggestions";

export function Composer({ onSend }: { onSend: (question: string) => void }) {
  const { pending } = useApp();
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const voiceCount = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function submit() {
    const q = text.trim();
    if (!q || pending) return;
    onSend(q);
    setText("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  function toggleVoice() {
    if (listening) {
      if (timer.current) clearTimeout(timer.current);
      setListening(false);
      return;
    }
    setListening(true);
    timer.current = setTimeout(() => {
      const sample = VOICE_SAMPLES[voiceCount.current % VOICE_SAMPLES.length] ?? "";
      voiceCount.current += 1;
      setText(sample);
      setListening(false);
    }, 1800);
  }

  return (
    <div className="glass shrink-0 border-t px-3 py-3 sm:px-5">
      <div className="mx-auto max-w-3xl">
        <div className="rounded-2xl border border-input bg-background/70 transition-shadow focus-within:border-ring/70 focus-within:glow">
          <label htmlFor="question" className="sr-only">
            Your question
          </label>
          <Textarea
            id="question"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            rows={2}
            placeholder={listening ? "Listening… (simulated voice input)" : "Ask about a claim, a clause or a calculation"}
            className="min-h-0 resize-none border-0 bg-transparent px-3 pt-3 pb-1 text-sm shadow-none focus-visible:ring-0"
          />
          <div className="flex flex-wrap items-center gap-2 px-2 pb-2">
            <div className="ml-auto flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant={listening ? "secondary" : "ghost"}
                    size="icon"
                    onClick={toggleVoice}
                    aria-pressed={listening}
                    aria-label={listening ? "Stop voice input" : "Start voice input (simulated)"}
                  >
                    {listening ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Voice input is simulated: it fills in a sample question.</TooltipContent>
              </Tooltip>
              <Button type="button" size="sm" className="gap-2" onClick={submit} disabled={pending || text.trim().length === 0}>
                Ask
                <SendHorizontal className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
        <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
          Ask about a claim you are allowed to access. The backend enforces the selected demo role’s permissions.
        </p>
      </div>
    </div>
  );
}
