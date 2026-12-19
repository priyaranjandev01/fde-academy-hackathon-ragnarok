import type { DamageRegion } from "@/types";
import { cn } from "@/lib/utils";

const ZONES: Record<DamageRegion["zone"], { x: number; y: number; w: number; h: number }> = {
  "front-left": { x: 10, y: 10, w: 34, h: 50 },
  front: { x: 46, y: 10, w: 48, h: 50 },
  "front-right": { x: 96, y: 10, w: 34, h: 50 },
  left: { x: 10, y: 62, w: 34, h: 96 },
  right: { x: 96, y: 62, w: 34, h: 96 },
  "rear-left": { x: 10, y: 160, w: 34, h: 50 },
  rear: { x: 46, y: 160, w: 48, h: 50 },
  "rear-right": { x: 96, y: 160, w: 34, h: 50 },
};

const FILL: Record<DamageRegion["severity"], string> = {
  Minor: "fill-evidence stroke-evidence-border",
  Moderate: "fill-evidence-border stroke-warning",
  Severe: "fill-destructive/70 stroke-destructive",
};

/** Top-view schematic of where damage was detected. Stands in for the photo set, which is not part of the prototype. */
export function DamageMap({ regions }: { regions: DamageRegion[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
      <svg viewBox="0 -12 140 234" className="mx-auto h-56 w-auto" role="img" aria-label="Top view of the vehicle with damaged zones highlighted. Front is at the top.">
        <rect x="6" y="6" width="128" height="208" rx="34" className="fill-secondary stroke-input" strokeWidth="1.5" />
        {(Object.keys(ZONES) as DamageRegion["zone"][]).map((zone) => {
          const z = ZONES[zone];
          const hit = regions.find((r) => r.zone === zone);
          return (
            <rect
              key={zone}
              x={z.x}
              y={z.y}
              width={z.w}
              height={z.h}
              rx="6"
              strokeWidth="1.5"
              className={cn(hit ? FILL[hit.severity] : "fill-card stroke-border")}
            />
          );
        })}
        <rect x="46" y="62" width="48" height="96" rx="8" className="fill-card stroke-border" strokeWidth="1.5" />
        <text x="70" y="114" textAnchor="middle" className="fill-muted-foreground text-[9px]">
          cabin
        </text>
        <text x="70" y="0" textAnchor="middle" className="fill-muted-foreground text-[8px]">
          FRONT
        </text>
      </svg>
      <ul className="space-y-2 text-sm">
        {regions.map((r) => (
          <li key={r.zone} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2">
            <svg viewBox="0 0 12 12" className="mt-1 h-3 w-3" aria-hidden="true">
              <rect width="12" height="12" rx="3" strokeWidth="1.5" className={FILL[r.severity]} />
            </svg>
            <span>
              <span className="font-medium capitalize">{r.zone.replace("-", " ")}</span> · {r.severity}
              <span className="block text-xs text-muted-foreground">{r.label}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
