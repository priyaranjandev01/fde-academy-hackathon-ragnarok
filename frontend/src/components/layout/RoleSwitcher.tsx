import { Check, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useApp } from "@/context/AppContext";
import { ROLE_ORDER, USERS } from "@/data/users";

export function RoleSwitcher() {
  const { user, role, setRole } = useApp();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex items-center gap-2 rounded-md border bg-card py-1 pr-2 pl-1 text-left text-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
        aria-label={`Switch role. Current role: ${user.title}`}
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-primary text-xs font-semibold text-primary-foreground">
          {user.initials}
        </span>
        <span className="hidden min-w-0 leading-tight sm:block">
          <span className="block truncate text-xs font-medium">{user.name}</span>
          <span className="block truncate text-[11px] text-muted-foreground">{user.title}</span>
        </span>
        <span className="text-xs font-medium sm:hidden">{user.title}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Simulated sign-in. Pick a role to see what it can access.
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {ROLE_ORDER.map((r) => {
          const u = USERS[r];
          return (
            <DropdownMenuItem key={r} onSelect={() => setRole(r)} className="items-start gap-3 py-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-secondary text-xs font-semibold text-secondary-foreground">
                {u.initials}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-sm font-medium">{u.title}</span>
                <span className="block text-xs text-muted-foreground">
                  {u.name} · ID {u.id} · {u.scope}
                </span>
              </span>
              {r === role ? <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-label="Current role" /> : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
