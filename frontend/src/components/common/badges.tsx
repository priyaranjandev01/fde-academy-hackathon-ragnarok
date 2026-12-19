import type { ReactNode } from "react";
import { FlaskConical } from "lucide-react";
import type { ApprovalStatus, ClaimStatus } from "@/types";
import { cn } from "@/lib/utils";

export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "evidence";

const TONE: Record<Tone, string> = {
  neutral: "bg-secondary text-secondary-foreground border-border",
  info: "bg-accent text-accent-foreground border-transparent",
  success: "bg-success-soft text-success border-transparent",
  warning: "bg-warning-soft text-warning border-transparent",
  danger: "bg-danger-soft text-destructive border-transparent",
  evidence: "bg-evidence text-evidence-foreground border-evidence-border",
};

export function Pill({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap", TONE[tone], className)}>
      {children}
    </span>
  );
}

/** Marks any figure, record or metric that is synthetic. */
export function SimulatedTag({ label = "Simulated", className }: { label?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded border border-dashed border-input px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground", className)}>
      <FlaskConical className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  );
}

const CLAIM_TONE: Record<ClaimStatus, Tone> = {
  Intimated: "neutral",
  "Survey in progress": "info",
  "Under assessment": "info",
  "Pending approval": "warning",
  Approved: "success",
  Settled: "success",
  Rejected: "danger",
  "Under investigation": "danger",
};

export function ClaimStatusPill({ status }: { status: ClaimStatus }) {
  return <Pill tone={CLAIM_TONE[status]}>{status}</Pill>;
}

const DOC_TONE: Record<ApprovalStatus, Tone> = {
  Approved: "success",
  Superseded: "neutral",
  "Pending review": "warning",
  Draft: "warning",
};

export function DocStatusPill({ status }: { status: ApprovalStatus }) {
  return <Pill tone={DOC_TONE[status]}>{status}</Pill>;
}
