import { MessageSquare, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApp } from "@/context/AppContext";
import { cn } from "@/lib/utils";

export function ConversationList({ onPick }: { onPick?: () => void }) {
  const { conversations, active, newConversation, selectConversation, user } = useApp();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 p-3">
        <Button
          variant="outline"
          className="w-full justify-start gap-2"
          onClick={() => {
            newConversation();
            onPick?.();
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New conversation
        </Button>
      </div>
      <p className="shrink-0 px-4 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">History · {user.title}</p>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {conversations.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">No earlier conversations for this role.</p>
        ) : (
          <ul className="space-y-0.5">
            {conversations.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => {
                    selectConversation(c.id);
                    onPick?.();
                  }}
                  aria-current={c.id === active.id ? "true" : undefined}
                  className={cn(
                    "flex w-full items-start gap-2 rounded-md px-2 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
                    c.id === active.id && "bg-accent text-accent-foreground",
                  )}
                >
                  <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 leading-snug">{c.title}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {c.startedLabel} · {Math.ceil(c.messages.length / 2)} question{c.messages.length > 2 ? "s" : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
