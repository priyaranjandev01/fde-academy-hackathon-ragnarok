import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { useApp } from "@/context/AppContext";
import { apiConfig } from "@/services/api";

/** Controls that only exist to demonstrate states of the prototype. */
export function PrototypeControls() {
  const { failNext, setFailNext } = useApp();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span className="hidden md:inline">Prototype controls</span>
          <span className="sr-only md:hidden">Prototype controls</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-4 text-sm">
        <div>
          <p className="font-medium">Prototype controls</p>
          <p className="mt-1 text-xs text-muted-foreground">These exist only to demonstrate interface states.</p>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div>
            <Label htmlFor="fail-next" className="text-sm font-medium">
              Fail the next question
            </Label>
            <p className="mt-1 text-xs text-muted-foreground">Simulates a service outage so you can see the error and retry state.</p>
          </div>
          <Switch id="fail-next" checked={failNext} onCheckedChange={setFailNext} />
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 border-t pt-3 text-xs">
          <dt className="text-muted-foreground">Answer source</dt>
          <dd className="font-medium">{apiConfig.mode === "live" ? "Live backend" : "Not configured"}</dd>
          <dt className="text-muted-foreground">Endpoint</dt>
          <dd className="num truncate">POST {apiConfig.baseUrl ?? ""}{apiConfig.askPath}</dd>
        </dl>
      </PopoverContent>
    </Popover>
  );
}
